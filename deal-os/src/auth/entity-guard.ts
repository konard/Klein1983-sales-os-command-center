// S0-FND-006 — ENTITY guard (слой 2 из 2). Решает «видит/редактирует ли пользователь
// КОНКРЕТНУЮ сущность», по владению и роли. Намеренно НЕ знает о маршрутах — это слой
// route-guard.ts. Вместе они дают AC3: открытый экран ≠ доступ к чужой приватной сделке.
//
// Источник правил: Architecture Data Spec §6 (Edit deal confirmed fields: own/all/…;
// View raw/redacted client notes: own permitted / all permitted / handoff-approved subset).

import type { Role } from "./roles";

/** Минимум о текущем пользователе для entity-решений. */
export type CurrentUser = { id: string; role: Role };

/** Минимум о сделке для ownership-решений. */
export type DealOwnership = { ownerUserId: string };

const LEADERSHIP: Role[] = ["head_of_sales", "founder"];
const SALES: Role[] = ["sales_manager", "experienced_sales_manager"];

function isLeadership(role: Role): boolean {
  return LEADERSHIP.includes(role);
}

/**
 * Может ли пользователь ВИДЕТЬ конкретную сделку.
 * - admin / head / founder → все сделки;
 * - sales → только свои (owner_user_id === user.id);
 * - delivery → только handoff-approved (в Sprint 0 handoff-схемы НЕТ → false; зафиксировано в AC3);
 * - content_owner → нет доступа к сделкам.
 */
export function canViewDeal(user: CurrentUser, deal: DealOwnership): boolean {
  if (user.role === "admin" || isLeadership(user.role)) return true;
  if (SALES.includes(user.role)) return deal.ownerUserId === user.id;
  return false; // delivery (нет handoff в Sprint 0), content_owner
}

/**
 * Может ли пользователь РЕДАКТИРОВАТЬ подтверждённые поля сделки.
 * - admin / head / founder → все (для head/founder — с аудитом);
 * - sales → только свои;
 * - delivery / content_owner → нет.
 */
export function canEditDeal(user: CurrentUser, deal: DealOwnership): boolean {
  if (user.role === "admin" || isLeadership(user.role)) return true;
  if (SALES.includes(user.role)) return deal.ownerUserId === user.id;
  return false;
}

/** Ошибка отказа на entity-level (404 для приватности — не раскрываем существование). */
export class EntityAccessError extends Error {
  constructor(
    public readonly entityType: string,
    public readonly entityId: string,
  ) {
    super(`entity_access_denied: ${entityType}:${entityId}`);
    this.name = "EntityAccessError";
  }
}

/** Гард для server-route: бросает EntityAccessError, если пользователь не видит сделку. */
export function assertCanViewDeal(
  user: CurrentUser,
  deal: DealOwnership & { id: string },
): void {
  if (!canViewDeal(user, deal)) throw new EntityAccessError("deal", deal.id);
}
