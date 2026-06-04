// S4-TRN-001 (Sprint 4 / M5, AC4/AC5) — POST /api/training/progress.
//  op=start          — начать модуль (in_progress).
//  op=request_review — запросить проверку руководителем (check_required) для manager_review-модуля.
//  op=submit         — отправить активную проверку модуля; при зачёте → completed.
// ЧТЕНИЕ НЕ ЗАКРЫВАЕТ модуль (QA-TRAIN-002): нет op, переводящего в completed без валидного proof.
// Всё через progress-service → commitWrite. Внешних отправок нет (AC15 non-waivable).

import { NextResponse } from "next/server";
import { getDb } from "@/db/client";
import { loadCurrentUser, resolveCurrentUserId } from "@/auth/current-user";
import {
  requestManagerReview,
  startModule,
  submitModuleCheck,
  TrainingProgressError,
  type ModuleCheckProof,
} from "@/training/progress-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function noUser() {
  return NextResponse.json(
    { ok: false, error: { code: "no_current_user", message: "Текущий пользователь не задан." } },
    { status: 401 },
  );
}

const PASSIVE_OR_FAIL = new Set([
  "passive_completion_forbidden",
  "active_check_failed",
  "reviewer_role_not_allowed",
  "wrong_check_type",
  "simulation_not_found",
  "simulation_not_completed",
  "simulation_wrong_scenario",
]);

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

  const op = typeof body.op === "string" ? body.op : "submit";
  const moduleId = String(body.moduleId ?? "");
  // Для проверки руководителем учащийся передаётся явно; иначе — сам текущий пользователь.
  const learnerUserId = typeof body.learnerUserId === "string" && body.learnerUserId ? body.learnerUserId : user.id;

  try {
    if (op === "start") {
      startModule(db, { userId: user.id, moduleId });
      return NextResponse.json({ ok: true, data: { moduleId, status: "in_progress" } });
    }
    if (op === "request_review") {
      requestManagerReview(db, { userId: user.id, moduleId });
      return NextResponse.json({ ok: true, data: { moduleId, status: "check_required" } });
    }
    if (op === "submit") {
      const proof = body.proof as ModuleCheckProof | undefined;
      if (!proof || typeof proof !== "object" || typeof (proof as { type?: unknown }).type !== "string") {
        return NextResponse.json({ ok: false, error: { code: "missing_proof", message: "Нужно доказательство активной проверки." } }, { status: 422 });
      }
      const result = submitModuleCheck(db, { moduleId, learnerUserId, by: user, proof });
      return NextResponse.json({ ok: true, data: result });
    }
    return NextResponse.json({ ok: false, error: { code: "bad_op", message: `Неизвестная операция: ${op}` } }, { status: 400 });
  } catch (err) {
    const code = err instanceof TrainingProgressError ? err.code : "progress_failed";
    const status = PASSIVE_OR_FAIL.has(code) ? 422 : code.startsWith("unknown") || code.includes("module") ? 404 : 500;
    return NextResponse.json({ ok: false, error: { code, message: code } }, { status });
  }
}
