// S1-TE-001..003 (Ф2) — экран «Обучение» = вход нового менеджера. Серверный компонент: резолвит
// пользователя, загружает его readiness-снимок (коучинговый сигнал), собирает плоский 30-day path из
// канона training/content.ts и отдаёт презентационный TrainingView. Активная проверка — клиентский остров.
import { headers } from "next/headers";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { loadCurrentUser, resolveCurrentUserId } from "@/auth/current-user";
import { readinessSnapshots } from "@/db/schema";
import { SEEDED_MODULES } from "@/training/content";
import { buildReadinessView } from "@/training/readiness-model";
import { TrainingView, type PathNodeView } from "@/training/training-view";
import { OnboardingCheckForm } from "@/training/onboarding-check-form";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function TrainingPage() {
  const h = await headers();
  const db = getDb();
  const user = loadCurrentUser(db, resolveCurrentUserId(h));

  const snapshot = user
    ? db
        .select({
          score: readinessSnapshots.score,
          painDiscoveryScore: readinessSnapshots.painDiscoveryScore,
          lossMappingScore: readinessSnapshots.lossMappingScore,
          clarityScore: readinessSnapshots.clarityScore,
          safetyScore: readinessSnapshots.safetyScore,
          nextStepScore: readinessSnapshots.nextStepScore,
          handoffScore: readinessSnapshots.handoffScore,
        })
        .from(readinessSnapshots)
        .where(eq(readinessSnapshots.userId, user.id))
        .orderBy(desc(readinessSnapshots.createdAt))
        .all()[0] ?? null
    : null;

  const readiness = buildReadinessView(snapshot);

  // Day-1 узлы (core/glossary/exam) — активный вход; остальные — editorial-скелет горизонта.
  const pathNodes: PathNodeView[] = SEEDED_MODULES.map((m) => ({
    id: m.id,
    title: m.title,
    subtitle: m.subtitle,
    dayNumber: m.dayNumber,
    isEntry: m.dayNumber === 1,
  }));

  return (
    <TrainingView
      onboardingCompleted={user?.onboardingCompleted ?? false}
      pathNodes={pathNodes}
      readiness={readiness}
      checkSlot={<OnboardingCheckForm />}
    />
  );
}
