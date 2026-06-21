// S6-HAND-001/002 (Sprint 6 / M7) — Handoff Builder сервис. Источник: Functional REQ-HAND-001/002.
// Все мутации — через central write helper (audit+analytics). Доступ на редактирование: владелец
// сделки (sales) / leadership / admin (canEditDeal); Delivery редактировать НЕ может (граница — S6-HAND-003).
// markReady гейтится evaluateHandoff (REQ-HAND-002): неполная передача → blocked, ready не ставится (R-014).

import { and, eq, inArray } from "drizzle-orm";
import type { Db } from "../db/client";
import { approvals, handoffs, proposalDrafts } from "../db/schema";
import { commitWrite } from "../data/write-helper";
import {
  canEditDeal,
  canViewDeal,
  EntityAccessError,
  type CurrentUser,
} from "../auth/entity-guard";
import { loadVisibleDeal, loadDealContacts } from "../deals/deal-access";
import { evaluateHandoff, completenessScore, type HandoffEvaluation, type HandoffFields } from "./handoff-model";

export type HandoffRow = typeof handoffs.$inferSelect;

function handoffIdFor(dealId: string): string {
  return `handoff_${dealId}`;
}

/** Загрузить сделку для редактирования передачи (владелец/leadership/admin). Бросает при отказе. */
function assertEditDeal(db: Db, user: CurrentUser, dealId: string) {
  const deal = loadVisibleDeal(db, user, dealId);
  if (!deal || !canEditDeal(user, { ownerUserId: deal.ownerUserId })) {
    throw new EntityAccessError("deal", dealId);
  }
  return deal;
}

/** Прочитать передачу сделки (или null). Только чтение, без создания. */
export function getHandoff(db: Db, dealId: string): HandoffRow | null {
  return db.select().from(handoffs).where(eq(handoffs.id, handoffIdFor(dealId))).all()[0] ?? null;
}

/**
 * Гарантировать наличие черновика передачи для сделки (создаёт draft, если нет).
 * Доступ — редактор сделки. Возвращает строку передачи.
 */
export function ensureHandoff(db: Db, user: CurrentUser, dealId: string): HandoffRow {
  assertEditDeal(db, user, dealId);
  const existing = getHandoff(db, dealId);
  if (existing) return existing;

  const id = handoffIdFor(dealId);
  commitWrite(db, {
    validate: () => ({ id }),
    mutate: (tx) => {
      tx.insert(handoffs)
        .values({ id, dealId, status: "draft", completenessScore: 0, privacyClass: "client_confidential" })
        .onConflictDoNothing()
        .run();
    },
    audit: {
      actorUserId: user.id,
      action: "handoff.create",
      entityType: "handoff",
      entityId: id,
      newValueSummary: "draft",
    },
    analytics: {
      eventName: "handoff_drafted",
      userId: user.id,
      dealId,
      entityType: "handoff",
      entityId: id,
    },
  });
  return getHandoff(db, dealId)!;
}

/** Патч полей передачи (REQ-HAND-001). Любое из обязательных полей. Пересчитывает completeness_score. */
export type HandoffPatch = Partial<HandoffFields>;

const PATCHABLE: (keyof HandoffFields)[] = [
  "businessProblem",
  "desiredResult",
  "currentProcess",
  "whereProcessBreaks",
  "usersJson",
  "toolsJson",
  "integrations",
  "dataNotes",
  "securityLegalNotes",
  "timeline",
  "budgetStatus",
  "promised",
  "mustNotBePromised",
  "risksUnknownsJson",
  "agreedNextStep",
  "materialsSentJson",
];

export interface HandoffWriteResult {
  ok: true;
  id: string;
  evaluation: HandoffEvaluation;
  status: string;
}

/** Обновить поля передачи. Статус ready→draft при правке (полнота могла измениться). */
export function updateHandoff(
  db: Db,
  user: CurrentUser,
  dealId: string,
  patch: HandoffPatch,
): HandoffWriteResult {
  assertEditDeal(db, user, dealId);
  const current = ensureHandoff(db, user, dealId);

  const merged: HandoffFields = { ...current };
  const set: Record<string, unknown> = {};
  for (const key of PATCHABLE) {
    if (key in patch && patch[key] !== undefined) {
      const val = patch[key] ?? null;
      (merged as Record<string, unknown>)[key] = val;
      // camelCase → колонка drizzle сама маппит; используем имя поля схемы.
      set[key] = val;
    }
  }

  const score = completenessScore(merged);
  // Правка может «сломать» ранее достигнутый ready → откатываем в draft (явная, не тихая перезапись).
  const nextStatus = current.status === "ready" ? "draft" : current.status;

  commitWrite(db, {
    validate: () => ({ id: current.id }),
    mutate: (tx) => {
      tx.update(handoffs)
        .set({ ...set, completenessScore: score, status: nextStatus, updatedAt: new Date().toISOString() })
        .where(eq(handoffs.id, current.id))
        .run();
    },
    audit: {
      actorUserId: user.id,
      action: "handoff.update",
      entityType: "handoff",
      entityId: current.id,
      oldValueSummary: `score=${current.completenessScore ?? 0} · ${current.status}`,
      newValueSummary: `score=${score} · ${nextStatus}`,
      reason: "Обновлены поля передачи",
    },
    analytics: {
      eventName: "handoff_drafted",
      userId: user.id,
      dealId,
      entityType: "handoff",
      entityId: current.id,
      payload: { score: String(score), status: nextStatus },
    },
  });

  return { ok: true, id: current.id, evaluation: evaluateHandoff(merged), status: nextStatus };
}

export type MarkReadyResult =
  | { ok: true; id: string; status: "ready"; evaluation: HandoffEvaluation }
  | { ok: false; reason: "incomplete"; evaluation: HandoffEvaluation };

/**
 * Пометить передачу ready (REQ-HAND-002). Гейт: evaluateHandoff. Неполная → blocked (R-014),
 * ready НЕ ставится, возвращаются читаемые блокеры. Полная → status='ready' + handoff_marked_ready.
 */
export function markHandoffReady(db: Db, user: CurrentUser, dealId: string): MarkReadyResult {
  assertEditDeal(db, user, dealId);
  const current = ensureHandoff(db, user, dealId);
  const evaluation = evaluateHandoff(current);

  if (!evaluation.canMarkReady) {
    return { ok: false, reason: "incomplete", evaluation };
  }

  commitWrite(db, {
    validate: () => ({ id: current.id }),
    mutate: (tx) => {
      tx.update(handoffs)
        .set({ status: "ready", completenessScore: evaluation.score, reviewedByUserId: user.id, updatedAt: new Date().toISOString() })
        .where(eq(handoffs.id, current.id))
        .run();
    },
    audit: {
      actorUserId: user.id,
      action: "handoff.mark_ready",
      entityType: "handoff",
      entityId: current.id,
      oldValueSummary: current.status,
      newValueSummary: "ready",
      reason: "Передача прошла гейт полноты",
    },
    analytics: {
      eventName: "handoff_marked_ready",
      userId: user.id,
      dealId,
      entityType: "handoff",
      entityId: current.id,
      payload: { completeness_score: String(evaluation.score) },
    },
  });

  return { ok: true, id: current.id, status: "ready", evaluation };
}

/** Контекст передачи для UI-сборщика (поля передачи + производные из сделки: компания, контакты). */
export interface HandoffContext {
  deal: { id: string; companyName: string; title: string };
  contacts: { name: string; clientRole: string | null; isDecisionMaker: boolean }[];
  handoff: HandoffRow;
  evaluation: HandoffEvaluation;
}

/**
 * Сверка раздела «обещано» с approval-снимками (REQ-HAND-002): сколько одобренных согласований
 * у сделки (через её КП) — человекочитаемая подсказка для сборщика. Без одобрений — напоминание,
 * что обещания не должны требовать аппрува цены/сроков/scope.
 */
export function promisedApprovalsHint(db: Db, dealId: string): string {
  const proposalIds = db
    .select({ id: proposalDrafts.id })
    .from(proposalDrafts)
    .where(eq(proposalDrafts.dealId, dealId))
    .all()
    .map((p) => p.id);

  const approvedRows =
    proposalIds.length > 0
      ? db
          .select({ id: approvals.id })
          .from(approvals)
          .where(and(inArray(approvals.entityId, proposalIds), eq(approvals.status, "approved")))
          .all()
      : [];

  return approvedRows.length > 0
    ? `Сверка: у сделки ${approvedRows.length} одобренных согласований — раздел «Что обещано» должен опираться на них.`
    : "Нет одобренных согласований — убедитесь, что раздел «Что обещано» не содержит обещаний, требующих аппрува цены/сроков/scope.";
}

/** Собрать контекст передачи (для владельца/leadership). Бросает при отказе доступа. */
export function buildHandoffContext(db: Db, user: CurrentUser, dealId: string): HandoffContext {
  const deal = loadVisibleDeal(db, user, dealId);
  if (!deal || !canViewDeal(user, { ownerUserId: deal.ownerUserId })) {
    throw new EntityAccessError("deal", dealId);
  }
  const handoff = ensureHandoff(db, user, dealId);
  const contacts = loadDealContacts(db, dealId).map((c) => ({
    name: c.name,
    clientRole: c.clientRole,
    isDecisionMaker: c.isDecisionMaker === 1,
  }));
  return {
    deal: { id: deal.id, companyName: deal.companyName, title: deal.title },
    contacts,
    handoff,
    evaluation: evaluateHandoff(handoff),
  };
}
