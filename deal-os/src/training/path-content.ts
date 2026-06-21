// S4-TRN-001 (Sprint 4 / M5, AC4/AC5) — КАНОН 30-дневного пути + АКТИВНЫЕ ПРОВЕРКИ модулей.
// Строится ПОВЕРХ входа новичка (Sprint 1, content.ts): Day-1 модули (discovery/glossary/exam)
// остаются онбордингом; здесь добавляются проверки для модулей пути (неделя 1 / дни 8-14 /
// дни 15-30) и ФИНАЛЬНЫЙ экзамен готовности (день 30).
//
// Non-waivable (REQ-TRAIN-002, QA-TRAIN-002, RISK R-012): завершение модуля требует АКТИВНОЙ
// проверки. Каждый модуль пути несёт ровно одну проверку из набора {quiz / work_product /
// roleplay / manager_review}; интервальное повторение (scheduled_review) — пятый активный тип,
// реализован отдельно (spaced-review.ts). ЧТЕНИЕ САМО ПО СЕБЕ не закрывает модуль: ни одна
// проверка не зачитывается без явного валидного доказательства (см. progress-service.ts).

import {
  EXAM_ITEMS,
  GLOSSARY_ITEMS,
  MODULE_DAY1,
  MODULE_GLOSSARY,
  MODULE_READINESS_EXAM,
  SEEDED_MODULES,
  type SeededModule,
  type SeededQuizItem,
} from "./content";

/** Тип активной проверки, закрывающей модуль (REQ-TRAIN-002). */
export type CompletionCheckType =
  | "quiz" // пройти набор активных вопросов (детерминированный грейдинг)
  | "work_product" // сдать рабочий продукт (структурный артефакт, не «прочитал»)
  | "roleplay" // завершить ролевую с баллом рубрики не ниже порога
  | "manager_review" // задачу подтверждает руководитель (Head/Founder)
  | "scheduled_review"; // закрыть запланированное повторение (spaced-review.ts)

/** Требование рабочего продукта: минимум непустых пунктов, чтобы это не было «чтением». */
export interface WorkProductSpec {
  promptKey: string;
  /** Заголовок поля сдачи (что именно прислать). */
  label: string;
  /** Сколько непустых пунктов обязательно (пустая/одна строка → пассив, не зачёт). */
  minItems: number;
}

/** Описание активной проверки модуля. Дискриминированное по type. */
export type CompletionCheck =
  | { type: "quiz"; quizSetId: string; requiredScore: number }
  | { type: "work_product"; spec: WorkProductSpec }
  | { type: "roleplay"; scenarioId: string; minOverall: number }
  | { type: "manager_review" }
  | { type: "scheduled_review" };

/** Финальный экзамен готовности (день 30) — закрывает путь подтверждением руководителя. */
export const MODULE_FINAL_EXAM = "module_final_exam";

/** Идентификаторы наборов квизов пути (отличаются от онбординг-наборов content.ts). */
export const QUIZSET_DAY1 = "quizset_day1"; // glossary + readiness-exam (вход)
export const QUIZSET_QUAL_RISK = "quizset_qual_risk"; // дни 8-14: квалификация vs риск

// --- Квиз дней 8-14: квалификация отдельно от риск-грида (детерминированный грейдинг). ---
export const QUAL_RISK_ITEMS: readonly SeededQuizItem[] = [
  {
    id: "quiz_qual_separate",
    moduleId: "module_days_8_14",
    kind: "exam",
    question: "Высокая квалификация (0–100), но включился red-override риска. Что верно?",
    options: [
      { id: "a", label: "Override побеждает: сделка идёт в risk/bad-fit review, несмотря на высокий балл" },
      { id: "b", label: "Высокий балл важнее — двигаем сделку дальше" },
      { id: "c", label: "Складываем балл и риск в одно число и смотрим итог" },
    ],
    answerKey: "a",
  },
  {
    id: "quiz_qual_score_meaning",
    moduleId: "module_days_8_14",
    kind: "exam",
    question: "Что показывает балл квалификации 0–100?",
    options: [
      { id: "a", label: "Насколько сделка подходит и готова двигаться — отдельно от риск-грида" },
      { id: "b", label: "Вероятность оплаты в процентах" },
      { id: "c", label: "Уровень риска сделки" },
    ],
    answerKey: "a",
  },
  {
    id: "quiz_risk_grid",
    moduleId: "module_days_8_14",
    kind: "exam",
    question: "Зачем риск-грид отдельно от квалификации?",
    options: [
      { id: "a", label: "Чтобы опасную сделку остановить даже при высокой квалификации (red override)" },
      { id: "b", label: "Чтобы повысить итоговый балл сделки" },
      { id: "c", label: "Это одно и то же, просто разные названия" },
    ],
    answerKey: "a",
  },
] as const;

/** Все квиз-наборы пути (для seed + грейдинга). Day-1 наборы берём из content.ts. */
export function quizSetItems(quizSetId: string): readonly SeededQuizItem[] {
  switch (quizSetId) {
    case QUIZSET_DAY1:
      return [...GLOSSARY_ITEMS, ...EXAM_ITEMS];
    case QUIZSET_QUAL_RISK:
      return QUAL_RISK_ITEMS;
    default:
      return [];
  }
}

/** Дополнительные квиз-вопросы пути (сверх онбординг-набора) — для seed quiz_items. */
export const PATH_QUIZ_ITEMS: readonly SeededQuizItem[] = QUAL_RISK_ITEMS;

/**
 * Карта «модуль → активная проверка». Day-1 модули закрываются онбординг-квизом (вход, Sprint 1);
 * модули пути и финальный экзамен — своими активными проверками. Любой модуль без записи здесь
 * считается editorial-узлом без интерактива (но и завершить его «чтением» нельзя — записи нет).
 */
export const MODULE_CHECKS: Record<string, CompletionCheck> = {
  // Вход (Sprint 1) — те же активные проверки, что онбординг.
  [MODULE_DAY1]: { type: "quiz", quizSetId: QUIZSET_DAY1, requiredScore: 100 },
  [MODULE_GLOSSARY]: { type: "quiz", quizSetId: QUIZSET_DAY1, requiredScore: 100 },
  [MODULE_READINESS_EXAM]: { type: "quiz", quizSetId: QUIZSET_DAY1, requiredScore: 100 },
  // Путь 30 дней — по одной активной проверке на модуль (REQ-TRAIN-002).
  module_first_week: {
    type: "work_product",
    spec: {
      promptKey: "first_week_loss_map",
      label: "Карта ручного хаоса → потери: верхние строки (шаг, кто, что ломается, потеря)",
      minItems: 3,
    },
  },
  module_days_8_14: { type: "quiz", quizSetId: QUIZSET_QUAL_RISK, requiredScore: 100 },
  module_days_15_30: { type: "roleplay", scenarioId: "scenario_too_expensive", minOverall: 3 },
  [MODULE_FINAL_EXAM]: { type: "manager_review" },
};

/** Узел финального экзамена для добавления в путь (день 30). */
export const FINAL_EXAM_MODULE = {
  id: MODULE_FINAL_EXAM,
  title: "Экзамен готовности",
  subtitle: "Финальная проверка руководителем: безопасность, следующий шаг, передача в Delivery.",
  dayNumber: 30,
  moduleType: "readiness_exam" as const,
  requiredScore: 100,
};

/** Человекочитаемая метка типа проверки (для UI/объяснения «почему не закрыто чтением»). */
export const CHECK_TYPE_LABEL: Record<CompletionCheckType, string> = {
  quiz: "Активная проверка (тест)",
  work_product: "Рабочий продукт",
  roleplay: "Ролевая тренировка",
  manager_review: "Проверка руководителем",
  scheduled_review: "Запланированное повторение",
};

/** Тип проверки модуля (или null — editorial-узел без интерактива). */
export function checkTypeOf(moduleId: string): CompletionCheckType | null {
  return MODULE_CHECKS[moduleId]?.type ?? null;
}

/** Полный путь 30 дней: вход (Sprint 1) + финальный экзамен (день 30), по dayNumber. */
export const PATH_MODULES: readonly SeededModule[] = [...SEEDED_MODULES, FINAL_EXAM_MODULE]
  .slice()
  .sort((a, b) => (a.dayNumber ?? 0) - (b.dayNumber ?? 0));
