// S3-APR-001 (Sprint 3 / Ф2, AC6) — экран очереди согласований. Server component: текущий пользователь
// резолвится тем же auth-stub-слоем, что /api/me. Очередь фильтруется SERVER-SIDE по роли-ревьюеру
// (узел 5): ревьюер видит ТОЛЬКО approvals своей категории — гард не обходится в UI (P11).
// Действия — клиентские острова (approve/reject/request-changes/revoke). Внешних отправок нет.

import { headers } from "next/headers";
import { getDb } from "@/db/client";
import { loadCurrentUser, resolveCurrentUserId } from "@/auth/current-user";
import { listApprovalQueue } from "@/approvals/approval-queue";
import { ApprovalQueueView } from "@/approvals/approval-queue-view";
import { ApprovalActions } from "@/approvals/approval-actions";
import { Sprint2EmptyState } from "@/shell/workspace-states";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function ApprovalsQueuePage() {
  const db = getDb();
  const user = loadCurrentUser(db, resolveCurrentUserId(await headers()));

  if (!user) {
    return (
      <Sprint2EmptyState
        eyebrow="Руководителю"
        title="Согласования"
        note="Текущий пользователь не задан. Войдите как руководитель или Content Owner, чтобы видеть очередь согласований."
      />
    );
  }

  const view = listApprovalQueue(db, user, new Date().toISOString());

  // Острова действий: для ожидающих — решить; для активных одобрений — отозвать.
  const actionSlotById: Record<string, React.ReactNode> = {};
  for (const it of view.pending) {
    actionSlotById[it.id] = <ApprovalActions approvalId={it.id} mode="decide" />;
  }
  for (const it of view.decided) {
    if (it.active) actionSlotById[it.id] = <ApprovalActions approvalId={it.id} mode="revoke" />;
  }

  return <ApprovalQueueView view={view} actionSlotById={actionSlotById} />;
}
