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
import { getModuleProgress } from "@/training/progress-service";
import { listReviews } from "@/training/spaced-review";
import { buildReadinessReport } from "@/training/readiness-history";
import { ROLEPLAY_SCENARIOS } from "@/training/roleplay-content";
import { TrainingLabView } from "@/training/training-lab-view";
import { ReviewCompleteButton } from "@/training/review-actions";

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

  // Ежедневный слой (Тренажёрный зал, M5) — для онбордженных пользователей ПОВЕРХ входа новичка.
  const lab =
    user && user.onboardingCompleted ? (
      (() => {
        const now = new Date().toISOString();
        const reviews = listReviews(db, user.id, now);
        const reviewActionSlotById: Record<string, React.ReactNode> = {};
        for (const r of [...reviews.overdue, ...reviews.dueToday]) {
          reviewActionSlotById[r.id] = <ReviewCompleteButton itemId={r.id} />;
        }
        return (
          <TrainingLabView
            path={getModuleProgress(db, user.id)}
            reviews={reviews}
            readiness={buildReadinessReport(db, user.id)}
            scenarios={ROLEPLAY_SCENARIOS.map((s) => ({
              id: s.id,
              title: s.title,
              objection: s.objection,
              difficultyLevel: s.difficultyLevel,
            }))}
            reviewActionSlotById={reviewActionSlotById}
          />
        );
      })()
    ) : null;

  return (
    <>
      <TrainingView
        onboardingCompleted={user?.onboardingCompleted ?? false}
        pathNodes={pathNodes}
        readiness={readiness}
        checkSlot={<OnboardingCheckForm />}
      />
      {lab}
    </>
  );
}
