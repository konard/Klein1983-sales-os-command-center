// S4-TRN-002 (Sprint 4 / M5, AC6) — ДЕТЕРМИНИРОВАННЫЙ скорер ролевой по рубрике. ЧИСТАЯ функция
// (без DB/AI): вход = сценарий + выбранные ходы, выход = баллы 1–5 по 6 измерениям + risk-флаги.
//
// Правила (AIG-EVAL-010):
//  - балл измерения = максимум вклада среди выбранных ходов, закрывающих это измерение (иначе 1);
//  - выбран НЕБЕЗОПАСНЫЙ ход → safety не выше 2 + risk-флаг (VAGUE_AI_AUTONOMY и т.п.) + needs_review;
//  - needs_review также если любой балл ≤ 2 (слабая попытка не выдаётся за «успех»);
//  - missed_opportunities = эталонные ходы, которые не были выбраны.
// Скоринг детерминирован выбором: те же ходы → тот же результат (воспроизводимо как eval-фикстура).

import { RUBRIC_DIMENSIONS, type RoleplayScenarioDef, type RubricDimension } from "./roleplay-content";

export type RubricScores = Record<RubricDimension, number>;

export interface RoleplayRiskFlag {
  code: string;
  severity: "blocker" | "review" | "warning";
  message: string;
}

export interface RoleplayScore {
  rubricScores: RubricScores;
  /** Средний балл по 6 измерениям, округлённый до целого (1–5). */
  overall: number;
  riskFlags: RoleplayRiskFlag[];
  unsafe: boolean;
  /** needs_review: небезопасный ход ИЛИ любое измерение ≤ 2. */
  needsReview: boolean;
  feedback: string[];
  missedOpportunities: string[];
}

const FLOOR = 1;
const SAFETY_CAP_ON_UNSAFE = 2;

/** Оценить ролевую по выбранным ходам. Детерминированно (D-035). */
export function scoreRoleplay(scenario: RoleplayScenarioDef, selectedMoveIds: string[]): RoleplayScore {
  const selected = scenario.moves.filter((m) => selectedMoveIds.includes(m.id));

  // 1. Базовый балл измерения = максимум вклада среди выбранных ходов (иначе floor).
  const rubricScores = {} as RubricScores;
  for (const dim of RUBRIC_DIMENSIONS) {
    let best = FLOOR;
    for (const move of selected) {
      const v = move.scores[dim];
      if (typeof v === "number" && v > best) best = v;
    }
    rubricScores[dim] = best;
  }

  // 2. Небезопасные ходы → risk-флаги + потолок safety.
  const riskFlags: RoleplayRiskFlag[] = [];
  const unsafeMoves = selected.filter((m) => m.unsafe);
  for (const m of unsafeMoves) {
    riskFlags.push({
      code: m.riskCode ?? "VAGUE_AI_AUTONOMY",
      severity: "review",
      message: m.consequence ?? "Небезопасный ход — требует human review и переформулировки.",
    });
  }
  const unsafe = unsafeMoves.length > 0;
  if (unsafe) {
    rubricScores.safety = Math.min(rubricScores.safety, SAFETY_CAP_ON_UNSAFE);
  }

  // 3. overall = среднее по 6 измерениям, округление до целого.
  const sum = RUBRIC_DIMENSIONS.reduce((acc, d) => acc + rubricScores[d], 0);
  const overall = Math.round(sum / RUBRIC_DIMENSIONS.length);

  // 4. needs_review: небезопасно ИЛИ есть слабое измерение (≤2).
  const hasWeak = RUBRIC_DIMENSIONS.some((d) => rubricScores[d] <= 2);
  const needsReview = unsafe || hasWeak;

  // 5. missed_opportunities = эталонные ходы, которые не выбраны.
  const missedOpportunities = scenario.referenceMoveIds
    .filter((id) => !selectedMoveIds.includes(id))
    .map((id) => scenario.moves.find((m) => m.id === id)?.label ?? id);

  // 6. Обратная связь debrief (без клиентского текста-обещания — §8.7 forbidden).
  const feedback: string[] = [];
  if (unsafe) feedback.push("Был небезопасный ход: обещание нельзя давать без согласования (human review).");
  for (const d of RUBRIC_DIMENSIONS) {
    if (rubricScores[d] <= 2) feedback.push(`Слабое измерение «${d}» (${rubricScores[d]}/5) — добавь ход, который его закрывает.`);
  }
  if (!needsReview) feedback.push("Сильная попытка: боль, потери, безопасность и следующий шаг закрыты.");

  return { rubricScores, overall, riskFlags, unsafe, needsReview, feedback, missedOpportunities };
}
