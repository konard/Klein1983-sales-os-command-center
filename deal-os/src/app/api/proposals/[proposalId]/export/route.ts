// S3-EXP-001 (Sprint 3 / M4, AC13) — POST /api/proposals/:proposalId/export.
// op=export → выгрузка Markdown/HTML в ЛОКАЛЬНЫЙ файл; op=mark_sent → маркер «отправлено вручную».
// DEFENSE-IN-DEPTH: route не доверяет UI-флагу — exportProposal сам прогоняет readiness-gate (Ф3) и
// пишет файл ТОЛЬКО при passed. НИКАКИХ внешних отправок (QA-RB-004): только локальный файл + маркер.
// Доступ: auth-stub + entity-guard в сервисе. EntityAccessError → 404 (приватность §6).

import { NextResponse } from "next/server";
import { getDb } from "@/db/client";
import { loadCurrentUser, resolveCurrentUserId } from "@/auth/current-user";
import { EntityAccessError } from "@/auth/entity-guard";
import { exportProposal, markProposalSentManually, type ExportFormat } from "@/proposal/proposal-export";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function asFormat(v: unknown): ExportFormat {
  return v === "html" || v === "pdf" ? v : "markdown";
}

export async function POST(
  request: Request,
  ctx: { params: Promise<{ proposalId: string }> },
): Promise<NextResponse> {
  const { proposalId } = await ctx.params;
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

  const op = typeof body.op === "string" ? body.op : "export";

  try {
    switch (op) {
      case "export": {
        const result = exportProposal(db, { id: user.id, role: user.role }, proposalId, asFormat(body.format));
        if (result.ok) return NextResponse.json({ ok: true, data: result }, { status: 201 });
        // PDF недоступен → 422; gate-блок → 409.
        const status = result.reason === "pdf_unavailable" ? 422 : 409;
        return NextResponse.json({ ok: false, data: result }, { status });
      }
      case "mark_sent": {
        const result = markProposalSentManually(db, { id: user.id, role: user.role }, proposalId);
        return NextResponse.json({ ok: result.ok, data: result }, { status: result.ok ? 200 : 409 });
      }
      default:
        return NextResponse.json(
          { ok: false, error: { code: "bad_request", message: `Неизвестная операция: ${op}` } },
          { status: 400 },
        );
    }
  } catch (err) {
    if (err instanceof EntityAccessError) {
      return NextResponse.json(
        { ok: false, error: { code: "not_found", message: "КП не найдено." } },
        { status: 404 },
      );
    }
    throw err;
  }
}
