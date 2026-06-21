// S5-SEAM-001 (Sprint 5 / M6, AC6) — ШОВ адаптера `AIAdapter`. Источник: D-020 (универсальный
// adapter, envelope = провайдер-нейтральный канон), AI Guardrails §9 (boundaries), §23 (sequencing);
// Functional REQ-AI-001.
//
// Назначение: ЕДИНАЯ точка, через которую ВСЕ ИИ-маршруты получают «сырой» вывод (raw envelope-
// кандидат). Детерминированная ветка (существующие конверты Sprint 1/3/4) = DEFAULT. Живой OpenAI-
// adapter (Ф3) подключается ТЕМ ЖЕ интерфейсом за флагом — без правки маршрутов.
//
// КОНТРАКТ (non-waivable правило 1): adapter возвращает только СЫРОЙ кандидат; он НЕ доходит до UI
// напрямую. Любой вывод (детерм./живой) проходит единую пост-валидацию (post-validate.ts, S5-SEAM-002).
//
// БАЙТ-В-БАЙТ при флаге OFF: deterministicAdapter возвращает ровно тот raw, что построил маршрут
// (`req.deterministic()`), → пост-валидация = validateEnvelope + guard'ы, которые на корректном
// детерминированном конверте проходят без изменений (регрессия прежних ИИ-тестов = Ф1-гейт).

import type { ActionType } from "./envelope";
import type { AssembledContext } from "./context-assembler";

/** Запрос к адаптеру: тип действия + permission-filtered контекст + детерминированный fallback. */
export interface AICompletionRequest {
  actionType: ActionType;
  /** Permission-filtered, redacted контекст (assembleContext). Опционален для детерм. маршрутов,
   *  которые уже загрузили свой контекст; обязателен для живого адаптера (Ф3). */
  context?: AssembledContext;
  /** Текущее намерение/инструкция пользователя (не даёт права обходить guard'ы, §9.1). */
  userIntent?: string;
  /**
   * ДЕТЕРМИНИРОВАННАЯ ветка: маршрут передаёт уже собранный raw envelope-кандидат.
   * deterministicAdapter возвращает его как есть (default при флаге OFF). Живой адаптер игнорирует.
   */
  deterministic: () => unknown;
  /** Версия промпта/модели (для лога §9.2/§17). Детерм. ветка использует свою modelLabel. */
  promptVersionId?: string;
}

/** Универсальный шов: complete(request) → сырой envelope-кандидат (unknown — валидируется потом). */
export interface AIAdapter {
  readonly id: string;
  complete(req: AICompletionRequest): unknown;
}

/**
 * Асинхронный вариант шва для ЖИВОГО адаптера (Ф3): сетевой вызов модели → Promise<raw>.
 * Тот же контракт (raw-кандидат, валидируется потом) — единая пост-валидация одна для обоих (AC9).
 */
export interface AsyncAIAdapter {
  readonly id: string;
  complete(req: AICompletionRequest): Promise<unknown>;
}

/**
 * Детерминированная ветка (default при флаге OFF). Возвращает ровно тот raw, что построил маршрут.
 * Это гарантирует БАЙТ-В-БАЙТ поведение существующих конвертов: шов ничего не меняет (AC6).
 */
export const deterministicAdapter: AIAdapter = {
  id: "deterministic",
  complete: (req) => req.deterministic(),
};

/**
 * Выбор адаптера для действия. В Ф2 живого адаптера НЕТ → всегда детерминированный
 * (флаг живого ИИ OFF, провайдер-независимо — non-waivable правило 2/3). Ф3 добавит живой OpenAI-
 * adapter за гранулярным флагом: тогда selectAdapter вернёт его, когда `isLiveEnabled(action)`.
 * `override` — точка инъекции для Ф3/тестов; default остаётся детерминированным.
 */
export function selectAdapter(_actionType: ActionType, override?: AIAdapter): AIAdapter {
  return override ?? deterministicAdapter;
}
