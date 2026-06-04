// S1-DEAL-001 (Ф1, AC1) — серверный layout каркаса. Резолвит текущего пользователя и его
// route-permissions ТЕМ ЖЕ слоем, что /api/me (resolveCurrentUserId + loadCurrentUser +
// routePermissionsFor) — видимость rail и фильтрация команд вычисляются SERVER-SIDE здесь,
// клиентские слоты лишь рендерят готовый список (pre-mortem P11: гард не обходится в UI).

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { loadCurrentUser, resolveCurrentUserId } from "@/auth/current-user";
import { routePermissionsFor } from "@/auth/route-guard";
import { PATHNAME_HEADER, resolveEntryRedirect } from "@/training/onboarding-gate";
import { AppShell } from "@/shell/app-shell";
import { LeftRailNav } from "@/shell/left-rail-nav";
import { CommandBar } from "@/shell/command-bar";
import { AiCoachPanel } from "@/shell/ai-coach-panel";
import { buildRailItems } from "@/shell/nav-model";
import { commandsFor } from "@/shell/command-model";
import { SAMPLE_ADVISOR } from "@/shell/advisor-model";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const h = await headers();
  const userId = resolveCurrentUserId(h);
  const user = loadCurrentUser(getDb(), userId);

  // S1-TE-001 (AC2/AC5) — единая точка onboarding-гейта: новый менеджер, открывая любой НЕ-входной
  // маршрут, редиректится на /training (гейт не обходится по URL). pathname приходит из middleware.
  const pathname = h.get(PATHNAME_HEADER) ?? "";
  const redirectTo = resolveEntryRedirect(user, pathname);
  if (redirectTo) redirect(redirectTo);

  const perms = user ? routePermissionsFor(user.role) : null;

  const railItems = buildRailItems(perms);
  const commands = commandsFor(perms);

  return (
    <AppShell
      user={user}
      navSlot={<LeftRailNav items={railItems} />}
      commandSlot={<CommandBar commands={commands} />}
      advisorSlot={<AiCoachPanel items={SAMPLE_ADVISOR} />}
    >
      {children}
    </AppShell>
  );
}
