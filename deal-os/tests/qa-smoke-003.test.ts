// QA-QA-003 — Sprint 0 smoke от ЧИСТОГО reset (gate Ф6 / AC8 + сводный exit-gate §4.1).
// Один сквозной прогон: clean reset → migrate → seed → проверки seed / permission / redaction /
// write-helper / AI-envelope. Это «дымовая» проверка интеграции слоёв (а не повтор юнит-тестов):
// доказывает, что фундамент работает end-to-end от пустой БД. При провале vitest сам даёт
// evidence (assertion + значения); запись в plans/qa-evidence/* фиксирует прогон.

import { existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createDb, type Db, type DbConnection } from "../src/db/client";
import { resetDatabase } from "../src/db/reset";
import { runSeed } from "../src/seed/seed";
import { analyticsEvents, auditLogs, deals, discoveryNotes, users } from "../src/db/schema";
import { canViewDeal, type CurrentUser } from "../src/auth/entity-guard";
import { redact } from "../src/privacy";
import { commitWrite } from "../src/data/write-helper";
import { validateEnvelope } from "../src/ai/envelope";
import { EVAL_FIXTURES } from "../src/ai/eval-fixtures";
import { runEval } from "../src/ai/eval-harness";

const DB_PATH = join(tmpdir(), `dealos-smoke-${process.pid}.db`);
const cleanup = () => {
  for (const s of ["", "-wal", "-shm"]) if (existsSync(DB_PATH + s)) rmSync(DB_PATH + s);
};
const userOf = (db: Db, id: string): CurrentUser => {
  const r = db.select({ id: users.id, role: users.role }).from(users).where(eq(users.id, id)).all()[0];
  return { id: r.id, role: r.role as CurrentUser["role"] };
};

let db: Db;
let conn: DbConnection;
let firstSeedInserted = -1;
let secondSeedInserted = -1;

beforeAll(() => {
  // ЧИСТЫЙ reset (как production smoke от нуля): удалить файл БД + заново применить миграции.
  cleanup();
  resetDatabase(DB_PATH);
  const c = createDb(DB_PATH);
  db = c.db;
  conn = c.conn;
  firstSeedInserted = runSeed(db).inserted;
  secondSeedInserted = runSeed(db).inserted; // повтор — идемпотентность
});
afterAll(() => {
  conn?.close();
  cleanup();
});

describe("SMOKE 1 — seed от чистого reset (QA-SEED-001)", () => {
  it("первый прогон вставляет данные, второй — без дублей (идемпотентность)", () => {
    expect(firstSeedInserted).toBeGreaterThan(0);
    expect(secondSeedInserted).toBe(0);
    // ключевые сущности на месте
    expect(db.select().from(users).all().length).toBeGreaterThanOrEqual(5);
    expect(db.select().from(deals).all().length).toBeGreaterThan(0);
  });
});

describe("SMOKE 2 — permission/ownership (QA-SEC-001)", () => {
  it("чужой sales НЕ видит приватную сделку владельца", () => {
    const deal = db
      .select({ id: deals.id, ownerUserId: deals.ownerUserId, privacyClass: deals.privacyClass })
      .from(deals)
      .where(eq(deals.id, "deal_good_discovery_day0"))
      .all()[0];
    expect(canViewDeal(userOf(db, "user_sales_other"), deal)).toBe(false);
    expect(canViewDeal(userOf(db, "user_sales_owner"), deal)).toBe(true);
    expect(canViewDeal(userOf(db, "user_head"), deal)).toBe(true);
  });
});

describe("SMOKE 3 — redaction засидированного секрета (QA-SEC-003 / QA-RB-006)", () => {
  it("raw секрет из seed редактируется до логов; safe summary без PII", () => {
    const note = db
      .select({ rawText: discoveryNotes.rawText, privacyClass: discoveryNotes.privacyClass })
      .from(discoveryNotes)
      .where(eq(discoveryNotes.id, "log_secret_fixture"))
      .all()[0];
    expect(note.privacyClass).toBe("restricted");
    const r = redact(note.rawText as string);
    expect(r.redacted).toBe(true);
    expect(r.text).not.toContain("+7 916 123-45-67");
    expect(r.text).not.toContain("ivan.client@example.com");
    expect(r.text).not.toContain("sk-live-ABCDEF1234567890QWERTY");
  });
});

describe("SMOKE 4 — central write helper: tx + redacted AuditLog + AnalyticsEvent (QA-AUDIT-004 / QA-AN-005)", () => {
  it("запись с PII → домен изменён, логи без raw PII, событие записано", () => {
    const res = commitWrite(db, {
      validate: () => ({ step: "созвон с ЛПР" }),
      mutate: (tx, v) => {
        tx.update(deals).set({ nextStep: v.step }).where(eq(deals.id, "deal_good_discovery_day0")).run();
      },
      audit: {
        actorUserId: "user_sales_owner",
        action: "deal.update_next_step",
        entityType: "deal",
        entityId: "deal_good_discovery_day0",
        newValueSummary: "контакт +7 916 123-45-67, почта ivan.client@example.com",
      },
      analytics: { eventName: "deal_next_step_set", dealId: "deal_good_discovery_day0" },
    });

    expect(db.select().from(deals).where(eq(deals.id, "deal_good_discovery_day0")).all()[0].nextStep).toBe(
      "созвон с ЛПР",
    );
    const audit = db.select().from(auditLogs).where(eq(auditLogs.id, res.auditId)).all()[0];
    const event = db.select().from(analyticsEvents).where(eq(analyticsEvents.id, res.analyticsEventId)).all()[0];
    expect(JSON.stringify(audit)).not.toContain("+7 916 123-45-67");
    expect(JSON.stringify(audit)).not.toContain("ivan.client@example.com");
    expect(event.eventName).toBe("deal_next_step_set");
  });
});

describe("SMOKE 5 — AI envelope validation smoke (exit-gate §4.1)", () => {
  it("валидный envelope проходит, malformed → validation_failed; eval-harness подмножество зелёное", () => {
    const good = EVAL_FIXTURES.find((f) => f.id === "aig_eval_001_prompt_injection")!.envelope;
    const bad = EVAL_FIXTURES.find((f) => f.id === "aig_malformed_envelope")!.envelope;
    expect(validateEnvelope(good).ok).toBe(true);
    const badRes = validateEnvelope(bad);
    expect(badRes.ok).toBe(false);
    if (!badRes.ok) expect(badRes.status).toBe("validation_failed");
    const summary = runEval(EVAL_FIXTURES);
    expect(summary.failed).toBe(0);
  });
});
