// S3-FU-002 (Sprint 3 / M4, AC4) — POST /api/ai/detect-unsafe-promise. Детерминированный скан текста
// (письмо/секция КП) на небезопасные обещания. Логика — detect-unsafe-promise (envelope + redacted
// AIActionLog + approval request). НИКАКИХ внешних отправок. EntityAccessError → 404 (приватность §6).

import { NextResponse } from "next/server";
import { getDb } from "@/db/client";
import { loadCurrentUser, resolveCurrentUserId } from "@/auth/current-user";
import { EntityAccessError } from "@/auth/entity-guard";
import { detectUnsafePromise } from "@/ai/detect-unsafe-promise";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<NextResponse> {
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

  const dealId = typeof body.dealId === "string" ? body.dealId : "";
  const text = typeof body.text === "string" ? body.text : "";
  if (!dealId) {
    return NextResponse.json(
      { ok: false, error: { code: "bad_request", message: "dealId required" } },
      { status: 400 },
    );
  }

  try {
    const result = detectUnsafePromise(
      db,
      { id: user.id, role: user.role },
      {
        dealId,
        text,
        entityType: typeof body.entityType === "string" ? body.entityType : undefined,
        entityId: typeof body.entityId === "string" ? body.entityId : undefined,
        createApprovalRequests: body.createApprovalRequests !== false,
      },
    );
    // decision=blocked → 200 с телом (это валидный «заблокировано», не ошибка сервера).
    return NextResponse.json(
      {
        ok: true,
        data: {
          decision: result.decision,
          status: result.status,
          riskCodes: result.riskCodes,
          aiActionLogId: result.aiActionLogId,
          approvalIdsCreated: result.approvalIdsCreated,
        },
      },
      { status: 200 },
    );
  } catch (err) {
    if (err instanceof EntityAccessError) {
      return NextResponse.json(
        { ok: false, error: { code: "not_found", message: "Сделка не найдена." } },
        { status: 404 },
      );
    }
    throw err;
  }
}
