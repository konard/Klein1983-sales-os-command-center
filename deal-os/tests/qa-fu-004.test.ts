// QA-FU-004 (Sprint 3 / Ф1, AC2) — cadence date tests: Day 0 / Day 2-3 / Day 7 / overdue / dormant
// (REQ-FU-004). (1) чистая функция cadenceStageFor по границам суток; (2) создание черновика обновляет
// deals.follow_up_status; (3) seed §8 покрывает все пять состояний ритма.

import { existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createDb, type Db, type DbConnection } from "../src/db/client";
import { resetDatabase } from "../src/db/reset";
import { runSeed } from "../src/seed/seed";
import { deals, followUpDrafts } from "../src/db/schema";
import { cadenceStageFor, cadenceStageForDays, CADENCE_STAGES } from "../src/followup/cadence";
import { createFollowUpDraft, listFollowUpDrafts } from "../src/followup/followup-service";

const DB_PATH = join(tmpdir(), `dealos-qafu004-${process.pid}.db`);
const cleanup = () => {
  for (const s of ["", "-wal", "-shm"]) if (existsSync(DB_PATH + s)) rmSync(DB_PATH + s);
};
let db: Db;
let conn: DbConnection;

const OWNER = { id: "user_sales_owner", role: "sales_manager" as const };
const DEAL = "deal_good_discovery_day0";
const ANCHOR = "2026-06-01T00:00:00.000Z";
const plus = (days: number) => new Date(Date.parse(ANCHOR) + days * 86_400_000).toISOString();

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

describe("QA-FU-004 — cadence по датам (чистая функция)", () => {
  it("границы суток → правильный этап ритма", () => {
    expect(cadenceStageForDays(0)).toBe("day_0");
    expect(cadenceStageForDays(1)).toBe("day_0");
    expect(cadenceStageForDays(2)).toBe("day_2_3");
    expect(cadenceStageForDays(3)).toBe("day_2_3");
    expect(cadenceStageForDays(4)).toBe("day_7");
    expect(cadenceStageForDays(7)).toBe("day_7");
    expect(cadenceStageForDays(8)).toBe("overdue");
    expect(cadenceStageForDays(14)).toBe("overdue");
    expect(cadenceStageForDays(15)).toBe("dormant");
    expect(cadenceStageForDays(120)).toBe("dormant");
  });

  it("cadenceStageFor из anchor+now", () => {
    expect(cadenceStageFor(ANCHOR, plus(0))).toBe("day_0");
    expect(cadenceStageFor(ANCHOR, plus(3))).toBe("day_2_3");
    expect(cadenceStageFor(ANCHOR, plus(7))).toBe("day_7");
    expect(cadenceStageFor(ANCHOR, plus(10))).toBe("overdue");
    expect(cadenceStageFor(ANCHOR, plus(30))).toBe("dormant");
    // anchor в будущем (отрицательная дельта) → day_0 (ещё рано).
    expect(cadenceStageFor(plus(5), ANCHOR)).toBe("day_0");
  });
});

describe("QA-FU-004 — создание черновика обновляет deals.follow_up_status", () => {
  it("cadence из anchor+now пишется и в follow_up_draft, и в deals.follow_up_status", () => {
    const res = createFollowUpDraft(
      db,
      OWNER,
      DEAL,
      { summary: "Чек-ин", painsLosses: ["боль 1", "боль 2"], nextStep: "шаг", ownerName: "Owner", dueDate: "2026-06-12", sendTiming: "day_7", anchorAt: ANCHOR },
      plus(7),
    );
    expect(res.ok).toBe(true);
    expect(res.cadenceStage).toBe("day_7");

    const row = db.select().from(followUpDrafts).where(eq(followUpDrafts.id, res.id)).all()[0];
    expect(row.cadenceStage).toBe("day_7");

    const deal = db.select().from(deals).where(eq(deals.id, DEAL)).all()[0];
    expect(deal.followUpStatus).toBe("day_7");
  });
});

describe("QA-FU-004 — seed §8 покрывает все пять состояний ритма", () => {
  it("каждый cadence-этап присутствует среди seed-черновиков", () => {
    const all = db.select().from(followUpDrafts).all();
    const stages = new Set(all.map((r) => r.cadenceStage));
    for (const s of CADENCE_STAGES) expect(stages.has(s)).toBe(true);
  });

  it("список черновиков сделки доступен владельцу", () => {
    const list = listFollowUpDrafts(db, OWNER, "deal_manual_chaos_high");
    expect(list.length).toBeGreaterThan(0);
  });
});
