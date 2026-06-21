// S3-APR-001 (Sprint 3 / M4, AC6) — read-model очереди согласований ПОВЕРХ approval-service.
// СРЕЗ REQ-MGR-003 (lifecycle by role) — БЕЗ остального Manager Desk (коучинг/недельный обзор = M7).
//
// Маршрутизация ревьюера (узел 5 / DEC-P8-003): ревьюер видит ТОЛЬКО approvals своей категории —
// commercial (price/timeline/scope/legal/commercial/security) решают Head/Founder/Admin; library —
// Content Owner/Admin. Фильтр canDecide(role,type) даёт корректный per-role срез (admin видит все).
// Чтение — без мутаций; действия (approve/reject/request-changes/revoke) идут в approval-service.

import { desc } from "drizzle-orm";
import type { Db } from "../db/client";
import { approvals, users } from "../db/schema";
import type { CurrentUser } from "../auth/entity-guard";
import type { Role } from "../auth/roles";
import {
  approvalCategory,
  canDecide,
  type ApprovalCategory,
  type ApprovalType,
} from "./approval-service";
import { isApprovalActive, isApprovalExpired } from "./approval-status";

const PENDING_STATUSES = new Set(["requested", "changes_requested"]);

function isApprovalType(v: string): v is ApprovalType {
  return ["price", "timeline", "scope", "legal", "commercial", "security", "library"].includes(v);
}

export interface ApprovalQueueItem {
  id: string;
  approvalType: ApprovalType;
  category: ApprovalCategory;
  status: string;
  entityType: string;
  entityId: string;
  fieldKey: string | null;
  requestReason: string | null;
  /** Уже redacted summary (raw-storage off, узел 4) — не сырьё. */
  proposedValueSummary: string | null;
  requestedBy: string | null;
  assignedTo: string | null;
  createdAt: string;
  decidedAt: string | null;
  expiresAt: string | null;
  /** Годен для gate: approved И не истёк (D-033). */
  active: boolean;
  /** approved, но истёк по времени — нужно заново согласовать. */
  expired: boolean;
  /** В ожидании решения (requested|changes_requested). */
  isPending: boolean;
}

export interface ApprovalQueueView {
  reviewerRole: Role;
  pending: ApprovalQueueItem[];
  decided: ApprovalQueueItem[];
  counts: { pending: number; active: number; expired: number };
}

function toItem(
  r: typeof approvals.$inferSelect,
  now: string,
  nameOf: Map<string, string>,
): ApprovalQueueItem {
  const type = r.approvalType as ApprovalType;
  return {
    id: r.id,
    approvalType: type,
    category: approvalCategory(type),
    status: r.status,
    entityType: r.entityType,
    entityId: r.entityId,
    fieldKey: r.fieldKey,
    requestReason: r.requestReason,
    proposedValueSummary: r.proposedValueSummary,
    requestedBy: r.requestedByUserId ? nameOf.get(r.requestedByUserId) ?? r.requestedByUserId : null,
    assignedTo: r.assignedToUserId ? nameOf.get(r.assignedToUserId) ?? r.assignedToUserId : null,
    createdAt: r.createdAt,
    decidedAt: r.decidedAt,
    expiresAt: r.expiresAt,
    active: isApprovalActive(r, now),
    expired: r.status === "approved" && isApprovalExpired(r, now),
    isPending: PENDING_STATUSES.has(r.status),
  };
}

/**
 * Очередь согласований для текущего ревьюера. Фильтрует по роли (canDecide) — ревьюер видит только
 * approvals, которые ВПРАВЕ решать. Возвращает pending (к решению) и decided (история/активные снимки).
 * Свежие — первыми. `now` — для детерминированной проверки протухания (D-033).
 */
export function listApprovalQueue(db: Db, user: CurrentUser, now: string): ApprovalQueueView {
  const rows = db.select().from(approvals).orderBy(desc(approvals.createdAt)).all();
  const nameOf = new Map(db.select({ id: users.id, name: users.name }).from(users).all().map((u) => [u.id, u.name]));

  const visible = rows
    .filter((r) => isApprovalType(r.approvalType) && canDecide(user.role, r.approvalType as ApprovalType))
    .map((r) => toItem(r, now, nameOf));

  const pending = visible.filter((it) => it.isPending);
  const decided = visible.filter((it) => !it.isPending);

  return {
    reviewerRole: user.role,
    pending,
    decided,
    counts: {
      pending: pending.length,
      active: visible.filter((it) => it.active).length,
      expired: visible.filter((it) => it.expired).length,
    },
  };
}
