// S4-TRN-003 (Sprint 4 / M5, AC8) — интервальные повторения.
//  GET  — очередь повторений (overdue / due today / upcoming) на момент запроса.
//  POST — закрыть повторение (op=complete): completed + планирование следующего интервала.
// ДЕТЕРМИНИРОВАННО по времени запроса — без cron. Закрытие повторения = активный шаг (не чтение).

import { NextResponse } from "next/server";
import { getDb } from "@/db/client";
import { loadCurrentUser, resolveCurrentUserId } from "@/auth/current-user";
import { completeReview, listReviews } from "@/training/spaced-review";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function noUser() {
  return NextResponse.json(
    { ok: false, error: { code: "no_current_user", message: "Текущий пользователь не задан." } },
    { status: 401 },
  );
}

export async function GET(request: Request): Promise<NextResponse> {
  const db = getDb();
  const user = loadCurrentUser(db, resolveCurrentUserId(request.headers));
  if (!user) return noUser();
  return NextResponse.json({ ok: true, data: listReviews(db, user.id, new Date().toISOString()) });
}

export async function POST(request: Request): Promise<NextResponse> {
  const db = getDb();
  const user = loadCurrentUser(db, resolveCurrentUserId(request.headers));
  if (!user) return noUser();

  let body: Record<string, unknown>;
  try {
    body = ((await request.json()) ?? {}) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: { code: "bad_json", message: "Невалидный JSON." } }, { status: 400 });
  }
  const op = typeof body.op === "string" ? body.op : "complete";
  if (op !== "complete") {
    return NextResponse.json({ ok: false, error: { code: "bad_op", message: `Неизвестная операция: ${op}` } }, { status: 400 });
  }
  const itemId = String(body.itemId ?? "");
  try {
    const result = completeReview(db, { itemId, userId: user.id, now: new Date().toISOString() });
    return NextResponse.json({ ok: true, data: result });
  } catch (err) {
    const code = err instanceof Error ? err.message : "review_failed";
    const status = code === "review_item_not_found" ? 404 : code === "review_item_wrong_user" ? 403 : 500;
    return NextResponse.json({ ok: false, error: { code, message: code } }, { status });
  }
}
