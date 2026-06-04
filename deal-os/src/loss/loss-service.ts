// S1-DEAL-007 (Ф5, AC12) — Loss Map CRUD. Источник: Functional REQ-DEAL-005, loss-map.md.
// Все мутации — через central write helper. Слабое доказательство = ГИПОТЕЗА, не утверждение
// (QA-DEAL-005): proposalUseStatus детерминируется lossClaimStatus, не вводится вручную.
// Доступ: canViewDeal (read) / canEditDeal (write), server-side.

import { desc, eq } from "drizzle-orm";
import type { Db } from "../db/client";
import { lossRows } from "../db/schema";
import { commitWrite } from "../data/write-helper";
import { canEditDeal, canViewDeal, EntityAccessError, type CurrentUser } from "../auth/entity-guard";
import { loadVisibleDeal } from "../deals/deal-access";
import { isLossCategory, lossClaimStatus, type LossClaimStatus } from "./loss-model";

export type LossRow = typeof lossRows.$inferSelect;

function assertEdit(db: Db, user: CurrentUser, dealId: string) {
  const deal = loadVisibleDeal(db, user, dealId);
  if (!deal || !canEditDeal(user, { ownerUserId: deal.ownerUserId })) {
    throw new EntityAccessError("deal", dealId);
  }
  return deal;
}

export interface LossInput {
  lossCategory?: string;
  loss?: string;
  whereItHappens?: string;
  evidence?: string;
  estimatedCostText?: string;
  estimatedCostValue?: number;
  confidence?: string; // high|medium|low
  nextProof?: string;
  baselineStatus?: string; // baseline_confirmed | baseline_pending | no_baseline
  manualChaosRowId?: string; // связь chaos→loss (QA-DEAL-004)
}

export type LossWriteResult =
  | { ok: true; id: string; auditId: string; claimStatus: LossClaimStatus }
  | { ok: false; reason: "invalid_category" };

function randomSuffix(): string {
  return Math.random().toString(36).slice(2, 8);
}

/** proposalUseStatus детерминируется доказанностью: claim → claim_ready, иначе hypothesis_only. */
function proposalUseFor(status: LossClaimStatus): string {
  return status === "claim" ? "claim_ready" : "hypothesis_only";
}

export function createLossRow(
  db: Db,
  user: CurrentUser,
  dealId: string,
  input: LossInput,
): LossWriteResult {
  assertEdit(db, user, dealId);
  if (input.lossCategory && !isLossCategory(input.lossCategory)) {
    return { ok: false, reason: "invalid_category" };
  }

  const claimStatus = lossClaimStatus({
    evidence: input.evidence,
    confidence: input.confidence,
    baselineStatus: input.baselineStatus,
  });
  const id = `loss_${dealId}_${randomSuffix()}`;
  const res = commitWrite(db, {
    validate: () => ({ id }),
    mutate: (tx) => {
      tx.insert(lossRows)
        .values({
          id,
          dealId,
          manualChaosRowId: input.manualChaosRowId ?? null,
          lossCategory: input.lossCategory ?? null,
          loss: input.loss ?? null,
          whereItHappens: input.whereItHappens ?? null,
          evidence: input.evidence ?? null,
          estimatedCostText: input.estimatedCostText ?? null,
          estimatedCostValue: input.estimatedCostValue ?? null,
          confidence: input.confidence ?? null,
          nextProof: input.nextProof ?? null,
          baselineStatus: input.baselineStatus ?? "no_baseline",
          // Детерминировано доказанностью — не вручную (QA-DEAL-005: слабый evidence = гипотеза).
          proposalUseStatus: proposalUseFor(claimStatus),
          privacyClass: "client_confidential",
        })
        .run();
    },
    audit: {
      actorUserId: user.id,
      action: "loss_map.create",
      entityType: "loss_row",
      entityId: id,
      newValueSummary: `${input.lossCategory ?? "loss"} · ${claimStatus} · conf=${input.confidence ?? "—"}`,
      reason: claimStatus === "hypothesis" ? "Потеря-гипотеза (слабое доказательство)" : "Подтверждённая потеря",
    },
    analytics: {
      eventName: "loss_row_added",
      userId: user.id,
      dealId,
      entityType: "loss_row",
      entityId: id,
      payload: {
        confidence: input.confidence ?? "none",
        claimStatus,
        linkedChaos: input.manualChaosRowId ? "true" : "false",
      },
    },
  });
  return { ok: true, id, auditId: res.auditId, claimStatus };
}

export interface LossPatch {
  evidence?: string;
  confidence?: string;
  baselineStatus?: string;
  nextProof?: string;
}

export function updateLossRow(
  db: Db,
  user: CurrentUser,
  rowId: string,
  patch: LossPatch,
): LossWriteResult {
  const row = db.select().from(lossRows).where(eq(lossRows.id, rowId)).all()[0];
  if (!row) throw new EntityAccessError("loss_row", rowId);
  assertEdit(db, user, row.dealId);

  const merged = {
    evidence: patch.evidence ?? row.evidence,
    confidence: patch.confidence ?? row.confidence,
    baselineStatus: patch.baselineStatus ?? row.baselineStatus,
  };
  const claimStatus = lossClaimStatus(merged);

  const res = commitWrite(db, {
    validate: () => ({ rowId }),
    mutate: (tx) => {
      tx.update(lossRows)
        .set({
          evidence: merged.evidence,
          confidence: merged.confidence,
          baselineStatus: merged.baselineStatus,
          nextProof: patch.nextProof ?? row.nextProof,
          proposalUseStatus: proposalUseFor(claimStatus),
          updatedAt: new Date().toISOString(),
        })
        .where(eq(lossRows.id, rowId))
        .run();
    },
    audit: {
      actorUserId: user.id,
      action: "loss_map.update",
      entityType: "loss_row",
      entityId: rowId,
      oldValueSummary: `conf=${row.confidence ?? "—"}`,
      newValueSummary: `conf=${merged.confidence ?? "—"} · ${claimStatus}`,
      reason: "Обновлена строка карты потерь",
    },
    analytics: {
      eventName: "loss_row_added",
      userId: user.id,
      dealId: row.dealId,
      entityType: "loss_row",
      entityId: rowId,
      payload: { confidence: merged.confidence ?? "none", claimStatus, updated: "true" },
    },
  });
  return { ok: true, id: rowId, auditId: res.auditId, claimStatus };
}

export function listLossRows(db: Db, user: CurrentUser, dealId: string): LossRow[] {
  const deal = loadVisibleDeal(db, user, dealId);
  if (!deal || !canViewDeal(user, { ownerUserId: deal.ownerUserId })) {
    throw new EntityAccessError("deal", dealId);
  }
  return db.select().from(lossRows).where(eq(lossRows.dealId, dealId)).orderBy(desc(lossRows.createdAt)).all();
}
