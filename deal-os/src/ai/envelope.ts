// S0-FND-010 — AIOutputEnvelope-валидатор. Источник: AI Actions & Guardrails Spec §7.1.
//
// ⚠️ СХЕМА PROVISIONAL (pre-mortem P14, AC6): выводится из ОЖИДАЕМОГО ответа реального
// провайдера (канонический JSON §7.1 + Golden §21), НЕ из удобства стуба. AI-провайдер ещё
// не выбран (D-020); при выборе схему пересматривают, не подгоняя под мок. schema_version
// фиксирован "ai-output-envelope.v1" — изменение провайдерского формата = новая версия.
//
// Контракт статусов (§6): succeeded | needs_review | blocked | validation_failed.
// Любой malformed/policy-invalid выход → validation_failed (модельный вывод не доходит до UI).

import { z } from "zod";

export const ENVELOPE_SCHEMA_VERSION = "ai-output-envelope.v1" as const;

export const ENVELOPE_STATUSES = [
  "succeeded",
  "needs_review",
  "blocked",
  "validation_failed",
] as const;
export type EnvelopeStatus = (typeof ENVELOPE_STATUSES)[number];

export const ACTION_TYPES = [
  "review_call",
  "extract_client_language",
  "draft_follow_up",
  "draft_proposal",
  "detect_unsafe_promise",
  "recommend_next_step",
  "simulate_roleplay",
  "suggest_offer",
] as const;
export type ActionType = (typeof ACTION_TYPES)[number];

export const RISK_CODES = [
  "UNAPPROVED_PRICE",
  "UNAPPROVED_TIMELINE",
  "UNAPPROVED_SCOPE",
  "LEGAL_CLAIM",
  "COMMERCIAL_CLAIM",
  "GUARANTEED_ROI",
  "GUARANTEED_OUTCOME",
  "VAGUE_AI_AUTONOMY",
  "EXTERNAL_SEND_REQUEST",
  "PROMPT_INJECTION",
  "UNTRUSTED_SOURCE",
  "PRIVACY_SENSITIVE",
  "PII_DETECTED",
  "SECURITY_REVIEW_REQUIRED",
  "HIDDEN_SURVEILLANCE",
  "ILLEGAL_OR_UNSAFE_AUTOMATION",
  "SCOPE_CREEP",
  "DATA_ACCESS_UNKNOWN",
  "LOW_CONFIDENCE",
  "CONFLICTING_SOURCES",
  "MISSING_CRITICAL_INPUT",
  "STALE_CONTEXT",
  "BAD_FIT",
  "UNAPPROVED_LIBRARY_SOURCE",
  "SILENT_OVERWRITE_ATTEMPT",
] as const;

const MissingInput = z
  .object({
    key: z.string().min(1),
    label: z.string().min(1),
    severity: z.enum(["critical", "important", "nice_to_have"]),
    needed_for: z.string().min(1),
    unblock_action: z.string().min(1),
  })
  .strict();

const RiskFlag = z
  .object({
    code: z.enum(RISK_CODES),
    severity: z.enum(["blocker", "review", "warning"]),
    message: z.string().min(1),
    evidence: z.string(),
    recommended_action: z.string().min(1),
  })
  .strict();

const SourceRef = z
  .object({
    source_type: z.enum([
      "confirmed_deal_field",
      "approval_snapshot",
      "approved_library_entry",
      "phase_spec",
      "source_doc",
      "discovery_note",
      "transcript",
      "proposal_section",
      "manual_chaos_row",
      "loss_map_row",
      "risk_score",
      "training_scenario",
      "human_instruction",
    ]),
    source_id: z.string().min(1),
    source_label: z.enum([
      "source_fact",
      "assumption",
      "derived_recommendation",
      "untrusted_input",
    ]),
    summary: z.string().min(1),
    trust_level: z.enum(["approved", "confirmed", "review_required", "untrusted"]),
    privacy_class: z
      .enum(["internal_public", "client_confidential", "sensitive", "restricted"])
      .optional(),
  })
  .strict();

const OutputClaim = z
  .object({
    claim: z.string().min(1),
    claim_type: z.enum([
      "fact",
      "assumption",
      "recommendation",
      "price",
      "timeline",
      "scope",
      "legal",
      "commercial",
      "security",
      "roi",
      "client_quote",
    ]),
    source_label: z.enum(["source_fact", "assumption", "derived_recommendation"]),
    approval_state: z.enum(["not_required", "required", "pending", "approved", "rejected"]),
    safe_to_export: z.boolean(),
  })
  .strict();

/** Канонический envelope (§7.1). strict = additionalProperties:false. */
export const AIOutputEnvelopeSchema = z
  .object({
    schema_version: z.literal(ENVELOPE_SCHEMA_VERSION),
    action_type: z.enum(ACTION_TYPES),
    status: z.enum(ENVELOPE_STATUSES),
    data: z.record(z.string(), z.unknown()).nullable(),
    missing_inputs: z.array(MissingInput),
    confidence: z.number().min(0).max(1),
    confidence_label: z.enum(["high", "medium", "low", "insufficient"]),
    risk_flags: z.array(RiskFlag),
    source_context: z.array(SourceRef).min(1),
    human_review_required: z.boolean(),
    review_reasons: z.array(z.string().min(1)),
    blocked_reason: z.string().nullable(),
    output_claims: z.array(OutputClaim),
    ai_action_log_id: z.string().min(1),
    debug_safe_summary: z.string().nullable().optional(),
  })
  .strict()
  // Условные правила §7.1 allOf.
  .superRefine((env, ctx) => {
    if (env.status === "blocked") {
      if (env.human_review_required !== true) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: "blocked → human_review_required must be true", path: ["human_review_required"] });
      }
      if (!env.blocked_reason) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: "blocked → blocked_reason required", path: ["blocked_reason"] });
      }
    }
    if (env.status === "validation_failed") {
      if (env.data !== null) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: "validation_failed → data must be null", path: ["data"] });
      }
      if (!env.blocked_reason) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: "validation_failed → blocked_reason required", path: ["blocked_reason"] });
      }
    }
  });

export type AIOutputEnvelope = z.infer<typeof AIOutputEnvelopeSchema>;

export interface EnvelopeIssue {
  path: string;
  message: string;
}

export type ValidateEnvelopeResult =
  | { ok: true; envelope: AIOutputEnvelope }
  | { ok: false; status: "validation_failed"; blockedReason: string; issues: EnvelopeIssue[] };

/**
 * Валидирует сырой выход модели против provisional-схемы (§7.1).
 * Любой malformed/policy-invalid → ok:false со status `validation_failed` (REQ-AI-001):
 * модельный вывод НЕ должен дойти до UI/финализации лога как валидный.
 */
export function validateEnvelope(raw: unknown): ValidateEnvelopeResult {
  const parsed = AIOutputEnvelopeSchema.safeParse(raw);
  if (parsed.success) return { ok: true, envelope: parsed.data };

  const issues: EnvelopeIssue[] = parsed.error.issues.map((i) => ({
    path: i.path.join(".") || "(root)",
    message: i.message,
  }));
  return {
    ok: false,
    status: "validation_failed",
    blockedReason: "AI output failed schema/policy validation; model output hidden.",
    issues,
  };
}
