// S0-FND-005 — auth-stub (D-021). Internal-first, basic roles; НЕ продакшн-auth (это M8).
// «Текущий пользователь» выбирается явно: заголовок x-deal-os-user-id ИЛИ env DEAL_OS_USER_ID
// (выбор роли Sales/Head/Delivery/Content Owner/Admin = выбор соответствующего seeded user).
// Никакой сессии/пароля — стаб для внутреннего пилота.

import { eq } from "drizzle-orm";
import type { Db } from "../db/client";
import { users } from "../db/schema";
import { isRole, type Role } from "./roles";

export const CURRENT_USER_HEADER = "x-deal-os-user-id";

export type CurrentUser = {
  id: string;
  name: string;
  role: Role;
  /** S1-TE-001/003 — мягкий onboarding-гейт (boolean, S1-DEC-001). false → вход ограничен /training. */
  onboardingCompleted: boolean;
};

/** Минимальный интерфейс заголовков (Headers Web API или { get }). */
type HeaderLike = { get(name: string): string | null };

/** Кого считаем текущим: заголовок имеет приоритет над env. null — если не задано. */
export function resolveCurrentUserId(headers?: HeaderLike): string | null {
  const fromHeader = headers?.get(CURRENT_USER_HEADER)?.trim();
  if (fromHeader) return fromHeader;
  const fromEnv = process.env.DEAL_OS_USER_ID?.trim();
  return fromEnv && fromEnv.length > 0 ? fromEnv : null;
}

/** Загрузить текущего пользователя из БД. null — если id не задан, не найден или роль невалидна. */
export function loadCurrentUser(db: Db, userId: string | null): CurrentUser | null {
  if (!userId) return null;
  const row = db
    .select({
      id: users.id,
      name: users.name,
      role: users.role,
      onboardingCompleted: users.onboardingCompleted,
    })
    .from(users)
    .where(eq(users.id, userId))
    .all()[0];
  if (!row) return null;
  if (!isRole(row.role)) return null;
  return {
    id: row.id,
    name: row.name,
    role: row.role,
    onboardingCompleted: row.onboardingCompleted === 1,
  };
}
