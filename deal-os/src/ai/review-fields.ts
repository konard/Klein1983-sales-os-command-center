// S1-AI-001/003 (Ф4) — общий контракт extraction-полей review_call.
// Источник: AI Actions & Guardrails Spec §8.1 (extraction_targets / extractions),
// §7.1 (confidence_label thresholds §10.3). Карта «field_key → confirmed-колонка сделки»
// общая для review_call (предложение) и confirm/edit (запись только по человеку).

import { deals } from "../db/schema";

/** Цели извлечения review_call (§8.1 extraction_targets). */
export const EXTRACTION_TARGETS = [
  "pain_summary",
  "process_summary",
  "process_owner",
  "goal_summary",
] as const;
export type ExtractionTarget = (typeof EXTRACTION_TARGETS)[number];

export function isExtractionTarget(v: string): v is ExtractionTarget {
  return (EXTRACTION_TARGETS as readonly string[]).includes(v);
}

/**
 * Карта подтверждаемого field_key → колонка таблицы deals. ТОЛЬКО эти поля можно записать
 * человеческим confirm/edit (S1-AI-003). Никаких системных/score/stage-полей здесь — их меняет
 * не AI-review, а явные deal-формы Ф3 (нет тихого overwrite через AI-канал).
 */
export const CONFIRMABLE_DEAL_FIELD: Record<ExtractionTarget, keyof typeof deals.$inferSelect> = {
  pain_summary: "painSummary",
  process_summary: "processSummary",
  process_owner: "ownerOfProcess",
  goal_summary: "goalSummary",
};

/** RU-метки целей (для UI). */
export const TARGET_LABELS: Record<ExtractionTarget, string> = {
  pain_summary: "Боль клиента",
  process_summary: "Описание процесса",
  process_owner: "Владелец процесса",
  goal_summary: "Цель клиента",
};

/** confidence_label из числа (§10.3 thresholds). */
export function confidenceLabel(c: number): "high" | "medium" | "low" | "insufficient" {
  if (c >= 0.75) return "high";
  if (c >= 0.5) return "medium";
  if (c >= 0.25) return "low";
  return "insufficient";
}
