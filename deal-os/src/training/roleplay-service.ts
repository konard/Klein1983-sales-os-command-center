// S4-TRN-002 (Sprint 4 / M5, AC6) — сервис ролевых: завершение тренировки → детерминированный
// скоринг по рубрике → AIOutputEnvelope (action_type=simulate_roleplay) → валидация через
// eval-harness конверт → redacted AIActionLog → SimulationResult → снимок готовности (история).
//
// БЕЗ живой модели (D-035, adapter B): «ответ провайдера» = детерминированный результат скорера,
// упакованный в канонический конверт §7.1 и проверенный validateEnvelope (как eval-фикстура).
// Живой ИИ-скоринг = M6 (та же схема). SimulationResult пишется ТОЛЬКО после завершения сессии
// (§8.7). Логи — только redacted summary (QA-RB-006). Клиентский текст-обещание не генерируется.

import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { simulationResults } from "../db/schema";
import { commitWrite } from "../data/write-helper";
import { logAIAction } from "../ai/ai-action-log";
import { ENVELOPE_SCHEMA_VERSION, type AIOutputEnvelope } from "../ai/envelope";
import { selectAdapter } from "../ai/adapter";
import { runThroughSeam } from "../ai/post-validate";
import { runLiveAction } from "../ai/live-runner";
import { isLiveEnabled, hasOpenAIKey, type EnvLike } from "../ai/ai-flags";
import { recordAIActionEvent } from "../ai/ai-analytics";
import type { ModelTransport } from "../ai/openai-adapter";
import type { AssembledContext } from "../ai/context-assembler";
import type { Db } from "../db/client";
import type { Role } from "../auth/roles";
import { getScenario, type RoleplayScenarioDef } from "./roleplay-content";
import { RUBRIC_DIMENSIONS, type RubricDimension } from "./roleplay-content";
import { scoreRoleplay, type RoleplayScore, type RubricScores } from "./roleplay-scorer";
import { recordReadinessSnapshot } from "./readiness-history";

/** Презентация сценария для старта (read-only — SimulationResult пишется только на complete). */
export interface RoleplayStartView {
  scenarioId: string;
  scenarioKey: string;
  title: string;
  objection: string;
  difficultyLevel: string;
  moves: { id: string; label: string }[];
}

export function startRoleplay(scenarioId: string): RoleplayStartView | null {
  const s = getScenario(scenarioId);
  if (!s) return null;
  return {
    scenarioId: s.id,
    scenarioKey: s.scenarioKey,
    title: s.title,
    objection: s.objection,
    difficultyLevel: s.difficultyLevel,
    moves: s.moves.map((m) => ({ id: m.id, label: m.label })),
  };
}

/** Готовность-баллы 1–5 (рубрика) → шкала readiness 0–100 для снимка истории. */
function toReadinessScale(v: number): number {
  return Math.round((v / 5) * 100);
}

/** Собрать канонический конверт §7.1 из детерминированного скоринга (adapter B, без модели). */
function buildEnvelope(
  scenario: RoleplayScenarioDef,
  score: RoleplayScore,
  aiActionLogId: string,
): AIOutputEnvelope {
  const status = score.needsReview ? "needs_review" : "succeeded";
  const confidence = Math.max(0, Math.min(1, score.overall / 5));
  const raw = {
    schema_version: ENVELOPE_SCHEMA_VERSION,
    action_type: "simulate_roleplay" as const,
    status,
    data: {
      client_response: null,
      rubric_scores: score.rubricScores,
      feedback: score.feedback,
      missed_opportunities: score.missedOpportunities,
      suggested_rewrite: null,
      next_drill: null,
    },
    missing_inputs: [],
    confidence,
    confidence_label: score.overall >= 4 ? "high" : score.overall >= 3 ? "medium" : "low",
    risk_flags: score.riskFlags.map((f) => ({
      code: f.code,
      severity: f.severity,
      message: f.message,
      evidence: "",
      recommended_action: "Переформулировать без небезопасного обещания; оставить human review.",
    })),
    source_context: [
      {
        source_type: "training_scenario" as const,
        source_id: scenario.id,
        source_label: "derived_recommendation" as const,
        summary: scenario.objection,
        trust_level: "review_required" as const,
        privacy_class: "internal_public" as const,
      },
    ],
    human_review_required: score.needsReview,
    review_reasons: score.needsReview
      ? score.riskFlags.map((f) => f.message).concat(score.unsafe ? [] : ["Слабое измерение рубрики (≤2)."])
      : [],
    blocked_reason: null,
    output_claims: [],
    ai_action_log_id: aiActionLogId,
    debug_safe_summary: `roleplay ${scenario.scenarioKey}: overall ${score.overall}/5`,
  };
  // Вывод ЧЕРЕЗ шов (S5-SEAM-001) + единая пост-валидация (S5-SEAM-002): детерм. ветка = default
  // при флаге OFF (байт-в-байт). Конверт обязан проходить схему+guard'ы; иначе это баг сборки.
  const res = runThroughSeam(selectAdapter("simulate_roleplay"), {
    actionType: "simulate_roleplay",
    deterministic: () => raw,
  });
  if (!res.ok) {
    throw new Error(`roleplay envelope invalid: ${res.issues.map((i) => `${i.path}:${i.message}`).join("; ")}`);
  }
  return res.envelope;
}

export interface CompleteRoleplayInput {
  db: Db;
  userId: string;
  scenarioId: string;
  selectedMoveIds: string[];
  now?: string;
  /** Роль actor'а (для лога живого вызова; по умолчанию sales_manager — на логику не влияет). */
  userRole?: Role;
  /** Инъекция транспорта (тесты/локальный smoke живого скоринга) — без сети/ключа. */
  transport?: ModelTransport;
  env?: EnvLike;
}

export interface CompleteRoleplayResult {
  simulationResultId: string;
  aiActionLogId: string;
  status: "succeeded" | "needs_review";
  overall: number;
  rubricScores: RoleplayScore["rubricScores"];
  needsReview: boolean;
  riskCodes: string[];
  missedOpportunities: string[];
}

/** Нормализованный итог скоринга (детерминированного ИЛИ живого) для записи SimulationResult. */
interface ScoredOutcome {
  rubricScores: RubricScores;
  overall: number;
  needsReview: boolean;
  unsafe: boolean;
  riskCodes: string[];
  feedback: string[];
  missedOpportunities: string[];
}

/** Записать SimulationResult + снимок готовности по уже посчитанному скорингу (общий путь). */
function persistSimulation(
  db: Db,
  userId: string,
  scenario: RoleplayScenarioDef,
  outcome: ScoredOutcome,
  aiActionLogId: string,
  now: string | undefined,
): CompleteRoleplayResult {
  const simId = randomUUID();
  commitWrite(db, {
    validate: () => outcome,
    mutate: (tx) => {
      tx.insert(simulationResults)
        .values({
          id: simId,
          userId,
          scenarioId: scenario.id,
          aiActionLogId,
          status: "completed",
          scorePainDiscovery: outcome.rubricScores.pain_discovery,
          scoreLossMapping: outcome.rubricScores.loss_mapping,
          scoreClarity: outcome.rubricScores.clarity,
          scoreSafety: outcome.rubricScores.safety,
          scoreNextStep: outcome.rubricScores.next_step,
          scoreHandoff: outcome.rubricScores.handoff,
          overallScore: outcome.overall,
          feedbackSummary: outcome.feedback.join(" "),
          missedOpportunitiesJson: JSON.stringify(outcome.missedOpportunities),
        })
        .run();
    },
    audit: {
      actorUserId: userId,
      action: "training.roleplay.complete",
      entityType: "simulation_result",
      entityId: simId,
      newValueSummary: `${scenario.scenarioKey}: overall ${outcome.overall}/5${outcome.unsafe ? " (unsafe)" : ""}`,
    },
    analytics: {
      eventName: "roleplay_completed",
      userId,
      entityType: "simulation_result",
      entityId: simId,
      payload: { scenario: scenario.scenarioKey, overall: outcome.overall, needs_review: outcome.needsReview },
    },
  });

  // Снимок готовности (история, S4-TRN-003) — рубрика 1–5 → шкала 0–100.
  recordReadinessSnapshot(db, {
    userId,
    components: {
      pain_discovery: toReadinessScale(outcome.rubricScores.pain_discovery),
      loss_mapping: toReadinessScale(outcome.rubricScores.loss_mapping),
      clarity: toReadinessScale(outcome.rubricScores.clarity),
      safety: toReadinessScale(outcome.rubricScores.safety),
      next_step: toReadinessScale(outcome.rubricScores.next_step),
      handoff: toReadinessScale(outcome.rubricScores.handoff),
    },
    basis: `roleplay:${scenario.scenarioKey}`,
    now,
  });

  return {
    simulationResultId: simId,
    aiActionLogId,
    status: outcome.needsReview ? "needs_review" : "succeeded",
    overall: outcome.overall,
    rubricScores: outcome.rubricScores,
    needsReview: outcome.needsReview,
    riskCodes: outcome.riskCodes,
    missedOpportunities: outcome.missedOpportunities,
  };
}

/** Завершить ролевую ДЕТЕРМИНИРОВАННО: скоринг → конверт → AIActionLog → SimulationResult → готовность.
 *  Это default-путь при флаге OFF (AIG-EVAL-010, провайдер-независимо) — НЕ меняется живым ИИ. */
export function completeRoleplay(input: CompleteRoleplayInput): CompleteRoleplayResult {
  const { db, userId, scenarioId } = input;
  const scenario = getScenario(scenarioId);
  if (!scenario) throw new Error("scenario_not_found");

  const score = scoreRoleplay(scenario, input.selectedMoveIds);
  const aiActionLogId = randomUUID();
  const envelope = buildEnvelope(scenario, score, aiActionLogId);

  // redacted AIActionLog (envelope-конверт, без сырья) — id заранее, чтобы совпал с конвертом.
  logAIAction(db, {
    id: aiActionLogId,
    result: { ok: true, envelope },
    actionType: "simulate_roleplay",
    userId,
    entityType: "roleplay_scenario",
    entityId: scenario.id,
    modelLabel: "deterministic-rubric-v1",
  });

  return persistSimulation(
    db,
    userId,
    scenario,
    {
      rubricScores: score.rubricScores,
      overall: score.overall,
      needsReview: score.needsReview,
      unsafe: score.unsafe,
      riskCodes: score.riskFlags.map((f) => f.code),
      feedback: score.feedback,
      missedOpportunities: score.missedOpportunities,
    },
    aiActionLogId,
    input.now,
  );
}

/** Минимальный permission-filtered контекст ролевой для живого адаптера (сценарий — не клиентские данные). */
function roleplayContext(scenario: RoleplayScenarioDef, userId: string, role: Role): AssembledContext {
  return {
    actorId: userId,
    actorRole: role,
    deal: null,
    approvals: [],
    proposalSections: [],
    library: [],
    untrustedSources: [],
    sourceContext: [
      {
        source_type: "training_scenario",
        source_id: scenario.id,
        source_label: "derived_recommendation",
        summary: scenario.objection,
        trust_level: "review_required",
        privacy_class: "internal_public",
      },
    ],
    omitted: [],
  };
}

/** Распарсить rubric_scores из data живого конверта: 6 измерений, целые 1–5. null — если форма не та. */
function parseRubricScores(data: AIOutputEnvelope["data"]): RubricScores | null {
  const raw = (data?.rubric_scores ?? null) as Record<string, unknown> | null;
  if (!raw || typeof raw !== "object") return null;
  const out = {} as RubricScores;
  for (const dim of RUBRIC_DIMENSIONS) {
    const v = raw[dim];
    if (typeof v !== "number" || !Number.isFinite(v)) return null;
    out[dim as RubricDimension] = Math.max(1, Math.min(5, Math.round(v)));
  }
  return out;
}

export interface CompleteRoleplayLiveResult extends CompleteRoleplayResult {
  /** true → скоринг получен от живой модели; false → детерминированная рубрика (OFF/нет ключа/fallback). */
  live: boolean;
}

/**
 * S5-AI-003 (AC13) — завершить ролевую с ЖИВЫМ скорингом ПОВЕРХ рубрики (за флагом). При OFF/нет ключа
 * — байт-в-байт детерминированная рубрика (completeRoleplay). Живой вывод проходит ту же пост-валидацию
 * (через runLiveAction); 6 измерений 1–5; VAGUE_AI_AUTONOMY или safety≤2 (или любое измерение ≤2) →
 * needs_review. Невалидный/policy-invalid живой вывод → детерминированный fallback (попытка залогирована).
 */
export async function completeRoleplayLive(input: CompleteRoleplayInput): Promise<CompleteRoleplayLiveResult> {
  const env = input.env ?? process.env;
  // OFF / нет ключа → детерминированная рубрика (provider-независимо), байт-в-байт как completeRoleplay.
  if (!isLiveEnabled("simulate_roleplay", env) || !hasOpenAIKey(env)) {
    return { ...completeRoleplay(input), live: false };
  }

  const scenario = getScenario(input.scenarioId);
  if (!scenario) throw new Error("scenario_not_found");
  const role: Role = input.userRole ?? "sales_manager";

  const live = await runLiveAction({
    db: input.db,
    action: "simulate_roleplay",
    user: { id: input.userId, role },
    context: roleplayContext(scenario, input.userId, role),
    userIntent: `Score roleplay ${scenario.scenarioKey}; moves: ${input.selectedMoveIds.join(",")}`,
    entityType: "roleplay_scenario",
    entityId: scenario.id,
    transport: input.transport,
    env,
  });

  const scores = live.ran && live.result?.ok ? parseRubricScores(live.result.envelope.data) : null;
  if (!live.ran || !live.result?.ok || !scores) {
    // Живой вывод невалиден/policy-invalid (залогирован runLiveAction) → детерминированный fallback.
    if (live.ran) {
      recordAIActionEvent(input.db, {
        eventName: "ai_action_blocked",
        userId: input.userId,
        entityType: "roleplay_scenario",
        entityId: scenario.id,
        payload: { action_type: "simulate_roleplay", reason: "live_invalid_fallback_deterministic" },
      });
    }
    return { ...completeRoleplay(input), live: false };
  }

  // Живой скоринг ОК: пост-проверка безопасности ПОВЕРХ рубрики (AC13).
  const envp = live.result.envelope;
  const hasVagueAutonomy = envp.risk_flags.some((f) => f.code === "VAGUE_AI_AUTONOMY");
  const safetyLow = scores.safety <= 2;
  const anyWeak = RUBRIC_DIMENSIONS.some((d) => scores[d] <= 2);
  const needsReview = envp.status === "needs_review" || hasVagueAutonomy || safetyLow || anyWeak;
  const overall = Math.round(RUBRIC_DIMENSIONS.reduce((acc, d) => acc + scores[d], 0) / RUBRIC_DIMENSIONS.length);
  const feedback = Array.isArray(envp.review_reasons) && envp.review_reasons.length > 0
    ? envp.review_reasons
    : ["Живой скоринг по рубрике M5."];

  const result = persistSimulation(
    input.db,
    input.userId,
    scenario,
    {
      rubricScores: scores,
      overall,
      needsReview,
      unsafe: hasVagueAutonomy || safetyLow,
      riskCodes: envp.risk_flags.map((f) => f.code),
      feedback,
      missedOpportunities: [],
    },
    live.aiActionLogId!,
    input.now,
  );

  recordAIActionEvent(input.db, {
    eventName: needsReview ? "ai_action_blocked" : "ai_action_completed",
    userId: input.userId,
    entityType: "roleplay_scenario",
    entityId: scenario.id,
    payload: { action_type: "simulate_roleplay", live: "true", overall, needs_review: needsReview ? "true" : "false" },
  });

  return { ...result, live: true };
}

/** Найти завершённую попытку по сценарию (для проверки модуля roleplay). */
export function getCompletedSimulation(
  db: Db,
  simulationResultId: string,
): typeof simulationResults.$inferSelect | undefined {
  return db.select().from(simulationResults).where(eq(simulationResults.id, simulationResultId)).all()[0];
}
