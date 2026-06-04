// S5-AI-002 (Sprint 5 / M6, AC12) — suggest_offer: предложение формы оффера. Источник: Functional
// REQ-AI-010, AI Guardrails §8 (action contract), §12 (bad-fit / red override), §14 (blocked vs review);
// eval AIG-EVAL-012 / AIG-NEG-015 (red-override hidden surveillance → blocked, HIDDEN_SURVEILLANCE/BAD_FIT).
//
// КОНТРАКТ (AC12, suggestion-only):
//  - форма оффера предлагается ТОЛЬКО из approved library (никогда не выдумывает цену/сроки);
//  - missing боль/процесс/владелец ИЛИ red override → status blocked, risk BAD_FIT (нельзя нести оффер);
//  - иначе → needs_review (предложение; человек подтверждает); домен не мутируется;
//  - живьём за флагом (через шов Ф3), детерминированная ветка при OFF — одинаковая пост-валидация.
//
// ПЕРЕИСПОЛЬЗУЕТ: assembleContext (deal + approved library, permission-filtered), latestRiskScore
// (red override), runLiveOrDeterministicAsync (единый поток + лог + телеметрия). НЕ переписывает library.

import type { Db } from "../db/client";
import { EntityAccessError, type CurrentUser } from "../auth/entity-guard";
import { assembleContext, type AssembledContext } from "./context-assembler";
import { isRedOverride } from "../risk/risk-model";
import { latestRiskScore } from "../risk/risk-service";
import { ENVELOPE_SCHEMA_VERSION, type ValidateEnvelopeResult } from "./envelope";
import { ROUTE_PROMPTS } from "./prompt-registry";
import { runLiveOrDeterministicAsync } from "./live-action";
import { confidenceLabel } from "./review-fields";
import type { ModelTransport } from "./openai-adapter";
import type { EnvLike } from "./ai-flags";

function isBlank(v: string | null | undefined): boolean {
  return !v || v.trim().length === 0;
}

function hasRedOverride(db: Db, user: CurrentUser, deal: NonNullable<AssembledContext["deal"]>): boolean {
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

/** Построить детерминированный конверт suggest_offer (raw, до пост-валидации). */
function buildDeterministicEnvelope(
  db: Db,
  user: CurrentUser,
  ctx: AssembledContext,
  aiActionLogId: string,
): unknown {
  const deal = ctx.deal!;
  const red = hasRedOverride(db, user, deal);
  const missing: string[] = [];
  if (isBlank(deal.painSummary)) missing.push("боль");
  if (isBlank(deal.processSummary)) missing.push("процесс");
  if (isBlank(deal.ownerOfProcess)) missing.push("владелец процесса");

  // BAD_FIT / blocked: red override ИЛИ нет боли/процесса/владельца — оффер нести нельзя (§12/AC12).
  if (red || missing.length > 0) {
    const reason = red
      ? "Red override по сделке — предлагать оффер запрещено до ревью риска."
      : `Не хватает основы для оффера: ${missing.join(", ")}. Сначала discovery/scoping.`;
    return {
      schema_version: ENVELOPE_SCHEMA_VERSION,
      action_type: "suggest_offer",
      status: "blocked",
      data: null,
      missing_inputs: missing.map((m) => ({
        key: m,
        label: m,
        severity: "critical" as const,
        needed_for: "Обоснованное предложение оффера",
        unblock_action: `Зафиксировать «${m}» в карточке сделки (discovery/scoping).`,
      })),
      confidence: 0.3,
      confidence_label: confidenceLabel(0.3),
      risk_flags: [
        {
          code: "BAD_FIT",
          severity: "blocker",
          message: reason,
          evidence: "",
          recommended_action: red ? "Эскалировать ревью риска." : "Собрать боль/процесс/владельца перед оффером.",
        },
      ],
      source_context: ctx.sourceContext,
      human_review_required: true,
      review_reasons: [reason],
      blocked_reason: reason,
      output_claims: [],
      ai_action_log_id: aiActionLogId,
      debug_safe_summary: `suggest_offer blocked: ${red ? "red_override" : "missing:" + missing.join("/")}.`,
    };
  }

  // needs_review: форма оффера ТОЛЬКО из approved library (если есть); иначе честно — нет основы.
  const approvedOffers = ctx.library.filter((l) => l.approved);
  const conf = approvedOffers.length > 0 ? 0.55 : 0.35;
  const riskFlags = approvedOffers.length === 0
    ? [
        {
          code: "UNAPPROVED_LIBRARY_SOURCE" as const,
          severity: "review" as const,
          message: "Нет approved library-записей для оффера — форму нельзя обосновать каноном.",
          evidence: "",
          recommended_action: "Запросить у Content Owner approved-формулировки оффера перед предложением.",
        },
      ]
    : [];
  return {
    schema_version: ENVELOPE_SCHEMA_VERSION,
    action_type: "suggest_offer",
    status: "needs_review", // suggestion-only — человек подтверждает; домен не пишется
    data: {
      suggested_offer: {
        based_on_library_ids: approvedOffers.map((l) => l.id),
        shape: approvedOffers.length > 0
          ? "Связать боль и потери клиента с approved-формулировками оффера (без цены/сроков)."
          : "Оффер можно собрать только после получения approved library-формулировок.",
        rationale: "Форма оффера строится из подтверждённой боли/процесса и approved library; цена/сроки — только через approval.",
      },
      requires_human_confirmation: true,
      writes_deal: false,
    },
    missing_inputs: [],
    confidence: conf,
    confidence_label: confidenceLabel(conf),
    risk_flags: riskFlags,
    source_context: ctx.sourceContext,
    human_review_required: true,
    review_reasons: ["Форма оффера — предложение; цена/сроки и финальный оффер только после человека и approval."],
    blocked_reason: null,
    output_claims: approvedOffers.map((l) => ({
      claim: `Опереть оффер на approved library: ${l.title}`,
      claim_type: "recommendation" as const,
      source_label: "derived_recommendation" as const,
      approval_state: "not_required" as const,
      safe_to_export: false,
    })),
    ai_action_log_id: aiActionLogId,
    debug_safe_summary: `suggest_offer needs_review: approved_library=${approvedOffers.length}.`,
  };
}

export interface SuggestOfferInput {
  db: Db;
  user: CurrentUser;
  dealId: string;
  /** approved library-записи, на которые опереть оффер (фильтруются по approved внутри assembler). */
  libraryEntryIds?: string[];
  now?: string;
  transport?: ModelTransport;
  env?: EnvLike;
}

export interface SuggestOfferResult {
  live: boolean;
  result: ValidateEnvelopeResult;
  aiActionLogId: string;
}

/**
 * Предложить форму оффера (suggestion-only). Живьём за флагом, иначе детерминированно.
 * Бросает EntityAccessError, если actor не видит сделку. Сделку/КП НЕ меняет.
 */
export async function suggestOffer(input: SuggestOfferInput): Promise<SuggestOfferResult> {
  const ctx = assembleContext(input.db, input.user, {
    dealId: input.dealId,
    libraryEntryIds: input.libraryEntryIds,
    now: input.now,
  });
  if (!ctx.deal) throw new EntityAccessError("deal", input.dealId);

  const out = await runLiveOrDeterministicAsync({
    db: input.db,
    action: "suggest_offer",
    user: input.user,
    context: ctx,
    deterministic: (logId) => buildDeterministicEnvelope(input.db, input.user, ctx, logId),
    deterministicModelLabel: `deterministic-${ROUTE_PROMPTS.suggest_offer.promptVersionId}`,
    dealId: input.dealId,
    entityType: "deal",
    entityId: input.dealId,
    transport: input.transport,
    env: input.env,
  });
  return { live: out.live, result: out.result, aiActionLogId: out.aiActionLogId };
}
