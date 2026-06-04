// S1-AI-003 (Ф4, AC11) — POST /api/ai/review/:reviewId. Человеческое решение confirm/edit/reject
// по извлечению review_call. Confirmed-поля сделки пишутся ТОЛЬКО здесь (по человеку), через
// central write helper (AuditLog+AnalyticsEvent). silent overwrite невозможен. Внешних отправок нет.
// EntityAccessError → 404 (приватность §6).

import { NextResponse } from "next/server";
import { getDb } from "@/db/client";
import { loadCurrentUser, resolveCurrentUserId } from "@/auth/current-user";
import { EntityAccessError } from "@/auth/entity-guard";
import { decideExtraction, type Decision } from "@/ai/review-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DECISIONS: Decision[] = ["confirm", "edit", "reject"];

export async function POST(
  request: Request,
  ctx: { params: Promise<{ reviewId: string }> },
): Promise<NextResponse> {
  const { reviewId } = await ctx.params;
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

  const fieldKey = typeof body.fieldKey === "string" ? body.fieldKey : "";
  const decision = typeof body.decision === "string" ? (body.decision as Decision) : "";
  const editedValue = typeof body.editedValue === "string" ? body.editedValue : undefined;

  if (!fieldKey || !DECISIONS.includes(decision as Decision)) {
    return NextResponse.json(
      { ok: false, error: { code: "bad_input", message: "Нужны fieldKey и decision (confirm|edit|reject)." } },
      { status: 422 },
    );
  }

  try {
    const result = decideExtraction(db, user, reviewId, {
      fieldKey,
      decision: decision as Decision,
      editedValue,
    });
    return NextResponse.json({ ok: result.ok, data: result }, { status: result.ok ? 200 : 422 });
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
