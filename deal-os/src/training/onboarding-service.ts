// S1-TE-002/003 (Ф2, AC4/AC5) — завершение Day-1 онбординга = выставление onboarding_completed=true
// ПОСЛЕ пройденного active-check. Запись идёт ТОЛЬКО через central write helper Sprint 0 (S0-FND-008):
// validate → redact → tx(mutate → AuditLog → AnalyticsEvent). Никаких прямых апдейтов в обход хелпера.
//
// Идемпотентно: повторный вызов для уже онбордженного — no-op (флаг уже true), лишних логов не пишем.

import { eq } from "drizzle-orm";
import type { Db } from "../db/client";
import { users } from "../db/schema";
import { commitWrite } from "../data/write-helper";
import { evaluateOnboarding, type CheckResult, type OnboardingSubmission } from "./onboarding-check";

export interface CompleteOnboardingResult {
  ok: boolean;
  check: CheckResult;
  onboardingCompleted: boolean;
  /** false → пользователь не найден / не пройдено; null-причина см. check.reason. */
  reason: "user_not_found" | "active_check_failed" | "passive_completion_forbidden" | null;
}

/**
 * Завершить онбординг по отправке active-check. При непройденной проверке — НЕ меняет флаг.
 * Возвращает результат проверки + итоговое состояние флага.
 */
export function completeOnboarding(
  db: Db,
  userId: string,
  submission: OnboardingSubmission | null | undefined,
): CompleteOnboardingResult {
  const check = evaluateOnboarding(submission);
  if (!check.passed) {
    return { ok: false, check, onboardingCompleted: false, reason: check.reason };
  }

  const existing = db
    .select({ id: users.id, onboardingCompleted: users.onboardingCompleted })
    .from(users)
    .where(eq(users.id, userId))
    .all()[0];
  if (!existing) {
    return { ok: false, check, onboardingCompleted: false, reason: "user_not_found" };
  }
  // Уже онбордженный — идемпотентный no-op (без дублирующего аудита).
  if (existing.onboardingCompleted === 1) {
    return { ok: true, check, onboardingCompleted: true, reason: null };
  }

  commitWrite(db, {
    validate: () => existing,
    mutate: (tx, validated) => {
      tx.update(users)
        .set({ onboardingCompleted: 1, updatedAt: new Date().toISOString() })
        .where(eq(users.id, validated.id))
        .run();
    },
    audit: {
      actorUserId: userId,
      action: "onboarding_completed",
      entityType: "user",
      entityId: userId,
      oldValueSummary: "onboarding_completed=false",
      newValueSummary: `onboarding_completed=true (active-check ${check.correct}/${check.total})`,
      reason: "Day-1 active-check passed (glossary + readiness-exam)",
    },
    analytics: {
      eventName: "onboarding_completed",
      userId,
      entityType: "user",
      entityId: userId,
      payload: { correct: check.correct, total: check.total },
    },
  });

  return { ok: true, check, onboardingCompleted: true, reason: null };
}
