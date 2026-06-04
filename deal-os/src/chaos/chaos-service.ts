// S1-DEAL-006 (Ф5, AC12) — Manual Chaos CRUD. Источник: Functional REQ-DEAL-004, manual-chaos-map.md.
// Все мутации — через central write helper (validate→redact→tx→AuditLog+AnalyticsEvent), как в Ф3/Ф4.
// score 4-5 ⇒ обязателен next action (manual-chaos §Next Action) + кандидат на Loss Map (QA-DEAL-004).
// Доступ: canViewDeal (read) / canEditDeal (write), server-side (pre-mortem P11).

import { desc, eq } from "drizzle-orm";
import type { Db } from "../db/client";
import { manualChaosRows } from "../db/schema";
import { commitWrite } from "../data/write-helper";
import { canEditDeal, canViewDeal, EntityAccessError, type CurrentUser } from "../auth/entity-guard";
import { loadVisibleDeal } from "../deals/deal-access";
import { isValidChaosScore, isLossCandidate, requiresNextAction } from "./chaos-model";

export type ChaosRow = typeof manualChaosRows.$inferSelect;

function assertEdit(db: Db, user: CurrentUser, dealId: string) {
  const deal = loadVisibleDeal(db, user, dealId);
  if (!deal || !canEditDeal(user, { ownerUserId: deal.ownerUserId })) {
    throw new EntityAccessError("deal", dealId);
  }
  return deal;
}

export interface ChaosInput {
  processStep?: string;
  personRole?: string;
  toolPlace?: string;
  manualAction?: string;
  whatBreaks?: string;
  frequency?: string;
  owner?: string;
  score: number;
  nextAction?: string;
  sourceNoteId?: string;
}

export type ChaosWriteResult =
  | { ok: true; id: string; auditId: string; lossCandidate: boolean }
  | { ok: false; reason: "invalid_score" | "next_action_required" };

function randomSuffix(): string {
  return Math.random().toString(36).slice(2, 8);
}

/** Создать строку Manual Chaos. score 4-5 без next action → next_action_required (manual-chaos §Next Action). */
export function createChaosRow(
  db: Db,
  user: CurrentUser,
  dealId: string,
  input: ChaosInput,
): ChaosWriteResult {
  assertEdit(db, user, dealId);
  if (!isValidChaosScore(input.score)) return { ok: false, reason: "invalid_score" };
  if (requiresNextAction(input.score) && (!input.nextAction || input.nextAction.trim().length === 0)) {
    return { ok: false, reason: "next_action_required" };
  }

  const id = `mcr_${dealId}_${randomSuffix()}`;
  const lossCandidate = isLossCandidate(input.score);
  const res = commitWrite(db, {
    validate: () => ({ id }),
    mutate: (tx) => {
      tx.insert(manualChaosRows)
        .values({
          id,
          dealId,
          processStep: input.processStep ?? null,
          personRole: input.personRole ?? null,
          toolPlace: input.toolPlace ?? null,
          manualAction: input.manualAction ?? null,
          whatBreaks: input.whatBreaks ?? null,
          frequency: input.frequency ?? null,
          owner: input.owner ?? null,
          score: input.score,
          nextAction: input.nextAction ?? null,
          status: "open",
          sourceNoteId: input.sourceNoteId ?? null,
        })
        .run();
    },
    audit: {
      actorUserId: user.id,
      action: "manual_chaos.create",
      entityType: "manual_chaos_row",
      entityId: id,
      newValueSummary: `${input.processStep ?? "шаг"} · score=${input.score}${lossCandidate ? " · loss-кандидат" : ""}`,
      reason: "Создана строка карты ручного хаоса",
    },
    analytics: {
      eventName: "manual_chaos_row_scored",
      userId: user.id,
      dealId,
      entityType: "manual_chaos_row",
      entityId: id,
      payload: { score: String(input.score), lossCandidate: lossCandidate ? "true" : "false" },
    },
  });
  return { ok: true, id, auditId: res.auditId, lossCandidate };
}

export interface ChaosPatch {
  score?: number;
  nextAction?: string;
  status?: string;
  whatBreaks?: string;
}

/** Обновить строку Manual Chaos. Сохраняет правило score 4-5 → обязателен next action. */
export function updateChaosRow(
  db: Db,
  user: CurrentUser,
  rowId: string,
  patch: ChaosPatch,
): ChaosWriteResult {
  const row = db.select().from(manualChaosRows).where(eq(manualChaosRows.id, rowId)).all()[0];
  if (!row) throw new EntityAccessError("manual_chaos_row", rowId);
  assertEdit(db, user, row.dealId);

  const nextScore = patch.score ?? row.score ?? 0;
  if (patch.score !== undefined && !isValidChaosScore(patch.score)) return { ok: false, reason: "invalid_score" };
  const nextAction = patch.nextAction ?? row.nextAction ?? "";
  if (requiresNextAction(nextScore) && nextAction.trim().length === 0) {
    return { ok: false, reason: "next_action_required" };
  }

  const lossCandidate = isLossCandidate(nextScore);
  const res = commitWrite(db, {
    validate: () => ({ rowId }),
    mutate: (tx) => {
      tx.update(manualChaosRows)
        .set({
          score: patch.score ?? row.score,
          nextAction: patch.nextAction ?? row.nextAction,
          status: patch.status ?? row.status,
          whatBreaks: patch.whatBreaks ?? row.whatBreaks,
          updatedAt: new Date().toISOString(),
        })
        .where(eq(manualChaosRows.id, rowId))
        .run();
    },
    audit: {
      actorUserId: user.id,
      action: "manual_chaos.update",
      entityType: "manual_chaos_row",
      entityId: rowId,
      oldValueSummary: `score=${row.score}`,
      newValueSummary: `score=${nextScore}${lossCandidate ? " · loss-кандидат" : ""}`,
      reason: "Обновлена строка карты ручного хаоса",
    },
    analytics: {
      eventName: "manual_chaos_row_scored",
      userId: user.id,
      dealId: row.dealId,
      entityType: "manual_chaos_row",
      entityId: rowId,
      payload: { score: String(nextScore), lossCandidate: lossCandidate ? "true" : "false" },
    },
  });
  return { ok: true, id: rowId, auditId: res.auditId, lossCandidate };
}

/** Список строк Manual Chaos сделки (read). */
export function listChaosRows(db: Db, user: CurrentUser, dealId: string): ChaosRow[] {
  const deal = loadVisibleDeal(db, user, dealId);
  if (!deal || !canViewDeal(user, { ownerUserId: deal.ownerUserId })) {
    throw new EntityAccessError("deal", dealId);
  }
  return db
    .select()
    .from(manualChaosRows)
    .where(eq(manualChaosRows.dealId, dealId))
    .orderBy(desc(manualChaosRows.score))
    .all();
}
