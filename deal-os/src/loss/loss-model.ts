// S1-DEAL-007 (Ф5, AC12) — доменная модель Loss Map. Источник: loss-map.md (Template/Categories),
// Functional REQ-DEAL-005, UX/IA §5.2. Чистая логика → тестируема без БД.
//
// Ключевое правило (QA-DEAL-005 «hypothesis vs claim»): слабое доказательство = ГИПОТЕЗА, не
// утверждение. Loss становится подтверждённым УТВЕРЖДЕНИЕМ только при high confidence + наличии
// evidence + подтверждённом baseline; иначе — гипотеза (нельзя нести в КП как факт).

/** Категории потерь (loss-map §Loss Categories). */
export const LOSS_CATEGORIES = [
  "lost_leads",
  "slow_follow_up",
  "duplicated_manual_work",
  "rework",
  "missed_deadlines",
  "poor_visibility",
  "manager_overload",
  "employee_churn",
  "support_load",
  "quality_mistakes",
  "compliance_security_risk",
] as const;
export type LossCategory = (typeof LOSS_CATEGORIES)[number];

export const CONFIDENCE_LEVELS = ["high", "medium", "low"] as const;
export type Confidence = (typeof CONFIDENCE_LEVELS)[number];

export function isConfidence(v: string | null | undefined): v is Confidence {
  return !!v && (CONFIDENCE_LEVELS as readonly string[]).includes(v);
}

/** Статус доказанности потери. */
export type LossClaimStatus = "hypothesis" | "claim";

export interface LossEvidenceInput {
  evidence?: string | null;
  confidence?: string | null;
  baselineStatus?: string | null; // baseline_confirmed | baseline_pending | no_baseline
}

/**
 * Гипотеза или подтверждённое утверждение (QA-DEAL-005). Claim ТОЛЬКО при:
 *   confidence=high И есть непустой evidence И baseline подтверждён.
 * Любое ослабление (низкая/средняя уверенность, нет evidence, нет baseline) → hypothesis.
 */
export function lossClaimStatus(input: LossEvidenceInput): LossClaimStatus {
  const hasEvidence = !!input.evidence && input.evidence.trim().length > 0;
  const baselineConfirmed = input.baselineStatus === "baseline_confirmed";
  if (input.confidence === "high" && hasEvidence && baselineConfirmed) return "claim";
  return "hypothesis";
}

/** Можно ли нести потерю в КП как факт (только подтверждённое утверждение). */
export function safeForProposal(input: LossEvidenceInput): boolean {
  return lossClaimStatus(input) === "claim";
}

export function isLossCategory(v: string | null | undefined): v is LossCategory {
  return !!v && (LOSS_CATEGORIES as readonly string[]).includes(v);
}
