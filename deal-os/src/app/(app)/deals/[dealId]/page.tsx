// S1-DEAL-002/003/004 (Ф3, AC6–AC8) — карточка сделки. Server component: видимость через
// entity-guard (loadVisibleDeal → null если нет доступа/нет сделки → notFound, приватность §6).
// Редактирование next step / стадии — клиентские острова, мутации идут на PATCH /api/deals/:id.

import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { users } from "@/db/schema";
import { loadCurrentUser, resolveCurrentUserId } from "@/auth/current-user";
import { loadDealContacts, loadVisibleDeal } from "@/deals/deal-access";
import {
  DEAL_STATUSES,
  DEAL_STATUS_LABELS,
  FUNNEL_STAGES,
  FUNNEL_STAGE_LABELS,
} from "@/deals/deal-model";
import { nextStepHealth } from "@/deals/next-step";
import { DealDetailView } from "@/deals/deal-detail-view";
import { DealStageForm } from "@/deals/deal-stage-form";
import { DealNextStepForm } from "@/deals/deal-next-step-form";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const STAGE_OPTIONS = FUNNEL_STAGES.map((s) => ({ value: s, label: FUNNEL_STAGE_LABELS[s] }));
const STATUS_OPTIONS = DEAL_STATUSES.map((s) => ({ value: s, label: DEAL_STATUS_LABELS[s] }));

/** ISO-дата → YYYY-MM-DD для <input type=date> (пустая если нет/невалидна). */
function toDateInput(iso: string | null): string {
  if (!iso) return "";
  const t = Date.parse(iso);
  return Number.isNaN(t) ? "" : new Date(t).toISOString().slice(0, 10);
}

export default async function DealDetailPage({
  params,
}: {
  params: Promise<{ dealId: string }>;
}) {
  const { dealId } = await params;
  const db = getDb();
  const user = loadCurrentUser(db, resolveCurrentUserId(await headers()));
  if (!user) notFound();

  const deal = loadVisibleDeal(db, user, dealId);
  if (!deal) notFound(); // нет доступа ИЛИ нет сделки → 404 (не раскрываем существование)

  const contacts = loadDealContacts(db, dealId);
  const ownerRow = db.select({ name: users.name }).from(users).where(eq(users.id, deal.ownerUserId)).all()[0];
  const health = nextStepHealth(deal, new Date());

  return (
    <DealDetailView
      deal={deal}
      ownerName={ownerRow?.name ?? deal.ownerUserId}
      contacts={contacts}
      health={health}
      nextStepEditorSlot={
        <DealNextStepForm
          dealId={deal.id}
          initialAction={deal.nextStep ?? ""}
          initialOwner={deal.nextStepOwner ?? ""}
          initialDueAt={toDateInput(deal.nextStepDueAt)}
        />
      }
      stageEditorSlot={
        <DealStageForm
          dealId={deal.id}
          currentStage={deal.funnelStage}
          currentStatus={deal.status}
          stageOptions={STAGE_OPTIONS}
          statusOptions={STATUS_OPTIONS}
        />
      }
    />
  );
}
