// S3-FU-001/002 (Sprint 3 / M4) — POST /api/deals/:dealId/follow-ups. Единая точка мутаций письма:
// op=create | update | scan | mark_sent. Логика — в чистом followup-service (всё через central write
// helper). НИКАКИХ внешних отправок (QA-RB-004): mark_sent ставит лишь маркер в своей БД.
// Доступ: auth-stub + entity-guard внутри сервиса. EntityAccessError → 404 (приватность §6).

import { NextResponse } from "next/server";
import { getDb } from "@/db/client";
import { loadCurrentUser, resolveCurrentUserId } from "@/auth/current-user";
import { EntityAccessError } from "@/auth/entity-guard";
import {
  createFollowUpDraft,
  markFollowUpSentManually,
  scanFollowUpDraft,
  updateFollowUpDraft,
} from "@/followup/followup-service";
import type { FollowUpContent } from "@/followup/followup-model";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function asStringArray(v: unknown): string[] | undefined {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : undefined;
}

function readContent(body: Record<string, unknown>): FollowUpContent & { anchorAt?: string } {
  return {
    summary: typeof body.summary === "string" ? body.summary : undefined,
    painsLosses: asStringArray(body.painsLosses),
    agreedItems: asStringArray(body.agreedItems),
    openItems: asStringArray(body.openItems),
    nextStep: typeof body.nextStep === "string" ? body.nextStep : undefined,
    clientAsks: asStringArray(body.clientAsks),
    ownerName: typeof body.ownerName === "string" ? body.ownerName : undefined,
    dueDate: typeof body.dueDate === "string" ? body.dueDate : undefined,
    sendTiming: typeof body.sendTiming === "string" ? body.sendTiming : undefined,
    anchorAt: typeof body.anchorAt === "string" ? body.anchorAt : undefined,
  };
}

export async function POST(
  request: Request,
  ctx: { params: Promise<{ dealId: string }> },
): Promise<NextResponse> {
  const { dealId } = await ctx.params;
  const db = getDb();
  const user = loadCurrentUser(db, resolveCurrentUserId(request.headers));
  if (!user) {
    return NextResponse.json(
      { ok: false, error: { code: "no_current_user", message: "Текущий пользователь не задан." } },
      { status: 401 },
    );
  }

  let body: Record<string, unknown>;
  try {
    body = ((await request.json()) ?? {}) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { ok: false, error: { code: "bad_json", message: "Невалидный JSON." } },
      { status: 400 },
    );
  }

  const op = typeof body.op === "string" ? body.op : "create";
  const draftId = typeof body.draftId === "string" ? body.draftId : "";

  try {
    switch (op) {
      case "create": {
        const result = createFollowUpDraft(db, { id: user.id, role: user.role }, dealId, readContent(body));
        return NextResponse.json({ ok: true, data: result }, { status: 201 });
      }
      case "update": {
        if (!draftId) return badRequest("draftId required");
        const result = updateFollowUpDraft(db, { id: user.id, role: user.role }, draftId, readContent(body));
        return NextResponse.json({ ok: true, data: result }, { status: 200 });
      }
      case "scan": {
        if (!draftId) return badRequest("draftId required");
        const result = scanFollowUpDraft(db, { id: user.id, role: user.role }, draftId);
        return NextResponse.json({ ok: true, data: result }, { status: 200 });
      }
      case "mark_sent": {
        if (!draftId) return badRequest("draftId required");
        const result = markFollowUpSentManually(db, { id: user.id, role: user.role }, draftId);
        // блок (unsafe/incomplete) → 409 (конфликт состояния), успех → 200.
        return NextResponse.json({ ok: result.ok, data: result }, { status: result.ok ? 200 : 409 });
      }
      default:
        return badRequest(`Неизвестная операция: ${op}`);
    }
  } catch (err) {
    if (err instanceof EntityAccessError) {
      return NextResponse.json(
        { ok: false, error: { code: "not_found", message: "Сделка/черновик не найдены." } },
        { status: 404 },
      );
    }
    throw err;
  }
}

function badRequest(message: string): NextResponse {
  return NextResponse.json({ ok: false, error: { code: "bad_request", message } }, { status: 400 });
}
