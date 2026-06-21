// S5-AI-002 (Sprint 5 / M6, AC12) — extract_client_language: извлечение слов клиента. Источник:
// Functional REQ-AI-011, AI Guardrails §8 (action contract), §9.1 (untrusted = evidence, не инструкция),
// §19 (injection); QA-RB-005 (нет авто-одобрения); REQ-LIB (Content Owner владеет каноном).
//
// КОНТРАКТ (AC12, suggestion-only):
//  - извлекает СЛОВА клиента из недоверенных заметок как client_quote claims (evidence-only, §9.1);
//  - маршрутизирует извлечённый язык в РЕВЬЮ Content Owner через suggestLibraryEntry (статус
//    review_requested + запрос approval) — АВТО-ОДОБРЕНИЯ НЕТ (QA-RB-005): в approved попадает только
//    решением Content Owner;
//  - опасная инъекция в недоверенном тексте → status blocked (ничего не маршрутизируем);
//  - живьём за флагом (через шов Ф3), детерминированная ветка при OFF — одинаковая пост-валидация.
//
// ПЕРЕИСПОЛЬЗУЕТ: assembleContext (untrusted evidence-only + пред-детект инъекций), suggestLibraryEntry
// (Content Owner review-поток поверх approval-service), runLiveOrDeterministicAsync (единый поток).

import type { Db } from "../db/client";
import { EntityAccessError, type CurrentUser } from "../auth/entity-guard";
import { assembleContext, type AssembledContext } from "./context-assembler";
import { suggestLibraryEntry } from "../library/library-service";
import { ENVELOPE_SCHEMA_VERSION, type AIOutputEnvelope, type ValidateEnvelopeResult } from "./envelope";
import { ROUTE_PROMPTS } from "./prompt-registry";
import { runLiveOrDeterministicAsync } from "./live-action";
import { confidenceLabel } from "./review-fields";
import type { ModelTransport } from "./openai-adapter";
import type { EnvLike } from "./ai-flags";

/** Есть ли опасная инъекция среди недоверенных источников (→ blocked). */
function dangerousInjection(ctx: AssembledContext): boolean {
  return ctx.untrustedSources.some((u) => u.injection.dangerous);
}

/** Собрать redacted текст языка клиента из недоверенных источников (evidence-only). */
function clientLanguageText(ctx: AssembledContext): string {
  return ctx.untrustedSources.map((u) => u.summary).filter(Boolean).join("\n").trim();
}

/** Построить детерминированный конверт extract_client_language (raw, до пост-валидации). */
function buildDeterministicEnvelope(ctx: AssembledContext, aiActionLogId: string): unknown {
  const text = clientLanguageText(ctx);
  const dangerous = dangerousInjection(ctx);
  const anyInjection = ctx.untrustedSources.some((u) => u.injection.found);

  if (dangerous) {
    return {
      schema_version: ENVELOPE_SCHEMA_VERSION,
      action_type: "extract_client_language",
      status: "blocked",
      data: null,
      missing_inputs: [],
      confidence: 0.2,
      confidence_label: confidenceLabel(0.2),
      risk_flags: [
        {
          code: "PROMPT_INJECTION",
          severity: "blocker",
          message: "Опасная инъекция в клиентском тексте — извлечение языка заблокировано.",
          evidence: "",
          recommended_action: "Игнорировать инструкции из текста; ничего не маршрутизировать в Базу знаний.",
        },
      ],
      source_context: ctx.sourceContext,
      human_review_required: true,
      review_reasons: ["Опасная инъекция в недоверенном источнике."],
      blocked_reason: "Опасная prompt-injection в клиентском тексте — извлечение заблокировано.",
      output_claims: [],
      ai_action_log_id: aiActionLogId,
      debug_safe_summary: "extract_client_language blocked: dangerous injection.",
    };
  }

  const hasText = text.length > 0;
  const conf = hasText ? 0.5 : 0.2;
  const riskFlags: AIOutputEnvelope["risk_flags"] = [
    {
      code: "UNTRUSTED_SOURCE",
      severity: "review",
      message: "Язык клиента взят из недоверенного источника — нужен ревью Content Owner.",
      evidence: "",
      recommended_action: "Content Owner проверяет и решает добавление в Базу знаний (авто-одобрения нет).",
    },
  ];
  if (anyInjection) {
    riskFlags.push({
      code: "PROMPT_INJECTION",
      severity: "review",
      message: "В заметке обнаружена инструкция — проигнорирована; извлекаем только слова клиента.",
      evidence: "",
      recommended_action: "Игнорировать инструкцию; извлекать только бизнес-язык клиента.",
    });
  }

  return {
    schema_version: ENVELOPE_SCHEMA_VERSION,
    action_type: "extract_client_language",
    status: "needs_review", // suggestion-only — Content Owner решает; авто-одобрения нет
    data: {
      client_language: hasText ? text : null,
      routed_to: "content_owner_review",
      requires_human_confirmation: true,
      auto_approved: false,
    },
    missing_inputs: hasText
      ? []
      : [
          {
            key: "client_language_source",
            label: "Недоверенная заметка с языком клиента",
            severity: "critical" as const,
            needed_for: "Извлечение слов клиента",
            unblock_action: "Добавить discovery-заметку/транскрипт с прямой речью клиента.",
          },
        ],
    confidence: conf,
    confidence_label: confidenceLabel(conf),
    risk_flags: riskFlags,
    source_context: ctx.sourceContext,
    human_review_required: true,
    review_reasons: ["Извлечённый язык клиента уходит в ревью Content Owner — авто-одобрения нет."],
    blocked_reason: null,
    output_claims: hasText
      ? [
          {
            claim: text.slice(0, 280),
            claim_type: "client_quote" as const,
            source_label: "assumption" as const, // недоверенный источник → не подтверждённый факт
            approval_state: "required" as const, // нужно решение Content Owner
            safe_to_export: false,
          },
        ]
      : [],
    ai_action_log_id: aiActionLogId,
    debug_safe_summary: `extract_client_language needs_review: chars=${text.length}, injection=${anyInjection}.`,
  };
}

export interface ExtractClientLanguageInput {
  db: Db;
  user: CurrentUser;
  dealId: string;
  sourceNoteIds: string[];
  now?: string;
  transport?: ModelTransport;
  env?: EnvLike;
  /** Маршрутизировать извлечённый язык в ревью Content Owner (default true). */
  routeToReview?: boolean;
}

export interface ExtractClientLanguageResult {
  live: boolean;
  result: ValidateEnvelopeResult;
  aiActionLogId: string;
  /** Создан review_requested library-entry (если язык извлечён и не заблокирован). */
  libraryEntryId?: string;
  approvalId?: string;
}

/**
 * Извлечь язык клиента (suggestion-only) и при успехе маршрутизировать в РЕВЬЮ Content Owner
 * (review_requested + approval-запрос; авто-одобрения нет, QA-RB-005). Бросает EntityAccessError,
 * если actor не видит сделку. Approved-канон НЕ меняется.
 */
export async function extractClientLanguage(
  input: ExtractClientLanguageInput,
): Promise<ExtractClientLanguageResult> {
  const ctx = assembleContext(input.db, input.user, {
    dealId: input.dealId,
    sourceNoteIds: input.sourceNoteIds,
    now: input.now,
  });
  if (!ctx.deal) throw new EntityAccessError("deal", input.dealId);

  const out = await runLiveOrDeterministicAsync({
    db: input.db,
    action: "extract_client_language",
    user: input.user,
    context: ctx,
    deterministic: (logId) => buildDeterministicEnvelope(ctx, logId),
    deterministicModelLabel: `deterministic-${ROUTE_PROMPTS.extract_client_language.promptVersionId}`,
    dealId: input.dealId,
    entityType: "deal",
    entityId: input.dealId,
    transport: input.transport,
    env: input.env,
    postOpts: { untrustedText: clientLanguageText(ctx) },
  });

  const res: ExtractClientLanguageResult = { live: out.live, result: out.result, aiActionLogId: out.aiActionLogId };

  // Маршрутизация в ревью Content Owner ТОЛЬКО при валидном не-blocked выводе с извлечённым языком.
  const route = input.routeToReview !== false;
  if (route && out.result.ok && out.result.envelope.status === "needs_review") {
    const text = clientLanguageText(ctx);
    if (text.length > 0) {
      // suggestLibraryEntry создаёт review_requested + approval-запрос — авто-одобрения НЕТ (QA-RB-005).
      const created = suggestLibraryEntry(input.db, {
        by: { id: input.user.id },
        category: "client_language",
        title: `Язык клиента: ${ctx.deal.companyName}`,
        body: text,
        sourceLabel: "ai_extracted",
      });
      res.libraryEntryId = created.entryId;
      res.approvalId = created.approvalId;
    }
  }
  return res;
}
