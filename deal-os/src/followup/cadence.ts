// S3-FU-001 (Sprint 3 / M4, AC2) — детерминированный расчёт ритма follow-up. Источник: follow-up-rules
// (SRC-014: Day 0 / Day 2-3 / Day 7) + Functional REQ-FU-004 (Day 0, Day 2-3, Day 7, overdue, dormant).
//
// Чистая функция: вход = «точка отсчёта» (последний контакт/договорённость) + «сейчас», оба ISO.
// Никаких внешних эффектов и Date.now() внутри ядра — «сейчас» инжектится (тестируемо, как PAST в seed).

export const CADENCE_STAGES = ["day_0", "day_2_3", "day_7", "overdue", "dormant"] as const;
export type CadenceStage = (typeof CADENCE_STAGES)[number];

export function isCadenceStage(v: string): v is CadenceStage {
  return (CADENCE_STAGES as readonly string[]).includes(v);
}

/** RU-метки этапов ритма (для UI/демо). */
export const CADENCE_LABELS: Record<CadenceStage, string> = {
  day_0: "День 0 (сразу после контакта)",
  day_2_3: "День 2–3",
  day_7: "День 7",
  overdue: "Просрочено",
  dormant: "Спящая",
};

const DAY_MS = 86_400_000;

/** Целое число полных суток между anchor и now (now − anchor). Невалидные даты → 0. */
export function daysBetween(anchorIso: string | null | undefined, nowIso: string): number {
  if (!anchorIso) return 0;
  const a = Date.parse(anchorIso);
  const n = Date.parse(nowIso);
  if (Number.isNaN(a) || Number.isNaN(n)) return 0;
  return Math.floor((n - a) / DAY_MS);
}

/**
 * Этап ритма по числу прошедших суток (SRC-014 + REQ-FU-004):
 *  0–1 → day_0 · 2–3 → day_2_3 · 4–7 → day_7 · 8–14 → overdue · >14 → dormant.
 * Отрицательное (anchor в будущем) трактуем как day_0 (ещё рано — ближайший запланированный шаг).
 */
export function cadenceStageForDays(days: number): CadenceStage {
  if (days <= 1) return "day_0";
  if (days <= 3) return "day_2_3";
  if (days <= 7) return "day_7";
  if (days <= 14) return "overdue";
  return "dormant";
}

/** Этап ритма из anchor + now (оба ISO). */
export function cadenceStageFor(anchorIso: string | null | undefined, nowIso: string): CadenceStage {
  return cadenceStageForDays(daysBetween(anchorIso, nowIso));
}
