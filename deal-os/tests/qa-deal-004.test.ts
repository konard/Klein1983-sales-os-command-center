// QA-DEAL-004 (Ф5, AC12) — Manual Chaos (S1-DEAL-006): score 4-5 → обязателен next action +
// кандидат на Loss Map + связь chaos→loss. audit/analytics через central write helper.

import { existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createDb, type Db, type DbConnection } from "../src/db/client";
import { resetDatabase } from "../src/db/reset";
import { runSeed } from "../src/seed/seed";
import { analyticsEvents, lossRows, manualChaosRows } from "../src/db/schema";
import { EntityAccessError } from "../src/auth/entity-guard";
import { isLossCandidate, requiresNextAction, scoreGuidance } from "../src/chaos/chaos-model";
import { createChaosRow, listChaosRows } from "../src/chaos/chaos-service";
import { createLossRow } from "../src/loss/loss-service";

const DB_PATH = join(tmpdir(), `dealos-qa-deal-004-${process.pid}.db`);
const cleanup = () => { for (const s of ["", "-wal", "-shm"]) if (existsSync(DB_PATH + s)) rmSync(DB_PATH + s); };
let db: Db; let conn: DbConnection;
const OWNER = { id: "user_sales_owner", name: "Sales Owner", role: "sales_manager" as const, onboardingCompleted: true };
const DELIVERY = { id: "user_delivery", name: "Delivery", role: "delivery" as const, onboardingCompleted: true };
const DEAL = "deal_manual_chaos_high";

beforeEach(() => {
  conn?.close(); cleanup(); resetDatabase(DB_PATH);
  const c = createDb(DB_PATH); db = c.db; conn = c.conn; runSeed(db);
});
afterAll(() => { conn?.close(); cleanup(); });

describe("chaos-model — score rules (manual-chaos §Next Action)", () => {
  it("score 4-5 требует next action + loss-кандидат; 1-3 — нет", () => {
    expect(requiresNextAction(5)).toBe(true);
    expect(requiresNextAction(4)).toBe(true);
    expect(requiresNextAction(3)).toBe(false);
    expect(isLossCandidate(4)).toBe(true);
    expect(isLossCandidate(2)).toBe(false);
    expect(scoreGuidance(5)).toContain("Loss Map");
  });
});

describe("QA-DEAL-004 — Manual Chaos CRUD + score-поведение", () => {
  it("score 5 без next action → next_action_required", () => {
    const r = createChaosRow(db, OWNER, DEAL, { processStep: "Приём", manualAction: "руками", score: 5 });
    expect(r.ok).toBe(false);
    if (r.ok) throw new Error("unreachable");
    expect(r.reason).toBe("next_action_required");
  });

  it("score 5 c next action → ok + lossCandidate true + analytics", () => {
    const r = createChaosRow(db, OWNER, DEAL, { processStep: "Приём", manualAction: "руками", score: 5, nextAction: "Свести к одному входу" });
    expect(r.ok).toBe(true);
    if (!r.ok) throw new Error("unreachable");
    expect(r.lossCandidate).toBe(true);
    const ev = db.select().from(analyticsEvents).where(eq(analyticsEvents.eventName, "manual_chaos_row_scored")).all();
    expect(ev.length).toBeGreaterThanOrEqual(1);
  });

  it("score 2 без next action → ok, lossCandidate false", () => {
    const r = createChaosRow(db, OWNER, DEAL, { processStep: "Шаг", manualAction: "редко", score: 2 });
    expect(r.ok).toBe(true);
    if (!r.ok) throw new Error("unreachable");
    expect(r.lossCandidate).toBe(false);
  });

  it("invalid score → invalid_score", () => {
    const r = createChaosRow(db, OWNER, DEAL, { score: 7 });
    expect(r.ok).toBe(false);
    if (r.ok) throw new Error("unreachable");
    expect(r.reason).toBe("invalid_score");
  });

  it("связь chaos→loss: loss-строка ссылается на chaos-строку (QA-DEAL-004)", () => {
    const chaos = createChaosRow(db, OWNER, DEAL, { processStep: "Приём", manualAction: "руками", score: 5, nextAction: "Свести" });
    if (!chaos.ok) throw new Error("chaos failed");
    const loss = createLossRow(db, OWNER, DEAL, { loss: "Теряются заявки", confidence: "low", manualChaosRowId: chaos.id });
    expect(loss.ok).toBe(true);
    if (!loss.ok) throw new Error("loss failed");
    const row = db.select().from(lossRows).where(eq(lossRows.id, loss.id)).all()[0];
    expect(row.manualChaosRowId).toBe(chaos.id);
  });

  it("seed manual_chaos_row_score_5 присутствует (score 5)", () => {
    const row = db.select().from(manualChaosRows).where(eq(manualChaosRows.id, "manual_chaos_row_score_5")).all()[0];
    expect(row).toBeTruthy();
    expect(row.score).toBe(5);
  });

  it("delivery не может создать строку (entity-guard) → EntityAccessError", () => {
    expect(() => createChaosRow(db, DELIVERY, DEAL, { score: 3 })).toThrow(EntityAccessError);
  });

  it("listChaosRows возвращает строки сделки", () => {
    const rows = listChaosRows(db, OWNER, DEAL);
    expect(rows.length).toBeGreaterThanOrEqual(1);
  });
});
