// S1-DEAL-006 (Ф5, AC12) — доменная модель Manual Chaos. Источник: manual-chaos-map.md (Scoring
// 1-5 + Next Action), Functional REQ-DEAL-004, UX/IA §5.2. Чистая логика → тестируема без БД.
//
// Правило score (manual-chaos-map §Scoring/§Next Action):
//   1-2 — не автоматизировать первым; 3 — уточнить потери; 4-5 — кандидат на Loss Map + quick win.
// Поэтому score 4-5 ⇒ нужен next action И связь с Loss Map (QA-DEAL-004 «score 4 links to loss»).

export const CHAOS_SCORE_MEANINGS: Record<number, string> = {
  1: "Ручной шаг есть, но редко и не критично",
  2: "Ручная работа регулярная, но без больших потерь",
  3: "Ручной шаг влияет на скорость/качество",
  4: "Ручной хаос создаёт потери или ошибки",
  5: "Бизнес зависит от памяти человека / хаос регулярно стоит денег",
};

export function isValidChaosScore(score: number | null | undefined): score is number {
  return typeof score === "number" && Number.isInteger(score) && score >= 1 && score <= 5;
}

/** score 4-5 → обязателен next action (manual-chaos §Next Action). */
export function requiresNextAction(score: number | null | undefined): boolean {
  return isValidChaosScore(score) && score >= 4;
}

/** score 4-5 → кандидат на Loss Map (связь chaos→loss, QA-DEAL-004). */
export function isLossCandidate(score: number | null | undefined): boolean {
  return isValidChaosScore(score) && score >= 4;
}

/** Подсказка по next action по score. */
export function scoreGuidance(score: number | null | undefined): string {
  if (!isValidChaosScore(score)) return "Проставьте score 1–5.";
  if (score <= 2) return "Не автоматизировать первым.";
  if (score === 3) return "Уточнить потери.";
  return "Кандидат на Loss Map и quick win — задайте next action.";
}
