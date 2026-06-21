// S6-HAND-004 + S6-MGR-003 (Sprint 6 / M7) — коуч-задачи. Источник: Functional REQ-MGR-004,
// REQ-HAND-004, REQ-TRAIN-006 (drill source link). Все мутации — через central write helper
// (audit+analytics, событие coaching_task_assigned). Без тихой мутации сделки (QA-RB-005).
//
// ГРАНИЦА (REQ-HAND-003): Delivery НЕ читает коуч-задачи — listCoachingTasks отказывает delivery.

import { randomUUID } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import type { Db } from "../db/client";
import { coachingTasks } from "../db/schema";
import { commitWrite } from "../data/write-helper";
import { EntityAccessError, type CurrentUser } from "../auth/entity-guard";

export type CoachingTaskRow = typeof coachingTasks.$inferSelect;

export const COACHING_TASK_TYPES = [
  "deal_risk",
  "roleplay_gap",
  "follow_up_issue",
  "handoff_quality",
] as const;
export type CoachingTaskType = (typeof COACHING_TASK_TYPES)[number];

export function isCoachingTaskType(v: string): v is CoachingTaskType {
  return (COACHING_TASK_TYPES as readonly string[]).includes(v);
}

export interface AssignCoachingInput {
  assignedToUserId: string;
  dealId?: string | null;
  /** Источник задачи (deal review / manager review / handoff quality issue) — drill source link. */
  reviewId?: string | null;
  taskType: CoachingTaskType;
  title: string;
  reason?: string | null;
  dueAt?: string | null;
}

export type AssignCoachingResult =
  | { ok: true; id: string }
  | { ok: false; reason: "invalid_task_type" | "empty_title" };

/**
 * Создать коуч-задачу (low-level; вызывающий слой проверяет роль создателя).
 * Событие coaching_task_assigned. Источник (reviewId/dealId) сохраняется как drill source link.
 */
export function assignCoachingTask(
  db: Db,
  creator: CurrentUser,
  input: AssignCoachingInput,
): AssignCoachingResult {
  if (!isCoachingTaskType(input.taskType)) return { ok: false, reason: "invalid_task_type" };
  if (!input.title || input.title.trim().length === 0) return { ok: false, reason: "empty_title" };

  const id = `coaching_${randomUUID().slice(0, 12)}`;
  commitWrite(db, {
    validate: () => ({ id }),
    mutate: (tx) => {
      tx.insert(coachingTasks)
        .values({
          id,
          assignedToUserId: input.assignedToUserId,
          createdByUserId: creator.id,
          dealId: input.dealId ?? null,
          reviewId: input.reviewId ?? null,
          taskType: input.taskType,
          title: input.title,
          reason: input.reason ?? null,
          status: "assigned",
          dueAt: input.dueAt ?? null,
        })
        .run();
    },
    audit: {
      actorUserId: creator.id,
      action: "coaching_task.assign",
      entityType: "coaching_task",
      entityId: id,
      newValueSummary: `${input.taskType} → ${input.assignedToUserId}`,
      reason: input.reason ?? null,
    },
    analytics: {
      eventName: "coaching_task_assigned",
      userId: creator.id,
      dealId: input.dealId ?? null,
      entityType: "coaching_task",
      entityId: id,
      payload: { task_type: input.taskType, source: input.reviewId ? "review" : input.dealId ? "deal" : "manual" },
    },
  });

  return { ok: true, id };
}

const LEADERSHIP = ["head_of_sales", "founder"];
const MANAGER_ROLES = new Set(["head_of_sales", "founder", "admin"]);

/**
 * S6-MGR-003 — менеджер назначает коуч-задачу из источника (риск сделки / пробел ролевых / проблема
 * касания / проблема передачи), drill source link (REQ-MGR-004, REQ-TRAIN-006). Только leadership/admin.
 */
export function managerAssignCoaching(
  db: Db,
  user: CurrentUser,
  input: AssignCoachingInput,
): AssignCoachingResult {
  if (!MANAGER_ROLES.has(user.role)) {
    throw new EntityAccessError("coaching_task", "assign");
  }
  return assignCoachingTask(db, user, input);
}

/**
 * Список коуч-задач. ГРАНИЦА (REQ-HAND-003): Delivery и Content Owner — НЕ видят (EntityAccessError).
 * Leadership/Admin — все; sales — только назначенные себе.
 */
export function listCoachingTasks(
  db: Db,
  user: CurrentUser,
  filter?: { dealId?: string },
): CoachingTaskRow[] {
  if (user.role === "delivery" || user.role === "content_owner") {
    throw new EntityAccessError("coaching_task", filter?.dealId ?? "*");
  }

  const isManager = user.role === "admin" || LEADERSHIP.includes(user.role);
  const rows = db
    .select()
    .from(coachingTasks)
    .where(filter?.dealId ? eq(coachingTasks.dealId, filter.dealId) : undefined)
    .orderBy(desc(coachingTasks.createdAt))
    .all();

  // sales видит только свои назначенные задачи (defense-in-depth).
  return isManager ? rows : rows.filter((r) => r.assignedToUserId === user.id);
}

/** Отметить коуч-задачу выполненной (назначенный исполнитель / leadership / admin). */
export function completeCoachingTask(db: Db, user: CurrentUser, taskId: string): { ok: boolean } {
  const task = db.select().from(coachingTasks).where(eq(coachingTasks.id, taskId)).all()[0];
  if (!task) throw new EntityAccessError("coaching_task", taskId);
  const isManager = user.role === "admin" || LEADERSHIP.includes(user.role);
  if (!isManager && task.assignedToUserId !== user.id) {
    throw new EntityAccessError("coaching_task", taskId);
  }

  commitWrite(db, {
    validate: () => ({ taskId }),
    mutate: (tx) => {
      tx.update(coachingTasks)
        .set({ status: "completed", completedAt: new Date().toISOString(), updatedAt: new Date().toISOString() })
        .where(and(eq(coachingTasks.id, taskId), eq(coachingTasks.status, "assigned")))
        .run();
    },
    audit: {
      actorUserId: user.id,
      action: "coaching_task.complete",
      entityType: "coaching_task",
      entityId: taskId,
      oldValueSummary: task.status,
      newValueSummary: "completed",
    },
    analytics: {
      eventName: "coaching_task_assigned",
      userId: user.id,
      dealId: task.dealId,
      entityType: "coaching_task",
      entityId: taskId,
      payload: { task_type: task.taskType, completed: "true" },
    },
  });
  return { ok: true };
}
