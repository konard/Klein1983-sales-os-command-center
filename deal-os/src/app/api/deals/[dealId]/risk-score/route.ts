// S1-DEAL-008 (Ф5, AC12) — /api/deals/:dealId/risk-score. POST сохранить снимок qualification+risk.
// Red override → форс risk_review/bad_fit_review + обязателен next action (422 иначе) + audit.
// Через central write helper. Внешних отправок нет (AC15). EntityAccessError → 404.

import { NextResponse } from "next/server";
import { getDb } from "@/db/client";
import { loadCurrentUser, resolveCurrentUserId } from "@/auth/current-user";
import { EntityAccessError } from "@/auth/entity-guard";
import { saveRiskScore } from "@/risk/risk-service";
import type { RiskCriterion } from "@/risk/risk-model";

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

  const criteria =
    body.criteria && typeof body.criteria === "object"
      ? (body.criteria as Partial<Record<RiskCriterion, number>>)
      : undefined;
  const redOverrides = Array.isArray(body.redOverrides)
    ? body.redOverrides.filter((s): s is string => typeof s === "string")
    : undefined;
  const str = (k: string) => (typeof body[k] === "string" ? (body[k] as string) : undefined);

  try {
    const result = saveRiskScore(db, user, dealId, {
      qualification: typeof body.qualification === "number" ? body.qualification : undefined,
      criteria,
      redOverrides,
      topRisk: str("topRisk"),
      whatMustBeTrue: str("whatMustBeTrue"),
      nextAction: str("nextAction"),
    });
    return NextResponse.json({ ok: result.ok, data: result }, { status: result.ok ? 200 : 422 });
  } catch (err) {
    if (err instanceof EntityAccessError) return NextResponse.json({ ok: false, error: { code: "not_found" } }, { status: 404 });
    throw err;
  }
}
