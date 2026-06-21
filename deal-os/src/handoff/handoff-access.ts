// S6-HAND-003/004 (Sprint 6 / M7) — СЕРВЕРНАЯ граница Delivery. Источник: Functional REQ-HAND-003
// (Delivery видит approved/review-ready handoff + delivery-заметки, НЕ приватные коуч-заметки/сырые
// ИИ-логи), R-028, QA-SEC-003. Граница в данных (что отдаём), не в UI.
//
// Проекция Delivery СОДЕРЖИТ только курированный контент передачи + delivery-заметки. Она НЕ собирает
// и физически не возвращает coaching_tasks, ai_action_logs, discovery-заметки или внутренние поля сделки
// (риск-причины и т.п.). Негативная гарантия проверяется в s6-delivery-boundary.test.ts.

import { desc, eq } from "drizzle-orm";
import type { Db } from "../db/client";
import { deals, deliveryNotes, handoffs } from "../db/schema";
import { commitWrite } from "../data/write-helper";
import { EntityAccessError, type CurrentUser } from "../auth/entity-guard";
import { assignCoachingTask } from "../coaching/coaching-service";

/** Статусы, при которых передача видна Delivery (review-ready/approved). draft — НЕ виден. */
export const DELIVERY_VISIBLE_STATUSES = ["ready", "accepted", "needs_revision"] as const;

export function isDeliveryVisible(status: string): boolean {
  return (DELIVERY_VISIBLE_STATUSES as readonly string[]).includes(status);
}

/** Курированная проекция передачи для Delivery (только контент передачи — без приватных внутренностей). */
export interface DeliveryHandoffProjection {
  handoffId: string;
  dealId: string;
  companyName: string;
  status: string;
  completenessScore: number | null;
  businessProblem: string | null;
  desiredResult: string | null;
  currentProcess: string | null;
  whereProcessBreaks: string | null;
  usersJson: string | null;
  toolsJson: string | null;
  integrations: string | null;
  dataNotes: string | null;
  securityLegalNotes: string | null;
  timeline: string | null;
  budgetStatus: string | null;
  promised: string | null;
  mustNotBePromised: string | null;
  risksUnknownsJson: string | null;
  agreedNextStep: string | null;
  materialsSentJson: string | null;
}

export interface DeliveryNoteView {
  id: string;
  note: string | null;
  noteType: string;
  status: string;
  createdAt: string;
}

export type DeliveryHandoffView =
  | { accessible: true; handoff: DeliveryHandoffProjection; notes: DeliveryNoteView[] }
  | { accessible: false; reason: string };

/** Дружелюбное permission-limited сообщение (без утечки контента). */
const PERMISSION_LIMITED_MESSAGE =
  "Вы видите только одобренную передачу. Коучинг-заметки и внутренние материалы доступны менеджеру.";

function projectForDelivery(
  h: typeof handoffs.$inferSelect,
  companyName: string,
): DeliveryHandoffProjection {
  return {
    handoffId: h.id,
    dealId: h.dealId,
    companyName,
    status: h.status,
    completenessScore: h.completenessScore,
    businessProblem: h.businessProblem,
    desiredResult: h.desiredResult,
    currentProcess: h.currentProcess,
    whereProcessBreaks: h.whereProcessBreaks,
    usersJson: h.usersJson,
    toolsJson: h.toolsJson,
    integrations: h.integrations,
    dataNotes: h.dataNotes,
    securityLegalNotes: h.securityLegalNotes,
    timeline: h.timeline,
    budgetStatus: h.budgetStatus,
    promised: h.promised,
    mustNotBePromised: h.mustNotBePromised,
    risksUnknownsJson: h.risksUnknownsJson,
    agreedNextStep: h.agreedNextStep,
    materialsSentJson: h.materialsSentJson,
  };
}

/**
 * Delivery-проекция передачи по сделке. Доступно ролям delivery/leadership/admin.
 * Недоступно/нет ready-передачи → { accessible:false } (дружелюбный permission-limited, не 404/пусто).
 * НИКОГДА не возвращает coaching/ai-logs/discovery — только курированный контент + delivery-заметки.
 */
export function loadDeliveryHandoffView(db: Db, user: CurrentUser, dealId: string): DeliveryHandoffView {
  // Delivery — целевая роль; leadership/admin тоже могут смотреть delivery-проекцию.
  const allowed =
    user.role === "delivery" ||
    user.role === "head_of_sales" ||
    user.role === "founder" ||
    user.role === "admin";
  if (!allowed) return { accessible: false, reason: PERMISSION_LIMITED_MESSAGE };

  const handoff = db.select().from(handoffs).where(eq(handoffs.id, `handoff_${dealId}`)).all()[0];
  if (!handoff || !isDeliveryVisible(handoff.status)) {
    return { accessible: false, reason: PERMISSION_LIMITED_MESSAGE };
  }

  const dealRow = db.select({ companyName: deals.companyName }).from(deals).where(eq(deals.id, dealId)).all()[0];
  const notes = db
    .select()
    .from(deliveryNotes)
    .where(eq(deliveryNotes.handoffId, handoff.id))
    .orderBy(desc(deliveryNotes.createdAt))
    .all()
    .map((n) => ({ id: n.id, note: n.note, noteType: n.noteType, status: n.status, createdAt: n.createdAt }));

  return {
    accessible: true,
    handoff: projectForDelivery(handoff, dealRow?.companyName ?? "—"),
    notes,
  };
}

function assertDeliveryWriter(user: CurrentUser): void {
  const allowed =
    user.role === "delivery" ||
    user.role === "head_of_sales" ||
    user.role === "founder" ||
    user.role === "admin";
  if (!allowed) throw new EntityAccessError("handoff", "delivery_note");
}

function loadDeliveryVisibleHandoff(db: Db, handoffId: string) {
  const handoff = db.select().from(handoffs).where(eq(handoffs.id, handoffId)).all()[0];
  if (!handoff || !isDeliveryVisible(handoff.status)) {
    throw new EntityAccessError("handoff", handoffId);
  }
  return handoff;
}

/** Добавить delivery-заметку к видимой передаче (read + add note, REQ-HAND-003). */
export function addDeliveryNote(
  db: Db,
  user: CurrentUser,
  handoffId: string,
  note: string,
): { ok: true; id: string } {
  assertDeliveryWriter(user);
  loadDeliveryVisibleHandoff(db, handoffId);
  const id = `dnote_${handoffId}_${Math.random().toString(36).slice(2, 8)}`;

  commitWrite(db, {
    validate: () => {
      if (!note || note.trim().length === 0) throw new Error("empty_note");
      return { id };
    },
    mutate: (tx) => {
      tx.insert(deliveryNotes)
        .values({ id, handoffId, authorUserId: user.id, note, noteType: "note", status: "open" })
        .run();
    },
    audit: {
      actorUserId: user.id,
      action: "delivery_note.add",
      entityType: "delivery_note",
      entityId: id,
      newValueSummary: note,
    },
    analytics: {
      eventName: "delivery_note_added",
      userId: user.id,
      entityType: "delivery_note",
      entityId: id,
      payload: { note_type: "note" },
    },
  });
  return { ok: true, id };
}

/**
 * Delivery помечает проблему качества передачи (REQ-HAND-004): создаёт quality_issue delivery-заметку
 * И коуч-задачу (handoff_quality) на владельца сделки. БЕЗ тихой мутации сделки (QA-RB-005).
 */
export function flagHandoffQuality(
  db: Db,
  user: CurrentUser,
  handoffId: string,
  reason: string,
): { ok: true; noteId: string; coachingTaskId: string | null } {
  assertDeliveryWriter(user);
  const handoff = loadDeliveryVisibleHandoff(db, handoffId);
  const dealRow = db.select({ ownerUserId: deals.ownerUserId }).from(deals).where(eq(deals.id, handoff.dealId)).all()[0];

  const noteId = `dnote_${handoffId}_${Math.random().toString(36).slice(2, 8)}`;
  commitWrite(db, {
    validate: () => {
      if (!reason || reason.trim().length === 0) throw new Error("empty_reason");
      return { id: noteId };
    },
    mutate: (tx) => {
      tx.insert(deliveryNotes)
        .values({ id: noteId, handoffId, authorUserId: user.id, note: reason, noteType: "quality_issue", status: "open" })
        .run();
    },
    audit: {
      actorUserId: user.id,
      action: "delivery_note.flag_quality",
      entityType: "delivery_note",
      entityId: noteId,
      newValueSummary: reason,
      reason: "Delivery отметил проблему качества передачи",
    },
    analytics: {
      eventName: "handoff_quality_flagged",
      userId: user.id,
      dealId: handoff.dealId,
      entityType: "delivery_note",
      entityId: noteId,
      payload: { note_type: "quality_issue" },
    },
  });

  // Источник coaching task — quality issue (drill source link, REQ-HAND-004 → REQ-MGR-004).
  let coachingTaskId: string | null = null;
  if (dealRow?.ownerUserId) {
    const res = assignCoachingTask(db, user, {
      assignedToUserId: dealRow.ownerUserId,
      dealId: handoff.dealId,
      reviewId: noteId,
      taskType: "handoff_quality",
      title: "Доработать качество передачи по замечанию Delivery",
      reason,
    });
    if (res.ok) coachingTaskId = res.id;
  }

  return { ok: true, noteId, coachingTaskId };
}
