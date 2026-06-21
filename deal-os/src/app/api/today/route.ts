// S4-TC-001/002 (Sprint 4 / M5, AC9–AC13) — GET /api/today. Дневная доска приоритетов + очереди
// (письма Day0/2-3/7/overdue/dormant, готовность КП ready/blocked/approval_pending, обучение
// due/overdue + пробелы готовности). ЧИТАТЕЛЬ-агрегатор поверх существующих доменов; без записи.
//
// Доступ: route-level (canAccessRoute "today" — Delivery исключён) + entity-level внутри агрегатора
// (видимость сделок через entity-guard). Каждая карточка несёт reason+action+owner+date (exit-gate M5).

import { NextResponse } from "next/server";
import { getDb } from "@/db/client";
import { loadCurrentUser, resolveCurrentUserId } from "@/auth/current-user";
import { canAccessRoute } from "@/auth/route-guard";
import { buildTodayBoard } from "@/today/today-service";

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
  if (!canAccessRoute(user.role, "today")) {
    return NextResponse.json(
      { ok: false, error: { code: "route_access_denied", message: "Сводка дня недоступна вашей роли." } },
      { status: 403 },
    );
  }
  return NextResponse.json({ ok: true, data: buildTodayBoard(db, user, new Date().toISOString()) });
}
