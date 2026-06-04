// S1-TE-001 (Ф2, AC2/AC5) — мягкий onboarding-гейт и СОСТОЯНИЕ-зависимый default-route. ЧИСТАЯ
// (без React/Next/DB), тестируется без рантайма — решение «куда пускать» отделено от его проводки.
//
// Модель (S1-DEC-001): гейт = boolean `onboarding_completed`, НЕ числовой порог. Применяется ТОЛЬКО
// к ролям входа (новый менеджер). Опытный/Head/Delivery/Content/Admin — РОЛЬ-исключение (pre-mortem
// P13: override не должен гнать всех в /training). Переопределяет UX-A-001 (см. UX/IA §4bis).
//
// Гейт МЯГКИЙ и РАЗОВЫЙ: разовое прохождение Day-1 active-check выставляет onboarding_completed=true
// (S1-TE-002) → доступ открыт навсегда; readiness-score после этого — только коучинговый сигнал
// (readiness-model.ts), повторно НЕ блокирует (AC5).

import type { Role } from "@/auth/roles";

/** Минимальная форма пользователя для гейта (подмножество CurrentUser). */
export interface OnboardingSubject {
  role: Role;
  onboardingCompleted: boolean;
}

/**
 * Роли, для которых вход проходит через onboarding-гейт = роли «нового менеджера».
 * Остальные роли (опытный менеджер, Head/Founder, Delivery, Content Owner, Admin) — исключены
 * по роли и НИКОГДА не редиректятся на /training (AC2 negative «б», pre-mortem P13).
 */
export const ONBOARDING_REQUIRED_ROLES: readonly Role[] = ["sales_manager"] as const;

/** Request-заголовок с pathname, который middleware пробрасывает в серверный layout (проводка гейта). */
export const PATHNAME_HEADER = "x-deal-os-pathname";

/** Префикс маршрутов входа, всегда доступных во время онбординга (там его и проходят). */
export const TRAINING_PATH_PREFIX = "/training";

/** Куда приземлять по умолчанию (опытный/Head). */
export const HOME_PATH = "/today";

/** Требует ли пользователь онбординга прямо сейчас (роль входа И флаг ещё false). */
export function needsOnboarding(user: OnboardingSubject): boolean {
  return ONBOARDING_REQUIRED_ROLES.includes(user.role) && !user.onboardingCompleted;
}

/** Состояние-зависимый default-route: новый менеджер → /training; иначе → /today (AC2). */
export function defaultRouteFor(user: OnboardingSubject): typeof TRAINING_PATH_PREFIX | typeof HOME_PATH {
  return needsOnboarding(user) ? TRAINING_PATH_PREFIX : HOME_PATH;
}

/** Маршрут входа («Обучение» и его подмаршруты) — единственный, открытый во время гейта. */
export function isOnboardingAllowedPath(pathname: string): boolean {
  return pathname === TRAINING_PATH_PREFIX || pathname.startsWith(`${TRAINING_PATH_PREFIX}/`);
}

/**
 * Решение гейта для конкретного запрошенного пути (используется проводкой в (app)/layout).
 * Возвращает целевой путь редиректа ИЛИ null (пускать как есть).
 *
 * - нет пользователя → null (стаб «пользователь не выбран» решает layout, не гейт);
 * - нужен онбординг И путь НЕ из входа (/today, /deals, …) → редирект на /training (AC2 negative «а»:
 *   гейт не обходится по URL);
 * - онбординг пройден / роль-исключение → null (НЕ редиректим, в т.ч. с /training — AC2 negative «б»).
 */
export function resolveEntryRedirect(
  user: OnboardingSubject | null,
  pathname: string,
): string | null {
  if (!user) return null;
  if (needsOnboarding(user) && !isOnboardingAllowedPath(pathname)) {
    return TRAINING_PATH_PREFIX;
  }
  return null;
}
