// S1-TE-001 (Ф2, AC2) — корневой вход: СОСТОЯНИЕ-зависимый редирект по флагу onboarding_completed.
// Новый менеджер (онбординг не пройден) → /training; опытный/Head — на /today. Решение — чистая
// defaultRouteFor (onboarding-gate.ts); тот же гейт в (app)/layout страхует прямой заход по URL.
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { loadCurrentUser, resolveCurrentUserId } from "@/auth/current-user";
import { defaultRouteFor, HOME_PATH } from "@/training/onboarding-gate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function RootPage() {
  const h = await headers();
  const user = loadCurrentUser(getDb(), resolveCurrentUserId(h));
  // Нет текущего пользователя (auth-стуб) → /today, где shell покажет «Пользователь не выбран».
  redirect(user ? defaultRouteFor(user) : HOME_PATH);
}
