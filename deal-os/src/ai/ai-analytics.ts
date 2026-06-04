// S5-AI-004 (Sprint 5 / M6, AC14) — телеметрия жизненного цикла ИИ-действия. Источник: Architecture
// Data Spec §analytics (`ai_action_completed`, `ai_action_blocked`, `ai_output_confirmed`), REQ-AI-001/
// REQ-AN-*. Канонические события: completed (succeeded/needs_review) · blocked (blocked/validation_failed)
// · confirmed/rejected (человеческое решение).
//
// ПОЧЕМУ ОТДЕЛЬНО ОТ commitWrite: suggestion-only действия (recommend_next_step/suggest_offer) НЕ
// мутируют домен в момент предложения — единственный их артефакт уже пишется logAIAction (своя
// транзакция, §17). Это лёгкий append-only телеметрический writer того же класса, что logAIAction;
// payload редактируется (§18). Доменные мутации (confirm → next step / suggest → library) идут ЧЕРЕЗ
// commitWrite, который САМ пишет audit+analytics — там этот хелпер не нужен.

import { randomUUID } from "node:crypto";
import { analyticsEvents } from "../db/schema";
import { redact } from "../privacy";
import type { Db } from "../db/client";

/** Канонические имена событий жизненного цикла (spec §analytics + AC14). */
export type AIActionEventName =
  | "ai_action_completed"
  | "ai_action_blocked"
  | "ai_output_confirmed"
  | "ai_output_rejected";

export interface RecordAIActionEventInput {
  eventName: AIActionEventName;
  userId?: string | null;
  dealId?: string | null;
  entityType?: string | null;
  entityId?: string | null;
  payload?: Record<string, unknown>;
}

/** Редактирует строковые значения payload, сохраняя структуру (как redactPayload в write-helper). */
function redactPayload(payload: Record<string, unknown> | undefined): string | null {
  if (!payload) return null;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(payload)) {
    out[k] = typeof v === "string" ? redact(v).text : v;
  }
  return JSON.stringify(out);
}

/** Записать телеметрию ИИ-действия (append-only). Сырьё не пишется — payload отредактирован. */
export function recordAIActionEvent(db: Db, input: RecordAIActionEventInput): string {
  const id = randomUUID();
  db.transaction((tx) => {
    tx.insert(analyticsEvents)
      .values({
        id,
        eventName: input.eventName,
        userId: input.userId ?? null,
        dealId: input.dealId ?? null,
        entityType: input.entityType ?? null,
        entityId: input.entityId ?? null,
        payloadJson: redactPayload(input.payload),
      })
      .run();
  });
  return id;
}
