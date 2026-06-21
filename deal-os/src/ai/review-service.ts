// S1-AI-003 (Ф4, AC11) — confirm / edit / reject извлечений review_call.
// Источник: AI Actions & Guardrails Spec §16.1 (Discovery Extraction flow), §7.3 (statuses),
// UX/IA §7.3. Инвариант (AC11 / QA-RB-005): confirmed-поля сделки обновляются ТОЛЬКО по явному
// человеческому действию; silent overwrite невозможен (review_call их не трогает). Каждое решение —
// через central write helper (validate→redact→tx→AuditLog+AnalyticsEvent) + финализация AIActionLog.

import { eq } from "drizzle-orm";
import type { Db } from "../db/client";
import { callReviews, deals } from "../db/schema";
import { commitWrite } from "../data/write-helper";
import { canEditDeal, EntityAccessError, type CurrentUser } from "../auth/entity-guard";
import { finalizeAIAction, type HumanDecision } from "./ai-action-log";
import {
  CONFIRMABLE_DEAL_FIELD,
  TARGET_LABELS,
  isExtractionTarget,
  type ExtractionTarget,
} from "./review-fields";

export type Decision = "confirm" | "edit" | "reject";

export interface DecideExtractionInput {
  fieldKey: string;
  decision: Decision;
  /** Для decision=edit — отредактированное человеком значение. */
  editedValue?: string;
}

export type DecideExtractionResult =
  | { ok: true; reviewStatus: string; wroteField: boolean; auditId: string }
  | { ok: false; reason: "review_not_found" | "field_not_found" | "invalid_field" | "edit_value_required" | "already_decided" };

interface StoredExtraction {
  field_key: string;
  value: string;
  source_label: string;
  confidence: number;
  evidence: string;
  update_mode: string;
  decision: "pending" | "confirmed" | "edited" | "rejected";
}

const DECISION_TO_HUMAN: Record<Decision, HumanDecision> = {
  confirm: "human_confirmed",
  edit: "human_edited_confirmed",
  reject: "human_rejected",
};

/** Агрегатный статус review по решениям полей (§7.3). */
function aggregateStatus(items: StoredExtraction[]): string {
  const decided = items.filter((i) => i.decision !== "pending");
  if (decided.length === 0) return "draft";
  const anyPending = items.some((i) => i.decision === "pending");
  const anyEdited = items.some((i) => i.decision === "edited");
  const anyConfirmed = items.some((i) => i.decision === "confirmed" || i.decision === "edited");
  const anyRejected = items.some((i) => i.decision === "rejected");
  if (anyPending) return "in_review";
  if (anyConfirmed && anyRejected) return "partially_confirmed";
  if (anyRejected) return "rejected";
  return anyEdited ? "edited_confirmed" : "confirmed";
}

/**
 * Применить человеческое решение к одному извлечению review_call.
 *  - confirm → записать предложенное значение в confirmed-поле сделки (central write helper);
 *  - edit    → записать ОТРЕДАКТИРОВАННОЕ человеком значение;
 *  - reject  → НЕ писать поле; зафиксировать отказ.
 * Во всех случаях: обновляется call_review (decision + статус) + финализируется AIActionLog.
 * Бросает EntityAccessError, если пользователь не может редактировать сделку.
 */
export function decideExtraction(
  db: Db,
  user: CurrentUser,
  reviewId: string,
  input: DecideExtractionInput,
): DecideExtractionResult {
  const review = db.select().from(callReviews).where(eq(callReviews.id, reviewId)).all()[0];
  if (!review) return { ok: false, reason: "review_not_found" };

  // entity-guard: редактировать confirmed-поля может только тот, кто вправе редактировать сделку.
  const deal = db.select().from(deals).where(eq(deals.id, review.dealId)).all()[0];
  if (!deal || !canEditDeal(user, { ownerUserId: deal.ownerUserId })) {
    throw new EntityAccessError("deal", review.dealId);
  }

  if (!isExtractionTarget(input.fieldKey)) return { ok: false, reason: "invalid_field" };
  const target: ExtractionTarget = input.fieldKey;

  const items: StoredExtraction[] = JSON.parse(review.extractedFieldsJson ?? "[]");
  const idx = items.findIndex((i) => i.field_key === target);
  if (idx === -1) return { ok: false, reason: "field_not_found" };
  if (items[idx].decision !== "pending") return { ok: false, reason: "already_decided" };

  if (input.decision === "edit" && (!input.editedValue || input.editedValue.trim().length === 0)) {
    return { ok: false, reason: "edit_value_required" };
  }

  const column = CONFIRMABLE_DEAL_FIELD[target];
  const wroteField = input.decision !== "reject";
  const newValue =
    input.decision === "edit" ? (input.editedValue as string).trim() : items[idx].value;

  // Применяем решение к снимку извлечений.
  items[idx].decision =
    input.decision === "confirm" ? "confirmed" : input.decision === "edit" ? "edited" : "rejected";
  const newReviewStatus = aggregateStatus(items);

  const action =
    input.decision === "confirm"
      ? "deal.confirm_extraction"
      : input.decision === "edit"
        ? "deal.edit_extraction"
        : "deal.reject_extraction";
  const eventName =
    input.decision === "confirm"
      ? "ai_extraction_confirmed"
      : input.decision === "edit"
        ? "ai_extraction_edited_confirmed"
        : "ai_extraction_rejected";

  const res = commitWrite(db, {
    validate: () => ({ newValue }),
    mutate: (tx, v) => {
      // confirmed-поле сделки пишем ТОЛЬКО при confirm/edit (reject — не трогаем поле).
      if (wroteField) {
        tx.update(deals)
          .set({ [column]: v.newValue, updatedAt: new Date().toISOString() })
          .where(eq(deals.id, review.dealId))
          .run();
      }
      // Обновляем call_review: снимок решений + статус + кто/когда подтвердил.
      tx.update(callReviews)
        .set({
          extractedFieldsJson: JSON.stringify(items),
          status: newReviewStatus,
          confirmedByUserId: user.id,
          confirmedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        })
        .where(eq(callReviews.id, reviewId))
        .run();
    },
    audit: {
      actorUserId: user.id,
      action,
      entityType: "deal",
      entityId: review.dealId,
      oldValueSummary: wroteField
        ? `${TARGET_LABELS[target]}: ${(deal as Record<string, unknown>)[column] ?? "(пусто)"}`
        : `${TARGET_LABELS[target]} (отклонено, поле не изменено)`,
      newValueSummary: wroteField ? `${TARGET_LABELS[target]}: ${newValue}` : "отклонено человеком",
      reason: `Человеческое решение по AI-извлечению (${input.decision}); review=${reviewId}`,
      privacyClass: "client_confidential",
    },
    analytics: {
      eventName,
      userId: user.id,
      dealId: review.dealId,
      entityType: "call_review",
      entityId: reviewId,
      payload: { fieldKey: target, decision: input.decision, reviewStatus: newReviewStatus },
    },
  });

  // Финализируем AIActionLog человеческим вердиктом (§16.1).
  if (review.aiActionLogId) {
    finalizeAIAction(db, review.aiActionLogId, DECISION_TO_HUMAN[input.decision], user.id);
  }

  return { ok: true, reviewStatus: newReviewStatus, wroteField, auditId: res.auditId };
}

export type CallReviewRow = typeof callReviews.$inferSelect;

/** Последний review сделки (для server-render review-UI). null — если нет. */
export function loadLatestReview(db: Db, dealId: string): CallReviewRow | null {
  const rows = db
    .select()
    .from(callReviews)
    .where(eq(callReviews.dealId, dealId))
    .all();
  if (rows.length === 0) return null;
  // Последний по createdAt (строки ISO сортируются лексикографически).
  return rows.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))[0];
}
