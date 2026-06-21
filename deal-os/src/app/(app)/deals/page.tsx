// S1-DEAL-002 (Ф3, AC6) — список сделок. Server component: текущий пользователь резолвится тем же
// auth-stub-слоем, что /api/me; видимость сделок фильтруется SERVER-SIDE через entity-guard
// (Sales свои / Head все / Delivery+Content — permission-limited). Гард не обходится в UI (P11).

import { headers } from "next/headers";
import { getDb } from "@/db/client";
import { loadCurrentUser, resolveCurrentUserId } from "@/auth/current-user";
import { hasDealListAccess, listVisibleDeals } from "@/deals/deal-access";
import { DealsListView, DealsPermissionLimited } from "@/deals/deals-list-view";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function DealsPage() {
  const userId = resolveCurrentUserId(await headers());
  const db = getDb();
  const user = loadCurrentUser(db, userId);

  if (!user || !hasDealListAccess(user)) {
    return <DealsPermissionLimited />;
  }

  const items = listVisibleDeals(db, user);
  return <DealsListView items={items} nowIso={new Date().toISOString()} />;
}
