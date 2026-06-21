// S1-DEAL-007 (Ф5, AC12) — /api/deals/:dealId/loss-map. POST create / PATCH update.
// Слабое доказательство = гипотеза (детерминируется сервисом). Через central write helper.
// Внешних отправок нет (AC15). EntityAccessError → 404.

import { NextResponse } from "next/server";
import { getDb } from "@/db/client";
import { loadCurrentUser, resolveCurrentUserId } from "@/auth/current-user";
import { EntityAccessError } from "@/auth/entity-guard";
import { createLossRow, updateLossRow } from "@/loss/loss-service";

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
    const result = createLossRow(db, user, dealId, {
      lossCategory: str("lossCategory"),
      loss: str("loss"),
      whereItHappens: str("whereItHappens"),
      evidence: str("evidence"),
      estimatedCostText: str("estimatedCostText"),
      estimatedCostValue: typeof body.estimatedCostValue === "number" ? body.estimatedCostValue : undefined,
      confidence: str("confidence"),
      nextProof: str("nextProof"),
      baselineStatus: str("baselineStatus"),
      manualChaosRowId: str("manualChaosRowId"),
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

  const str = (k: string) => (typeof body[k] === "string" ? (body[k] as string) : undefined);
  try {
    const result = updateLossRow(db, user, rowId, {
      evidence: str("evidence"),
      confidence: str("confidence"),
      baselineStatus: str("baselineStatus"),
      nextProof: str("nextProof"),
    });
    return NextResponse.json({ ok: result.ok, data: result }, { status: result.ok ? 200 : 422 });
  } catch (err) {
    if (err instanceof EntityAccessError) return NextResponse.json({ ok: false, error: { code: "not_found" } }, { status: 404 });
    throw err;
  }
}
