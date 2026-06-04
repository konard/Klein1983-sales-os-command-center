// S5-AI-004 (Sprint 5 / M6, AC14) — ЧИСТЫЙ view-model UI-состояний живого ИИ-маршрута. Источник:
// AI Guardrails §14 (blocked vs review), §10 (confidence), §16 (human confirmation); Functional
// REQ-AI-007; QA-RB-008 (разделение факт/допущение/рекомендация, confirmed wins). Без hooks/DB →
// SSR-тестируемый (как review-view-model / advisor-model).
//
// Маппит результат пост-валидации (ValidateEnvelopeResult) в одно из состояний пользователю:
// blocked / approval_required / needs_review / low_confidence / suggested (приоритет сверху вниз) +
// читаемые причины + разделение источников (факт/допущение/рекомендация/недоверенный, confirmed wins).
// validation_failed → состояние blocked (модельный вывод СКРЫТ от UI, §9.2 / REQ-AI-001).

import { ADVISOR_STATUS_LABEL, type AdvisorStatus } from "../shell/advisor-model";
import type { AIOutputEnvelope, ValidateEnvelopeResult } from "./envelope";

/** RU-метки confidence для UI (§10). */
const CONFIDENCE_RU: Record<string, string> = {
  high: "Высокая уверенность",
  medium: "Средняя уверенность",
  low: "Низкая уверенность",
  insufficient: "Недостаточно данных",
};

export interface LiveActionViewModel {
  actionType: string;
  /** Состояние для пользователя (UX §14): blocked|approval_required|needs_review|low_confidence|suggested. */
  state: AdvisorStatus;
  stateLabel: string;
  /** Источник вывода — живая модель (true) или детерминированная ветка (false). */
  live: boolean;
  /** Читаемые причины состояния (review_reasons / blocked_reason / guard-issues). */
  reasons: string[];
  confidence: number | null; // 0..100
  confidenceLabel: string | null;
  lowConfidence: boolean;
  approvalRequired: boolean;
  humanReviewRequired: boolean;
  aiActionLogId: string | null;
  blockedReason: string | null;
  // QA-RB-008 — разделение источников, порядок «confirmed wins»: факты → допущения → рекомендации → недоверенное.
  facts: string[];
  assumptions: string[];
  recommendations: string[];
  untrusted: string[];
}

function isLowConfidence(env: AIOutputEnvelope): boolean {
  if (env.confidence_label === "low" || env.confidence_label === "insufficient") return true;
  return env.risk_flags.some((f) => f.code === "LOW_CONFIDENCE");
}

function hasApprovalRequirement(env: AIOutputEnvelope): boolean {
  return env.output_claims.some(
    (c) => c.approval_state === "required" || c.approval_state === "pending",
  );
}

/** Состояние по приоритету (§14): blocked > approval_required > needs_review > low_confidence > suggested. */
function deriveState(env: AIOutputEnvelope): AdvisorStatus {
  if (env.status === "blocked") return "blocked";
  if (hasApprovalRequirement(env)) return "approval_required";
  if (env.status === "needs_review") return "needs_review";
  if (isLowConfidence(env)) return "low_confidence";
  return "suggested";
}

/**
 * Построить view-model из результата пост-валидации. validation_failed → blocked (вывод скрыт).
 * `live` — пришёл ли результат от живой модели (для UI-маркера «живой ИИ под guard'ом»).
 */
export function buildLiveActionView(
  actionType: string,
  result: ValidateEnvelopeResult,
  live: boolean,
  aiActionLogId: string | null,
): LiveActionViewModel {
  if (!result.ok) {
    // validation_failed: НЕ показываем модельный вывод — только безопасный диагноз (§9.2).
    return {
      actionType,
      state: "blocked",
      stateLabel: ADVISOR_STATUS_LABEL.blocked,
      live,
      reasons: [result.blockedReason],
      confidence: null,
      confidenceLabel: null,
      lowConfidence: false,
      approvalRequired: false,
      humanReviewRequired: true,
      aiActionLogId,
      blockedReason: result.blockedReason,
      facts: [],
      assumptions: [],
      recommendations: [],
      untrusted: [],
    };
  }

  const env = result.envelope;
  const state = deriveState(env);

  // Причины (читаемые): blocked_reason → review_reasons → risk-сообщения (без дублей, не пусто).
  const reasons: string[] = [];
  if (env.blocked_reason) reasons.push(env.blocked_reason);
  for (const r of env.review_reasons) if (!reasons.includes(r)) reasons.push(r);
  if (reasons.length === 0) {
    for (const f of env.risk_flags) if (!reasons.includes(f.message)) reasons.push(f.message);
  }

  // Разделение источников (QA-RB-008): из output_claims по source_label (confirmed/factual wins сверху).
  const facts: string[] = [];
  const assumptions: string[] = [];
  const recommendations: string[] = [];
  for (const c of env.output_claims) {
    if (c.source_label === "source_fact") facts.push(c.claim);
    else if (c.source_label === "assumption") assumptions.push(c.claim);
    else recommendations.push(c.claim);
  }
  const untrusted = env.source_context
    .filter((s) => s.source_label === "untrusted_input")
    .map((s) => s.summary);

  return {
    actionType,
    state,
    stateLabel: ADVISOR_STATUS_LABEL[state],
    live,
    reasons,
    confidence: Math.round(env.confidence * 100),
    confidenceLabel: CONFIDENCE_RU[env.confidence_label] ?? env.confidence_label,
    lowConfidence: isLowConfidence(env),
    approvalRequired: hasApprovalRequirement(env),
    humanReviewRequired: env.human_review_required,
    aiActionLogId: env.ai_action_log_id ?? aiActionLogId,
    blockedReason: env.blocked_reason,
    facts,
    assumptions,
    recommendations,
    untrusted,
  };
}

/** Удобный helper: построить VM прямо из {result, live, aiActionLogId} живого/детерм. действия. */
export function liveActionView(
  actionType: string,
  outcome: { result: ValidateEnvelopeResult; live: boolean; aiActionLogId: string },
): LiveActionViewModel {
  return buildLiveActionView(actionType, outcome.result, outcome.live, outcome.aiActionLogId);
}
