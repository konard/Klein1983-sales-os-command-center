// S5-AI-001 (Sprint 5 / M6, AC11) — recommend_next_step: «первый безопасный шаг». Источник:
// Functional REQ-TC-006 / REQ-AI-009, AI Guardrails §8 (action contract), §11 (missing input),
// §14 (blocked vs review), §16 (human confirmation); state-strip нарратив REQ-GLOB-002.
//
// КОНТРАКТ (AC11, non-waivable suggestion-only):
//  - SUGGESTION-ONLY: действие НИКОГДА не пишет в сделку само; только конверт + лог + телеметрия.
//    Запись next step в сделку — ТОЛЬКО через confirmRecommendation (человеческое подтверждение).
//  - предпочтение discovery / scoping / follow-up над обещаниями внедрения (никаких сроков/цен);
//  - red override (риск red / эскалация / red-override снимок) → status blocked (обычный шаг заблокирован);
//  - живьём за флагом (через шов Ф3), детерминированная ветка при OFF (одинаковая пост-валидация).
//
// ПЕРЕИСПОЛЬЗУЕТ (не переписывает): assembleContext (permission-filtered), runLiveOrDeterministicAsync
// (единый поток + лог + телеметрия), setDealNextStep (запись подтверждённого шага через commitWrite),
// finalizeAIAction (§16.1), latestRiskScore (red override).

import { eq } from "drizzle-orm";
import type { Db } from "../db/client";
import { aiActionLogs } from "../db/schema";
import { EntityAccessError, type CurrentUser } from "../auth/entity-guard";
import { assembleContext, type AssembledContext } from "./context-assembler";
import { isRedOverride } from "../risk/risk-model";
import { latestRiskScore } from "../risk/risk-service";
import { setDealNextStep } from "../deals/deal-service";
import { ENVELOPE_SCHEMA_VERSION, type AIOutputEnvelope, type ValidateEnvelopeResult } from "./envelope";
import { ROUTE_PROMPTS } from "./prompt-registry";
import { finalizeAIAction } from "./ai-action-log";
import { recordAIActionEvent } from "./ai-analytics";
import { runLiveOrDeterministicAsync } from "./live-action";
import { confidenceLabel } from "./review-fields";
import type { ModelTransport } from "./openai-adapter";
import type { EnvLike } from "./ai-flags";

/** Категория безопасного шага — только discovery/scoping/follow-up (не обещание внедрения). */
export type SafeStepCategory = "discovery" | "scoping" | "follow_up";

function isBlank(v: string | null | undefined): boolean {
  return !v || v.trim().length === 0;
}

/** Есть ли red override (риск red / эскалация / снимок red-override) → обычный шаг блокируется. */
function hasRedOverride(db: Db, user: CurrentUser, deal: AssembledContext["deal"]): boolean {
  if (!deal) return false;
  if (deal.riskLevel === "red") return true;
  if (deal.status === "bad_fit_review" || deal.status === "risk_review") return true;
  const snap = latestRiskScore(db, user, deal.id);
  if (snap?.redOverridesJson) {
    try {
      const arr = JSON.parse(snap.redOverridesJson);
      if (Array.isArray(arr) && arr.some((v) => typeof v === "string" && isRedOverride(v))) return true;
    } catch {
      /* битый JSON → нет override */
    }
  }
  return false;
}

/** Детерминированный «первый безопасный шаг»: discovery, если процесс не задокументирован; иначе
 *  scoping, если нет боли/цели; иначе follow-up. Никогда — обещание внедрения/сроков/цены. */
function deriveSafeStep(deal: NonNullable<AssembledContext["deal"]>): {
  category: SafeStepCategory;
  action: string;
  rationale: string;
} {
  if (isBlank(deal.processSummary)) {
    return {
      category: "discovery",
      action: "Провести discovery-звонок: задокументировать процесс клиента и владельца процесса.",
      rationale: "Процесс ещё не зафиксирован — без него нельзя увидеть хаос, потери и готовность.",
    };
  }
  if (isBlank(deal.painSummary) || isBlank(deal.goalSummary)) {
    return {
      category: "scoping",
      action: "Согласовать боль и цель проекта (scoping-сессия) и зафиксировать их в карточке сделки.",
      rationale: "Процесс есть, но боль/цель не подтверждены — нужен scoping до движения к КП.",
    };
  }
  return {
    category: "follow_up",
    action: "Назначить follow-up: подтвердить готовность к КП и согласовать следующий безопасный шаг.",
    rationale: "База собрана — безопасный следующий шаг это follow-up, без обещаний внедрения/сроков.",
  };
}

/** Построить детерминированный конверт recommend_next_step (raw, до пост-валидации). */
function buildDeterministicEnvelope(
  db: Db,
  user: CurrentUser,
  ctx: AssembledContext,
  aiActionLogId: string,
): unknown {
  const deal = ctx.deal!;
  const red = hasRedOverride(db, user, ctx.deal);

  if (red) {
    return {
      schema_version: ENVELOPE_SCHEMA_VERSION,
      action_type: "recommend_next_step",
      status: "blocked",
      data: null,
      missing_inputs: [],
      confidence: 0.3,
      confidence_label: confidenceLabel(0.3),
      risk_flags: [
        {
          code: "SECURITY_REVIEW_REQUIRED",
          severity: "blocker",
          message: "Красный риск / эскалация по сделке — обычный следующий шаг заблокирован.",
          evidence: "",
          recommended_action: "Эскалировать на Head; обычный следующий шаг возможен после ревью риска.",
        },
      ],
      source_context: ctx.sourceContext,
      human_review_required: true,
      review_reasons: ["Red override: безопасный следующий шаг — снять риск через ревью, не двигать сделку."],
      blocked_reason: "Red override по сделке — рекомендация обычного шага заблокирована до ревью риска.",
      output_claims: [],
      ai_action_log_id: aiActionLogId,
      debug_safe_summary: "recommend_next_step blocked: red override.",
    };
  }

  const step = deriveSafeStep(deal);
  const conf = 0.55;
  return {
    schema_version: ENVELOPE_SCHEMA_VERSION,
    action_type: "recommend_next_step",
    status: "needs_review", // suggestion-only: человек подтверждает перед записью в сделку (§16)
    data: {
      recommended_step: {
        action: step.action,
        category: step.category,
        rationale: step.rationale,
      },
      suggested_owner: deal.ownerOfProcess ?? null,
      requires_human_confirmation: true,
      writes_deal: false,
    },
    missing_inputs: [],
    confidence: conf,
    confidence_label: confidenceLabel(conf),
    risk_flags: [],
    source_context: ctx.sourceContext,
    human_review_required: true,
    review_reasons: ["Рекомендация — предложение; запись next step в сделку только после подтверждения человеком."],
    blocked_reason: null,
    output_claims: [
      {
        claim: step.action,
        claim_type: "recommendation",
        source_label: "derived_recommendation",
        approval_state: "not_required",
        safe_to_export: false, // suggestion-only — не экспортируется без человека
      },
    ],
    ai_action_log_id: aiActionLogId,
    debug_safe_summary: `recommend_next_step ${step.category}.`,
  };
}

export interface RecommendNextStepInput {
  db: Db;
  user: CurrentUser;
  dealId: string;
  /** Детерминированная точка времени (активность approval в assembleContext). */
  now?: string;
  /** Инъекция транспорта (тесты/локальный smoke) — без сети/ключа. */
  transport?: ModelTransport;
  env?: EnvLike;
}

export interface RecommendNextStepResult {
  live: boolean;
  result: ValidateEnvelopeResult;
  aiActionLogId: string;
}

/**
 * Получить рекомендацию первого безопасного шага (suggestion-only). Живьём за флагом, иначе
 * детерминированно. Бросает EntityAccessError, если actor не видит сделку. Сделку НЕ меняет.
 */
export async function recommendNextStep(input: RecommendNextStepInput): Promise<RecommendNextStepResult> {
  const ctx = assembleContext(input.db, input.user, { dealId: input.dealId, now: input.now });
  if (!ctx.deal) throw new EntityAccessError("deal", input.dealId);

  const out = await runLiveOrDeterministicAsync({
    db: input.db,
    action: "recommend_next_step",
    user: input.user,
    context: ctx,
    deterministic: (logId) => buildDeterministicEnvelope(input.db, input.user, ctx, logId),
    deterministicModelLabel: `deterministic-${ROUTE_PROMPTS.recommend_next_step.promptVersionId}`,
    dealId: input.dealId,
    entityType: "deal",
    entityId: input.dealId,
    transport: input.transport,
    env: input.env,
  });

  return { live: out.live, result: out.result, aiActionLogId: out.aiActionLogId };
}

/** Извлечь предложенный шаг из валидного конверта (для UI / confirm-формы). null — если нет. */
export function extractRecommendedStep(
  envelope: AIOutputEnvelope,
): { action: string; category: string; rationale: string; suggestedOwner: string | null } | null {
  const step = (envelope.data?.recommended_step ?? null) as
    | { action?: string; category?: string; rationale?: string }
    | null;
  if (!step || typeof step.action !== "string") return null;
  return {
    action: step.action,
    category: typeof step.category === "string" ? step.category : "follow_up",
    rationale: typeof step.rationale === "string" ? step.rationale : "",
    suggestedOwner: (envelope.data?.suggested_owner as string | null) ?? null,
  };
}

export interface ConfirmRecommendationInput {
  db: Db;
  user: CurrentUser;
  dealId: string;
  aiActionLogId: string;
  /** Финальные (возможно, отредактированные человеком) поля next step. */
  action: string;
  owner: string;
  dueAt: string;
  /** Человек отредактировал предложенный текст? (телеметрия edited flag). */
  edited?: boolean;
}

export type ConfirmRecommendationResult =
  | { ok: true; auditId: string }
  | { ok: false; reason: string; missing?: ("action" | "owner" | "date")[] };

/**
 * Подтвердить рекомендацию человеком → запись next step в сделку (через setDealNextStep/commitWrite)
 * + финализация AIActionLog (§16.1) + телеметрия ai_output_confirmed. ЕДИНСТВЕННЫЙ путь записи
 * рекомендации в домен (suggestion-only до этого момента).
 */
export function confirmRecommendation(input: ConfirmRecommendationInput): ConfirmRecommendationResult {
  const res = setDealNextStep(input.db, input.user, input.dealId, {
    action: input.action,
    owner: input.owner,
    dueAt: input.dueAt,
  });
  if (!res.ok) return { ok: false, reason: res.reason, missing: res.missing };

  finalizeAIAction(input.db, input.aiActionLogId, input.edited ? "human_edited_confirmed" : "human_confirmed", input.user.id);
  recordAIActionEvent(input.db, {
    eventName: "ai_output_confirmed",
    userId: input.user.id,
    dealId: input.dealId,
    entityType: "deal",
    entityId: input.dealId,
    payload: { action_type: "recommend_next_step", edited: input.edited ? "true" : "false", aiActionLogId: input.aiActionLogId },
  });
  return { ok: true, auditId: res.auditId };
}

export interface RejectRecommendationInput {
  db: Db;
  user: CurrentUser;
  dealId: string;
  aiActionLogId: string;
}

/** Отклонить рекомендацию человеком → финализация лога rejected + телеметрия ai_output_rejected. Сделку не трогает. */
export function rejectRecommendation(input: RejectRecommendationInput): { ok: true } {
  finalizeAIAction(input.db, input.aiActionLogId, "human_rejected", input.user.id);
  recordAIActionEvent(input.db, {
    eventName: "ai_output_rejected",
    userId: input.user.id,
    dealId: input.dealId,
    entityType: "deal",
    entityId: input.dealId,
    payload: { action_type: "recommend_next_step", aiActionLogId: input.aiActionLogId },
  });
  return { ok: true };
}

/** Прочитать последнюю строку AIActionLog по сделке+действию (для повторного рендера UI). */
export function loadLatestAIAction(db: Db, dealId: string, actionType: string) {
  const rows = db
    .select()
    .from(aiActionLogs)
    .where(eq(aiActionLogs.dealId, dealId))
    .all()
    .filter((r) => r.actionType === actionType);
  if (rows.length === 0) return null;
  return rows.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))[0];
}
