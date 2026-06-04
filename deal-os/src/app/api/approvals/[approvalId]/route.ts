// S3-APR-001 (Sprint 3 / Ф2, AC6) — POST /api/approvals/:approvalId. Решение по согласованию:
// op=approve|reject|request_changes|revoke. Логика — в approval-service (всё через central write
// helper: validate→redact→tx→AuditLog+AnalyticsEvent). НИКАКИХ внешних отправок (QA-RB-004) —
// решение лишь меняет статус в своей БД. Право решать проверяет сервис по роли-ревьюеру (узел 5).
// Срок годности (D-033) задаётся ПРИ approve: now + DEFAULT_APPROVAL_TTL_DAYS.

import { NextResponse } from "next/server";
import { getDb } from "@/db/client";
import { loadCurrentUser, resolveCurrentUserId } from "@/auth/current-user";
import {
  decideApproval,
  revokeApproval,
  type ApprovalDecision,
} from "@/approvals/approval-service";
import { approvalExpiryFrom } from "@/approvals/approval-status";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const OP_TO_DECISION: Record<string, ApprovalDecision> = {
  approve: "approved",
  reject: "rejected",
  request_changes: "changes_requested",
};

function mapError(message: string): { status: number; code: string } {
  if (message.includes("reviewer_role_not_allowed")) return { status: 403, code: "reviewer_role_not_allowed" };
  if (message.includes("approval_not_found")) return { status: 404, code: "approval_not_found" };
  if (message.includes("cannot decide")) return { status: 409, code: "cannot_decide" };
  return { status: 422, code: "decision_failed" };
}

export async function POST(
  request: Request,
  ctx: { params: Promise<{ approvalId: string }> },
): Promise<NextResponse> {
  const { approvalId } = await ctx.params;
  const db = getDb();
  const user = loadCurrentUser(db, resolveCurrentUserId(request.headers));
  if (!user) {
    return NextResponse.json(
      { ok: false, error: { code: "no_current_user", message: "Текущий пользователь не задан." } },
      { status: 401 },
    );
  }

  let body: Record<string, unknown>;
  try {
    body = ((await request.json()) ?? {}) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { ok: false, error: { code: "bad_json", message: "Невалидный JSON." } },
      { status: 400 },
    );
  }

  const op = typeof body.op === "string" ? body.op : "";
  const reason = typeof body.reason === "string" ? body.reason : null;

  try {
    if (op === "revoke") {
      revokeApproval(db, { approvalId, by: { id: user.id, role: user.role }, reason });
      return NextResponse.json({ ok: true, data: { approvalId, status: "revoked" } }, { status: 200 });
    }

    const decision = OP_TO_DECISION[op];
    if (!decision) {
      return NextResponse.json(
        { ok: false, error: { code: "bad_op", message: `Неизвестная операция: ${op || "(пусто)"}` } },
        { status: 400 },
      );
    }

    decideApproval(db, {
      approvalId,
      decider: { id: user.id, role: user.role },
      decision,
      reason,
      // Срок годности — только при выдаче (D-033).
      expiresAt: decision === "approved" ? approvalExpiryFrom(new Date().toISOString()) : null,
    });
    return NextResponse.json({ ok: true, data: { approvalId, status: decision } }, { status: 200 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "unknown_error";
    const { status, code } = mapError(message);
    return NextResponse.json({ ok: false, error: { code, message } }, { status });
  }
}
