// S6-HARD-001 (Sprint 6 / M7) — модель просмотра логов аудита/ИИ. ЧИСТАЯ (без БД/React): права
// доступа + безопасная (отредактированная) проекция строк. Источник правды по приватности —
// redaction (S0-FND-007). UI и сервис показывают ТОЛЬКО эти проекции (REQ-SEC-006, QA-AUDIT-006,
// QA-RB-006): отредактированные сводки/статус/риск/сущность — НИКОГДА сырой промпт/секрет/PII/трейс.

import type { Role } from "../auth/roles";
import { redact } from "../privacy";

/**
 * Объём логов для роли (REQ-SEC-006 «Own summary; Head all/team; Admin; Content Owner library logs»):
 * - admin / head_of_sales / founder → все записи;
 * - sales (manager/experienced) → только свои (actor/user === self);
 * - content_owner → только логи Базы знаний (entityType library*);
 * - delivery → нет доступа (приватные логи закрыты — QA-RB-006 «Delivery denied private logs»).
 */
export type AuditScope = "all" | "own" | "library" | "none";

const LEADERSHIP: Role[] = ["head_of_sales", "founder"];
const SALES: Role[] = ["sales_manager", "experienced_sales_manager"];

export function auditScopeFor(role: Role): AuditScope {
  if (role === "admin" || LEADERSHIP.includes(role)) return "all";
  if (SALES.includes(role)) return "own";
  if (role === "content_owner") return "library";
  return "none"; // delivery и прочие — приватные логи закрыты
}

/** Относится ли запись к Базе знаний (для content_owner-объёма). */
export function isLibraryEntity(entityType: string | null | undefined): boolean {
  if (!entityType) return false;
  return entityType.toLowerCase().includes("library");
}

/** Безопасная (отредактированная) строка человеческого/системного аудита для UI. */
export interface SafeAuditEntry {
  kind: "audit";
  id: string;
  createdAt: string;
  actorType: string;
  /** Доменное действие, напр. handoff.mark_ready / coaching_task.assign (реальные записи Ф1/Ф2). */
  action: string;
  entityType: string;
  entityId: string;
  /** Уже отредактированные сводки (повторная редакция — defense-in-depth, идемпотентна). */
  oldValueSummary: string | null;
  newValueSummary: string | null;
  reason: string | null;
  privacyClass: string;
}

/** Безопасная (отредактированная) строка ИИ-действия для UI. БЕЗ сырого промпта/ввода. */
export interface SafeAiEntry {
  kind: "ai";
  id: string;
  createdAt: string;
  actionType: string;
  status: string;
  entityType: string | null;
  entityId: string | null;
  /** Отредактированная сводка вывода (не сырьё). */
  outputSummary: string | null;
  blockedReason: string | null;
  /** 0..100 или null. */
  confidence: number | null;
  /** Кол-во риск-флагов (без их сырого текста на верхнем уровне списка). */
  riskFlagCount: number;
  humanReviewRequired: boolean;
}

export type SafeLogEntry = SafeAuditEntry | SafeAiEntry;

/** Сырая строка audit_logs (поля, которые читает сервис). */
export interface AuditRowLike {
  id: string;
  createdAt: string;
  actorType: string;
  actorUserId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  oldValueSummary: string | null;
  newValueSummary: string | null;
  reason: string | null;
  privacyClass: string;
}

/** Сырая строка ai_action_logs (поля, которые читает сервис). */
export interface AiRowLike {
  id: string;
  createdAt: string;
  actionType: string;
  status: string;
  entityType: string | null;
  entityId: string | null;
  outputSummary: string | null;
  blockedReason: string | null;
  confidence: number | null;
  riskFlagsJson: string | null;
  humanReviewRequired: number;
}

function red(s: string | null): string | null {
  if (s == null || s === "") return null;
  return redact(s).text || null;
}

function riskCount(json: string | null): number {
  if (!json) return 0;
  try {
    const v = JSON.parse(json);
    return Array.isArray(v) ? v.length : 0;
  } catch {
    return 0;
  }
}

/**
 * Проекция audit-строки в безопасную для UI форму. Все человекочитаемые поля ещё раз проходят
 * redaction (идемпотентно поверх write-time редакции — гарантия «никакого сырья в UI», даже если
 * строку вставил путь в обход commitWrite).
 */
export function toSafeAuditEntry(row: AuditRowLike): SafeAuditEntry {
  return {
    kind: "audit",
    id: row.id,
    createdAt: row.createdAt,
    actorType: row.actorType,
    action: row.action,
    entityType: row.entityType,
    entityId: row.entityId,
    oldValueSummary: red(row.oldValueSummary),
    newValueSummary: red(row.newValueSummary),
    reason: red(row.reason),
    privacyClass: row.privacyClass,
  };
}

/** Проекция ai-строки в безопасную для UI форму. Сырой ввод/промпт НЕ переносится. */
export function toSafeAiEntry(row: AiRowLike): SafeAiEntry {
  return {
    kind: "ai",
    id: row.id,
    createdAt: row.createdAt,
    actionType: row.actionType,
    status: row.status,
    entityType: row.entityType,
    entityId: row.entityId,
    outputSummary: red(row.outputSummary),
    blockedReason: red(row.blockedReason),
    confidence: row.confidence ?? null,
    riskFlagCount: riskCount(row.riskFlagsJson),
    humanReviewRequired: row.humanReviewRequired === 1,
  };
}
