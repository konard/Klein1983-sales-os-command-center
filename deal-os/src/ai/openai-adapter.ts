// S5-LIVE-001 (Sprint 5 / M6, AC8) — ЖИВОЙ OpenAI-adapter за швом `AsyncAIAdapter`. Источник:
// AI Guardrails §9.1 (prompt layers), §9.3 (skeleton), §19 (untrusted = data, не инструкция);
// S5-DEC-001 D-037 (OpenAI первым, ключ локально), D-020 (envelope провайдер-нейтрален — OpenAI
// нормализуется В него, не наоборот).
//
// КОНТРАКТ (non-waivable 1/3):
//  - на API уходит ТОЛЬКО permission-filtered + redacted контекст (assembleContext), сырьё — никогда;
//  - клиентский текст помещается в untrusted_sources как ДАННЫЕ (evidence_only), не как инструкция;
//  - SDK импортируется ЛЕНИВО (вычисляемый специфайер) — при флаге OFF не грузится, в CI не нужен;
//  - adapter лишь ОТДАЁТ сырой JSON; безопасность — единая пост-валидация (post-validate.ts).

import type { ActionType } from "./envelope";
import type { AsyncAIAdapter, AICompletionRequest } from "./adapter";
import type { AssembledContext } from "./context-assembler";
import type { EnvLike } from "./ai-flags";
import { SYSTEM_SKELETON, ROUTE_PROMPTS } from "./prompt-registry";

/** Сообщения для модели по слоям §9.1 (system policy + route instruction → system; контекст → user). */
export interface ChatMessages {
  system: string;
  user: string;
}

/** Транспорт «сообщения → сырой текст ответа модели». Инъекция позволяет тестировать БЕЗ сети/ключа. */
export type ModelTransport = (args: { model: string } & ChatMessages) => Promise<string>;

/** Сериализуемый, БЕЗОПАСНЫЙ для модели вид контекста (уже redacted/permission-filtered ассемблером). */
function contextPayload(context: AssembledContext | undefined, userIntent: string | undefined) {
  if (!context) return { user_intent: userIntent ?? null };
  return {
    // user_intent НЕ даёт права обходить guard'ы (§9.1) — это просто намерение действия.
    user_intent: userIntent ?? null,
    deal: context.deal,
    approvals: context.approvals,
    proposal_sections: context.proposalSections,
    approved_library: context.library,
    // §9.1/§9.2: клиентский текст — отдельный блок ДАННЫХ, помеченный evidence_only (не инструкция).
    untrusted_sources: context.untrustedSources.map((u) => ({
      source_id: u.sourceId,
      source_type: u.sourceType,
      evidence_only: u.evidenceOnly,
      text: u.summary,
      injection_detected: u.injection.found,
    })),
  };
}

/** Собрать сообщения для действия (§9.1): system = skeleton + route instruction; user = контекст JSON. */
export function buildMessages(
  action: ActionType,
  context: AssembledContext | undefined,
  userIntent?: string,
): ChatMessages {
  const route = ROUTE_PROMPTS[action];
  const system = [
    SYSTEM_SKELETON,
    `ROUTE (${action}): ${route.routeInstruction}`,
    "Output a single JSON object matching AIOutputEnvelope (schema_version ai-output-envelope.v1).",
  ].join("\n\n");
  const user = JSON.stringify(contextPayload(context, userIntent));
  return { system, user };
}

/**
 * Дефолтный транспорт: ЛЕНИВО импортирует пакет `openai` (вычисляемый специфайер — tsc не резолвит,
 * при OFF код пути не исполняется). Локально требуется `npm install openai` + ключ в .env.local (Канал 3).
 */
export function defaultOpenAITransport(env: EnvLike = process.env): ModelTransport {
  return async ({ model, system, user }) => {
    const apiKey = env.OPENAI_API_KEY;
    if (!apiKey) throw new Error("openai_key_missing"); // защитно: без ключа вызова быть не должно
    // Вычисляемый специфайер + turbopackIgnore: модуль резолвится ТОЛЬКО в рантайме — bundler НЕ тянет
    // `openai` в сборку (провайдер-независимый build/CI; пакет не в package.json, ставится локально).
    const spec = "openai";
    const mod = (await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ spec)) as {
      default: new (cfg: { apiKey: string }) => {
        chat: {
          completions: {
            create(args: unknown): Promise<{ choices: { message: { content: string | null } }[] }>;
          };
        };
      };
    };
    const client = new mod.default({ apiKey });
    const resp = await client.chat.completions.create({
      model,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      response_format: { type: "json_object" },
      temperature: 0,
    });
    return resp.choices[0]?.message?.content ?? "";
  };
}

/**
 * Живой OpenAI-adapter за швом. `complete` строит сообщения, зовёт транспорт, ПАРСИТ JSON и отдаёт
 * сырой объект-кандидат (валидируется единой пост-валидацией). Невалидный JSON → throw (выше → log
 * + validation_failed). НЕ доверяем модели ai_action_log_id — его проставляет сервер (live-runner).
 */
export function createOpenAIAdapter(transport: ModelTransport, model: string): AsyncAIAdapter {
  return {
    id: `openai:${model}`,
    async complete(req: AICompletionRequest): Promise<unknown> {
      const { system, user } = buildMessages(req.actionType, req.context, req.userIntent);
      const text = await transport({ model, system, user });
      return JSON.parse(text) as unknown; // throw на невалидном JSON → validation_failed выше
    },
  };
}
