// QA-DEAL-009 — gate Ф3 / AC8 (обязательный next step, REQ-DEAL-009).
// Доказывает: (1) здоровой активной сделке нужен next step = действие+owner+дата; отсутствие → alert;
// дата в прошлом → alert overdue; неактивная сделка — требование не применяется; (2) setDealNextStep
// отклоняет неполный ввод БЕЗ записи; полный — пишет next_step_updated + audit через write helper и
// снимает alert.

import { existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createDb, type Db, type DbConnection } from "../src/db/client";
import { resetDatabase } from "../src/db/reset";
import { runSeed } from "../src/seed/seed";
import { analyticsEvents, auditLogs, deals, users } from "../src/db/schema";
import type { CurrentUser } from "../src/auth/entity-guard";
import { nextStepHealth } from "../src/deals/next-step";
import { setDealNextStep } from "../src/deals/deal-service";

const DB_PATH = join(tmpdir(), `dealos-qa-deal009-${process.pid}.db`);
const NOW = new Date("2026-06-04T00:00:00.000Z");
const cleanup = () => {
  for (const s of ["", "-wal", "-shm"]) if (existsSync(DB_PATH + s)) rmSync(DB_PATH + s);
};

let db: Db;
let conn: DbConnection;

function u(id: string): CurrentUser {
  const row = db.select({ id: users.id, role: users.role }).from(users).where(eq(users.id, id)).all()[0];
  return { id: row.id, role: row.role as CurrentUser["role"] };
}

beforeAll(() => {
  cleanup();
  resetDatabase(DB_PATH);
  const c = createDb(DB_PATH);
  db = c.db;
  conn = c.conn;
  runSeed(db);
});

afterAll(() => {
  conn?.close();
  cleanup();
});

beforeEach(() => {
  db.delete(auditLogs).run();
  db.delete(analyticsEvents).run();
});

describe("QA-DEAL-009 — next step health (чистая логика)", () => {
  it("активная сделка без даты next step → alert missing", () => {
    const h = nextStepHealth(
      { status: "active", nextStep: "позвонить", nextStepOwner: "user_sales_owner", nextStepDueAt: null },
      NOW,
    );
    expect(h.required).toBe(true);
    expect(h.alert).toBe(true);
    expect(h.alertKind).toBe("missing");
    expect(h.missing).toContain("date");
  });

  it("активная сделка с просроченной датой → alert overdue", () => {
    const h = nextStepHealth(
      {
        status: "active",
        nextStep: "позвонить",
        nextStepOwner: "user_sales_owner",
        nextStepDueAt: "2020-01-01T00:00:00.000Z",
      },
      NOW,
    );
    expect(h.alert).toBe(true);
    expect(h.alertKind).toBe("overdue");
  });

  it("активная сделка с полным next step в будущем → satisfied, без alert", () => {
    const h = nextStepHealth(
      {
        status: "active",
        nextStep: "позвонить",
        nextStepOwner: "user_sales_owner",
        nextStepDueAt: "2026-12-31T00:00:00.000Z",
      },
      NOW,
    );
    expect(h.satisfied).toBe(true);
    expect(h.alert).toBe(false);
  });

  it("неактивная (stuck) сделка — требование НЕ применяется (нет alert)", () => {
    const h = nextStepHealth(
      { status: "stuck", nextStep: null, nextStepOwner: null, nextStepDueAt: null },
      NOW,
    );
    expect(h.required).toBe(false);
    expect(h.alert).toBe(false);
  });

  it("seed: deal_good_discovery_day0 (active, PAST due) → overdue alert", () => {
    const deal = db.select().from(deals).where(eq(deals.id, "deal_good_discovery_day0")).all()[0];
    const h = nextStepHealth(deal, NOW);
    expect(h.alertKind).toBe("overdue");
  });
});

describe("QA-DEAL-009 — setDealNextStep пишет через central write helper", () => {
  it("неполный ввод (нет owner) → отклонён, ничего не записано", () => {
    const res = setDealNextStep(db, u("user_sales_owner"), "deal_good_discovery_day0", {
      action: "позвонить",
      owner: "",
      dueAt: "2026-12-31",
    });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.missing).toContain("owner");
    expect(db.select().from(auditLogs).all()).toHaveLength(0);
    expect(db.select().from(analyticsEvents).all()).toHaveLength(0);
  });

  it("полный ввод → пишет next_step_updated + audit, снимает alert", () => {
    const res = setDealNextStep(db, u("user_sales_owner"), "deal_good_discovery_day0", {
      action: "Отправить договор",
      owner: "user_sales_owner",
      dueAt: "2026-12-31",
    });
    expect(res.ok).toBe(true);

    const deal = db.select().from(deals).where(eq(deals.id, "deal_good_discovery_day0")).all()[0];
    expect(deal.nextStep).toBe("Отправить договор");
    expect(deal.nextStepDueAt).toBe("2026-12-31");
    // alert снят (дата в будущем относительно NOW)
    expect(nextStepHealth(deal, NOW).alert).toBe(false);

    const events = db.select().from(analyticsEvents).all();
    expect(events).toHaveLength(1);
    expect(events[0].eventName).toBe("next_step_updated");
    expect(db.select().from(auditLogs).all()).toHaveLength(1);
  });
});
