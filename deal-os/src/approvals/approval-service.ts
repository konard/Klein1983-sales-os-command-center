// S0-FND-009 — approval schema/lifecycle на уровне данных (AC10). Источники: Architecture Data
// Spec §9.3 (lifecycle), AI Actions & Guardrails §16 (approval triggers/reviewers), pre-entry
// decisions узлы 4-5.
//
// AC10:
//  - РАЗЛИЧАЕТ категории: price/timeline/scope/legal/commercial/security (решает Head/Founder)
//    vs library (решает Content Owner) — узел 5 / DEC-P8-003.
//  - privacy raw-storage = OFF по умолчанию (узел 4 / DEC-P8-005): proposed value хранится как
//    redacted summary, не сырьём.
//  - request / decide / revoke + value snapshot (не булев) + AuditLog (§9.3 «Approval writes audit»).
//  - AI может ЗАПРОСИТЬ approval, но НЕ решает (§9.3) — decide требует человеческую роль-ревьюера.
//
// Запись идёт ТОЛЬКО через central write helper (Ф4): validate→redact→tx→AuditLog→AnalyticsEvent.

import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { approvals } from "../db/schema";
import { commitWrite } from "../data/write-helper";
import { redact } from "../privacy";
import type { Db } from "../db/client";
import type { Role } from "../auth/roles";

export const APPROVAL_TYPES = [
  "price",
  "timeline",
  "scope",
  "legal",
  "commercial",
  "security",
  "library",
] as const;
export type ApprovalType = (typeof APPROVAL_TYPES)[number];

export type ApprovalCategory = "commercial" | "library";
export type ApprovalDecision = "approved" | "rejected" | "changes_requested";

/** Узел 4 (DEC-P8-005): сырьё approvals не хранится — только redacted summary/snapshot. */
export const RAW_STORAGE_DEFAULT = false;

const LIBRARY_TYPES: ApprovalType[] = ["library"];

export function approvalCategory(type: ApprovalType): ApprovalCategory {
  return LIBRARY_TYPES.includes(type) ? "library" : "commercial";
}

/** Узел 5 (DEC-P8-003): какие роли вправе РЕШАТЬ данную категорию. */
export function reviewerRolesFor(type: ApprovalType): Role[] {
  return approvalCategory(type) === "library"
    ? ["content_owner", "admin"]
    : ["head_of_sales", "founder", "admin"];
}

export function canDecide(role: Role, type: ApprovalType): boolean {
  return reviewerRolesFor(type).includes(role);
}

function nowIso(): string {
  return new Date().toISOString();
}

function isApprovalType(v: string): v is ApprovalType {
  return (APPROVAL_TYPES as readonly string[]).includes(v);
}

export interface RequestApprovalInput {
  entityType: string;
  entityId: string;
  fieldKey?: string | null;
  approvalType: ApprovalType;
  requestedByUserId: string;
  assignedToUserId?: string | null;
  requestReason?: string | null;
  /** Уже summary, не сырьё. По умолчанию редактируется (raw-storage off, узел 4). */
  proposedValueSummary?: string | null;
  /** Намеренно сохранить как есть (требует явного opt-in). */
  storeRaw?: boolean;
}

/** Создать запрос approval (status=requested). Возвращает id. */
export function requestApproval(db: Db, input: RequestApprovalInput): string {
  const id = randomUUID();
  const storeRaw = input.storeRaw ?? RAW_STORAGE_DEFAULT;
  const proposed =
    input.proposedValueSummary == null
      ? null
      : storeRaw
        ? input.proposedValueSummary
        : redact(input.proposedValueSummary).text;

  commitWrite(db, {
    validate: () => {
      if (!isApprovalType(input.approvalType)) {
        throw new Error(`unknown approval_type: ${input.approvalType}`);
      }
      return input;
    },
    mutate: (tx) => {
      tx.insert(approvals)
        .values({
          id,
          entityType: input.entityType,
          entityId: input.entityId,
          fieldKey: input.fieldKey ?? null,
          approvalType: input.approvalType,
          requestedByUserId: input.requestedByUserId,
          assignedToUserId: input.assignedToUserId ?? null,
          status: "requested",
          requestReason: input.requestReason ?? null,
          proposedValueSummary: proposed,
        })
        .run();
    },
    audit: {
      actorUserId: input.requestedByUserId,
      action: "approval.request",
      entityType: "approval",
      entityId: id,
      newValueSummary: input.requestReason ?? null,
    },
    analytics: {
      eventName: "approval_requested",
      userId: input.requestedByUserId,
      entityType: "approval",
      entityId: id,
      payload: { approval_type: input.approvalType, category: approvalCategory(input.approvalType) },
    },
  });

  return id;
}

export interface DecideApprovalInput {
  approvalId: string;
  decider: { id: string; role: Role };
  decision: ApprovalDecision;
  /** Снимок утверждённого значения (структурный, не булев) — пишется при approved. */
  approvedValueSnapshot?: unknown;
  /**
   * Срок годности approved (D-033): задаётся ПРИ ВЫДАЧЕ. null/undefined → бессрочный.
   * Применяется только к decision=approved; для остальных решений игнорируется.
   * Предикат «активный approval» (approval-status.ts) учитывает истечение детерминированно.
   */
  expiresAt?: string | null;
  reason?: string | null;
}

/**
 * Решить approval по роли-ревьюеру (§9.3). Только из requested|changes_requested.
 * approved → пишет approved_value_snapshot. Запрещено для не-ревьюерской роли (узел 5)
 * и для AI (decide вызывается только с человеческой ролью — AI лишь request/recommend).
 */
export function decideApproval(db: Db, input: DecideApprovalInput): void {
  const appr = db.select().from(approvals).where(eq(approvals.id, input.approvalId)).all()[0];

  commitWrite(db, {
    validate: () => {
      if (!appr) throw new Error("approval_not_found");
      if (appr.status !== "requested" && appr.status !== "changes_requested") {
        throw new Error(`cannot decide from status ${appr.status}`);
      }
      if (!canDecide(input.decider.role, appr.approvalType as ApprovalType)) {
        throw new Error(
          `reviewer_role_not_allowed: ${input.decider.role} cannot decide ${appr.approvalType}`,
        );
      }
      return appr;
    },
    mutate: (tx) => {
      const snapshot =
        input.decision === "approved"
          ? JSON.stringify(
              input.approvedValueSnapshot ?? { value_summary: appr.proposedValueSummary ?? null },
            )
          : null;
      tx.update(approvals)
        .set({
          status: input.decision,
          decidedByUserId: input.decider.id,
          decidedAt: nowIso(),
          approvedValueSnapshot: snapshot,
          // Срок годности — только при выдаче (approved); иначе сбрасывается (D-033).
          expiresAt: input.decision === "approved" ? (input.expiresAt ?? null) : null,
          updatedAt: nowIso(),
        })
        .where(eq(approvals.id, input.approvalId))
        .run();
    },
    audit: {
      actorUserId: input.decider.id,
      action: `approval.${input.decision}`,
      entityType: "approval",
      entityId: input.approvalId,
      oldValueSummary: appr?.status ?? null,
      newValueSummary: input.decision,
      reason: input.reason ?? null,
    },
    analytics: {
      eventName: "approval_decided",
      userId: input.decider.id,
      entityType: "approval",
      entityId: input.approvalId,
      payload: {
        approval_type: appr?.approvalType ?? null,
        decision: input.decision,
        decided_by_role: input.decider.role,
      },
    },
  });
}

export interface RevokeApprovalInput {
  approvalId: string;
  by: { id: string; role: Role };
  reason?: string | null;
}

/** Отозвать ранее утверждённый approval (§9.3 revoked). Требует роль-ревьюера. */
export function revokeApproval(db: Db, input: RevokeApprovalInput): void {
  const appr = db.select().from(approvals).where(eq(approvals.id, input.approvalId)).all()[0];

  commitWrite(db, {
    validate: () => {
      if (!appr) throw new Error("approval_not_found");
      if (!canDecide(input.by.role, appr.approvalType as ApprovalType)) {
        throw new Error("reviewer_role_not_allowed");
      }
      return appr;
    },
    mutate: (tx) => {
      tx.update(approvals)
        .set({ status: "revoked", decidedByUserId: input.by.id, decidedAt: nowIso(), updatedAt: nowIso() })
        .where(eq(approvals.id, input.approvalId))
        .run();
    },
    audit: {
      actorUserId: input.by.id,
      action: "approval.revoke",
      entityType: "approval",
      entityId: input.approvalId,
      oldValueSummary: appr?.status ?? null,
      newValueSummary: "revoked",
      reason: input.reason ?? null,
    },
    analytics: {
      eventName: "approval_decided",
      userId: input.by.id,
      entityType: "approval",
      entityId: input.approvalId,
      payload: { approval_type: appr?.approvalType ?? null, decision: "revoked" },
    },
  });
}

/**
 * QA-PROP-008 (§9.3): изменение утверждённого поля инвалидирует активные approvals этого поля.
 * Системное действие (actor=system), без роли. Возвращает id отозванных approvals.
 */
export function invalidateApprovalsForField(
  db: Db,
  args: { entityType: string; entityId: string; fieldKey?: string | null; reason?: string | null },
): string[] {
  const active = db
    .select()
    .from(approvals)
    .where(
      and(
        eq(approvals.entityType, args.entityType),
        eq(approvals.entityId, args.entityId),
        args.fieldKey ? eq(approvals.fieldKey, args.fieldKey) : undefined,
        eq(approvals.status, "approved"),
      ),
    )
    .all();

  const invalidated: string[] = [];
  for (const a of active) {
    commitWrite(db, {
      validate: () => a,
      mutate: (tx) => {
        tx.update(approvals)
          .set({ status: "revoked", updatedAt: nowIso() })
          .where(eq(approvals.id, a.id))
          .run();
      },
      audit: {
        actorUserId: null,
        actorType: "system",
        action: "approval.invalidate_on_field_change",
        entityType: "approval",
        entityId: a.id,
        oldValueSummary: "approved",
        newValueSummary: "revoked",
        reason: args.reason ?? "approved field changed → re-approval required",
      },
      analytics: {
        eventName: "approval_decided",
        entityType: "approval",
        entityId: a.id,
        payload: { approval_type: a.approvalType, decision: "revoked", invalidated: true },
      },
    });
    invalidated.push(a.id);
  }
  return invalidated;
}
