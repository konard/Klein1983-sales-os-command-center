// S3-FU-001 (Sprint 3 / M4, AC1-AC4) — follow-up draft service. ТОЛЬКО черновики:
//  - внешней отправки НЕТ (QA-RB-004): markSentManually лишь ставит маркер + дату в своей БД;
//  - все мутации — через central write helper (validate→redact→tx→AuditLog+AnalyticsEvent);
//  - cadence (REQ-FU-004) обновляет deals.follow_up_status в той же транзакции;
//  - пометка «отправлено вручную» запрещена, пока unsafe-promise не clear И контент не полон (REQ-FU-001/003).
// Доступ: canEditDeal (server-side). Сканирование небезопасных обещаний — detect-unsafe-promise (S3-FU-002).

import { desc, eq } from "drizzle-orm";
import type { Db } from "../db/client";
import { deals, followUpDrafts } from "../db/schema";
import { commitWrite } from "../data/write-helper";
import { canEditDeal, canViewDeal, EntityAccessError, type CurrentUser } from "../auth/entity-guard";
import { loadVisibleDeal } from "../deals/deal-access";
import { cadenceStageFor, type CadenceStage } from "./cadence";
import {
  composeFollowUpText,
  evaluateCompleteness,
  followUpWarnings,
  type FollowUpContent,
} from "./followup-model";
import { detectUnsafePromise, type UnsafeDecision } from "../ai/detect-unsafe-promise";
import { invalidateApprovalsForField } from "../approvals/approval-service";

export type FollowUpDraft = typeof followUpDrafts.$inferSelect;

function assertEdit(db: Db, user: CurrentUser, dealId: string) {
  const deal = loadVisibleDeal(db, user, dealId);
  if (!deal || !canEditDeal(user, { ownerUserId: deal.ownerUserId })) {
    throw new EntityAccessError("deal", dealId);
  }
  return deal;
}

function randomSuffix(): string {
  return Math.random().toString(36).slice(2, 8);
}

function nowIso(): string {
  return new Date().toISOString();
}

function jsonOrNull(arr: string[] | undefined): string | null {
  const clean = (arr ?? []).map((s) => s.trim()).filter((s) => s.length > 0);
  return clean.length > 0 ? JSON.stringify(clean) : null;
}

export interface CreateFollowUpInput extends FollowUpContent {
  /** Точка отсчёта ритма (последний контакт/договорённость). По умолчанию — now → day_0. */
  anchorAt?: string;
}

export interface FollowUpWriteResult {
  ok: true;
  id: string;
  cadenceStage: CadenceStage;
  auditId: string;
}

/** Создать черновик письма. cadence считается из anchor+now, deals.follow_up_status обновляется. */
export function createFollowUpDraft(
  db: Db,
  user: CurrentUser,
  dealId: string,
  input: CreateFollowUpInput,
  now: string = nowIso(),
): FollowUpWriteResult {
  assertEdit(db, user, dealId);

  const anchor = input.anchorAt ?? now;
  const cadenceStage = cadenceStageFor(anchor, now);
  const id = `fud_${dealId}_${randomSuffix()}`;

  const res = commitWrite(db, {
    validate: () => ({ id }),
    mutate: (tx) => {
      tx.insert(followUpDrafts)
        .values({
          id,
          dealId,
          ownerUserId: user.id,
          cadenceStage,
          anchorAt: anchor,
          summary: input.summary ?? null,
          painsLossesJson: jsonOrNull(input.painsLosses),
          agreedItemsJson: jsonOrNull(input.agreedItems),
          openItemsJson: jsonOrNull(input.openItems),
          nextStep: input.nextStep ?? null,
          clientAsksJson: jsonOrNull(input.clientAsks),
          ownerName: input.ownerName ?? null,
          dueDate: input.dueDate ?? null,
          sendTiming: input.sendTiming ?? null,
          status: "draft",
          unsafePromiseStatus: "unchecked",
        })
        .run();
      // cadence (REQ-FU-004): обновляем deals.follow_up_status в той же транзакции.
      tx.update(deals).set({ followUpStatus: cadenceStage, updatedAt: now }).where(eq(deals.id, dealId)).run();
    },
    audit: {
      actorUserId: user.id,
      action: "follow_up.create",
      entityType: "follow_up_draft",
      entityId: id,
      newValueSummary: `cadence=${cadenceStage}; ${input.summary ?? "(без summary)"}`,
      reason: "Создан черновик письма-напоминания (draft-only, без внешней отправки)",
      privacyClass: "client_confidential",
    },
    analytics: {
      eventName: "follow_up_draft_created",
      userId: user.id,
      dealId,
      entityType: "follow_up_draft",
      entityId: id,
      payload: { cadence_stage: cadenceStage },
    },
  });

  return { ok: true, id, cadenceStage, auditId: res.auditId };
}

function loadDraftEditable(db: Db, user: CurrentUser, draftId: string): FollowUpDraft {
  const row = db.select().from(followUpDrafts).where(eq(followUpDrafts.id, draftId)).all()[0];
  if (!row) throw new EntityAccessError("follow_up_draft", draftId);
  assertEdit(db, user, row.dealId);
  return row;
}

export interface UpdateFollowUpInput extends FollowUpContent {
  anchorAt?: string;
}

/** Обновить черновик. Меняет cadence/контент; сбрасывает unsafe-статус в unchecked (нужно пересканировать). */
export function updateFollowUpDraft(
  db: Db,
  user: CurrentUser,
  draftId: string,
  patch: UpdateFollowUpInput,
  now: string = nowIso(),
): FollowUpWriteResult {
  const row = loadDraftEditable(db, user, draftId);
  if (row.status === "sent_manually") {
    throw new Error("follow_up_already_sent_manually");
  }
  const anchor = patch.anchorAt ?? row.anchorAt ?? now;
  const cadenceStage = cadenceStageFor(anchor, now);

  // QA-PROP-008 (S3-APR-002): контент письма изменился → ранее одобренные чувствительные обещания
  // (price/timeline/scope/…) по этому черновику больше не действительны. Инвалидируем активные
  // approvals этой сущности — потребуется пересканировать и заново согласовать (change-based).
  invalidateApprovalsForField(db, {
    entityType: "follow_up_draft",
    entityId: draftId,
    reason: "Изменён черновик письма → прежние одобрения чувствительных полей недействительны",
  });

  const res = commitWrite(db, {
    validate: () => ({ draftId }),
    mutate: (tx) => {
      tx.update(followUpDrafts)
        .set({
          cadenceStage,
          anchorAt: anchor,
          summary: patch.summary ?? row.summary,
          painsLossesJson: patch.painsLosses ? jsonOrNull(patch.painsLosses) : row.painsLossesJson,
          agreedItemsJson: patch.agreedItems ? jsonOrNull(patch.agreedItems) : row.agreedItemsJson,
          openItemsJson: patch.openItems ? jsonOrNull(patch.openItems) : row.openItemsJson,
          nextStep: patch.nextStep ?? row.nextStep,
          clientAsksJson: patch.clientAsks ? jsonOrNull(patch.clientAsks) : row.clientAsksJson,
          ownerName: patch.ownerName ?? row.ownerName,
          dueDate: patch.dueDate ?? row.dueDate,
          sendTiming: patch.sendTiming ?? row.sendTiming,
          // контент изменился → прежний unsafe-вердикт недействителен, требуется пересканировать.
          unsafePromiseStatus: "unchecked",
          unsafeRiskCodesJson: null,
          updatedAt: now,
        })
        .where(eq(followUpDrafts.id, draftId))
        .run();
      tx.update(deals).set({ followUpStatus: cadenceStage, updatedAt: now }).where(eq(deals.id, row.dealId)).run();
    },
    audit: {
      actorUserId: user.id,
      action: "follow_up.update",
      entityType: "follow_up_draft",
      entityId: draftId,
      oldValueSummary: `cadence=${row.cadenceStage}`,
      newValueSummary: `cadence=${cadenceStage} (unsafe-статус сброшен → пересканировать)`,
      reason: "Обновлён черновик письма",
    },
    analytics: {
      eventName: "follow_up_draft_created",
      userId: user.id,
      dealId: row.dealId,
      entityType: "follow_up_draft",
      entityId: draftId,
      payload: { cadence_stage: cadenceStage, updated: "true" },
    },
  });

  return { ok: true, id: draftId, cadenceStage, auditId: res.auditId };
}

/** Содержимое черновика как FollowUpContent (для скана/полноты/предупреждений). */
export function draftToContent(row: FollowUpDraft): FollowUpContent {
  const parse = (j: string | null): string[] => {
    if (!j) return [];
    try {
      const v = JSON.parse(j);
      return Array.isArray(v) ? v.map((x) => String(x)) : [];
    } catch {
      return [];
    }
  };
  return {
    summary: row.summary,
    painsLosses: parse(row.painsLossesJson),
    agreedItems: parse(row.agreedItemsJson),
    openItems: parse(row.openItemsJson),
    nextStep: row.nextStep,
    clientAsks: parse(row.clientAsksJson),
    ownerName: row.ownerName,
    dueDate: row.dueDate,
    sendTiming: row.sendTiming,
  };
}

export interface ScanFollowUpResult {
  ok: true;
  decision: UnsafeDecision;
  riskCodes: string[];
  aiActionLogId: string;
  approvalIdsCreated: string[];
}

/**
 * Прогнать detect_unsafe_promise на черновике (S3-FU-002) и сохранить вердикт в draft.
 * unsafe_promise_status: clear | approval_required | blocked. Создаёт approval-запросы для неодобренных.
 */
export function scanFollowUpDraft(
  db: Db,
  user: CurrentUser,
  draftId: string,
  now: string = nowIso(),
): ScanFollowUpResult {
  const row = loadDraftEditable(db, user, draftId);
  const text = composeFollowUpText(draftToContent(row));

  const detected = detectUnsafePromise(db, user, {
    dealId: row.dealId,
    text,
    entityType: "follow_up_draft",
    entityId: draftId,
  });

  commitWrite(db, {
    validate: () => ({ draftId }),
    mutate: (tx) => {
      tx.update(followUpDrafts)
        .set({
          unsafePromiseStatus: detected.decision,
          unsafeRiskCodesJson: JSON.stringify(detected.riskCodes),
          aiActionLogId: detected.aiActionLogId,
          updatedAt: now,
        })
        .where(eq(followUpDrafts.id, draftId))
        .run();
    },
    audit: {
      actorUserId: user.id,
      actorType: "ai",
      action: "follow_up.unsafe_scan",
      entityType: "follow_up_draft",
      entityId: draftId,
      newValueSummary: `decision=${detected.decision}; codes=${detected.riskCodes.join(",") || "—"}`,
      reason: "Детерминированный detect_unsafe_promise по черновику письма",
    },
    analytics: {
      eventName: detected.decision === "clear" ? "ai_action_completed" : "ai_action_blocked",
      userId: user.id,
      dealId: row.dealId,
      entityType: "follow_up_draft",
      entityId: draftId,
      payload: { decision: detected.decision, ai_action_log_id: detected.aiActionLogId },
    },
  });

  return {
    ok: true,
    decision: detected.decision,
    riskCodes: detected.riskCodes,
    aiActionLogId: detected.aiActionLogId,
    approvalIdsCreated: detected.approvalIdsCreated,
  };
}

export type MarkSentResult =
  | { ok: true; id: string; auditId: string }
  | { ok: false; reason: "unsafe_blocked" | "approval_required" | "not_scanned" | "incomplete"; missing?: string[] };

/**
 * Пометить письмо «отправлено вручную» (REQ-FU-002). НЕ отправляет наружу — ставит маркер+дату в своей БД.
 * Запрет, пока: не пройден unsafe-скан (unchecked), скан = blocked/approval_required, или контент не полон.
 */
export function markFollowUpSentManually(
  db: Db,
  user: CurrentUser,
  draftId: string,
  now: string = nowIso(),
): MarkSentResult {
  const row = loadDraftEditable(db, user, draftId);

  if (row.unsafePromiseStatus === "unchecked") return { ok: false, reason: "not_scanned" };
  if (row.unsafePromiseStatus === "blocked") return { ok: false, reason: "unsafe_blocked" };
  if (row.unsafePromiseStatus === "approval_required") return { ok: false, reason: "approval_required" };

  const completeness = evaluateCompleteness(draftToContent(row));
  if (!completeness.complete) return { ok: false, reason: "incomplete", missing: completeness.missing };

  const res = commitWrite(db, {
    validate: () => ({ draftId }),
    mutate: (tx) => {
      tx.update(followUpDrafts)
        .set({ status: "sent_manually", sentManuallyAt: now, updatedAt: now })
        .where(eq(followUpDrafts.id, draftId))
        .run();
      tx.update(deals).set({ followUpStatus: "sent_manually", updatedAt: now }).where(eq(deals.id, row.dealId)).run();
    },
    audit: {
      actorUserId: user.id,
      action: "follow_up.mark_sent_manually",
      entityType: "follow_up_draft",
      entityId: draftId,
      oldValueSummary: row.status,
      newValueSummary: "sent_manually",
      reason: "Пользователь отправил письмо вне приложения и поставил маркер (внешней отправки нет, QA-RB-004)",
    },
    analytics: {
      eventName: "follow_up_marked_sent_manual",
      userId: user.id,
      dealId: row.dealId,
      entityType: "follow_up_draft",
      entityId: draftId,
      payload: { cadence_stage: row.cadenceStage },
    },
  });

  return { ok: true, id: draftId, auditId: res.auditId };
}

/** Список черновиков писем сделки (read). Свежие — первыми. */
export function listFollowUpDrafts(db: Db, user: CurrentUser, dealId: string): FollowUpDraft[] {
  const deal = loadVisibleDeal(db, user, dealId);
  if (!deal || !canViewDeal(user, { ownerUserId: deal.ownerUserId })) {
    throw new EntityAccessError("deal", dealId);
  }
  return db
    .select()
    .from(followUpDrafts)
    .where(eq(followUpDrafts.dealId, dealId))
    .orderBy(desc(followUpDrafts.createdAt))
    .all();
}

/** Должно ли письмо предупреждать о качестве (Should, REQ-FU-005) — для UI. */
export function draftWarnings(row: FollowUpDraft) {
  return followUpWarnings(draftToContent(row));
}
