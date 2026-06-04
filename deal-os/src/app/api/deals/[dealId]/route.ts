// S1-DEAL-003/004 (Ф3, AC7/AC8) — PATCH /api/deals/:dealId. Единая точка мутаций сделки:
// op=set_next_step | change_stage | update_fields | add_contact. Все мутации идут через сервис →
// central write helper (audit+analytics). Никаких внешних отправок (AC15 non-waivable) — только своя БД.
//
// Доступ: загрузка пользователя (auth-stub) + entity-guard внутри сервиса. EntityAccessError → 404
// (приватность §6: не раскрываем существование чужой сделки). Логика — в чистом deal-service.

import { NextResponse } from "next/server";
import { getDb } from "@/db/client";
import { loadCurrentUser, resolveCurrentUserId } from "@/auth/current-user";
import { EntityAccessError } from "@/auth/entity-guard";
import {
  addDealContact,
  changeDealStage,
  setDealNextStep,
  updateDealCardFields,
} from "@/deals/deal-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  ctx: { params: Promise<{ dealId: string }> },
): Promise<NextResponse> {
  const { dealId } = await ctx.params;
  const user = loadCurrentUser(getDb(), resolveCurrentUserId(request.headers));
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

  const op = typeof body.op === "string" ? body.op : "";
  const db = getDb();

  try {
    switch (op) {
      case "set_next_step": {
        const result = setDealNextStep(db, user, dealId, {
          action: typeof body.action === "string" ? body.action : undefined,
          owner: typeof body.owner === "string" ? body.owner : undefined,
          dueAt: typeof body.dueAt === "string" ? body.dueAt : undefined,
        });
        return NextResponse.json({ ok: result.ok, data: result }, { status: result.ok ? 200 : 422 });
      }
      case "change_stage": {
        const result = changeDealStage(db, user, dealId, {
          toStage: typeof body.toStage === "string" ? body.toStage : undefined,
          toStatus: typeof body.toStatus === "string" ? body.toStatus : undefined,
        });
        const status = result.ok ? 200 : result.reason === "blocked_by_gate" ? 409 : 422;
        return NextResponse.json({ ok: result.ok, data: result }, { status });
      }
      case "update_fields": {
        const fields = (body.fields ?? {}) as Record<string, unknown>;
        const result = updateDealCardFields(db, user, dealId, {
          source: typeof fields.source === "string" ? fields.source : undefined,
          icpFit: typeof fields.icpFit === "string" ? fields.icpFit : undefined,
          offerFit: typeof fields.offerFit === "string" ? fields.offerFit : undefined,
          ownerOfProcess: typeof fields.ownerOfProcess === "string" ? fields.ownerOfProcess : undefined,
          economicBuyer: typeof fields.economicBuyer === "string" ? fields.economicBuyer : undefined,
          champion: typeof fields.champion === "string" ? fields.champion : undefined,
          qualificationScore:
            typeof fields.qualificationScore === "number" ? fields.qualificationScore : undefined,
        });
        return NextResponse.json({ ok: result.ok, data: result }, { status: result.ok ? 200 : 422 });
      }
      case "add_contact": {
        const result = addDealContact(db, user, dealId, {
          name: typeof body.name === "string" ? body.name : "",
          roleTitle: typeof body.roleTitle === "string" ? body.roleTitle : undefined,
          clientRole: typeof body.clientRole === "string" ? body.clientRole : undefined,
          isEconomicBuyer: body.isEconomicBuyer === true,
          isChampion: body.isChampion === true,
          isDecisionMaker: body.isDecisionMaker === true,
        });
        return NextResponse.json({ ok: result.ok, data: result }, { status: result.ok ? 200 : 422 });
      }
      default:
        return NextResponse.json(
          { ok: false, error: { code: "bad_op", message: `Неизвестная операция: ${op || "(пусто)"}` } },
          { status: 400 },
        );
    }
  } catch (err) {
    if (err instanceof EntityAccessError) {
      // Приватность: нет права ИЛИ нет сделки → одинаковый 404 (не раскрываем существование).
      return NextResponse.json(
        { ok: false, error: { code: "not_found", message: "Сделка не найдена." } },
        { status: 404 },
      );
    }
    throw err;
  }
}
