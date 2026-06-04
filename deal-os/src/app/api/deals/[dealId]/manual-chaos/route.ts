// S1-DEAL-006 (Ф5, AC12) — /api/deals/:dealId/manual-chaos. POST create / PATCH update.
// score 4-5 без next action → 422 (manual-chaos §Next Action). Через сервис → central write helper.
// Внешних отправок нет (AC15). EntityAccessError → 404 (приватность §6).

import { NextResponse } from "next/server";
import { getDb } from "@/db/client";
import { loadCurrentUser, resolveCurrentUserId } from "@/auth/current-user";
import { EntityAccessError } from "@/auth/entity-guard";
import { createChaosRow, updateChaosRow } from "@/chaos/chaos-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request, ctx: { params: Promise<{ dealId: string }> }) {
  const { dealId } = await ctx.params;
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
  try {
    const result = createChaosRow(db, user, dealId, {
      processStep: str("processStep"),
      personRole: str("personRole"),
      toolPlace: str("toolPlace"),
      manualAction: str("manualAction"),
      whatBreaks: str("whatBreaks"),
      frequency: str("frequency"),
      owner: str("owner"),
      score: typeof body.score === "number" ? body.score : NaN,
      nextAction: str("nextAction"),
      sourceNoteId: str("sourceNoteId"),
    });
    return NextResponse.json({ ok: result.ok, data: result }, { status: result.ok ? 200 : 422 });
  } catch (err) {
    if (err instanceof EntityAccessError) return NextResponse.json({ ok: false, error: { code: "not_found" } }, { status: 404 });
    throw err;
  }
}

export async function PATCH(request: Request, ctx: { params: Promise<{ dealId: string }> }) {
  await ctx.params;
  const db = getDb();
  const user = loadCurrentUser(db, resolveCurrentUserId(request.headers));
  if (!user) return NextResponse.json({ ok: false, error: { code: "no_current_user" } }, { status: 401 });

  let body: Record<string, unknown>;
  try {
    body = ((await request.json()) ?? {}) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: { code: "bad_json" } }, { status: 400 });
  }

  const rowId = typeof body.rowId === "string" ? body.rowId : "";
  if (!rowId) return NextResponse.json({ ok: false, error: { code: "bad_input" } }, { status: 422 });

  try {
    const result = updateChaosRow(db, user, rowId, {
      score: typeof body.score === "number" ? body.score : undefined,
      nextAction: typeof body.nextAction === "string" ? body.nextAction : undefined,
      status: typeof body.status === "string" ? body.status : undefined,
      whatBreaks: typeof body.whatBreaks === "string" ? body.whatBreaks : undefined,
    });
    return NextResponse.json({ ok: result.ok, data: result }, { status: result.ok ? 200 : 422 });
  } catch (err) {
    if (err instanceof EntityAccessError) return NextResponse.json({ ok: false, error: { code: "not_found" } }, { status: 404 });
    throw err;
  }
}
