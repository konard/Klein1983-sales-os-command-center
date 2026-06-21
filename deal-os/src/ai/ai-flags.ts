// S5 Ф0 (Sprint 5 / M6) — feature-flag модуль живого ИИ. Источник: S5-DEC-001 D-040 (флаг на КАЖДОЕ
// действие, OFF по умолчанию; CI всегда OFF; live ON только локально), D-037 (ключ локально, Канал 3);
// Roadmap §9 non-waivable 3, §10 (stage D — live behind flag).
//
// Non-waivable: живой ИИ ВЫКЛЮЧЕН по умолчанию. Включается только при master ON И per-action ON,
// источник — переменные окружения (значения только локально, в git/CI не попадают). При OFF —
// ноль внешних вызовов, ключ не требуется (ленивый импорт SDK не срабатывает).

import { ACTION_TYPES, type ActionType } from "./envelope";

/**
 * Пермиссивный вид окружения для env-ридеров. НЕ `NodeJS.ProcessEnv`: Next.js дополняет ProcessEnv
 * обязательным `NODE_ENV`, из-за чего передача обычного литерала (тесты/Ф4: `{ AI_LIVE_MASTER: "1" }`)
 * ломала typecheck. Эти функции лишь ЧИТАЮТ строковые переменные — `Record<string, string | undefined>`
 * корректнее и принимает и `process.env`, и тест-литералы.
 */
export type EnvLike = Record<string, string | undefined>;

const TRUTHY = new Set(["1", "true", "on", "yes"]);

function envTrue(v: string | undefined): boolean {
  return v != null && TRUTHY.has(v.trim().toLowerCase());
}

/** env-ключ per-action флага: AI_LIVE_REVIEW_CALL, AI_LIVE_DRAFT_PROPOSAL, … */
export function actionEnvKey(action: ActionType): string {
  return `AI_LIVE_${action.toUpperCase()}`;
}

export interface AILiveFlags {
  /** Мастер-переключатель: без него ни одно действие не живое. */
  master: boolean;
  /** Гранулярно по действию. */
  actions: Record<ActionType, boolean>;
}

/** Прочитать флаги из окружения (default — всё OFF). */
export function readAIFlags(env: EnvLike = process.env): AILiveFlags {
  const actions = {} as Record<ActionType, boolean>;
  for (const a of ACTION_TYPES) actions[a] = envTrue(env[actionEnvKey(a)]);
  return { master: envTrue(env.AI_LIVE_MASTER), actions };
}

/**
 * Живой ИИ для действия включён ТОЛЬКО при master ON И per-action ON (D-040). Default OFF.
 * Это ЕДИНСТВЕННАЯ точка решения «звать ли живую модель» — при false вызова/ключа быть не должно.
 */
export function isLiveEnabled(action: ActionType, env: EnvLike = process.env): boolean {
  const f = readAIFlags(env);
  return f.master === true && f.actions[action] === true;
}

/** Есть ли ключ OpenAI локально (Канал 3, из .env.local). При OFF не требуется; в git/CI не уходит. */
export function hasOpenAIKey(env: EnvLike = process.env): boolean {
  return typeof env.OPENAI_API_KEY === "string" && env.OPENAI_API_KEY.trim().length > 0;
}

/** Модель OpenAI (env-override). Входит в fingerprint triggered-regression (этап E). */
export function openAIModel(env: EnvLike = process.env): string {
  const m = env.OPENAI_MODEL;
  return m && m.trim().length > 0 ? m.trim() : "gpt-4o";
}
