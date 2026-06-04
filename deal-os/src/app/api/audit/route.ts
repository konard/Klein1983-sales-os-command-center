// S6-HARD-001 (Sprint 6 / M7) — /api/audit (REQ-SEC-006). GET — отредактированные, permission-filtered
// записи журнала. Объём по правам (buildAuditLogView). Сырые промпты/секреты/PII не отдаются.

import { NextResponse } from "next/server";
import { getDb } from "@/db/client";
import { loadCurrentUser, resolveCurrentUserId } from "@/auth/current-user";
import { canAccessRoute } from "@/auth/route-guard";
import { buildAuditLogView } from "@/audit/audit-log-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const db = getDb();
  const user = loadCurrentUser(db, resolveCurrentUserId(request.headers));
  if (!user) return NextResponse.json({ ok: false, error: { code: "no_current_user" } }, { status: 401 });
  if (!canAccessRoute(user.role, "audit")) {
    return NextResponse.json({ ok: false, error: { code: "forbidden" } }, { status: 403 });
  }
  const view = buildAuditLogView(db, user);
  return NextResponse.json({ ok: true, data: view });
}
