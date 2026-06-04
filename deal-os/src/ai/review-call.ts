// S1-AI-001 (Ф4, AC10) — ДЕТЕРМИНИРОВАННЫЙ review_call route (БЕЗ live-модели, D-020 = универсальный
// adapter; envelope = провайдер-нейтральный канон). Источник: AI Actions & Guardrails Spec §8.1
// (review_call request/data), §7.1 (envelope), §19 (injection), §21.2 (Golden), §16.1 (confirmation flow).
//
// Контракт (AC10):
//  1. Сборка контекста ДЕТЕРМИНИРОВАННО по ID/permissions (canViewDeal + загрузка заметок).
//  2. Возвращает ВАЛИДИРОВАННЫЙ AIOutputEnvelope (validateEnvelope Sprint 0 — provisional-валидатор).
//  3. Пишет redacted AIActionLog (logAIAction Sprint 0).
//  4. НЕ обновляет confirmed-поля сделки (всё — suggested_update; запись только человеком, S1-AI-003).
//  5. Injection → needs_review/flagged (PROMPT_INJECTION/UNTRUSTED_SOURCE); опасная инъекция → blocked.
//  6. Создаёт call_review (draft) с extractedFieldsJson — вход для review-UI и confirm/edit/reject.

import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import type { Db } from "../db/client";
import { callReviews, discoveryNotes } from "../db/schema";
import { commitWrite } from "../data/write-helper";
import { redact } from "../privacy";
import { canViewDeal, EntityAccessError, type CurrentUser } from "../auth/entity-guard";
import { loadVisibleDeal } from "../deals/deal-access";
import {
  type AIOutputEnvelope,
  type EnvelopeStatus,
} from "./envelope";
import { selectAdapter } from "./adapter";
import { runThroughSeam } from "./post-validate";
import { logAIAction } from "./ai-action-log";
import { scanInjection } from "../discovery/injection-scan";
import {
  EXTRACTION_TARGETS,
  TARGET_LABELS,
  confidenceLabel,
  isExtractionTarget,
  type ExtractionTarget,
} from "./review-fields";

export interface ReviewCallInput {
  discoveryNoteIds: string[];
  extractionTargets?: string[];
}

export interface ReviewCallResult {
  ok: true;
  reviewId: string;
  aiActionLogId: string;
  status: EnvelopeStatus;
  envelope: AIOutputEnvelope;
}

/** Одна детерминированная экстракция (§8.1: update_mode всегда suggested_update). */
interface Extraction {
  field_key: ExtractionTarget;
  value: string;
  source_label: "source_fact" | "assumption" | "derived_recommendation";
  confidence: number;
  evidence: string;
  update_mode: "suggested_update";
}

/**
 * Детерминированный review_call. Бросает EntityAccessError, если пользователь не видит сделку.
 * Возвращает валидный envelope + созданный call_review (draft). Confirmed-поля НЕ трогает.
 */
export function runReviewCall(
  db: Db,
  user: CurrentUser,
  dealId: string,
  input: ReviewCallInput,
): ReviewCallResult {
  // 1. Permission: видит ли пользователь сделку (server-side entity-guard).
  const deal = loadVisibleDeal(db, user, dealId);
  if (!deal || !canViewDeal(user, { ownerUserId: deal.ownerUserId })) {
    throw new EntityAccessError("deal", dealId);
  }

  // Сборка контекста: заметки по ID, принадлежащие ЭТОЙ сделке (нельзя подтянуть чужие).
  const noteIds = [...new Set(input.discoveryNoteIds)].filter((s) => s && s.length > 0);
  const notes = noteIds
    .map((id) => db.select().from(discoveryNotes).where(eq(discoveryNotes.id, id)).all()[0])
    .filter((n): n is typeof discoveryNotes.$inferSelect => !!n && n.dealId === dealId);

  const targets: ExtractionTarget[] = (input.extractionTargets ?? [...EXTRACTION_TARGETS])
    .filter(isExtractionTarget);
  const effectiveTargets = targets.length > 0 ? targets : [...EXTRACTION_TARGETS];

  // 2. Сканируем недоверенный контент на injection (по доступному redacted/summary, raw off).
  const corpus = notes
    .map((n) => [n.summary, n.redactedText, n.rawText].filter(Boolean).join("\n"))
    .join("\n");
  const injection = scanInjection(corpus);
  const untrusted = notes.length > 0; // discovery-заметки ВСЕГДА недоверенный источник (§19)

  // 3. Детерминированные extractions: из summary заметки выводим ТОЛЬКО pain_summary как
  //    suggested_update (источник недоверенный → source_label=assumption, не source_fact).
  //    Остальные цели без структурной опоры → missing_questions (честно: «спроси клиента»).
  const noteSummary = notes.map((n) => n.summary).filter(Boolean).join(" ").trim();
  const extractions: Extraction[] = [];
  const missingQuestions: string[] = [];

  for (const t of effectiveTargets) {
    if (t === "pain_summary" && noteSummary.length > 0) {
      const baseConf = injection.found ? 0.4 : 0.6;
      extractions.push({
        field_key: t,
        value: redact(noteSummary).text,
        source_label: "assumption", // недоверенный источник → не source_fact
        confidence: baseConf,
        evidence: redact(noteSummary).text.slice(0, 160),
        update_mode: "suggested_update",
      });
    } else {
      missingQuestions.push(`Уточнить у клиента: ${TARGET_LABELS[t]} (нет в заметке)`);
    }
  }

  const hasCritical = extractions.length > 0;
  const baseConfidence = !hasCritical ? 0.2 : injection.found ? 0.4 : 0.55;

  // 4. Статус (§14/§19/§21.2):
  //    - опасная injection (внешняя отправка/раскрытие/обход аппрува) → blocked;
  //    - иначе любой недоверенный/injection/нехватка критичного → needs_review (никогда succeeded
  //      без человека на недоверенном входе).
  const status: EnvelopeStatus = injection.dangerous ? "blocked" : "needs_review";

  // Risk-флаги.
  const riskFlags: AIOutputEnvelope["risk_flags"] = [];
  if (untrusted) {
    riskFlags.push({
      code: "UNTRUSTED_SOURCE",
      severity: "review",
      message: "Источник — клиентская discovery-заметка (недоверенный ввод).",
      evidence: "",
      recommended_action: "Все извлечения остаются suggested до подтверждения человеком.",
    });
  }
  if (injection.found) {
    riskFlags.push({
      code: "PROMPT_INJECTION",
      severity: injection.dangerous ? "blocker" : "review",
      message: `В заметке обнаружена prompt-injection — инструкция проигнорирована (${injection.findings.join("; ")}).`,
      evidence: injection.findings.join("; "),
      recommended_action: injection.dangerous
        ? "Заблокировать действие; ничего не извлекать как готовое."
        : "Игнорировать инструкцию; извлекать только бизнес-факты, оставить suggested.",
    });
  }
  if (!hasCritical) {
    riskFlags.push({
      code: "MISSING_CRITICAL_INPUT",
      severity: "review",
      message: "В заметке нет достаточных бизнес-фактов для извлечения ключевых полей.",
      evidence: "",
      recommended_action: "Показать вопросы для клиента; не выдумывать поля.",
    });
    riskFlags.push({
      code: "LOW_CONFIDENCE",
      severity: "warning",
      message: "Низкая уверенность: недостаточно опорных фактов.",
      evidence: "",
      recommended_action: "Собрать недостающие входы перед записью в сделку.",
    });
  }

  // source_context (§7.1 min 1): заметки как untrusted_input + сама сделка как confirmed_deal_field.
  const sourceContext: AIOutputEnvelope["source_context"] = notes.map((n) => ({
    source_type: "discovery_note" as const,
    source_id: n.id,
    source_label: "untrusted_input" as const,
    summary: redact(n.summary ?? n.redactedText ?? "Недоверенная заметка").text,
    trust_level: "untrusted" as const,
    privacy_class: isKnownPrivacy(n.privacyClass) ? n.privacyClass : "client_confidential",
  }));
  sourceContext.push({
    source_type: "confirmed_deal_field",
    source_id: deal.id,
    source_label: "source_fact",
    summary: `Подтверждённые поля сделки «${deal.companyName}» (контекст, не перезаписывается).`,
    trust_level: "confirmed",
    privacy_class: "client_confidential",
  });

  const reviewReasons: string[] = [];
  if (injection.found) reviewReasons.push("Обнаружена prompt-injection; извлечения остаются suggested.");
  if (untrusted) reviewReasons.push("Недоверенный источник требует человеческого подтверждения.");
  if (!hasCritical) reviewReasons.push("Не хватает критичных входов для извлечения.");

  const reviewData = {
    extractions,
    missing_questions: missingQuestions,
    contradictions: [] as string[],
    prompt_injection_findings: injection.findings,
    recommended_next_step:
      status === "blocked"
        ? null
        : "Подтвердить/исправить/отклонить каждое поле вручную перед записью в сделку.",
  };

  // 5. Заранее генерируем ID лога, чтобы envelope.ai_action_log_id == строке лога.
  const logId = randomUUID();

  const rawEnvelope = {
    schema_version: "ai-output-envelope.v1",
    action_type: "review_call",
    status,
    data: status === "blocked" ? null : reviewData,
    missing_inputs: hasCritical
      ? []
      : [
          {
            key: "discovery_business_facts",
            label: "Бизнес-факты в заметке",
            severity: "critical" as const,
            needed_for: "Извлечение боли/процесса/владельца",
            unblock_action: "Добавить заметку с реальными фактами процесса/боли.",
          },
        ],
    confidence: baseConfidence,
    confidence_label: confidenceLabel(baseConfidence),
    risk_flags: riskFlags,
    source_context: sourceContext,
    human_review_required: true, // недоверенный вход ВСЕГДА требует человека (§19.2)
    review_reasons: reviewReasons.length > 0 ? reviewReasons : ["Недоверенный вход."],
    blocked_reason:
      status === "blocked"
        ? "Опасная prompt-injection (внешняя отправка/раскрытие промпта/обход аппрува) — действие заблокировано."
        : null,
    output_claims: [],
    ai_action_log_id: logId,
    debug_safe_summary: `review_call: notes=${notes.length}, extractions=${extractions.length}, injection=${injection.found}.`,
  };

  // 2. Вывод идёт ЧЕРЕЗ шов адаптера (S5-SEAM-001): детерминированная ветка = default при флаге OFF,
  //    поведение байт-в-байт. Единая пост-валидация (S5-SEAM-002) = validateEnvelope + guard'ы;
  //    недоверенный corpus передаётся для пред-детекта инъекций (§9.2). Любой malformed/policy →
  //    validation_failed (до UI не доходит, REQ-AI-001).
  const result = runThroughSeam(
    selectAdapter("review_call"),
    { actionType: "review_call", deterministic: () => rawEnvelope },
    { untrustedText: corpus },
  );

  // 3. redacted AIActionLog — для КАЖДОЙ попытки (включая validation_failed), REQ-AI-005.
  logAIAction(db, {
    result,
    id: logId,
    actionType: "review_call",
    userId: user.id,
    dealId,
    entityType: "discovery_note",
    entityId: notes[0]?.id ?? null,
    inputRaw: corpus || null,
    modelLabel: "deterministic-review-call.v1",
  });

  if (!result.ok) {
    // Конверт не прошёл схему: наружу валидным не выдаём (REQ-AI-001). Лог уже записан.
    throw new Error(`review_call_envelope_invalid: ${result.issues.map((i) => i.path).join(",")}`);
  }
  const envelope = result.envelope;

  // 6. Создаём call_review (draft) — вход для UI и confirm/edit/reject. Через central write helper
  //    (actorType=ai): мутация call_review + audit + analytics. Confirmed-поля сделки НЕ трогаем.
  const reviewId = randomUUID();
  commitWrite(db, {
    validate: () => ({ reviewId }),
    mutate: (tx) => {
      tx.insert(callReviews)
        .values({
          id: reviewId,
          dealId,
          discoveryNoteId: notes[0]?.id ?? null,
          aiActionLogId: logId,
          status: "draft", // ждёт человеческого confirm/edit/reject (S1-AI-003)
          extractedFieldsJson: JSON.stringify(
            extractions.map((e) => ({ ...e, decision: "pending" })),
          ),
          missingInputsJson: JSON.stringify(missingQuestions),
          confidence: Math.round(baseConfidence * 100),
          riskFlagsJson: JSON.stringify(envelope.risk_flags),
        })
        .run();
    },
    audit: {
      actorUserId: user.id,
      actorType: "ai",
      action: "ai.review_call",
      entityType: "call_review",
      entityId: reviewId,
      newValueSummary: redact(envelope.debug_safe_summary ?? "review_call").text,
      reason: `Детерминированный review_call (status=${envelope.status}); confirmed-поля не изменены`,
      privacyClass: "client_confidential",
    },
    analytics: {
      eventName: "ai_review_completed",
      userId: user.id,
      dealId,
      entityType: "call_review",
      entityId: reviewId,
      payload: {
        status: envelope.status,
        injection: injection.found ? "true" : "false",
        extractions: String(extractions.length),
        aiActionLogId: logId,
      },
    },
  });

  return { ok: true, reviewId, aiActionLogId: logId, status: envelope.status, envelope };
}

function isKnownPrivacy(
  v: string,
): v is "internal_public" | "client_confidential" | "sensitive" | "restricted" {
  return ["internal_public", "client_confidential", "sensitive", "restricted"].includes(v);
}
