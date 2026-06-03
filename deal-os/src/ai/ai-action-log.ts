// S0-FND-010 — AIActionLog helper (§17 / §23 шаг 4). Транзакционно-безопасная запись конверта
// КАЖДОГО AI-действия, включая blocked и validation_failed (REQ-AI-005).
//
// Пишет ТОЛЬКО redacted-поля (AC6): source_context summaries, risk_flags message/evidence,
// missing_inputs labels, blocked_reason, debug_safe_summary, output → проходят через redaction
// (Ф4). confidence 0..1 → int 0..100. Сырое значение/секреты в лог не попадают; вход хешируется.

import { randomUUID } from "node:crypto";
import { aiActionLogs } from "../db/schema";
import { redact, safeHash } from "../privacy";
import type { Db } from "../db/client";
import type { AIOutputEnvelope, ValidateEnvelopeResult } from "./envelope";

export interface LogAIActionMeta {
  result: ValidateEnvelopeResult;
  /** Тип действия — нужен и для validation_failed (envelope недоступен). */
  actionType: string;
  userId?: string | null;
  dealId?: string | null;
  entityType?: string | null;
  entityId?: string | null;
  /** Сырой ввод (промпт/контекст) — будет хеширован и отредактирован, не сохранён сырым. */
  inputRaw?: string | null;
  modelLabel?: string | null;
}

export interface LogAIActionResult {
  id: string;
  status: string;
  redactionApplied: boolean;
}

function redactSourceContext(env: AIOutputEnvelope): { json: string; redacted: boolean } {
  let redacted = false;
  const safe = env.source_context.map((s) => {
    const r = redact(s.summary);
    redacted = redacted || r.redacted;
    return { ...s, summary: r.text };
  });
  return { json: JSON.stringify(safe), redacted };
}

function redactRiskFlags(env: AIOutputEnvelope): { json: string; redacted: boolean } {
  let redacted = false;
  const safe = env.risk_flags.map((f) => {
    const m = redact(f.message);
    const e = redact(f.evidence);
    redacted = redacted || m.redacted || e.redacted;
    return { ...f, message: m.text, evidence: e.text };
  });
  return { json: JSON.stringify(safe), redacted };
}

function redactMissingInputs(env: AIOutputEnvelope): string {
  // codes/severity безопасны; labels/тексты редактируем на всякий случай.
  return JSON.stringify(
    env.missing_inputs.map((m) => ({
      ...m,
      label: redact(m.label).text,
      needed_for: redact(m.needed_for).text,
      unblock_action: redact(m.unblock_action).text,
    })),
  );
}

/**
 * Записать конверт AI-действия в ai_action_logs (всё в одной транзакции).
 * Принимает результат валидации: валидный envelope ИЛИ validation_failed — логируется и то, и то.
 */
export function logAIAction(db: Db, meta: LogAIActionMeta): LogAIActionResult {
  const id = randomUUID();
  const inputHash = meta.inputRaw ? safeHash(meta.inputRaw) : null;
  const inputSummary = meta.inputRaw ? redact(meta.inputRaw).text : null;

  if (!meta.result.ok) {
    // validation_failed — модельный вывод не сохраняем, только безопасный диагноз.
    // Захватываем narrowed-значение ДО замыкания транзакции (иначе TS теряет сужение union).
    const failed = meta.result;
    const blockedReason = redact(failed.blockedReason).text;
    db.transaction((tx) => {
      tx.insert(aiActionLogs)
        .values({
          id,
          actionType: meta.actionType,
          userId: meta.userId ?? null,
          dealId: meta.dealId ?? null,
          entityType: meta.entityType ?? null,
          entityId: meta.entityId ?? null,
          status: "validation_failed",
          inputSummary,
          inputHash,
          outputSummary: `validation_failed: ${failed.issues.length} issue(s)`,
          outputJson: null,
          blockedReason,
          humanReviewRequired: 1,
          modelLabel: meta.modelLabel ?? null,
        })
        .run();
    });
    return { id, status: "validation_failed", redactionApplied: inputSummary !== meta.inputRaw };
  }

  const env = meta.result.envelope;
  const src = redactSourceContext(env);
  const risk = redactRiskFlags(env);
  const missingJson = redactMissingInputs(env);
  const outR = redact(env.debug_safe_summary ?? null);
  const blockedR = redact(env.blocked_reason);

  db.transaction((tx) => {
    tx.insert(aiActionLogs)
      .values({
        id,
        actionType: env.action_type,
        userId: meta.userId ?? null,
        dealId: meta.dealId ?? null,
        entityType: meta.entityType ?? null,
        entityId: meta.entityId ?? null,
        status: env.status,
        inputSummary,
        inputHash,
        outputSummary: outR.text || null,
        // output data редактируем как строку (структура data произвольна по action_type).
        outputJson: env.data ? redact(JSON.stringify(env.data)).text : null,
        confidence: Math.round(env.confidence * 100),
        missingInputsJson: missingJson,
        riskFlagsJson: risk.json,
        blockedReason: blockedR.text || null,
        sourceContextJson: src.json,
        humanReviewRequired: env.human_review_required ? 1 : 0,
        modelLabel: meta.modelLabel ?? null,
      })
      .run();
  });

  return {
    id,
    status: env.status,
    redactionApplied: src.redacted || risk.redacted || outR.redacted || blockedR.redacted,
  };
}
