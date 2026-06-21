// S5-LIVE-002 (Sprint 5 / M6, AC9) — живой вывод СКВОЗЬ Ф2-пост-валидацию + redacted AIActionLog на
// КАЖДУЮ попытку. Источник: AI Guardrails §9.2 (post-validate even if model claims compliance), §17
// (AIActionLog для каждой попытки, prompt version id, без сырья), §18 (redaction); Functional
// REQ-AI-001/005; Roadmap §9 (M6 «live adapter does not bypass deterministic gates»).
//
// ПОТОК (non-waivable 1): flag-gate → (нет → не звать) → adapter.complete → server проставляет
// ai_action_log_id → ЕДИНАЯ пост-валидация (validateEnvelope + guard'ы) → лог. malformed/policy-
// invalid живой вывод → validation_failed (до UI не доходит). Лог пишется ВСЕГДА (incl validation_
// failed), modelLabel = provider:model@promptVersion (§17), сырой промпт/ответ НЕ сохраняется.

import { randomUUID } from "node:crypto";
import type { Db } from "../db/client";
import type { CurrentUser } from "../auth/entity-guard";
import type { ActionType, ValidateEnvelopeResult } from "./envelope";
import type { AssembledContext } from "./context-assembler";
import type { ModelTransport } from "./openai-adapter";
import { createOpenAIAdapter, defaultOpenAITransport } from "./openai-adapter";
import { postValidateEnvelope, type PostValidateOptions } from "./post-validate";
import { logAIAction } from "./ai-action-log";
import { isLiveEnabled, hasOpenAIKey, openAIModel, type EnvLike } from "./ai-flags";
import { ROUTE_PROMPTS } from "./prompt-registry";

export interface RunLiveActionInput {
  db: Db;
  action: ActionType;
  user: CurrentUser;
  /** permission-filtered + redacted контекст (assembleContext) — на API уходит только он. */
  context: AssembledContext;
  userIntent?: string;
  dealId?: string;
  entityType?: string;
  entityId?: string;
  /** Инъекция транспорта (тесты/Ф4) — БЕЗ сети/ключа. По умолчанию — реальный OpenAI (ленивый). */
  transport?: ModelTransport;
  model?: string;
  env?: EnvLike;
  /** Доп. опции пост-валидации (untrusted pre-detect, unsafe scan текста черновика). */
  postOpts?: PostValidateOptions;
}

export interface RunLiveActionResult {
  /** false → живой ИИ не звался (флаг OFF или нет ключа) — вызывающий идёт детерминированной веткой. */
  ran: boolean;
  result?: ValidateEnvelopeResult;
  aiActionLogId?: string;
  promptVersionId?: string;
  modelLabel?: string;
}

/**
 * Выполнить ЖИВОЕ действие за флагом. При OFF/нет ключа — { ran:false } (детерминированный fallback
 * остаётся у вызывающего). При ON — живой вывод проходит ту же guard-цепь, что и детерминированный.
 */
export async function runLiveAction(input: RunLiveActionInput): Promise<RunLiveActionResult> {
  const env = input.env ?? process.env;
  // 1. Flag-gate (D-040) + ключ (D-037). Любой OFF → НЕ звать модель (ноль внешних вызовов).
  if (!isLiveEnabled(input.action, env) || !hasOpenAIKey(env)) {
    return { ran: false };
  }

  const model = input.model ?? openAIModel(env);
  const promptVersionId = ROUTE_PROMPTS[input.action].promptVersionId;
  const modelLabel = `openai:${model}@${promptVersionId}`;
  const logId = randomUUID();
  const adapter = createOpenAIAdapter(input.transport ?? defaultOpenAITransport(env), model);

  // 2. Живой вывод → server проставляет ai_action_log_id (модель его не диктует) → пост-валидация.
  let result: ValidateEnvelopeResult;
  try {
    const raw = await adapter.complete({
      actionType: input.action,
      context: input.context,
      userIntent: input.userIntent,
      deterministic: () => null, // живой адаптер детерм. ветку игнорирует
      promptVersionId,
    });
    const withLogId =
      raw && typeof raw === "object" && !Array.isArray(raw)
        ? { ...(raw as Record<string, unknown>), ai_action_log_id: logId }
        : raw;
    result = postValidateEnvelope(withLogId, input.postOpts);
  } catch {
    // Невалидный JSON / ошибка адаптера → policy-invalid, до UI не доходит (REQ-AI-001).
    result = {
      ok: false,
      status: "validation_failed",
      blockedReason: "Live adapter output unparseable or errored; model output hidden.",
      issues: [{ path: "live", message: "adapter_error_or_unparseable" }],
    };
  }

  // 3. redacted AIActionLog на КАЖДУЮ попытку (incl validation_failed), prompt version в modelLabel.
  //    inputRaw — компактный дескриптор (НЕ сырой промпт/контекст, §9.2/§17): хешируется/редактируется.
  logAIAction(input.db, {
    result,
    id: logId,
    actionType: input.action,
    userId: input.user.id,
    dealId: input.dealId ?? input.context.deal?.id ?? null,
    entityType: input.entityType ?? null,
    entityId: input.entityId ?? null,
    inputRaw: `live ${input.action} v=${promptVersionId} sources=${input.context.sourceContext.length}`,
    modelLabel,
  });

  return { ran: true, result, aiActionLogId: logId, promptVersionId, modelLabel };
}
