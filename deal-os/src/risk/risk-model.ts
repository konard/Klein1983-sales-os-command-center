// S1-DEAL-008 (Ф5, AC12) — доменная модель квалификации и риска. Источник: deal-risk-scoring.md
// (Score 1-5 grid + Interpretation + Red Risk Overrides), Functional REQ-DEAL-006/007, UX/IA §5.2.
// Чистая логика → тестируема без БД.
//
// ВАЖНО (REQ-DEAL-006): qualification 0-100 и risk-grid (1-5/total) — РАЗДЕЛЬНЫЕ сигналы.
// Red override (REQ-DEAL-007): форсит risk_review/bad_fit_review даже при высоком score (QA-DEAL-007).

/** 8 критериев risk-grid (deal-risk-scoring §Score 1-5). Каждый оценивается 1 / 3 / 5. */
export const RISK_CRITERIA = [
  "pain_clarity",
  "buyer_access",
  "process_clarity",
  "data_access",
  "scope_discipline",
  "budget_logic",
  "safety_risk",
  "client_behavior",
] as const;
export type RiskCriterion = (typeof RISK_CRITERIA)[number];

export const RISK_CRITERION_LABELS: Record<RiskCriterion, string> = {
  pain_clarity: "Ясность боли",
  buyer_access: "Доступ к ЛПР",
  process_clarity: "Ясность процесса",
  data_access: "Доступ к данным",
  scope_discipline: "Дисциплина scope",
  budget_logic: "Логика бюджета",
  safety_risk: "Риск безопасности",
  client_behavior: "Поведение клиента",
};

/** Допустимые баллы критерия (1/3/5). */
export const CRITERION_SCORES = [1, 3, 5] as const;

/** Red-override причины (deal-risk-scoring §Red Risk Overrides) — reject/escalate даже при high score. */
export const RED_OVERRIDES = [
  "hidden_surveillance",
  "illegal_unsafe_automation",
  "refuses_data_security",
  "pressures_false_promises",
  "money_ownership_conflict",
] as const;
export type RedOverride = (typeof RED_OVERRIDES)[number];

export const RED_OVERRIDE_LABELS: Record<RedOverride, string> = {
  hidden_surveillance: "Скрытая слежка за сотрудниками",
  illegal_unsafe_automation: "Незаконная/небезопасная автоматизация",
  refuses_data_security: "Отказ обсуждать данные/безопасность",
  pressures_false_promises: "Давление на ложные обещания",
  money_ownership_conflict: "Конфликт о деньгах/владении",
};

// Жёсткие red-override → bad_fit_review (отказ); прочие → risk_review (эскалация).
const HARD_BAD_FIT: RedOverride[] = ["hidden_surveillance", "illegal_unsafe_automation"];

export function isRedOverride(v: string): v is RedOverride {
  return (RED_OVERRIDES as readonly string[]).includes(v);
}

export function isValidCriterionScore(n: number): boolean {
  return (CRITERION_SCORES as readonly number[]).includes(n);
}

/** Сумма grid (8..40). Невалидные/отсутствующие критерии считаются как 0 (неполный score). */
export function gridTotal(criteria: Partial<Record<RiskCriterion, number>>): number {
  let sum = 0;
  for (const c of RISK_CRITERIA) {
    const v = criteria[c];
    if (typeof v === "number" && isValidCriterionScore(v)) sum += v;
  }
  return sum;
}

/** Интерпретация grid-итога (deal-risk-scoring §Interpretation). */
export function interpretation(total: number): string {
  if (total >= 32) return "strong_pilot_candidate";
  if (total >= 24) return "proceed_paid_discovery";
  if (total >= 16) return "nurture_or_narrow_scope";
  return "likely_bad_fit";
}

/**
 * Уровень риска (green/yellow/red). Red — если есть ЛЮБОЙ red-override ИЛИ grid < 16 (likely bad fit).
 * Иначе: >=32 → green; 16..31 → yellow.
 */
export function deriveRiskLevel(
  total: number,
  redOverrides: RedOverride[],
): "green" | "yellow" | "red" {
  if (redOverrides.length > 0) return "red";
  if (total < 16) return "red";
  if (total >= 32) return "green";
  return "yellow";
}

/**
 * Какой статус сделки форсит red-override (REQ-DEAL-007). Жёсткие (слежка/незаконное) → bad_fit_review;
 * прочие red-override → risk_review. Нет override → null (статус не форсится этим механизмом).
 */
export function forcedStatusFor(redOverrides: RedOverride[]): "bad_fit_review" | "risk_review" | null {
  if (redOverrides.length === 0) return null;
  return redOverrides.some((o) => HARD_BAD_FIT.includes(o)) ? "bad_fit_review" : "risk_review";
}

export function isValidQualification(n: number | null | undefined): n is number {
  return typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= 100;
}
