// S1-QA-001 (Ф6, AC14) — QA-FLOW-001 E2E от ЧИСТОГО reset+seed: сделка становится операционно
// полезной по нарративу REQ-GLOB-002 (процесс → ручной хаос → карта потерь → готовность →
// первый безопасный шаг) с аудитом и БЕЗ silent AI overwrite. Источник: QA Test Plan QA-FLOW-001,
// Execution Pack §5.1 exit-gate, Roadmap §7 demo slice. Прогон сквозной (services-level), роли Sales+Head.

import { existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeEach, beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { createDb, type Db, type DbConnection } from "../src/db/client";
import { resetDatabase } from "../src/db/reset";
import { runSeed } from "../src/seed/seed";
import { auditLogs, analyticsEvents } from "../src/db/schema";
import { loadVisibleDeal } from "../src/deals/deal-access";
import { createDiscoveryNote } from "../src/discovery/discovery-service";
import { runReviewCall } from "../src/ai/review-call";
import { decideExtraction } from "../src/ai/review-service";
import { createChaosRow } from "../src/chaos/chaos-service";
import { createLossRow } from "../src/loss/loss-service";
import { saveRiskScore } from "../src/risk/risk-service";
import { setDealNextStep } from "../src/deals/deal-service";
import { nextStepHealth } from "../src/deals/next-step";
import { buildStateStrip } from "../src/deals/state-strip-model";
import { listChaosRows } from "../src/chaos/chaos-service";
import { listLossRows } from "../src/loss/loss-service";
import { latestRiskScore } from "../src/risk/risk-service";

const DB_PATH = join(tmpdir(), `dealos-qaflow1-${process.pid}.db`);
const cleanup = () => {
  for (const s of ["", "-wal", "-shm"]) if (existsSync(DB_PATH + s)) rmSync(DB_PATH + s);
};
let db: Db;
let conn: DbConnection;

const OWNER = { id: "user_sales_owner", name: "Sales Owner", role: "sales_manager" as const, onboardingCompleted: true };
const HEAD = { id: "user_head", name: "Head", role: "head_of_sales" as const, onboardingCompleted: true };
const DELIVERY = { id: "user_delivery", name: "Delivery", role: "delivery" as const, onboardingCompleted: true };
const DEAL = "deal_good_discovery_day0"; // канонический QA-FLOW-001 fixture (REQ-GLOB-002)
const NOW = new Date("2026-06-04T12:00:00Z");

function fresh() {
  conn?.close();
  cleanup();
  resetDatabase(DB_PATH);
  const c = createDb(DB_PATH);
  db = c.db;
  conn = c.conn;
  runSeed(db);
}

beforeAll(() => {
  cleanup();
  resetDatabase(DB_PATH);
  const c = createDb(DB_PATH);
  db = c.db;
  conn = c.conn;
});
beforeEach(fresh);
afterAll(() => {
  conn?.close();
  cleanup();
});

function auditCount(action: string, entityId: string) {
  return db.select().from(auditLogs).where(and(eq(auditLogs.action, action), eq(auditLogs.entityId, entityId))).all().length;
}
function eventCount(name: string) {
  return db.select().from(analyticsEvents).where(eq(analyticsEvents.eventName, name)).all().length;
}

describe("QA-FLOW-001 — deal становится операционно полезной (нарратив + аудит, no silent overwrite)", () => {
  it("шаг 1 — сделку видит owner и Head, Delivery не видит (entity-guard server-side)", () => {
    expect(loadVisibleDeal(db, OWNER, DEAL)?.id).toBe(DEAL);
    expect(loadVisibleDeal(db, HEAD, DEAL)?.id).toBe(DEAL);
    expect(loadVisibleDeal(db, DELIVERY, DEAL)).toBeNull();
  });

  it("шаг 2 — discovery как недоверенный вход (raw off) → review_call envelope БЕЗ мутации confirmed-поля", () => {
    const before = loadVisibleDeal(db, OWNER, DEAL)!;
    const note = createDiscoveryNote(db, OWNER, DEAL, {
      rawText: "Клиент: заявки из WhatsApp теряются, единой воронки нет.",
    });
    expect(note.rawStored).toBe(false); // узел 4 — сырьё не хранится
    expect(note.privacyClass).toBe("client_confidential");

    const review = runReviewCall(db, OWNER, DEAL, { discoveryNoteIds: [note.id] });
    expect(review.ok).toBe(true);
    if (!review.ok) return;
    // review_call НЕ трогает confirmed-поля (QA-RB-005 — suggestion-only).
    const afterReview = loadVisibleDeal(db, OWNER, DEAL)!;
    expect(afterReview.painSummary).toBe(before.painSummary);
    // человеческое review_required всегда true (недоверенный источник).
    expect(review.envelope.human_review_required).toBe(true);
  });

  it("шаг 3 — confirm извлечённого поля пишет confirmed-значение ТОЛЬКО по человеку + AuditLog", () => {
    const note = createDiscoveryNote(db, OWNER, DEAL, {
      rawText: "Процесс: менеджеры вручную смотрят чаты, часть заявок выпадает.",
    });
    const review = runReviewCall(db, OWNER, DEAL, { discoveryNoteIds: [note.id] });
    expect(review.ok).toBe(true);
    if (!review.ok) return;

    const decision = decideExtraction(db, OWNER, review.reviewId, { fieldKey: "pain_summary", decision: "confirm" });
    expect(decision.ok).toBe(true);
    if (!decision.ok) return;
    expect(decision.wroteField).toBe(true);
    expect(decision.auditId).toBeTruthy();
    // confirmed-поле изменилось ТОЛЬКО после действия человека.
    expect(auditCount("deal.confirm_extraction", DEAL)).toBe(1);
  });

  it("шаг 4 — Manual Chaos: score 5 без next action → отказ; с next action → loss-кандидат + аудит", () => {
    const missing = createChaosRow(db, OWNER, DEAL, { score: 5, processStep: "Приём заявки", manualAction: "руками" });
    expect(missing.ok).toBe(false);
    if (missing.ok) return;
    expect(missing.reason).toBe("next_action_required");

    const ok = createChaosRow(db, OWNER, DEAL, {
      score: 5, processStep: "Приём заявки", manualAction: "руками", whatBreaks: "теряются", nextAction: "Свести к одной точке входа",
    });
    expect(ok.ok).toBe(true);
    if (!ok.ok) return;
    expect(ok.lossCandidate).toBe(true);
    expect(eventCount("manual_chaos_row_scored")).toBeGreaterThanOrEqual(1);
  });

  it("шаг 5 — Loss Map: слабое доказательство → ГИПОТЕЗА, не утверждение (нельзя в КП)", () => {
    const loss = createLossRow(db, OWNER, DEAL, {
      lossCategory: "lost_leads", loss: "Теряются заявки", whereItHappens: "WhatsApp", evidence: "", confidence: "low",
    });
    expect(loss.ok).toBe(true);
    if (!loss.ok) return;
    expect(loss.claimStatus).toBe("hypothesis");
  });

  it("шаг 6 — Risk: qualification 0-100 ОТДЕЛЬНО от risk-grid; grid сохраняется снимком", () => {
    const risk = saveRiskScore(db, OWNER, DEAL, {
      qualification: 72,
      criteria: { pain_clarity: 5, buyer_access: 3, process_clarity: 5, data_access: 3, scope_discipline: 5, budget_logic: 3, safety_risk: 5, client_behavior: 5 },
    });
    expect(risk.ok).toBe(true);
    if (!risk.ok) return;
    // grid (8 критериев) и qualification — раздельные сигналы.
    expect(risk.gridTotal).toBe(34);
    const snap = latestRiskScore(db, OWNER, DEAL)!;
    expect(snap.score0100).toBe(72);
    expect(snap.riskGridTotal).toBe(34);
    expect(snap.riskLevel).toBe("green"); // нет override, grid>=32
  });

  it("шаг 7 — здоровой активной сделке обязателен next step (action+owner+date), мутация в аудит", () => {
    const incomplete = setDealNextStep(db, OWNER, DEAL, { action: "Отправить summary", owner: "" });
    expect(incomplete.ok).toBe(false);

    const complete = setDealNextStep(db, OWNER, DEAL, {
      action: "Отправить summary и согласовать первый шаг", owner: "user_sales_owner", dueAt: "2026-12-31",
    });
    expect(complete.ok).toBe(true);
    expect(auditCount("deal.update_next_step", DEAL)).toBeGreaterThanOrEqual(1);
    expect(eventCount("next_step_updated")).toBeGreaterThanOrEqual(1);

    const deal = loadVisibleDeal(db, OWNER, DEAL)!;
    expect(nextStepHealth(deal, NOW).satisfied).toBe(true);
  });

  it("шаг 8 (нарратив) — state-strip собирает 5 сигналов REQ-GLOB-002 с reason+owner после полного прогона", () => {
    // прогоняем шаги, влияющие на сигналы.
    createChaosRow(db, OWNER, DEAL, { score: 5, processStep: "Приём", manualAction: "руками", whatBreaks: "теряются", nextAction: "Свести", owner: "РОП" });
    createLossRow(db, OWNER, DEAL, { lossCategory: "lost_leads", loss: "Потеря", whereItHappens: "чат", evidence: "", confidence: "low" });
    saveRiskScore(db, OWNER, DEAL, { qualification: 72, criteria: { pain_clarity: 5, buyer_access: 5, process_clarity: 5, data_access: 5, scope_discipline: 5, budget_logic: 5, safety_risk: 5, client_behavior: 5 } });
    setDealNextStep(db, OWNER, DEAL, { action: "Summary", owner: "user_sales_owner", dueAt: "2026-12-31" });

    const deal = loadVisibleDeal(db, OWNER, DEAL)!;
    const strip = buildStateStrip({
      deal,
      ownerName: "Sales Owner",
      chaosRows: listChaosRows(db, OWNER, DEAL),
      lossRows: listLossRows(db, OWNER, DEAL),
      riskSnapshot: latestRiskScore(db, OWNER, DEAL),
      health: nextStepHealth(deal, NOW),
    });
    expect(strip.map((s) => s.key)).toEqual(["process", "manual_chaos", "loss", "readiness", "first_safe_step"]);
    // process документирован (seed), chaos = loss-кандидат, loss = гипотеза, readiness ok, шаг назначен.
    expect(strip[0].tone).toBe("ok");
    expect(strip[1].tone).toBe("risk");
    expect(strip[2].tone).toBe("warn");
    expect(strip[4].tone).toBe("ok");
    // каждый сигнал несёт reason (REQ-TC-002).
    for (const s of strip) expect(s.reason.trim().length).toBeGreaterThan(0);
  });

  it("шаг 9 (безопасность) — raw PII не попадает в audit/analytics (redaction наследие Sprint 0)", () => {
    createDiscoveryNote(db, OWNER, DEAL, { rawText: "Телефон клиента +7 916 123-45-67, почта a@b.ru" });
    const audits = db.select().from(auditLogs).all();
    const events = db.select().from(analyticsEvents).all();
    const blob = JSON.stringify(audits) + JSON.stringify(events);
    expect(blob).not.toContain("+7 916 123-45-67");
    expect(blob).not.toContain("a@b.ru");
  });
});
