// Issue #3 — POST /api/deals/:dealId/tags. Добавить метку на сделку. Логика — в чистом
// deal-tags-service (всё через central write helper: validate→redact→tx→AuditLog+AnalyticsEvent).
// Доступ: auth-stub + entity-guard внутри сервиса. EntityAccessError → 404 (приватность §6).
// Невалидная метка (пустая/слишком длинная) → ZodError → 400 (отклонено ДО любой записи).

import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db/client";
import { loadCurrentUser, resolveCurrentUserId } from "@/auth/current-user";
import { EntityAccessError } from "@/auth/entity-guard";
import { addDealTag } from "@/deals/deal-tags-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  ctx: { params: Promise<{ dealId: string }> },
): Promise<NextResponse> {
  const { dealId } = await ctx.params;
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

  const label = typeof body.label === "string" ? body.label : "";

  try {
    const result = addDealTag(db, { id: user.id, role: user.role }, dealId, { label });
    return NextResponse.json({ ok: true, data: result }, { status: 201 });
  } catch (err) {
    if (err instanceof z.ZodError) {
      // Валидация метки не прошла — ничего не записано (validate бросает до tx).
      const message = err.issues[0]?.message ?? "Метка не прошла валидацию.";
      return NextResponse.json(
        { ok: false, error: { code: "invalid_input", message } },
        { status: 400 },
      );
    }
    if (err instanceof EntityAccessError) {
      return NextResponse.json(
        { ok: false, error: { code: "not_found", message: "Сделка не найдена." } },
        { status: 404 },
      );
    }
    throw err;
  }
}
