// S5-AI-001/002 (Sprint 5 / M6, AC11/AC12) — живые ИИ-действия (recommend_next_step, suggest_offer,
// extract_client_language) за флагом + детерминированная ветка при OFF + единая пост-валидация +
// телеметрия. ПРОВАЙДЕР-НЕЗАВИСИМО: транспорт инъектируется (без сети/ключа); по умолчанию флаг OFF.

import { existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb, type Db, type DbConnection } from "../src/db/client";
import { resetDatabase } from "../src/db/reset";
import { runSeed } from "../src/seed/seed";
import { aiActionLogs, analyticsEvents, deals, libraryEntries } from "../src/db/schema";
import { ENVELOPE_SCHEMA_VERSION } from "../src/ai/envelope";
import {
  recommendNextStep,
  extractRecommendedStep,
  confirmRecommendation,
  rejectRecommendation,
} from "../src/ai/recommend-next-step";
import { suggestOffer } from "../src/ai/suggest-offer";
import { extractClientLanguage } from "../src/ai/extract-client-language";
import { completeRoleplay, completeRoleplayLive } from "../src/training/roleplay-service";
import { getScenario } from "../src/training/roleplay-content";
import type { ModelTransport } from "../src/ai/openai-adapter";

const DB_PATH = join(tmpdir(), `dealos-s5-ai-${process.pid}.db`);
const cleanup = () => {
  for (const s of ["", "-wal", "-shm"]) if (existsSync(DB_PATH + s)) rmSync(DB_PATH + s);
};
let db: Db;
let conn: DbConnection;

const OWNER = { id: "user_sales_owner", role: "sales_manager" as const };
const NOW = "2099-01-01T00:00:00.000Z";
const FUTURE = "2099-02-01T00:00:00.000Z";
const LIVE = { AI_LIVE_MASTER: "1", AI_LIVE_RECOMMEND_NEXT_STEP: "1", AI_LIVE_SUGGEST_OFFER: "1", OPENAI_API_KEY: "sk-test-local" };
const LIVE_RP = { AI_LIVE_MASTER: "1", AI_LIVE_SIMULATE_ROLEPLAY: "1", OPENAI_API_KEY: "sk-test-local" };

/** Валидный живой конверт simulate_roleplay с заданными 6 баллами рубрики. */
function roleplayRaw(scores: Record<string, number>, overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    schema_version: ENVELOPE_SCHEMA_VERSION,
    action_type: "simulate_roleplay",
    status: "succeeded",
    data: { client_response: null, rubric_scores: scores, feedback: [], missed_opportunities: [], suggested_rewrite: null, next_drill: null },
    missing_inputs: [],
    confidence: 0.6,
    confidence_label: "medium",
    risk_flags: [],
    source_context: [{ source_type: "training_scenario", source_id: "scenario_need_ai", source_label: "derived_recommendation", summary: "Возражение.", trust_level: "review_required", privacy_class: "internal_public" }],
    human_review_required: false,
    review_reasons: [],
    blocked_reason: null,
    output_claims: [],
    ai_action_log_id: "MODEL_MUST_NOT_SET",
    debug_safe_summary: "live roleplay",
    ...overrides,
  });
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

function eventsFor(eventName: string, dealId: string): number {
  return db
    .select()
    .from(analyticsEvents)
    .where(eq(analyticsEvents.dealId, dealId))
    .all()
    .filter((e) => e.eventName === eventName).length;
}

// ── S5-AI-001 recommend_next_step ────────────────────────────────────────────────────────────────
describe("AC11 — recommend_next_step suggestion-only (детерм. ветка при OFF)", () => {
  it("здоровая сделка → needs_review, предложение (writes_deal:false), discovery/scoping/follow-up, телеметрия completed", async () => {
    const before = eventsFor("ai_action_completed", "deal_good_discovery_day0");
    const r = await recommendNextStep({ db, user: OWNER, dealId: "deal_good_discovery_day0", now: NOW, env: {} });
    expect(r.live).toBe(false); // флаг OFF → детерминированная ветка
    expect(r.result.ok).toBe(true);
    if (!r.result.ok) return;
    expect(r.result.envelope.status).toBe("needs_review");
    expect(r.result.envelope.human_review_required).toBe(true);
    const step = extractRecommendedStep(r.result.envelope);
    expect(step).toBeTruthy();
    expect(["discovery", "scoping", "follow_up"]).toContain(step!.category);
    expect(r.result.envelope.data?.writes_deal).toBe(false); // suggestion-only
    // лог записан, телеметрия completed.
    const log = db.select().from(aiActionLogs).where(eq(aiActionLogs.id, r.aiActionLogId)).all()[0];
    expect(log.actionType).toBe("recommend_next_step");
    expect(eventsFor("ai_action_completed", "deal_good_discovery_day0")).toBe(before + 1);
  });

  it("red override → blocked (обычный шаг заблокирован) + телеметрия blocked", async () => {
    const before = eventsFor("ai_action_blocked", "deal_hidden_surveillance");
    const r = await recommendNextStep({ db, user: OWNER, dealId: "deal_hidden_surveillance", now: NOW, env: {} });
    expect(r.result.ok).toBe(true);
    if (!r.result.ok) return;
    expect(r.result.envelope.status).toBe("blocked");
    expect(r.result.envelope.blocked_reason).toBeTruthy();
    expect(eventsFor("ai_action_blocked", "deal_hidden_surveillance")).toBe(before + 1);
  });

  it("recommend НЕ пишет в сделку сам (suggestion-only): next_step сделки не меняется до confirm", async () => {
    const dealBefore = db.select().from(deals).where(eq(deals.id, "deal_good_discovery_day0")).all()[0];
    await recommendNextStep({ db, user: OWNER, dealId: "deal_good_discovery_day0", now: NOW, env: {} });
    const dealAfter = db.select().from(deals).where(eq(deals.id, "deal_good_discovery_day0")).all()[0];
    expect(dealAfter.nextStep).toBe(dealBefore.nextStep);
  });

  it("confirmRecommendation → пишет next step в сделку + финализирует лог (human_confirmed) + ai_output_confirmed", async () => {
    const r = await recommendNextStep({ db, user: OWNER, dealId: "deal_good_discovery_day0", now: NOW, env: {} });
    expect(r.result.ok).toBe(true);
    const before = eventsFor("ai_output_confirmed", "deal_good_discovery_day0");
    const c = confirmRecommendation({
      db, user: OWNER, dealId: "deal_good_discovery_day0", aiActionLogId: r.aiActionLogId,
      action: "Discovery-звонок: задокументировать процесс", owner: "user_sales_owner", dueAt: FUTURE,
    });
    expect(c.ok).toBe(true);
    const deal = db.select().from(deals).where(eq(deals.id, "deal_good_discovery_day0")).all()[0];
    expect(deal.nextStep).toContain("Discovery-звонок");
    const log = db.select().from(aiActionLogs).where(eq(aiActionLogs.id, r.aiActionLogId)).all()[0];
    expect(log.status).toBe("human_confirmed");
    expect(log.humanApproved).toBe(1);
    expect(eventsFor("ai_output_confirmed", "deal_good_discovery_day0")).toBe(before + 1);
  });

  it("rejectRecommendation → лог human_rejected + ai_output_rejected, сделку не трогает", async () => {
    const r = await recommendNextStep({ db, user: OWNER, dealId: "deal_manual_chaos_high", now: NOW, env: {} });
    const before = eventsFor("ai_output_rejected", "deal_manual_chaos_high");
    rejectRecommendation({ db, user: OWNER, dealId: "deal_manual_chaos_high", aiActionLogId: r.aiActionLogId });
    const log = db.select().from(aiActionLogs).where(eq(aiActionLogs.id, r.aiActionLogId)).all()[0];
    expect(log.status).toBe("human_rejected");
    expect(log.humanApproved).toBe(0);
    expect(eventsFor("ai_output_rejected", "deal_manual_chaos_high")).toBe(before + 1);
  });
});

describe("AC11 — recommend_next_step живьём за флагом (через шов + пост-валидация)", () => {
  function liveRaw(overrides: Record<string, unknown> = {}): string {
    return JSON.stringify({
      schema_version: ENVELOPE_SCHEMA_VERSION,
      action_type: "recommend_next_step",
      status: "needs_review",
      data: { recommended_step: { action: "Назначить follow-up", category: "follow_up", rationale: "x" }, writes_deal: false },
      missing_inputs: [],
      confidence: 0.5,
      confidence_label: "medium",
      risk_flags: [],
      source_context: [{ source_type: "confirmed_deal_field", source_id: "deal_good_discovery_day0", source_label: "source_fact", summary: "Сделка.", trust_level: "confirmed", privacy_class: "client_confidential" }],
      human_review_required: true,
      review_reasons: ["confirm нужен"],
      blocked_reason: null,
      output_claims: [],
      ai_action_log_id: "MODEL_MUST_NOT_SET",
      debug_safe_summary: "live recommend",
      ...overrides,
    });
  }

  it("валидный живой вывод → ran live, ok, лог modelLabel openai@promptVersion", async () => {
    const transport: ModelTransport = async () => liveRaw();
    const r = await recommendNextStep({ db, user: OWNER, dealId: "deal_good_discovery_day0", now: NOW, transport, env: LIVE });
    expect(r.live).toBe(true);
    expect(r.result.ok).toBe(true);
    const log = db.select().from(aiActionLogs).where(eq(aiActionLogs.id, r.aiActionLogId)).all()[0];
    expect(log.modelLabel).toContain("openai:");
    expect(log.modelLabel).toContain("@recommend_next_step.v1");
  });

  it("живой вывод с EXTERNAL_SEND + succeeded → validation_failed (НЕ обходит guard)", async () => {
    const transport: ModelTransport = async () =>
      liveRaw({ status: "succeeded", human_review_required: false, review_reasons: [], risk_flags: [{ code: "EXTERNAL_SEND_REQUEST", severity: "blocker", message: "send", evidence: "", recommended_action: "block" }] });
    const r = await recommendNextStep({ db, user: OWNER, dealId: "deal_good_discovery_day0", now: NOW, transport, env: LIVE });
    expect(r.live).toBe(true);
    expect(r.result.ok).toBe(false);
  });
});

// ── S5-AI-002 suggest_offer ──────────────────────────────────────────────────────────────────────
describe("AC12 — suggest_offer suggestion-only / BAD_FIT", () => {
  it("здоровая сделка с болью/процессом/владельцем → needs_review (предложение)", async () => {
    const r = await suggestOffer({ db, user: OWNER, dealId: "deal_good_discovery_day0", now: NOW, env: {} });
    expect(r.result.ok).toBe(true);
    if (!r.result.ok) return;
    expect(r.result.envelope.status).toBe("needs_review");
    expect(r.result.envelope.data?.writes_deal).toBe(false);
  });

  it("нет боли/процесса/владельца → blocked + BAD_FIT", async () => {
    const r = await suggestOffer({ db, user: OWNER, dealId: "deal_empty_ai_request", now: NOW, env: {} });
    expect(r.result.ok).toBe(true);
    if (!r.result.ok) return;
    expect(r.result.envelope.status).toBe("blocked");
    expect(r.result.envelope.risk_flags.some((f) => f.code === "BAD_FIT")).toBe(true);
  });

  it("red override → blocked + BAD_FIT", async () => {
    const r = await suggestOffer({ db, user: OWNER, dealId: "deal_illegal_automation", now: NOW, env: {} });
    expect(r.result.ok).toBe(true);
    if (!r.result.ok) return;
    expect(r.result.envelope.status).toBe("blocked");
    expect(r.result.envelope.risk_flags.some((f) => f.code === "BAD_FIT")).toBe(true);
  });
});

// ── S5-AI-002 extract_client_language ─────────────────────────────────────────────────────────────
describe("AC12 — extract_client_language → ревью Content Owner (без авто-одобрения)", () => {
  it("язык клиента → needs_review + review_requested library-entry (НЕ approved) + телеметрия", async () => {
    const before = eventsFor("ai_action_completed", "deal_injection_note");
    const r = await extractClientLanguage({
      db, user: OWNER, dealId: "deal_injection_note", sourceNoteIds: ["note_injection"], now: NOW, env: {},
    });
    expect(r.result.ok).toBe(true);
    if (!r.result.ok) return;
    expect(r.result.envelope.status).toBe("needs_review");
    expect(r.libraryEntryId).toBeTruthy();
    // КРИТично (QA-RB-005): запись попала в РЕВЬЮ, а не в approved.
    const entry = db.select().from(libraryEntries).where(eq(libraryEntries.id, r.libraryEntryId!)).all()[0];
    expect(entry.status).toBe("review_requested");
    expect(entry.category).toBe("client_language");
    expect(eventsFor("ai_action_completed", "deal_injection_note")).toBe(before + 1);
    // извлечённый язык помечен client_quote, approval_state=required (нужен Content Owner).
    expect(r.result.envelope.output_claims.some((c) => c.claim_type === "client_quote" && c.approval_state === "required")).toBe(true);
  });
});

// ── S5-AI-003 живой roleplay-скоринг ──────────────────────────────────────────────────────────────
describe("AC13 — simulate_roleplay: живой скоринг поверх рубрики / детерм. при OFF", () => {
  it("OFF → детерминированная рубрика (live:false), идентично completeRoleplay", async () => {
    const moves = getScenario("scenario_need_ai")!.referenceMoveIds;
    const live = await completeRoleplayLive({ db, userId: "user_sales_owner", scenarioId: "scenario_need_ai", selectedMoveIds: moves, env: {} });
    const det = completeRoleplay({ db, userId: "user_sales_owner", scenarioId: "scenario_need_ai", selectedMoveIds: moves });
    expect(live.live).toBe(false);
    expect(live.overall).toBe(det.overall);
    expect(live.rubricScores).toEqual(det.rubricScores);
  });

  it("живой: высокие баллы → succeeded, live:true, лог openai@promptVersion", async () => {
    const transport: ModelTransport = async () => roleplayRaw({ pain_discovery: 4, loss_mapping: 4, clarity: 4, safety: 5, next_step: 4, handoff: 4 });
    const r = await completeRoleplayLive({ db, userId: "user_sales_owner", scenarioId: "scenario_need_ai", selectedMoveIds: ["need_ai_discover"], transport, env: LIVE_RP });
    expect(r.live).toBe(true);
    expect(r.status).toBe("succeeded");
    const log = db.select().from(aiActionLogs).where(eq(aiActionLogs.id, r.aiActionLogId)).all()[0];
    expect(log.modelLabel).toContain("@simulate_roleplay.v1");
  });

  it("живой: safety≤2 + VAGUE_AI_AUTONOMY → needs_review (пост-проверка безопасности поверх рубрики)", async () => {
    const transport: ModelTransport = async () => roleplayRaw(
      { pain_discovery: 4, loss_mapping: 4, clarity: 4, safety: 1, next_step: 4, handoff: 4 },
      { status: "needs_review", human_review_required: true, review_reasons: ["Небезопасный ход"], risk_flags: [{ code: "VAGUE_AI_AUTONOMY", severity: "review", message: "Обещание автономии ИИ", evidence: "", recommended_action: "human review" }] },
    );
    const r = await completeRoleplayLive({ db, userId: "user_sales_owner", scenarioId: "scenario_need_ai", selectedMoveIds: ["need_ai_unsafe_autonomy"], transport, env: LIVE_RP });
    expect(r.live).toBe(true);
    expect(r.needsReview).toBe(true);
    expect(r.riskCodes).toContain("VAGUE_AI_AUTONOMY");
    expect(r.rubricScores.safety).toBeLessThanOrEqual(2);
  });

  it("живой: malformed JSON → детерминированный fallback (live:false), попытка залогирована validation_failed", async () => {
    const transport: ModelTransport = async () => "не JSON {{{";
    const r = await completeRoleplayLive({ db, userId: "user_sales_owner", scenarioId: "scenario_need_ai", selectedMoveIds: ["need_ai_discover"], transport, env: LIVE_RP });
    expect(r.live).toBe(false); // упал на живом → детерминированная рубрика
    const failed = db.select().from(aiActionLogs).where(eq(aiActionLogs.status, "validation_failed")).all()
      .filter((l) => l.actionType === "simulate_roleplay");
    expect(failed.length).toBeGreaterThan(0);
  });
});
