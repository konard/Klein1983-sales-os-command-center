// S4-LIB-002 (Sprint 4 / M5, AC2) — POST /api/library/:entryId/approval. Решение по предложению:
// op=approve|reject|request_changes. Право решать проверяет library-service через approval-service
// (canDecide('library') → только Content Owner/Admin) — предложение НЕ одобряется само
// (non-waivable QA-LIB-003 / QA-RB-005). Всё через commitWrite. Внешних отправок нет.

import { NextResponse } from "next/server";
import { getDb } from "@/db/client";
import { loadCurrentUser, resolveCurrentUserId } from "@/auth/current-user";
import { decideLibrarySuggestion, LibraryError } from "@/library/library-service";
import type { ApprovalDecision } from "@/approvals/approval-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const OP_TO_DECISION: Record<string, ApprovalDecision> = {
  approve: "approved",
  reject: "rejected",
  request_changes: "changes_requested",
};

function mapError(message: string): { status: number; code: string } {
  if (message.includes("reviewer_role_not_allowed")) return { status: 403, code: "reviewer_role_not_allowed" };
  if (message.includes("entry_not_found")) return { status: 404, code: "entry_not_found" };
  if (message.includes("entry_has_no_approval")) return { status: 409, code: "entry_has_no_approval" };
  if (message.includes("cannot decide")) return { status: 409, code: "cannot_decide" };
  return { status: 422, code: "decision_failed" };
}

export async function POST(
  request: Request,
  ctx: { params: Promise<{ entryId: string }> },
): Promise<NextResponse> {
  const { entryId } = await ctx.params;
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
    return NextResponse.json({ ok: false, error: { code: "bad_json", message: "Невалидный JSON." } }, { status: 400 });
  }

  const op = typeof body.op === "string" ? body.op : "";
  const reason = typeof body.reason === "string" ? body.reason : null;
  const decision = OP_TO_DECISION[op];
  if (!decision) {
    return NextResponse.json(
      { ok: false, error: { code: "bad_op", message: `Неизвестная операция: ${op || "(пусто)"}` } },
      { status: 400 },
    );
  }

  try {
    decideLibrarySuggestion(db, {
      entryId,
      decider: { id: user.id, role: user.role },
      decision,
      reason,
    });
    return NextResponse.json({ ok: true, data: { entryId, decision } }, { status: 200 });
  } catch (err) {
    const code = err instanceof LibraryError ? err.code : null;
    const message = err instanceof Error ? err.message : "unknown_error";
    const mapped = code ? { status: code === "entry_not_found" ? 404 : 409, code } : mapError(message);
    return NextResponse.json({ ok: false, error: { code: mapped.code, message } }, { status: mapped.status });
  }
}
