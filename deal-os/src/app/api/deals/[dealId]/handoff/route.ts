// S6-HAND-001..004 (Sprint 6 / M7) — /api/deals/:dealId/handoff.
// PATCH op=update — правка полей передачи (владелец/leadership). POST op=mark_ready — гейт ready
// (неполная → 422 + блокеры, REQ-HAND-002). POST op=delivery_note|flag_quality — Delivery (граница
// S6-HAND-003). Внешних отправок нет (QA-RB-004). EntityAccessError → 404 (приватность).

import { NextResponse } from "next/server";
import { getDb } from "@/db/client";
import { loadCurrentUser, resolveCurrentUserId } from "@/auth/current-user";
import { EntityAccessError } from "@/auth/entity-guard";
import { markHandoffReady, updateHandoff, type HandoffPatch } from "@/handoff/handoff-service";
import { addDeliveryNote, flagHandoffQuality } from "@/handoff/handoff-access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function readBody(request: Request): Promise<Record<string, unknown> | null> {
  try {
    return ((await request.json()) ?? {}) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export async function PATCH(request: Request, ctx: { params: Promise<{ dealId: string }> }) {
  const { dealId } = await ctx.params;
  const db = getDb();
  const user = loadCurrentUser(db, resolveCurrentUserId(request.headers));
  if (!user) return NextResponse.json({ ok: false, error: { code: "no_current_user" } }, { status: 401 });

  const body = await readBody(request);
  if (!body) return NextResponse.json({ ok: false, error: { code: "bad_json" } }, { status: 400 });
  if (body.op !== "update") return NextResponse.json({ ok: false, error: { code: "bad_op" } }, { status: 400 });

  const patch = (body.patch ?? {}) as HandoffPatch;
  try {
    const result = updateHandoff(db, user, dealId, patch);
    return NextResponse.json({ ok: true, data: result });
  } catch (err) {
    if (err instanceof EntityAccessError) return NextResponse.json({ ok: false, error: { code: "not_found" } }, { status: 404 });
    throw err;
  }
}

export async function POST(request: Request, ctx: { params: Promise<{ dealId: string }> }) {
  const { dealId } = await ctx.params;
  const db = getDb();
  const user = loadCurrentUser(db, resolveCurrentUserId(request.headers));
  if (!user) return NextResponse.json({ ok: false, error: { code: "no_current_user" } }, { status: 401 });

  const body = await readBody(request);
  if (!body) return NextResponse.json({ ok: false, error: { code: "bad_json" } }, { status: 400 });
  const op = body.op;
  const note = typeof body.note === "string" ? body.note : "";
  const handoffId = `handoff_${dealId}`;

  try {
    if (op === "mark_ready") {
      const result = markHandoffReady(db, user, dealId);
      return NextResponse.json({ ok: result.ok, data: result }, { status: result.ok ? 200 : 422 });
    }
    if (op === "delivery_note") {
      const result = addDeliveryNote(db, user, handoffId, note);
      return NextResponse.json({ ok: true, data: result });
    }
    if (op === "flag_quality") {
      const result = flagHandoffQuality(db, user, handoffId, note);
      return NextResponse.json({ ok: true, data: result });
    }
    return NextResponse.json({ ok: false, error: { code: "bad_op" } }, { status: 400 });
  } catch (err) {
    if (err instanceof EntityAccessError) return NextResponse.json({ ok: false, error: { code: "not_found" } }, { status: 404 });
    if (err instanceof Error && err.message.startsWith("empty_")) {
      return NextResponse.json({ ok: false, error: { code: err.message } }, { status: 422 });
    }
    throw err;
  }
}
