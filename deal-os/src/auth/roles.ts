// S0-FND-005/006 — роли и route-permission матрица.
// Источник: Architecture Data Spec §5 (Route Map) + §6 (Permission Rules).
// ВАЖНО (AC3): здесь только route-level доступ («можно ли ОТКРЫТЬ экран»). Решение «видит ли
// пользователь КОНКРЕТНУЮ сделку/лог/аппрув» — отдельный слой (entity-guard.ts), не здесь.

export const ROLES = [
  "sales_manager",
  "experienced_sales_manager",
  "head_of_sales",
  "founder",
  "delivery",
  "content_owner",
  "admin",
] as const;

export type Role = (typeof ROLES)[number];

export function isRole(value: string): value is Role {
  return (ROLES as readonly string[]).includes(value);
}

/** Группы ролей для краткости матрицы. */
const SALES: Role[] = ["sales_manager", "experienced_sales_manager"];
const LEADERSHIP: Role[] = ["head_of_sales", "founder"];

/** Ключи маршрутов (§5). Параметрические сегменты обобщены до ключа модуля. */
export const ROUTE_KEYS = [
  "today",
  "deals",
  "deals/new",
  "deals/:id",
  "deals/:id/discovery",
  "deals/:id/manual-chaos",
  "deals/:id/loss-map",
  "deals/:id/risk",
  "deals/:id/follow-up",
  "deals/:id/handoff",
  "deals/:id/proposal-readiness",
  "proposals",
  "proposals/:id/studio",
  "training",
  "training/roleplay/:id",
  "training/readiness",
  "library",
  "library/:id",
  "manager",
  "manager/approvals",
  "settings",
  "audit",
] as const;

export type RouteKey = (typeof ROUTE_KEYS)[number];

/**
 * Какие роли могут ОТКРЫТЬ маршрут (route-level). Доступ к конкретной сущности на открытом
 * экране дополнительно фильтрует entity-guard (напр. delivery открывает loss-map только для
 * handoff-ready сделок — в Sprint 0 handoff-схемы нет, поэтому entity-guard вернёт false).
 * Прямое отражение таблицы §5; admin присутствует везде.
 */
export const ROUTE_ACCESS: Record<RouteKey, Role[]> = {
  today: [...SALES, ...LEADERSHIP, "content_owner", "admin"], // content — optional read
  deals: [...SALES, ...LEADERSHIP, "delivery", "admin"], // delivery — read handoff-ready only
  "deals/new": [...SALES, ...LEADERSHIP, "admin"],
  "deals/:id": [...SALES, ...LEADERSHIP, "delivery", "admin"],
  "deals/:id/discovery": [...SALES, ...LEADERSHIP, "admin"],
  "deals/:id/manual-chaos": [...SALES, ...LEADERSHIP, "delivery", "admin"],
  "deals/:id/loss-map": [...SALES, ...LEADERSHIP, "delivery", "admin"],
  "deals/:id/risk": [...SALES, ...LEADERSHIP, "delivery", "admin"],
  "deals/:id/follow-up": [...SALES, ...LEADERSHIP, "admin"],
  "deals/:id/handoff": [...SALES, ...LEADERSHIP, "delivery", "admin"],
  "deals/:id/proposal-readiness": [...SALES, ...LEADERSHIP, "admin"],
  proposals: [...SALES, ...LEADERSHIP, "admin"],
  "proposals/:id/studio": [...SALES, ...LEADERSHIP, "admin"],
  training: [...SALES, ...LEADERSHIP, "content_owner", "admin"], // content — read
  "training/roleplay/:id": [...SALES, ...LEADERSHIP, "content_owner", "admin"],
  "training/readiness": [...SALES, ...LEADERSHIP, "admin"],
  library: [...SALES, ...LEADERSHIP, "delivery", "content_owner", "admin"],
  "library/:id": [...SALES, ...LEADERSHIP, "delivery", "content_owner", "admin"],
  manager: [...LEADERSHIP, "content_owner", "admin"], // sales/delivery — нет
  "manager/approvals": [...LEADERSHIP, "content_owner", "admin"],
  settings: [...SALES, ...LEADERSHIP, "content_owner", "admin"], // profile only; delivery — нет
  audit: [...SALES, ...LEADERSHIP, "content_owner", "admin"], // sales — own summary; content — library logs
};
