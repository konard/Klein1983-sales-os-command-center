// S6-MGR-003 (Sprint 6 / M7) — /api/manager/coaching-tasks. POST — менеджер назначает коуч-задачу
// из источника (REQ-MGR-004, REQ-TRAIN-006). Только leadership/admin (managerAssignCoaching).
// Все мутации через commitWrite (coaching_task_assigned). EntityAccessError → 403.

import { NextResponse } from "next/server";
import { getDb } from "@/db/client";
import { loadCurrentUser, resolveCurrentUserId } from "@/auth/current-user";
import { EntityAccessError } from "@/auth/entity-guard";
import { managerAssignCoaching, isCoachingTaskType } from "@/coaching/coaching-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const db = getDb();
  const user = loadCurrentUser(db, resolveCurrentUserId(request.headers));
  if (!user) return NextResponse.json({ ok: false, error: { code: "no_current_user" } }, { status: 401 });

  let body: Record<string, unknown>;
  try {
    body = ((await request.json()) ?? {}) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: { code: "bad_json" } }, { status: 400 });
  }

  const str = (k: string) => (typeof body[k] === "string" ? (body[k] as string) : undefined);
  const taskType = str("taskType") ?? "";
  const assignedToUserId = str("assignedToUserId") ?? "";
  const title = str("title") ?? "";
  if (!isCoachingTaskType(taskType) || !assignedToUserId || !title) {
    return NextResponse.json({ ok: false, error: { code: "bad_input" } }, { status: 422 });
  }

  try {
    const result = managerAssignCoaching(db, user, {
      assignedToUserId,
      taskType,
      title,
      dealId: str("dealId") ?? null,
      reviewId: str("reviewId") ?? null,
      reason: str("reason") ?? null,
    });
    return NextResponse.json({ ok: result.ok, data: result }, { status: result.ok ? 200 : 422 });
  } catch (err) {
    if (err instanceof EntityAccessError) return NextResponse.json({ ok: false, error: { code: "forbidden" } }, { status: 403 });
    throw err;
  }
}
