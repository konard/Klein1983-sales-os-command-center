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
import { buildStateStrip } from "@/deals/state-strip-model";
import { DealDetailView } from "@/deals/deal-detail-view";
import { DealStageForm } from "@/deals/deal-stage-form";
import { DealNextStepForm } from "@/deals/deal-next-step-form";
import { DealTagsEditor } from "@/deals/deal-tags-editor";
import { listDealTags } from "@/deals/deal-tags-service";
import { listDiscoveryNotes } from "@/discovery/discovery-service";
import { loadLatestReview } from "@/ai/review-service";
import { buildReviewView } from "@/ai/review-view-model";
import { ReviewView } from "@/ai/review-view";
import { ReviewExtractionActions, RunReviewButton } from "@/ai/review-actions";
import { listChaosRows } from "@/chaos/chaos-service";
import { listLossRows } from "@/loss/loss-service";
import { latestRiskScore } from "@/risk/risk-service";
import { AssessmentView } from "@/assessment/assessment-view";
import { AddChaosRow, AddLossRow, SaveRiskScore } from "@/assessment/assessment-forms";
import { proposalReadinessForDeal } from "@/proposal/readiness-gate";
import { listFollowUpDrafts } from "@/followup/followup-service";
import { buildFollowUpView } from "@/followup/followup-view-model";
import { FollowUpView } from "@/followup/followup-view";
import { FollowUpActions } from "@/followup/followup-form";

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

  // Ф4 — discovery (недоверенный вход) + последний детерминированный review_call.
  const notes = listDiscoveryNotes(db, user, dealId);
  const latestReview = loadLatestReview(db, dealId);
  const reviewVm = latestReview ? buildReviewView(latestReview, notes) : null;
  const canEdit = deal.ownerUserId === user.id || user.role === "head_of_sales" || user.role === "admin";

  const discoverySlot = reviewVm ? (
    <ReviewView
      vm={reviewVm}
      runReviewSlot={
        <RunReviewButton dealId={deal.id} discoveryNoteIds={notes.map((n) => n.id)} />
      }
      actionSlots={
        canEdit
          ? Object.fromEntries(
              reviewVm.extractions
                .filter((e) => e.decision === "pending")
                .map((e) => [
                  e.fieldKey,
                  <ReviewExtractionActions
                    key={e.fieldKey}
                    reviewId={reviewVm.reviewId}
                    fieldKey={e.fieldKey}
                    suggestedValue={e.value}
                  />,
                ]),
            )
          : undefined
      }
    />
  ) : (
    <section className="mt-6" aria-labelledby="discovery-empty">
      <h2 id="discovery-empty" className="font-serif text-lg tracking-tight text-ink">
        Discovery · AI-разбор звонка
      </h2>
      <p className="mt-2 text-[13px] text-ink-secondary">
        {notes.length === 0
          ? "Заметок пока нет. Добавьте discovery-заметку — она хранится как недоверенный вход."
          : "Запустите детерминированный AI-разбор по заметкам — извлечения останутся suggested до вашего подтверждения."}
      </p>
      {notes.length > 0 && (
        <div className="mt-3">
          <RunReviewButton dealId={deal.id} discoveryNoteIds={notes.map((n) => n.id)} />
        </div>
      )}
    </section>
  );

  // Ф5 — Manual Chaos / Loss Map / Risk (инспекция + create-острова для тех, кто вправе редактировать).
  const chaosRows = listChaosRows(db, user, dealId);
  const lossRowsList = listLossRows(db, user, dealId);
  const riskSnapshot = latestRiskScore(db, user, dealId);

  // Sprint 3 / Ф5 (REQ-GLOB-002) — сводка готовности КП (read-only) для сигнала «путь к КП».
  const proposalReadiness = proposalReadinessForDeal(db, user, dealId, new Date().toISOString());

  // Ф6 (AC13, REQ-GLOB-002) — агрегируем сигналы Ф3–Ф5 в state-strip заголовка сделки.
  const stateStrip = buildStateStrip({
    deal,
    ownerName: ownerRow?.name ?? deal.ownerUserId,
    chaosRows,
    lossRows: lossRowsList,
    riskSnapshot,
    health,
    proposalReadiness,
  });

  const assessmentSlot = (
    <AssessmentView
      chaosRows={chaosRows}
      lossRows={lossRowsList}
      riskSnapshot={riskSnapshot}
      chaosAddSlot={canEdit ? <AddChaosRow dealId={deal.id} /> : undefined}
      lossAddSlot={canEdit ? <AddLossRow dealId={deal.id} chaosRowIds={chaosRows.map((r) => r.id)} /> : undefined}
      riskAddSlot={canEdit ? <SaveRiskScore dealId={deal.id} /> : undefined}
    />
  );

  // Sprint 3 / Ф1 — письма-напоминания (draft-only). Действия (скан/пометка) — только для тех, кто вправе редактировать.
  const followUpRows = listFollowUpDrafts(db, user, dealId);
  const followUpViews = followUpRows.map(buildFollowUpView);
  const followUpActions: Record<string, React.ReactNode> = {};
  if (canEdit) {
    for (const v of followUpViews) {
      followUpActions[v.id] = (
        <FollowUpActions
          dealId={deal.id}
          draftId={v.id}
          unsafePromiseStatus={v.unsafePromiseStatus}
          alreadySent={v.status === "sent_manually"}
        />
      );
    }
  }
  const followUpSlot = <FollowUpView drafts={followUpViews} actionSlotById={followUpActions} />;

  // Issue #3 — метки сделки (свободные ярлыки). Доступ к чтению уже проверен (loadVisibleDeal выше);
  // добавление/снятие — только для тех, кто вправе редактировать (canEdit), сервер проверяет повторно.
  const dealTagRows = listDealTags(db, user, dealId);
  const tagsSlot = (
    <DealTagsEditor
      dealId={deal.id}
      initialTags={dealTagRows.map((t) => ({ id: t.id, label: t.label }))}
      canEdit={canEdit}
    />
  );

  return (
    <DealDetailView
      deal={deal}
      ownerName={ownerRow?.name ?? deal.ownerUserId}
      contacts={contacts}
      health={health}
      stateStrip={stateStrip}
      discoverySlot={discoverySlot}
      assessmentSlot={assessmentSlot}
      followUpSlot={followUpSlot}
      tagsSlot={tagsSlot}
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
