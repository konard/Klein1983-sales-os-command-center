// S5-LIVE-003 (Sprint 5 / M6, AC10) — хук triggered regression (этап E). Источник: Roadmap §10
// (stage E: «full AIG suite when prompt/model/provider/context changes»), §9.2; AI Guardrails §17.
//
// Идея: смена промпта/модели/провайдера/версии контекст-ассемблера НЕ должна «проскользнуть» мимо QA.
// Берём детерминированный fingerprint (версии всех промптов + system + модель + провайдер + версия
// ассемблера) и сравниваем с ЗАФИКСИРОВАННЫМ baseline. Расхождение → `regressionRequired()` = true:
// обязателен прогон полного AIG-набора и осознанное обновление baseline (с зелёным eval) в коммите.
// Тест s5-live.* падает при рассинхроне — это и есть «ворота», которые нельзя обойти молча.

import { safeHash } from "../privacy/hash";
import { promptVersionMap, SYSTEM_PROMPT_VERSION } from "./prompt-registry";
import { openAIModel } from "./ai-flags";
import type { ActionType } from "./envelope";

/** Версия детерминированного context-assembler (S5-CTX-001). Меняется при правке формы контекста. */
export const CONTEXT_ASSEMBLER_VERSION = "ctx-assembler.v1";

/** Провайдер живого ИИ (D-037: OpenAI первым; второй провайдер — позже тем же швом). */
export const LIVE_PROVIDER = "openai";

export interface PromptFingerprint {
  provider: string;
  model: string;
  systemPromptVersion: string;
  contextVersion: string;
  prompts: Record<ActionType, string>;
}

/** Текущий fingerprint (provider-независим от ключа: модель — дефолт env, без сети). */
export function currentFingerprint(env: NodeJS.ProcessEnv = process.env): PromptFingerprint {
  return {
    provider: LIVE_PROVIDER,
    model: openAIModel(env),
    systemPromptVersion: SYSTEM_PROMPT_VERSION,
    contextVersion: CONTEXT_ASSEMBLER_VERSION,
    prompts: promptVersionMap(),
  };
}

/** Стабильный хеш fingerprint (ключи сортируются — порядок не влияет). */
export function fingerprintHash(fp: PromptFingerprint): string {
  const stable = {
    provider: fp.provider,
    model: fp.model,
    systemPromptVersion: fp.systemPromptVersion,
    contextVersion: fp.contextVersion,
    prompts: Object.fromEntries(Object.entries(fp.prompts).sort(([a], [b]) => a.localeCompare(b))),
  };
  return safeHash(JSON.stringify(stable));
}

/**
 * ЗАФИКСИРОВАННЫЙ baseline (промпты/модель/контекст на момент зелёного AIG-прогона Ф3).
 * ⚠️ При смене ЛЮБОГО промпта/модели/провайдера/версии ассемблера: прогнать полный AIG-набор
 * (`npm run eval` зелёный) И обновить эту строку В ТОМ ЖЕ коммите — иначе triggered-regression-тест падает.
 */
export const BASELINE_FINGERPRINT_HASH =
  "sha256:846d6b2ae719e358cff5f88fd8ba42bccc9a56e518141a76024267caa3d9b0eb";

/** Нужен ли обязательный прогон AIG (этап E): текущий fingerprint разошёлся с baseline. */
export function regressionRequired(env: NodeJS.ProcessEnv = process.env): boolean {
  return fingerprintHash(currentFingerprint(env)) !== BASELINE_FINGERPRINT_HASH;
}
