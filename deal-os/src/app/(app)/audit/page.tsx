// S6-HARD-001 (Sprint 6 / M7) — страница журнала аудита/ИИ. Server component: доступ по правам
// (buildAuditLogView отдаёт accessible:false вне объёма — delivery/прочие). Маршрут "audit" уже в
// ROUTE_ACCESS (sales — свои; leadership/admin — все; content_owner — логи Базы знаний).

import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { getDb } from "@/db/client";
import { loadCurrentUser, resolveCurrentUserId } from "@/auth/current-user";
import { canAccessRoute } from "@/auth/route-guard";
import { buildAuditLogView } from "@/audit/audit-log-service";
import { AuditLogViewComponent } from "@/audit/audit-log-view";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function AuditPage() {
  const db = getDb();
  const user = loadCurrentUser(db, resolveCurrentUserId(await headers()));
  if (!user) notFound();
  // Route-level: delivery вообще не открывает экран (entity-объём дополнительно режет сервис).
  if (!canAccessRoute(user.role, "audit")) notFound();

  const view = buildAuditLogView(db, user);
  return (
    <div className="mx-auto max-w-2xl">
      <AuditLogViewComponent view={view} />
    </div>
  );
}
