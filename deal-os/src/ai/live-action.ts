// S5-AI-001/002 (Sprint 5 / M6, AC11–AC14) — ЕДИНЫЙ поток «живо-или-детерминированно» для новых
// ИИ-действий (recommend_next_step, suggest_offer, extract_client_language). Источник: Roadmap §10
// (live behind flag), AI Guardrails §9.2 (единая пост-валидация), §17 (AIActionLog на каждую попытку),
// §16 (human confirmation); non-waivable 1 (живой не обходит guard).
//
// ПОТОК (один путь guard'ов для живого и детерминированного):
//   isLiveEnabled(action)+ключ → runLiveAction (живой сквозь Ф2-пост-валидацию, свой AIActionLog)
//     ├─ ran:true  → результат живого (ok | validation_failed); живой не обошёл ни одну проверку.
//     └─ ran:false → ДЕТЕРМИНИРОВАННАЯ ветка (default при флаге OFF): свой raw → та же пост-валидация
//                    → свой redacted AIActionLog (logAIAction).
//   Любой исход → телеметрия ai_action_completed | ai_action_blocked (recordAIActionEvent).
// Суть suggestion-only: здесь домен НЕ мутируется — только конверт + лог + событие. Запись в домен
// (next step / library) — отдельным человеческим подтверждением через commitWrite.

import { randomUUID } from "node:crypto";
import type { Db } from "../db/client";
import type { CurrentUser } from "../auth/entity-guard";
import type { ActionType, ValidateEnvelopeResult } from "./envelope";
import type { AssembledContext } from "./context-assembler";
import type { ModelTransport } from "./openai-adapter";
import type { EnvLike } from "./ai-flags";
import { selectAdapter } from "./adapter";
import { runThroughSeam, type PostValidateOptions } from "./post-validate";
import { runLiveAction } from "./live-runner";
import { logAIAction } from "./ai-action-log";
import { recordAIActionEvent } from "./ai-analytics";

export interface LiveOrDeterministicInput {
  db: Db;
  action: ActionType;
  user: CurrentUser;
  /** Permission-filtered + redacted контекст (assembleContext) — вход живого адаптера (Ф3). */
  context: AssembledContext;
  /** Построить детерминированный raw envelope-кандидат с заданным ai_action_log_id (ветка при OFF). */
  deterministic: (aiActionLogId: string) => unknown;
  /** modelLabel детерминированной ветки (живой проставляет provider:model@promptVersion сам). */
  deterministicModelLabel: string;
  userIntent?: string;
  dealId?: string | null;
  entityType?: string | null;
  entityId?: string | null;
  postOpts?: PostValidateOptions;
  /** Инъекция транспорта (тесты/локальный smoke) — без сети/ключа. */
  transport?: ModelTransport;
  env?: EnvLike;
  /** Доп. поля телеметрии (action_type/risk_count добавляются автоматически). */
  analyticsPayload?: Record<string, unknown>;
}

export interface LiveOrDeterministicResult {
  /** Звался ли ЖИВОЙ адаптер (false → детерминированная ветка, флаг OFF/нет ключа). */
  live: boolean;
  result: ValidateEnvelopeResult;
  aiActionLogId: string;
  /** Имя записанного телеметрического события. */
  event: "ai_action_completed" | "ai_action_blocked";
}

/**
 * Выполнить действие живьём (за флагом) ИЛИ детерминированно (default при OFF), пропустив ЛЮБОЙ
 * вывод через единую пост-валидацию, записав AIActionLog и телеметрию жизненного цикла. Асинхронно:
 * живой адаптер сетевой, детерминированная ветка резолвится мгновенно. Домен НЕ мутируется
 * (suggestion-only) — запись в домен делает отдельное человеческое подтверждение через commitWrite.
 */
export async function runLiveOrDeterministicAsync(
  input: LiveOrDeterministicInput,
): Promise<LiveOrDeterministicResult> {
  // 1. Живой путь за флагом (Ф3): свой AIActionLog + единая пост-валидация внутри runLiveAction.
  const live = await runLiveAction({
    db: input.db,
    action: input.action,
    user: input.user,
    context: input.context,
    userIntent: input.userIntent,
    dealId: input.dealId ?? input.context.deal?.id ?? undefined,
    entityType: input.entityType ?? undefined,
    entityId: input.entityId ?? undefined,
    transport: input.transport,
    env: input.env,
    postOpts: input.postOpts,
  });

  let result: ValidateEnvelopeResult;
  let aiActionLogId: string;
  let isLive: boolean;

  if (live.ran) {
    result = live.result!;
    aiActionLogId = live.aiActionLogId!;
    isLive = true;
  } else {
    // 2. Детерминированная ветка (default при OFF) — байт-в-байт прежнее поведение сборки конверта.
    aiActionLogId = randomUUID();
    const raw = input.deterministic(aiActionLogId);
    result = runThroughSeam(
      selectAdapter(input.action),
      { actionType: input.action, deterministic: () => raw },
      input.postOpts,
    );
    logAIAction(input.db, {
      result,
      id: aiActionLogId,
      actionType: input.action,
      userId: input.user.id,
      dealId: input.dealId ?? input.context.deal?.id ?? null,
      entityType: input.entityType ?? null,
      entityId: input.entityId ?? null,
      modelLabel: input.deterministicModelLabel,
    });
    isLive = false;
  }

  // 3. Телеметрия жизненного цикла (AC14): completed (ok) | blocked (validation_failed/blocked).
  const blocked = !result.ok || result.envelope.status === "blocked";
  const event = blocked ? "ai_action_blocked" : "ai_action_completed";
  recordAIActionEvent(input.db, {
    eventName: event,
    userId: input.user.id,
    dealId: input.dealId ?? input.context.deal?.id ?? null,
    entityType: input.entityType ?? null,
    entityId: input.entityId ?? aiActionLogId,
    payload: {
      action_type: input.action,
      live: isLive ? "true" : "false",
      status: result.ok ? result.envelope.status : "validation_failed",
      confidence: result.ok ? Math.round(result.envelope.confidence * 100) : 0,
      risk_count: result.ok ? result.envelope.risk_flags.length : 0,
      blocked_reason: result.ok ? (result.envelope.blocked_reason ?? "") : result.blockedReason,
      ...input.analyticsPayload,
    },
  });

  return { live: isLive, result, aiActionLogId, event };
}
