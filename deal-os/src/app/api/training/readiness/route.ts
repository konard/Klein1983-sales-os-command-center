// S4-TRN-003 (Sprint 4 / M5, AC7) — GET /api/training/readiness.
// Балл готовности с КОМПОНЕНТАМИ и ИСТОРИЕЙ (не одна цифра): разбивка по 6 измерениям +
// динамика баллов. Коучинговый сигнал (advisory), не блокировка. Только чтение своих данных.

import { NextResponse } from "next/server";
import { getDb } from "@/db/client";
import { loadCurrentUser, resolveCurrentUserId } from "@/auth/current-user";
import { buildReadinessReport } from "@/training/readiness-history";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<NextResponse> {
  const db = getDb();
  const user = loadCurrentUser(db, resolveCurrentUserId(request.headers));
  if (!user) {
    return NextResponse.json(
      { ok: false, error: { code: "no_current_user", message: "Текущий пользователь не задан." } },
      { status: 401 },
    );
  }
  return NextResponse.json({ ok: true, data: buildReadinessReport(db, user.id) });
}
