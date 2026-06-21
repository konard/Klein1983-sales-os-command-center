// S1-DEAL-005 (Ф4, AC9) — POST /api/deals/:dealId/discovery-notes. Создать discovery-заметку как
// НЕДОВЕРЕННЫЙ вход: privacy client_confidential по умолчанию, untrusted_input_flag, injection-маркер,
// raw-storage OFF (хранится redacted/summary; сырьё только при keepRaw → privacy ↑ sensitive).
// Запись — через central write helper (audit+analytics). Внешних отправок нет (AC15). 404 = приватность.

import { NextResponse } from "next/server";
import { getDb } from "@/db/client";
import { loadCurrentUser, resolveCurrentUserId } from "@/auth/current-user";
import { EntityAccessError } from "@/auth/entity-guard";
import { createDiscoveryNote } from "@/discovery/discovery-service";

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

  const rawText = typeof body.rawText === "string" ? body.rawText : "";
  if (rawText.trim().length === 0) {
    return NextResponse.json(
      { ok: false, error: { code: "empty_note", message: "Заметка пуста." } },
      { status: 422 },
    );
  }

  try {
    const result = createDiscoveryNote(db, user, dealId, {
      rawText,
      noteType: typeof body.noteType === "string" ? body.noteType : undefined,
      summary: typeof body.summary === "string" ? body.summary : undefined,
      keepRaw: body.keepRaw === true,
    });
    return NextResponse.json({ ok: true, data: result }, { status: 200 });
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
