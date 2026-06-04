// S4-TRN-003 (Sprint 4 / M5, AC8) — интервальные повторения (spaced review) + состояние overdue.
// Источник: Functional REQ-TRAIN-005 (интервалы 1/3/7/14/30 + overdue_review), §9.7.
//
// ДЕТЕРМИНИРОВАННО по времени запроса (`now`) — БЕЗ фоновых задач/cron (как протухание approvals
// D-033). Состояние повторения вычисляется сравнением даты срока (due_at) с `now`; завершение
// повторения планирует следующий интервал. Запись — через central write helper (commitWrite).

import { randomUUID } from "node:crypto";
import { and, asc, eq } from "drizzle-orm";
import { scheduledReviewItems } from "../db/schema";
import { commitWrite } from "../data/write-helper";
import type { Db } from "../db/client";

/** Канонические интервалы повторения (дни), REQ-TRAIN-005. */
export const REVIEW_INTERVALS = [1, 3, 7, 14, 30] as const;
export type ReviewInterval = (typeof REVIEW_INTERVALS)[number];

/** Состояние повторения относительно `now` (детерминированно по дате срока). */
export type ReviewState = "scheduled" | "due_today" | "overdue_review" | "completed";

/** Следующий интервал в последовательности (последний 30 остаётся 30). */
export function nextInterval(current: number | null | undefined): ReviewInterval {
  if (current == null) return REVIEW_INTERVALS[0];
  const idx = REVIEW_INTERVALS.indexOf(current as ReviewInterval);
  if (idx < 0) return REVIEW_INTERVALS[0];
  return REVIEW_INTERVALS[Math.min(idx + 1, REVIEW_INTERVALS.length - 1)];
}

/** ISO-дата (полночь UTC) через `days` от `now`. Срок повторения хранится как дата. */
export function dueDateFrom(now: string, days: number): string {
  const base = Date.parse(now);
  const ms = Number.isNaN(base) ? Date.parse("1970-01-01T00:00:00.000Z") : base;
  return new Date(ms + days * 24 * 60 * 60 * 1000).toISOString();
}

/** Дата-часть ISO (YYYY-MM-DD) — для сравнения по дню (детерминированно, без таймзон). */
function dayOf(iso: string): string {
  return iso.slice(0, 10);
}

/** Состояние повторения по статусу строки и сроку относительно `now`. */
export function reviewStateOf(
  item: { status: string; dueAt: string | null; completedAt?: string | null },
  now: string,
): ReviewState {
  if (item.status === "completed" || item.completedAt) return "completed";
  if (!item.dueAt) return "scheduled";
  const due = dayOf(item.dueAt);
  const today = dayOf(now);
  if (due < today) return "overdue_review";
  if (due === today) return "due_today";
  return "scheduled";
}

export interface ScheduleReviewInput {
  userId: string;
  sourceType: string; // напр. "learning_module"
  sourceId: string;
  /** Интервал в днях (по умолчанию первый — 1). */
  intervalDays?: number;
  /** Точка отсчёта (срок = now + interval). */
  now: string;
  id?: string;
}

/** Запланировать повторение (status=scheduled, due_at = now + interval). */
export function scheduleReview(db: Db, input: ScheduleReviewInput): string {
  const id = input.id ?? randomUUID();
  const interval = input.intervalDays ?? REVIEW_INTERVALS[0];
  const dueAt = dueDateFrom(input.now, interval);
  commitWrite(db, {
    validate: () => input,
    mutate: (tx) => {
      tx.insert(scheduledReviewItems)
        .values({
          id,
          userId: input.userId,
          sourceType: input.sourceType,
          sourceId: input.sourceId,
          dueAt,
          status: "scheduled",
          reviewIntervalDays: interval,
        })
        .run();
    },
    audit: {
      actorUserId: input.userId,
      action: "training.review.schedule",
      entityType: "scheduled_review_item",
      entityId: id,
      newValueSummary: `${input.sourceType}:${input.sourceId} @ +${interval}d`,
    },
    analytics: {
      eventName: "review_scheduled",
      userId: input.userId,
      entityType: "scheduled_review_item",
      entityId: id,
      payload: { source_type: input.sourceType, interval_days: interval },
    },
  });
  return id;
}

export interface ReviewItemView {
  id: string;
  sourceType: string | null;
  sourceId: string | null;
  dueAt: string | null;
  intervalDays: number | null;
  state: ReviewState;
}

export interface ReviewQueue {
  overdue: ReviewItemView[];
  dueToday: ReviewItemView[];
  upcoming: ReviewItemView[];
  counts: { overdue: number; dueToday: number; upcoming: number };
}

/** Очередь повторений пользователя на момент `now` (overdue / due today / upcoming). */
export function listReviews(db: Db, userId: string, now: string): ReviewQueue {
  const rows = db
    .select()
    .from(scheduledReviewItems)
    .where(eq(scheduledReviewItems.userId, userId))
    .orderBy(asc(scheduledReviewItems.dueAt))
    .all();

  const overdue: ReviewItemView[] = [];
  const dueToday: ReviewItemView[] = [];
  const upcoming: ReviewItemView[] = [];
  for (const r of rows) {
    const state = reviewStateOf(r, now);
    if (state === "completed") continue;
    const view: ReviewItemView = {
      id: r.id,
      sourceType: r.sourceType,
      sourceId: r.sourceId,
      dueAt: r.dueAt,
      intervalDays: r.reviewIntervalDays,
      state,
    };
    if (state === "overdue_review") overdue.push(view);
    else if (state === "due_today") dueToday.push(view);
    else upcoming.push(view);
  }
  return {
    overdue,
    dueToday,
    upcoming,
    counts: { overdue: overdue.length, dueToday: dueToday.length, upcoming: upcoming.length },
  };
}

export interface CompleteReviewInput {
  itemId: string;
  userId: string;
  now: string;
  /** Не планировать следующий интервал (последний модуль / отказ). */
  noFollowUp?: boolean;
}

export interface CompleteReviewResult {
  completedId: string;
  nextReviewId: string | null;
  nextIntervalDays: number | null;
}

/**
 * Закрыть повторение: status=completed + (если не последнее) запланировать СЛЕДУЮЩИЙ интервал.
 * Активный шаг (не «чтение») — закрытие повторения зачитывается как active check (REQ-TRAIN-002).
 */
export function completeReview(db: Db, input: CompleteReviewInput): CompleteReviewResult {
  const item = db
    .select()
    .from(scheduledReviewItems)
    .where(eq(scheduledReviewItems.id, input.itemId))
    .all()[0];
  if (!item) throw new Error("review_item_not_found");
  if (item.userId !== input.userId) throw new Error("review_item_wrong_user");

  commitWrite(db, {
    validate: () => item,
    mutate: (tx) => {
      tx.update(scheduledReviewItems)
        .set({ status: "completed", completedAt: input.now, updatedAt: input.now })
        .where(eq(scheduledReviewItems.id, input.itemId))
        .run();
    },
    audit: {
      actorUserId: input.userId,
      action: "training.review.complete",
      entityType: "scheduled_review_item",
      entityId: input.itemId,
      oldValueSummary: item.status,
      newValueSummary: "completed",
    },
    analytics: {
      eventName: "review_completed",
      userId: input.userId,
      entityType: "scheduled_review_item",
      entityId: input.itemId,
      payload: { source_type: item.sourceType, interval_days: item.reviewIntervalDays },
    },
  });

  if (input.noFollowUp) return { completedId: input.itemId, nextReviewId: null, nextIntervalDays: null };

  const next = nextInterval(item.reviewIntervalDays);
  // Последний интервал (30) и текущий уже 30 → не плодим бесконечно; иначе планируем следующий.
  if (item.reviewIntervalDays === REVIEW_INTERVALS[REVIEW_INTERVALS.length - 1]) {
    return { completedId: input.itemId, nextReviewId: null, nextIntervalDays: null };
  }
  const nextReviewId = scheduleReview(db, {
    userId: input.userId,
    sourceType: item.sourceType ?? "learning_module",
    sourceId: item.sourceId ?? input.itemId,
    intervalDays: next,
    now: input.now,
  });
  return { completedId: input.itemId, nextReviewId, nextIntervalDays: next };
}

/** Есть ли активное (не completed) повторение, связанное с источником — для проверки модуля. */
export function hasCompletedReviewFor(
  db: Db,
  userId: string,
  sourceId: string,
): boolean {
  const rows = db
    .select({ status: scheduledReviewItems.status })
    .from(scheduledReviewItems)
    .where(
      and(eq(scheduledReviewItems.userId, userId), eq(scheduledReviewItems.sourceId, sourceId)),
    )
    .all();
  return rows.some((r) => r.status === "completed");
}
