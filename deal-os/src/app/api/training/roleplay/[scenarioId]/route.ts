// S4-TRN-002 (Sprint 4 / M5, AC6) — ролевая тренировка.
//  GET  — презентация сценария (возражение + ходы) для старта (read-only, без записи).
//  POST — завершить тренировку: детерминированный скоринг по рубрике → конверт → AIActionLog
//         → SimulationResult → снимок готовности. БЕЗ живой модели (D-035). Внешних отправок нет.

import { NextResponse } from "next/server";
import { getDb } from "@/db/client";
import { loadCurrentUser, resolveCurrentUserId } from "@/auth/current-user";
import { completeRoleplay, startRoleplay } from "@/training/roleplay-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function noUser() {
  return NextResponse.json(
    { ok: false, error: { code: "no_current_user", message: "Текущий пользователь не задан." } },
    { status: 401 },
  );
}

export async function GET(
  request: Request,
  ctx: { params: Promise<{ scenarioId: string }> },
): Promise<NextResponse> {
  const db = getDb();
  const user = loadCurrentUser(db, resolveCurrentUserId(request.headers));
  if (!user) return noUser();
  const { scenarioId } = await ctx.params;
  const view = startRoleplay(scenarioId);
  if (!view) {
    return NextResponse.json({ ok: false, error: { code: "scenario_not_found", message: "Сценарий не найден." } }, { status: 404 });
  }
  return NextResponse.json({ ok: true, data: view });
}

export async function POST(
  request: Request,
  ctx: { params: Promise<{ scenarioId: string }> },
): Promise<NextResponse> {
  const db = getDb();
  const user = loadCurrentUser(db, resolveCurrentUserId(request.headers));
  if (!user) return noUser();
  const { scenarioId } = await ctx.params;

  let body: Record<string, unknown>;
  try {
    body = ((await request.json()) ?? {}) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: { code: "bad_json", message: "Невалидный JSON." } }, { status: 400 });
  }
  const selectedMoveIds = Array.isArray(body.selectedMoveIds)
    ? body.selectedMoveIds.filter((s): s is string => typeof s === "string")
    : [];

  try {
    const result = completeRoleplay({ db, userId: user.id, scenarioId, selectedMoveIds });
    return NextResponse.json({ ok: true, data: result }, { status: 201 });
  } catch (err) {
    const code = err instanceof Error ? err.message : "roleplay_failed";
    const status = code === "scenario_not_found" ? 404 : 500;
    return NextResponse.json({ ok: false, error: { code, message: code } }, { status });
  }
}
