// S0-FND-006 — ROUTE guard (слой 1 из 2). Решает ТОЛЬКО «можно ли роли открыть экран».
// Намеренно НЕ знает о владельце сущности — это ответственность entity-guard.ts (AC3:
// «route access decides whether a screen opens; entity guard decides … the specific deal»).

import { ROUTE_ACCESS, type Role, type RouteKey } from "./roles";

/** Может ли роль открыть маршрут (route-level). */
export function canAccessRoute(role: Role, route: RouteKey): boolean {
  return ROUTE_ACCESS[route].includes(role);
}

/** Карта route-permissions для роли — отдаётся в /api/me. */
export function routePermissionsFor(role: Role): Record<RouteKey, boolean> {
  const out = {} as Record<RouteKey, boolean>;
  for (const route of Object.keys(ROUTE_ACCESS) as RouteKey[]) {
    out[route] = canAccessRoute(role, route);
  }
  return out;
}

/** Ошибка отказа на route-level (403). */
export class RouteAccessError extends Error {
  constructor(public readonly route: RouteKey) {
    super(`route_access_denied: ${route}`);
    this.name = "RouteAccessError";
  }
}

/** Гард для server-route: бросает RouteAccessError, если роль не может открыть маршрут. */
export function assertCanAccessRoute(role: Role, route: RouteKey): void {
  if (!canAccessRoute(role, route)) throw new RouteAccessError(route);
}
