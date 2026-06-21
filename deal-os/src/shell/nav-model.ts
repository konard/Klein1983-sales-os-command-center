// S1-DEAL-001 (Ф1, AC1) — модель левого rail. ЧИСТАЯ (без React/hooks), тестируется без DOM.
//
// Rail = 7 module-destinations (UX §3.2). Источник правды по доступу — Sprint 0 route-guard
// (ROUTE_ACCESS / routePermissionsFor в /api/me): видимость пункта = роль может ОТКРЫТЬ маршрут.
// Фильтрация — SERVER-SIDE (layout получает routePermissions из того же слоя, что /api/me), не клиент.
//
// «Советник» (AI Coach) — НЕ пункт rail (UX §3.2: контекстная правая панель + опция в палитре,
// продукт = Deal OS, не «chat with AI»). Микро-разночтение Design Tokens v1 (8 меток с «Советником»)
// закрыто в пользу UX §3.2 (см. план AC1).

import type { RouteKey } from "@/auth/roles";

export type RailKey =
  | "today"
  | "deals"
  | "proposals"
  | "library"
  | "training"
  | "manager"
  | "settings";

export interface RailDef {
  key: RailKey;
  /** Ключ в ROUTE_ACCESS (Sprint 0) — по нему берётся route-permission из /api/me. */
  routeKey: RouteKey;
  /** RU-метка (Design Tokens v1 §Навигация). */
  label: string;
  href: string;
  /** Текстовый глиф вместо icon-only (a11y §11: не только цвет/иконка). */
  glyph: string;
  /**
   * В объёме Sprint 1 (ветвь А — сплит). false → страница рендерит явный empty-state
   * «Доступно в Sprint 2» (AC1: не «зелёный» пустой клик), пункт остаётся в rail.
   */
  inSprint1: boolean;
}

/** Порядок и метки — по промпту Ф1 / Design Tokens v1 (без «Советника»). */
export const RAIL: readonly RailDef[] = [
  { key: "today", routeKey: "today", label: "Сводка дня", href: "/today", glyph: "◔", inSprint1: true },
  { key: "deals", routeKey: "deals", label: "Сделки", href: "/deals", glyph: "▦", inSprint1: true },
  { key: "proposals", routeKey: "proposals", label: "Студия КП", href: "/proposals", glyph: "◇", inSprint1: false },
  { key: "library", routeKey: "library", label: "База знаний", href: "/library", glyph: "❏", inSprint1: false },
  { key: "training", routeKey: "training", label: "Обучение", href: "/training", glyph: "✦", inSprint1: true },
  { key: "manager", routeKey: "manager", label: "Руководителю", href: "/manager", glyph: "◫", inSprint1: false },
  { key: "settings", routeKey: "settings", label: "Настройки", href: "/settings", glyph: "⚙", inSprint1: false },
] as const;

export interface RailItem extends RailDef {
  /** Доступен ли контент в этом спринте (иначе страница = Sprint-2 empty-state). */
  available: boolean;
}

/**
 * Видимые пункты rail для роли. perms — карта routePermissions из /api/me
 * (server-side). null/undefined (нет текущего пользователя) → пустой rail.
 * Фильтрация по доступу здесь и есть «server-side фильтрация» (layout — серверный компонент).
 */
export function buildRailItems(
  perms: Partial<Record<RouteKey, boolean>> | null | undefined,
): RailItem[] {
  if (!perms) return [];
  return RAIL.filter((d) => perms[d.routeKey] === true).map((d) => ({
    ...d,
    available: d.inSprint1,
  }));
}
