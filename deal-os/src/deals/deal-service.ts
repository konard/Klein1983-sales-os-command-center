// S1-DEAL-003/004 (Ф3, AC7/AC8) — мутации сделки ТОЛЬКО через central write helper Sprint 0
// (validate → redact → tx(mutate → AuditLog → AnalyticsEvent)). Никаких прямых апдейтов в обход.
// Перед записью — entity-guard canEditDeal (server-side). Аналитика: deal_stage_changed,
// next_step_updated, deal_fields_updated (стабильные локальные имена событий).

import { eq } from "drizzle-orm";
import type { Db } from "../db/client";
import { contacts, deals, lossRows, manualChaosRows, riskScores } from "../db/schema";
import { commitWrite } from "../data/write-helper";
import { canEditDeal, EntityAccessError, type CurrentUser } from "../auth/entity-guard";
import { isDealStatus, isFunnelStage, stageLabel, type FunnelStage } from "./deal-model";
import { evaluateStageTransition, type GateContext, type GateEvaluation } from "./stage-gates";

/** Загрузить сделку для редактирования + проверить право edit. Бросает EntityAccessError. */
function loadEditable(db: Db, user: CurrentUser, dealId: string) {
  const row = db.select().from(deals).where(eq(deals.id, dealId)).all()[0];
  // Не раскрываем существование: нет сделки ИЛИ нет права → одинаковый отказ (приватность §6).
  if (!row || !canEditDeal(user, { ownerUserId: row.ownerUserId })) {
    throw new EntityAccessError("deal", dealId);
  }
  return row;
}

function gateContextFor(db: Db, deal: typeof deals.$inferSelect): GateContext {
  const chaos = db.select({ id: manualChaosRows.id }).from(manualChaosRows).where(eq(manualChaosRows.dealId, deal.id)).all();
  const loss = db.select({ id: lossRows.id }).from(lossRows).where(eq(lossRows.dealId, deal.id)).all();
  const risk = db.select({ id: riskScores.id }).from(riskScores).where(eq(riskScores.dealId, deal.id)).all();
  return {
    painSummary: deal.painSummary,
    goalSummary: deal.goalSummary,
    processSummary: deal.processSummary,
    ownerOfProcess: deal.ownerOfProcess,
    proposedFirstStep: deal.proposedFirstStep,
    dataSecurityNotes: deal.dataSecurityNotes,
    champion: deal.champion,
    budgetStatus: deal.budgetStatus,
    nextStep: deal.nextStep,
    chaosRowCount: chaos.length,
    lossRowCount: loss.length,
    riskScoreCount: risk.length,
  };
}

// ── S1-DEAL-003: смена стадии/статуса с гейтом ────────────────────────────────

export interface ChangeStageInput {
  toStage?: string;
  toStatus?: string;
}

export type ChangeStageResult =
  | { ok: true; gate: GateEvaluation; auditId: string }
  | { ok: false; reason: "blocked_by_gate"; gate: GateEvaluation }
  | { ok: false; reason: "invalid_input" | "no_change" };

/**
 * Сменить funnel_stage и/или status. Forward-переход с невыполненными blockers → НЕ пишет (blocked).
 * Иначе пишет через central write helper: audit `deal.change_stage` + analytics `deal_stage_changed`.
 */
export function changeDealStage(
  db: Db,
  user: CurrentUser,
  dealId: string,
  input: ChangeStageInput,
): ChangeStageResult {
  const deal = loadEditable(db, user, dealId);

  const toStage = input.toStage;
  const toStatus = input.toStatus;
  if (toStage !== undefined && !isFunnelStage(toStage)) return { ok: false, reason: "invalid_input" };
  if (toStatus !== undefined && !isDealStatus(toStatus)) return { ok: false, reason: "invalid_input" };

  const stageChanged = toStage !== undefined && toStage !== deal.funnelStage;
  const statusChanged = toStatus !== undefined && toStatus !== deal.status;
  if (!stageChanged && !statusChanged) return { ok: false, reason: "no_change" };

  // Гейт применяется только к смене стадии (forward). Смена статуса гейтом не блокируется.
  let gate: GateEvaluation = { allowed: true, blockers: [], warnings: [], forward: false };
  if (stageChanged) {
    gate = evaluateStageTransition(deal.funnelStage, toStage as FunnelStage, gateContextFor(db, deal));
    if (!gate.allowed) return { ok: false, reason: "blocked_by_gate", gate };
  }

  const newStage = stageChanged ? (toStage as string) : deal.funnelStage;
  const newStatus = statusChanged ? (toStatus as string) : deal.status;
  const warnNote =
    gate.warnings.length > 0 ? ` (warnings: ${gate.warnings.map((w) => w.key).join(",")})` : "";

  const res = commitWrite(db, {
    validate: () => ({ newStage, newStatus }),
    mutate: (tx, v) => {
      tx.update(deals)
        .set({ funnelStage: v.newStage, status: v.newStatus, updatedAt: new Date().toISOString() })
        .where(eq(deals.id, dealId))
        .run();
    },
    audit: {
      actorUserId: user.id,
      action: "deal.change_stage",
      entityType: "deal",
      entityId: dealId,
      oldValueSummary: `stage=${stageLabel(deal.funnelStage)}, status=${deal.status}`,
      newValueSummary: `stage=${stageLabel(newStage)}, status=${newStatus}${warnNote}`,
      reason: stageChanged ? "Смена стадии воронки (gate passed)" : "Смена операционного статуса",
    },
    analytics: {
      eventName: "deal_stage_changed",
      userId: user.id,
      dealId,
      entityType: "deal",
      entityId: dealId,
      payload: {
        fromStage: deal.funnelStage,
        toStage: newStage,
        fromStatus: deal.status,
        toStatus: newStatus,
        warnings: gate.warnings.map((w) => w.key).join(","),
      },
    },
  });

  return { ok: true, gate, auditId: res.auditId };
}

// ── S1-DEAL-003: обязательный next step ───────────────────────────────────────

export interface NextStepInput {
  action?: string;
  owner?: string;
  dueAt?: string;
}

export type SetNextStepResult =
  | { ok: true; auditId: string }
  | { ok: false; reason: "incomplete"; missing: ("action" | "owner" | "date")[] };

function blank(v: string | undefined): boolean {
  return !v || v.trim().length === 0;
}

/**
 * Задать обязательный next step (действие + owner + дата). Неполный ввод → НЕ пишет (REQ-DEAL-009:
 * здоровой активной сделке нужны все три). При полном — central write helper + analytics next_step_updated.
 */
export function setDealNextStep(
  db: Db,
  user: CurrentUser,
  dealId: string,
  input: NextStepInput,
): SetNextStepResult {
  const deal = loadEditable(db, user, dealId);

  const missing: ("action" | "owner" | "date")[] = [];
  if (blank(input.action)) missing.push("action");
  if (blank(input.owner)) missing.push("owner");
  if (blank(input.dueAt) || Number.isNaN(Date.parse(input.dueAt as string))) missing.push("date");
  if (missing.length > 0) return { ok: false, reason: "incomplete", missing };

  const res = commitWrite(db, {
    validate: () => ({
      action: (input.action as string).trim(),
      owner: (input.owner as string).trim(),
      dueAt: (input.dueAt as string).trim(),
    }),
    mutate: (tx, v) => {
      tx.update(deals)
        .set({
          nextStep: v.action,
          nextStepOwner: v.owner,
          nextStepDueAt: v.dueAt,
          updatedAt: new Date().toISOString(),
        })
        .where(eq(deals.id, dealId))
        .run();
    },
    audit: {
      actorUserId: user.id,
      action: "deal.update_next_step",
      entityType: "deal",
      entityId: dealId,
      oldValueSummary: deal.nextStep ?? "(нет next step)",
      newValueSummary: `${input.action} · owner=${input.owner} · до ${input.dueAt}`,
      reason: "Обязательный next step для здоровой активной сделки (REQ-DEAL-009)",
    },
    analytics: {
      eventName: "next_step_updated",
      userId: user.id,
      dealId,
      entityType: "deal",
      entityId: dealId,
      payload: { owner: input.owner, dueAt: input.dueAt },
    },
  });

  return { ok: true, auditId: res.auditId };
}

// ── S1-DEAL-004: сохранение полей карточки ────────────────────────────────────

/** Поля карточки, редактируемые в Ф3 (owner-of-process/economic buyer/champion/ICP/source/score…). */
export interface CardFieldsInput {
  source?: string;
  icpFit?: string;
  offerFit?: string;
  ownerOfProcess?: string;
  economicBuyer?: string;
  champion?: string;
  qualificationScore?: number | null;
}

const CARD_FIELD_KEYS: (keyof CardFieldsInput)[] = [
  "source",
  "icpFit",
  "offerFit",
  "ownerOfProcess",
  "economicBuyer",
  "champion",
  "qualificationScore",
];

export type UpdateFieldsResult =
  | { ok: true; auditId: string; changedKeys: string[] }
  | { ok: false; reason: "no_change" };

/**
 * Сохранить поля карточки через central write helper (AC7: рендерятся И сохраняются через хелпер).
 * Применяет только заданные ключи; пустой набор изменений → no_change (без лишнего аудита).
 */
export function updateDealCardFields(
  db: Db,
  user: CurrentUser,
  dealId: string,
  fields: CardFieldsInput,
): UpdateFieldsResult {
  const deal = loadEditable(db, user, dealId);

  const patch: Record<string, unknown> = {};
  const changedKeys: string[] = [];
  for (const key of CARD_FIELD_KEYS) {
    if (fields[key] === undefined) continue;
    if ((deal as Record<string, unknown>)[key] === fields[key]) continue;
    patch[key] = fields[key];
    changedKeys.push(key);
  }
  if (changedKeys.length === 0) return { ok: false, reason: "no_change" };

  const res = commitWrite(db, {
    validate: () => patch,
    mutate: (tx, v) => {
      tx.update(deals)
        .set({ ...v, updatedAt: new Date().toISOString() })
        .where(eq(deals.id, dealId))
        .run();
    },
    audit: {
      actorUserId: user.id,
      action: "deal.update_fields",
      entityType: "deal",
      entityId: dealId,
      oldValueSummary: `обновлены поля: ${changedKeys.join(", ")}`,
      newValueSummary: changedKeys.map((k) => `${k}=${String(patch[k])}`).join("; "),
      reason: "Редактирование полей карточки сделки",
    },
    analytics: {
      eventName: "deal_fields_updated",
      userId: user.id,
      dealId,
      entityType: "deal",
      entityId: dealId,
      payload: { changedKeys: changedKeys.join(",") },
    },
  });

  return { ok: true, auditId: res.auditId, changedKeys };
}

/** Добавить контакт сделки (S1-DEAL-004) через central write helper. */
export interface AddContactInput {
  name: string;
  roleTitle?: string;
  clientRole?: string;
  isEconomicBuyer?: boolean;
  isChampion?: boolean;
  isDecisionMaker?: boolean;
}

export type AddContactResult =
  | { ok: true; auditId: string; contactId: string }
  | { ok: false; reason: "invalid_input" };

export function addDealContact(
  db: Db,
  user: CurrentUser,
  dealId: string,
  input: AddContactInput,
): AddContactResult {
  loadEditable(db, user, dealId);
  if (blank(input.name)) return { ok: false, reason: "invalid_input" };

  const contactId = `contact_${dealId}_${Date.now().toString(36)}`;
  const res = commitWrite(db, {
    validate: () => ({ contactId, name: input.name.trim() }),
    mutate: (tx, v) => {
      tx.insert(contacts)
        .values({
          id: v.contactId,
          dealId,
          name: v.name,
          roleTitle: input.roleTitle ?? null,
          clientRole: input.clientRole ?? null,
          isDecisionMaker: input.isDecisionMaker ? 1 : 0,
          isEconomicBuyer: input.isEconomicBuyer ? 1 : 0,
          isChampion: input.isChampion ? 1 : 0,
        })
        .run();
    },
    audit: {
      actorUserId: user.id,
      action: "deal.add_contact",
      entityType: "contact",
      entityId: contactId,
      newValueSummary: `${input.name} (${input.clientRole ?? input.roleTitle ?? "контакт"})`,
      reason: "Добавлен контакт сделки",
    },
    analytics: {
      eventName: "deal_contact_added",
      userId: user.id,
      dealId,
      entityType: "contact",
      entityId: contactId,
    },
  });

  return { ok: true, auditId: res.auditId, contactId };
}
