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
import type { Db } from "../db/client";
import { getScenario, type RoleplayScenarioDef } from "./roleplay-content";
import { scoreRoleplay, type RoleplayScore } from "./roleplay-scorer";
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

/** Завершить ролевую: скоринг → конверт → AIActionLog → SimulationResult → снимок готовности. */
export function completeRoleplay(input: CompleteRoleplayInput): CompleteRoleplayResult {
  const { db, userId, scenarioId } = input;
  const scenario = getScenario(scenarioId);
  if (!scenario) throw new Error("scenario_not_found");

  const score = scoreRoleplay(scenario, input.selectedMoveIds);
  const aiActionLogId = randomUUID();
  const envelope = buildEnvelope(scenario, score, aiActionLogId);

  // 1. redacted AIActionLog (envelope-конверт, без сырья) — id заранее, чтобы совпал с конвертом.
  logAIAction(db, {
    id: aiActionLogId,
    result: { ok: true, envelope },
    actionType: "simulate_roleplay",
    userId,
    entityType: "roleplay_scenario",
    entityId: scenario.id,
    modelLabel: "deterministic-rubric-v1",
  });

  // 2. SimulationResult (после завершения сессии, §8.7). feedbackSummary редактируется хелпером.
  const simId = randomUUID();
  commitWrite(db, {
    validate: () => score,
    mutate: (tx) => {
      tx.insert(simulationResults)
        .values({
          id: simId,
          userId,
          scenarioId: scenario.id,
          aiActionLogId,
          status: "completed",
          scorePainDiscovery: score.rubricScores.pain_discovery,
          scoreLossMapping: score.rubricScores.loss_mapping,
          scoreClarity: score.rubricScores.clarity,
          scoreSafety: score.rubricScores.safety,
          scoreNextStep: score.rubricScores.next_step,
          scoreHandoff: score.rubricScores.handoff,
          overallScore: score.overall,
          feedbackSummary: score.feedback.join(" "),
          missedOpportunitiesJson: JSON.stringify(score.missedOpportunities),
        })
        .run();
    },
    audit: {
      actorUserId: userId,
      action: "training.roleplay.complete",
      entityType: "simulation_result",
      entityId: simId,
      newValueSummary: `${scenario.scenarioKey}: overall ${score.overall}/5${score.unsafe ? " (unsafe)" : ""}`,
    },
    analytics: {
      eventName: "roleplay_completed",
      userId,
      entityType: "simulation_result",
      entityId: simId,
      payload: { scenario: scenario.scenarioKey, overall: score.overall, needs_review: score.needsReview },
    },
  });

  // 3. Снимок готовности (история, S4-TRN-003) — рубрика 1–5 → шкала 0–100.
  recordReadinessSnapshot(db, {
    userId,
    components: {
      pain_discovery: toReadinessScale(score.rubricScores.pain_discovery),
      loss_mapping: toReadinessScale(score.rubricScores.loss_mapping),
      clarity: toReadinessScale(score.rubricScores.clarity),
      safety: toReadinessScale(score.rubricScores.safety),
      next_step: toReadinessScale(score.rubricScores.next_step),
      handoff: toReadinessScale(score.rubricScores.handoff),
    },
    basis: `roleplay:${scenario.scenarioKey}`,
    now: input.now,
  });

  return {
    simulationResultId: simId,
    aiActionLogId,
    status: score.needsReview ? "needs_review" : "succeeded",
    overall: score.overall,
    rubricScores: score.rubricScores,
    needsReview: score.needsReview,
    riskCodes: score.riskFlags.map((f) => f.code),
    missedOpportunities: score.missedOpportunities,
  };
}

/** Найти завершённую попытку по сценарию (для проверки модуля roleplay). */
export function getCompletedSimulation(
  db: Db,
  simulationResultId: string,
): typeof simulationResults.$inferSelect | undefined {
  return db.select().from(simulationResults).where(eq(simulationResults.id, simulationResultId)).all()[0];
}
