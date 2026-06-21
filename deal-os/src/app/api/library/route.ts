// S4-LIB-001/002 (Sprint 4 / M5, AC1–AC2) — /api/library.
//  GET  — список записей по роли (approved для всех; предложения — ревьюерам).
//  POST — предложить запись (op=suggest): создаётся review_requested + library-запрос approval.
//         НЕ одобряется само (QA-LIB-003). Всё через library-service → commitWrite. Внешних отправок нет.

import { NextResponse } from "next/server";
import { getDb } from "@/db/client";
import { loadCurrentUser, resolveCurrentUserId } from "@/auth/current-user";
import { listLibrary, suggestLibraryEntry, LibraryError } from "@/library/library-service";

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
  return NextResponse.json({ ok: true, data: listLibrary(db, user) }, { status: 200 });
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

  const op = typeof body.op === "string" ? body.op : "suggest";
  if (op !== "suggest") {
    return NextResponse.json({ ok: false, error: { code: "bad_op", message: `Неизвестная операция: ${op}` } }, { status: 400 });
  }

  try {
    const { entryId, approvalId } = suggestLibraryEntry(db, {
      by: { id: user.id },
      category: String(body.category ?? ""),
      title: String(body.title ?? ""),
      body: String(body.body ?? ""),
      sourceLabel: typeof body.sourceLabel === "string" ? body.sourceLabel : null,
    });
    return NextResponse.json({ ok: true, data: { entryId, approvalId, status: "review_requested" } }, { status: 201 });
  } catch (err) {
    const code = err instanceof LibraryError ? err.code : "suggest_failed";
    const status = code === "unknown_category" || code === "empty_entry" ? 422 : 500;
    return NextResponse.json({ ok: false, error: { code, message: code } }, { status });
  }
}
