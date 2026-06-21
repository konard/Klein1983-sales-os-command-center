// S4-LIB-001/002 (Sprint 4 / M5, AC1–AC2) — экран Базы знаний. Server component: текущий
// пользователь резолвится тем же auth-stub-слоем, что /api/me. Список фильтруется SERVER-SIDE по
// роли (ревьюер видит предложения; остальные — только approved). Решения по предложениям — клиентские
// острова (approve/reject/request-changes). Внешних отправок нет.

import { headers } from "next/headers";
import { getDb } from "@/db/client";
import { loadCurrentUser, resolveCurrentUserId } from "@/auth/current-user";
import { listLibrary } from "@/library/library-service";
import { LibraryView } from "@/library/library-view";
import { LibraryEntryActions } from "@/library/library-actions";
import { Sprint2EmptyState } from "@/shell/workspace-states";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function LibraryPage() {
  const db = getDb();
  const user = loadCurrentUser(db, resolveCurrentUserId(await headers()));

  if (!user) {
    return (
      <Sprint2EmptyState
        eyebrow="База знаний"
        title="Подтверждённый источник правды"
        note="Текущий пользователь не задан. Войдите, чтобы видеть одобренные материалы базы знаний."
      />
    );
  }

  const view = listLibrary(db, user);

  // Острова решений — только для ревьюеров и только для записей в ожидании.
  const actionSlotById: Record<string, React.ReactNode> = {};
  if (view.canReview) {
    for (const it of view.pending) {
      if (it.status === "review_requested" || it.status === "suggested") {
        actionSlotById[it.id] = <LibraryEntryActions entryId={it.id} />;
      }
    }
  }

  return <LibraryView view={view} actionSlotById={actionSlotById} />;
}
