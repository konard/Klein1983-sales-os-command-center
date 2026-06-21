// S6-HARD-001 (Sprint 6 / M7) — сервис просмотра логов аудита/ИИ (REQ-SEC-006, QA-AUDIT-006).
// ЧИТАТЕЛЬ поверх audit_logs / ai_action_logs: фильтр по правам (auditScopeFor) + безопасная
// (отредактированная) проекция (audit-log-model). Никаких записей. Delivery → accessible:false
// (приватные логи закрыты, QA-RB-006). Показывает реальные записи Ф1/Ф2 (handoff.mark_ready,
// coaching_task.assign), не stub.

import { desc, eq } from "drizzle-orm";
import type { Db } from "../db/client";
import { aiActionLogs, auditLogs } from "../db/schema";
import type { CurrentUser } from "../auth/current-user";
import {
  auditScopeFor,
  isLibraryEntity,
  toSafeAiEntry,
  toSafeAuditEntry,
  type AuditScope,
  type SafeAuditEntry,
  type SafeAiEntry,
} from "./audit-log-model";

const DEFAULT_LIMIT = 50;

export interface AuditLogView {
  accessible: boolean;
  scope: AuditScope;
  viewer: { name: string; role: string };
  auditEntries: SafeAuditEntry[];
  aiEntries: SafeAiEntry[];
  /** Читаемое сообщение для permission-limited/пустого состояния. */
  message: string | null;
}

/**
 * Собрать просмотр логов для пользователя. Объём — по auditScopeFor (REQ-SEC-006). Все строки
 * проходят безопасную проекцию (redaction). limit — мягкий потолок (пилот/QA).
 */
export function buildAuditLogView(
  db: Db,
  user: CurrentUser,
  limit: number = DEFAULT_LIMIT,
): AuditLogView {
  const scope = auditScopeFor(user.role);

  if (scope === "none") {
    return {
      accessible: false,
      scope,
      viewer: { name: user.name, role: user.role },
      auditEntries: [],
      aiEntries: [],
      message: "Журнал действий доступен автору записей, руководителю и администратору.",
    };
  }

  // --- audit_logs ---
  const auditQuery = db
    .select({
      id: auditLogs.id,
      createdAt: auditLogs.createdAt,
      actorType: auditLogs.actorType,
      actorUserId: auditLogs.actorUserId,
      action: auditLogs.action,
      entityType: auditLogs.entityType,
      entityId: auditLogs.entityId,
      oldValueSummary: auditLogs.oldValueSummary,
      newValueSummary: auditLogs.newValueSummary,
      reason: auditLogs.reason,
      privacyClass: auditLogs.privacyClass,
    })
    .from(auditLogs)
    .orderBy(desc(auditLogs.createdAt))
    .limit(scope === "library" ? DEFAULT_LIMIT * 4 : limit);

  let auditRows = (scope === "own"
    ? auditQuery.where(eq(auditLogs.actorUserId, user.id))
    : auditQuery
  ).all();

  // content_owner — только логи Базы знаний (фильтр по сущности на стороне приложения).
  if (scope === "library") {
    auditRows = auditRows.filter((r) => isLibraryEntity(r.entityType)).slice(0, limit);
  }

  // --- ai_action_logs ---
  const aiQuery = db
    .select({
      id: aiActionLogs.id,
      createdAt: aiActionLogs.createdAt,
      actionType: aiActionLogs.actionType,
      status: aiActionLogs.status,
      userId: aiActionLogs.userId,
      entityType: aiActionLogs.entityType,
      entityId: aiActionLogs.entityId,
      outputSummary: aiActionLogs.outputSummary,
      blockedReason: aiActionLogs.blockedReason,
      confidence: aiActionLogs.confidence,
      riskFlagsJson: aiActionLogs.riskFlagsJson,
      humanReviewRequired: aiActionLogs.humanReviewRequired,
    })
    .from(aiActionLogs)
    .orderBy(desc(aiActionLogs.createdAt))
    .limit(scope === "library" ? DEFAULT_LIMIT * 4 : limit);

  let aiRows = (scope === "own"
    ? aiQuery.where(eq(aiActionLogs.userId, user.id))
    : aiQuery
  ).all();

  if (scope === "library") {
    aiRows = aiRows.filter((r) => isLibraryEntity(r.entityType)).slice(0, limit);
  }

  const auditEntries = auditRows.map(toSafeAuditEntry);
  const aiEntries = aiRows.map(toSafeAiEntry);

  const empty = auditEntries.length === 0 && aiEntries.length === 0;
  return {
    accessible: true,
    scope,
    viewer: { name: user.name, role: user.role },
    auditEntries,
    aiEntries,
    message: empty ? "Пока нет записей в журнале." : null,
  };
}
