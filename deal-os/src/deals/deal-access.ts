// S1-DEAL-002 (Ф3, AC6) — SERVER-SIDE доступ к сделкам через entity-guard Sprint 0 (S0-FND-006).
// Sales видит свои; Head/Founder/Admin — все; Delivery/Content — permission-limited (в Sprint 0 нет
// handoff-схемы → пустой список). Фильтрация на сервере (pre-mortem P11: гард не обходится в UI).
//
// Слой route-guard («открыть ли экран /deals») — отдельно (route-guard.ts). Здесь — «какие КОНКРЕТНЫЕ
// сделки видит пользователь»: список и одну сделку, плюс контакты.

import { desc, eq } from "drizzle-orm";
import type { Db } from "../db/client";
import { contacts, deals } from "../db/schema";
import { canViewDeal, type CurrentUser } from "../auth/entity-guard";
import type { DealRow } from "./deal-model";

const LEADERSHIP = ["head_of_sales", "founder"];
const SALES = ["sales_manager", "experienced_sales_manager"];

/** Видит ли роль ЛЮБЫЕ сделки в списке (без учёта владения) — для построения запроса. */
function scope(user: CurrentUser): "all" | "own" | "none" {
  if (user.role === "admin" || LEADERSHIP.includes(user.role)) return "all";
  if (SALES.includes(user.role)) return "own";
  return "none"; // delivery (нет handoff в Sprint 0), content_owner → permission-limited
}

export interface DealListItem {
  id: string;
  companyName: string;
  title: string;
  ownerUserId: string;
  funnelStage: string;
  status: string;
  riskLevel: string | null;
  qualificationScore: number | null;
  nextStep: string | null;
  nextStepOwner: string | null;
  nextStepDueAt: string | null;
}

/** Доступен ли пользователю хоть какой-то список (false → permission-limited state, AC6). */
export function hasDealListAccess(user: CurrentUser): boolean {
  return scope(user) !== "none";
}

/**
 * Список видимых сделок (server-side фильтр). Колонки — для списка (§6.1: status/owner/stage/risk/
 * next step/score). Defense-in-depth: дополнительно прогоняем через canViewDeal (тот же предикат).
 */
export function listVisibleDeals(db: Db, user: CurrentUser): DealListItem[] {
  const s = scope(user);
  if (s === "none") return [];

  const cols = {
    id: deals.id,
    companyName: deals.companyName,
    title: deals.title,
    ownerUserId: deals.ownerUserId,
    funnelStage: deals.funnelStage,
    status: deals.status,
    riskLevel: deals.riskLevel,
    qualificationScore: deals.qualificationScore,
    nextStep: deals.nextStep,
    nextStepOwner: deals.nextStepOwner,
    nextStepDueAt: deals.nextStepDueAt,
  };

  const rows =
    s === "own"
      ? db.select(cols).from(deals).where(eq(deals.ownerUserId, user.id)).orderBy(desc(deals.updatedAt)).all()
      : db.select(cols).from(deals).orderBy(desc(deals.updatedAt)).all();

  // Defense-in-depth: тот же entity-предикат, что и на детали (никогда не «протёк» чужой owner).
  return rows.filter((r) => canViewDeal(user, { ownerUserId: r.ownerUserId }));
}

/**
 * Загрузить одну сделку, если пользователь её видит. Возвращает null если сделки нет ИЛИ доступ
 * запрещён (приватность: не раскрываем существование — страница маппит null → notFound, §6.2).
 */
export function loadVisibleDeal(db: Db, user: CurrentUser, dealId: string): DealRow | null {
  const row = db.select().from(deals).where(eq(deals.id, dealId)).all()[0];
  if (!row) return null;
  if (!canViewDeal(user, { ownerUserId: row.ownerUserId })) return null;
  return row;
}

export type ContactRow = typeof contacts.$inferSelect;

/** Контакты сделки (S1-DEAL-004). Вызывать только после loadVisibleDeal (доступ уже проверен). */
export function loadDealContacts(db: Db, dealId: string): ContactRow[] {
  return db
    .select()
    .from(contacts)
    .where(eq(contacts.dealId, dealId))
    .orderBy(desc(contacts.isDecisionMaker), desc(contacts.isEconomicBuyer))
    .all();
}
