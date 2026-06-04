// S4-TC-001/002 (Sprint 4 / M5, AC9–AC13) — «Сводка дня». Server component: пользователь резолвится
// тем же auth-stub-слоем, что /api/me; видимость сделок фильтруется SERVER-SIDE через entity-guard
// (агрегатор-читатель). Доступ к экрану — route-guard (Delivery исключён → permission-limited).

import { headers } from "next/headers";
import { getDb } from "@/db/client";
import { loadCurrentUser, resolveCurrentUserId } from "@/auth/current-user";
import { canAccessRoute } from "@/auth/route-guard";
import { buildTodayBoard } from "@/today/today-service";
import { TodayView } from "@/today/today-view";
import { WorkspaceHeader } from "@/shell/workspace-states";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function TodayPermissionLimited() {
  return (
    <section className="mx-auto max-w-2xl">
      <WorkspaceHeader eyebrow="Сводка дня" title="Доступ ограничен" />
      <hr className="mt-6 border-0 border-t border-line" />
      <p className="mt-6 inline-flex items-center gap-2 rounded-md bg-surface-muted px-3 py-1.5 text-[13px] text-ink-secondary">
        <span aria-hidden>🔒</span>
        <span>Сводка дня недоступна вашей роли</span>
      </p>
      <p className="mt-4 max-w-[64ch] text-[14px] leading-7 text-ink-secondary">
        Дневная доска приоритетов собирается по сделкам и обучению менеджера. Деливери работает с
        переданными сделками на отдельном экране.
      </p>
    </section>
  );
}

export default async function TodayPage() {
  const db = getDb();
  const user = loadCurrentUser(db, resolveCurrentUserId(await headers()));

  if (!user || !canAccessRoute(user.role, "today")) {
    return <TodayPermissionLimited />;
  }

  const board = buildTodayBoard(db, user, new Date().toISOString());
  return <TodayView board={board} />;
}
