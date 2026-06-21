// S6-HAND-002/003 (Sprint 6 / M7) — страница передачи. Server component: ветвление по роли.
// Delivery → курированная проекция (loadDeliveryHandoffView, граница в данных). Владелец/leadership/
// admin → Handoff Builder (buildHandoffContext; нет доступа → notFound, приватность §6).

import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { getDb } from "@/db/client";
import { loadCurrentUser, resolveCurrentUserId } from "@/auth/current-user";
import { EntityAccessError } from "@/auth/entity-guard";
import { buildHandoffContext, promisedApprovalsHint } from "@/handoff/handoff-service";
import { buildHandoffViewModel } from "@/handoff/handoff-view-model";
import { loadDeliveryHandoffView } from "@/handoff/handoff-access";
import { HandoffBuilderView } from "@/handoff/handoff-builder-view";
import { HandoffBuilderForm } from "@/handoff/handoff-builder-form";
import { DeliveryHandoffViewComponent } from "@/handoff/delivery-handoff-view";
import { DeliveryNoteForm } from "@/handoff/delivery-note-form";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function HandoffPage({ params }: { params: Promise<{ dealId: string }> }) {
  const { dealId } = await params;
  const db = getDb();
  const user = loadCurrentUser(db, resolveCurrentUserId(await headers()));
  if (!user) notFound();

  // Delivery — курированная проекция (граница в данных, не в UI).
  if (user.role === "delivery") {
    const view = loadDeliveryHandoffView(db, user, dealId);
    return (
      <DeliveryHandoffViewComponent
        view={view}
        noteFormSlot={view.accessible ? <DeliveryNoteForm dealId={dealId} /> : undefined}
      />
    );
  }

  // Владелец / leadership / admin — Handoff Builder. Загрузку (с проверкой доступа) выносим из JSX.
  let context;
  try {
    context = buildHandoffContext(db, user, dealId);
  } catch (err) {
    if (err instanceof EntityAccessError) notFound();
    throw err;
  }

  const vm = buildHandoffViewModel(context.evaluation, context.handoff.status);
  return (
    <HandoffBuilderView
      context={context}
      vm={vm}
      promisedApprovalHint={promisedApprovalsHint(db, dealId)}
      editorSlot={<HandoffBuilderForm dealId={dealId} handoff={context.handoff} />}
    />
  );
}
