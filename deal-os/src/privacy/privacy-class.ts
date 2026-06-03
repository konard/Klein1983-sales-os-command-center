// S0-FND-007 — privacy-классы: порядок чувствительности + дефолтные классификации (§18).
// Реализация контракта contract.ts (PrivacyClass).

import { PRIVACY_CLASSES, type PrivacyClass } from "./contract";

/** Числовой ранг чувствительности (выше = чувствительнее). */
const RANK: Record<PrivacyClass, number> = {
  internal_public: 0,
  client_confidential: 1,
  sensitive: 2,
  restricted: 3,
};

/** Дефолт, когда класс не задан явно (§18: ручные поля/заметки → client_confidential). */
export const DEFAULT_PRIVACY_CLASS: PrivacyClass = "client_confidential";

/** Дефолтные классификации по виду данных (§18, таблица «Default class»). */
export const DEFAULT_CLASSIFICATION = {
  manual_deal_fields: "client_confidential",
  client_notes: "client_confidential",
  raw_transcripts: "sensitive", // restricted, если хранится намеренно
  proposal_drafts: "client_confidential",
  handoff: "client_confidential",
  ai_action_log: "client_confidential", // не ниже наивысшего класса входов
  prompt_templates: "restricted",
  approved_library_phrases: "internal_public",
} satisfies Record<string, PrivacyClass>;

export function isPrivacyClass(value: unknown): value is PrivacyClass {
  return typeof value === "string" && (PRIVACY_CLASSES as readonly string[]).includes(value);
}

/**
 * Наивысший (самый чувствительный) класс из набора (§18: «AIActionLog summaries — same or
 * higher than highest input class»). Пустой/невалидный набор → DEFAULT_PRIVACY_CLASS.
 */
export function highestPrivacyClass(
  ...classes: (PrivacyClass | string | null | undefined)[]
): PrivacyClass {
  let best: PrivacyClass | null = null;
  for (const c of classes) {
    if (!isPrivacyClass(c)) continue;
    if (best === null || RANK[c] > RANK[best]) best = c;
  }
  return best ?? DEFAULT_PRIVACY_CLASS;
}
