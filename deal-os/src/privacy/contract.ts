// S0-FND-007 — ЗАМОРОЖЕННЫЙ КОНТРАКТ redaction/privacy (pre-mortem P2/P12).
//
// ВНИМАНИЕ: этот файл — публичный интерфейс редакции и privacy-классов. Он замораживается
// ДО распараллеливания (S0-QA-002 eval-harness и S0-FND-010 AIActionLog в Ф5 импортируют
// ИМЕННО эти типы). Менять сигнатуры здесь — только через правку плана
// (plans/2026-06-04-sprint-0-foundation.md, режим исполнения) и явный re-review потребителей.
// Реализация живёт в redaction.ts / hash.ts / privacy-class.ts; контракт — здесь.
//
// Источник правды: "App/Outputs/Team lab/AI Actions & Guardrails Spec" §17-§18.

/** Privacy-классы (§18). Порядок = возрастание чувствительности. */
export const PRIVACY_CLASSES = [
  "internal_public",
  "client_confidential",
  "sensitive",
  "restricted",
] as const;

export type PrivacyClass = (typeof PRIVACY_CLASSES)[number];

/**
 * Категории редактируемых сущностей (§18). Счётчик по категории — это ЕДИНСТВЕННОЕ,
 * что разрешено хранить о найденном PII (никогда не сырое значение).
 */
export type RedactionFindingType =
  | "email"
  | "phone" // вкл. RU-форматы +7 / 8
  | "secret" // API-ключи / токены / bearer
  | "url"
  | "path"
  | "cyrillic_name" // персональное ФИО в кириллице по метке
  | "raw_block"; // длинный сырой блок (транскрипт)

/** Находка редакции: ТОЛЬКО тип + счётчик. Сырое значение не сохраняется (§17 "Do not store"). */
export interface RedactionFinding {
  type: RedactionFindingType;
  count: number;
}

/** Результат редакции: безопасный для логов текст + аудит находок. */
export interface RedactionResult {
  /** Отредактированный текст — безопасен для AuditLog/AIActionLog/AnalyticsEvent. */
  text: string;
  /** Что и сколько замаскировано (по категориям). Пусто → ничего не найдено. */
  findings: RedactionFinding[];
  /** true, если хоть что-то замаскировано. */
  redacted: boolean;
}

/** Сигнатура редактора. null/undefined → пустой безопасный результат. */
export type Redactor = (input: string | null | undefined) => RedactionResult;

/** Сигнатура безопасного (необратимого) хеша для воспроизводимости/дебага (§17 "Store: hashes"). */
export type SafeHash = (value: string) => string;
