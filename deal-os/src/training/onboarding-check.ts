// S1-TE-002 (Ф2, AC4) — грейдинг Day-1 active-check. ЧИСТАЯ, детерминированная (без AI/DB).
//
// REQ-TRAIN-002: завершение требует АКТИВНОЙ проверки (glossary + readiness-exam пройдены);
// ЧТЕНИЕ НЕ завершает. Пустая/«read» отправка → passive_completion_forbidden (negative QA-TRAIN-002).
// Грейдинг строгий: оба набора должны быть пройдены полностью (multiple-choice, answerKey из content.ts).

import { EXAM_ITEMS, GLOSSARY_ITEMS, type SeededQuizItem } from "./content";

/** Отправка active-check: ответы — карта «id вопроса → id выбранного варианта». */
export interface OnboardingSubmission {
  /** Пустая карта = пассивная отправка (только «прочитал») — НЕ завершает. */
  answers: Record<string, string>;
}

export interface CheckResult {
  passed: boolean;
  glossaryPassed: boolean;
  examPassed: boolean;
  correct: number;
  total: number;
  /** Причина незачёта (для UI/лога). null при passed. */
  reason: "passive_completion_forbidden" | "active_check_failed" | null;
}

function gradeSet(
  items: readonly SeededQuizItem[],
  answers: Record<string, string>,
): { passed: boolean; correct: number; total: number } {
  let correct = 0;
  for (const item of items) {
    if (answers[item.id] === item.answerKey) correct += 1;
  }
  return { passed: correct === items.length, correct, total: items.length };
}

/** Оценить отправку онбординга. Пустые ответы → пассив (forbidden); иначе грейдим оба набора. */
export function evaluateOnboarding(submission: OnboardingSubmission | null | undefined): CheckResult {
  const answers = submission?.answers ?? {};
  const total = GLOSSARY_ITEMS.length + EXAM_ITEMS.length;

  // REQ-TRAIN-002 — чтение/пустая отправка не завершает онбординг.
  if (Object.keys(answers).length === 0) {
    return {
      passed: false,
      glossaryPassed: false,
      examPassed: false,
      correct: 0,
      total,
      reason: "passive_completion_forbidden",
    };
  }

  const g = gradeSet(GLOSSARY_ITEMS, answers);
  const e = gradeSet(EXAM_ITEMS, answers);
  const passed = g.passed && e.passed;
  return {
    passed,
    glossaryPassed: g.passed,
    examPassed: e.passed,
    correct: g.correct + e.correct,
    total,
    reason: passed ? null : "active_check_failed",
  };
}
