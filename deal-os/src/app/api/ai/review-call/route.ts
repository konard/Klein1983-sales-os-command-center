// S1-AI-001 (Ф4, AC10) — POST /api/ai/review-call. Детерминированный review_call:
// сборка контекста по ID/permissions → валидный envelope + redacted AIActionLog + call_review (draft).
// НЕ обновляет confirmed-поля (AC10). Никаких внешних отправок (AC15 non-waivable) — только своя БД.
// Доступ: auth-stub + entity-guard внутри сервиса. EntityAccessError → 404 (приватность §6).

import { NextResponse } from "next/server";
import { getDb } from "@/db/client";
import { loadCurrentUser, resolveCurrentUserId } from "@/auth/current-user";
import { EntityAccessError } from "@/auth/entity-guard";
import { runReviewCall } from "@/ai/review-call";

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
  const discoveryNoteIds = Array.isArray(body.discoveryNoteIds)
    ? body.discoveryNoteIds.filter((s): s is string => typeof s === "string")
    : [];
  const extractionTargets = Array.isArray(body.extractionTargets)
    ? body.extractionTargets.filter((s): s is string => typeof s === "string")
    : undefined;

  if (!dealId || discoveryNoteIds.length === 0) {
    return NextResponse.json(
      { ok: false, error: { code: "bad_input", message: "Нужны dealId и хотя бы одна discoveryNoteId." } },
      { status: 422 },
    );
  }

  try {
    const result = runReviewCall(db, user, dealId, { discoveryNoteIds, extractionTargets });
    return NextResponse.json(
      {
        ok: true,
        data: {
          reviewId: result.reviewId,
          aiActionLogId: result.aiActionLogId,
          status: result.status,
          envelope: result.envelope,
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
    // envelope invalid и пр. — не раскрываем детали наружу.
    return NextResponse.json(
      { ok: false, error: { code: "review_failed", message: "Не удалось выполнить review_call." } },
      { status: 500 },
    );
  }
}
