// Issue #3 — DELETE /api/deals/:dealId/tags/:tagId. Снять метку со сделки. Логика — в чистом
// deal-tags-service (всё через central write helper: validate→redact→tx→AuditLog+AnalyticsEvent).
// Доступ: auth-stub + entity-guard внутри сервиса. Чужая сделка/метка → EntityAccessError → 404.

import { NextResponse } from "next/server";
import { getDb } from "@/db/client";
import { loadCurrentUser, resolveCurrentUserId } from "@/auth/current-user";
import { EntityAccessError } from "@/auth/entity-guard";
import { removeDealTag } from "@/deals/deal-tags-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function DELETE(
  request: Request,
  ctx: { params: Promise<{ dealId: string; tagId: string }> },
): Promise<NextResponse> {
  const { dealId, tagId } = await ctx.params;
  const db = getDb();
  const user = loadCurrentUser(db, resolveCurrentUserId(request.headers));
  if (!user) {
    return NextResponse.json(
      { ok: false, error: { code: "no_current_user", message: "Текущий пользователь не задан." } },
      { status: 401 },
    );
  }

  try {
    const result = removeDealTag(db, { id: user.id, role: user.role }, dealId, tagId);
    return NextResponse.json({ ok: true, data: result }, { status: 200 });
  } catch (err) {
    if (err instanceof EntityAccessError) {
      return NextResponse.json(
        { ok: false, error: { code: "not_found", message: "Сделка или метка не найдены." } },
        { status: 404 },
      );
    }
    throw err;
  }
}
