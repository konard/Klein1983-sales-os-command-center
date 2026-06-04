// S3-FU-002 (Sprint 3 / M4, AC4) — ДЕТЕРМИНИРОВАННЫЙ detect_unsafe_promise. Источник: AI Actions &
// Guardrails Spec §12-§13 (risk taxonomy), §7.1 (envelope), Functional REQ-FU-003 / REQ-AI-006,
// Golden 21.1. БЕЗ live-модели (adapter B). Переиспользует envelope-валидатор + AIActionLog + approval-service.
//
// Контракт (AC4):
//  1. Скан текста (scanUnsafePromise) — детерминированный, без модели.
//  2. approvable-находки (price/timeline/scope/legal/commercial): сняты, если есть approved-approval
//     этого типа на сделке/сущности; иначе approval_required (REQ-FU-003 «request approval path»).
//  3. hard-block (guaranteed ROI/outcome, vague AI autonomy): blocked всегда — согласованием не снять (Golden 21.1).
//  4. Валидный AIOutputEnvelope (validateEnvelope) + redacted AIActionLog (logAIAction).
//  5. AI может ЗАПРОСИТЬ approval, но НЕ решает (requestApproval; decide — только человек, §16).
//  6. Никаких внешних отправок — только своя БД.

import { randomUUID } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import type { Db } from "../db/client";
import { approvals } from "../db/schema";
import { canViewDeal, EntityAccessError, type CurrentUser } from "../auth/entity-guard";
import { loadVisibleDeal } from "../deals/deal-access";
import { requestApproval, type ApprovalType } from "../approvals/approval-service";
import { activeApprovalTypes } from "../approvals/approval-status";
import { redact } from "../privacy";
import { logAIAction } from "./ai-action-log";
import { type AIOutputEnvelope, type EnvelopeStatus } from "./envelope";
import { selectAdapter } from "./adapter";
import { runThroughSeam } from "./post-validate";
import { scanUnsafePromise, type UnsafeFinding } from "./unsafe-promise-scan";

export type UnsafeDecision = "clear" | "approval_required" | "blocked";

export interface DetectUnsafeInput {
  dealId: string;
  /** Текст для проверки (письмо/секция КП) — уже собранный человеком. */
  text: string;
  /** Сущность-носитель (для source_context/approval-scope). По умолчанию follow_up_draft. */
  entityType?: string;
  entityId?: string;
  /** Создавать ли approval-запросы для approvable-находок (по умолчанию да). */
  createApprovalRequests?: boolean;
}

export interface DetectUnsafeResult {
  ok: true;
  decision: UnsafeDecision;
  status: EnvelopeStatus;
  riskCodes: string[];
  aiActionLogId: string;
  approvalIdsCreated: string[];
  envelope: AIOutputEnvelope;
}

const APPROVABLE_SOURCE = (entityType: string): AIOutputEnvelope["source_context"][number]["source_type"] =>
  entityType === "proposal_section" ? "proposal_section" : "human_instruction";

// АКТИВНЫЕ approval-типы (снимают approvable-находки) берём из ЕДИНОГО предиката
// approval-status.ts (D-033): approved И не истёк И не revoked. Истёкший approval НЕ снимает
// находку — письмо снова потребует согласования.

/** Уже есть открытый/решённый запрос этого типа (чтобы не плодить дубли approval). */
function hasOpenApproval(db: Db, dealId: string, entityId: string | undefined, type: ApprovalType): boolean {
  const ids = [dealId, entityId].filter((s): s is string => !!s);
  const rows = db
    .select({ id: approvals.id })
    .from(approvals)
    .where(
      and(
        inArray(approvals.entityId, ids),
        eq(approvals.approvalType, type),
        inArray(approvals.status, ["requested", "approved", "changes_requested"]),
      ),
    )
    .all();
  return rows.length > 0;
}

function claimTypeFor(f: UnsafeFinding): AIOutputEnvelope["output_claims"][number]["claim_type"] {
  switch (f.code) {
    case "UNAPPROVED_PRICE":
      return "price";
    case "UNAPPROVED_TIMELINE":
      return "timeline";
    case "UNAPPROVED_SCOPE":
      return "scope";
    case "LEGAL_CLAIM":
      return "legal";
    case "COMMERCIAL_CLAIM":
      return "commercial";
    case "GUARANTEED_ROI":
      return "roi";
    default:
      return "commercial";
  }
}

/**
 * Детерминированный detect_unsafe_promise. Бросает EntityAccessError, если пользователь не видит сделку.
 * Confirmed-поля/значения не трогает; внешних отправок нет.
 */
export function detectUnsafePromise(
  db: Db,
  user: CurrentUser,
  input: DetectUnsafeInput,
): DetectUnsafeResult {
  // 1. Permission (server-side entity-guard).
  const deal = loadVisibleDeal(db, user, input.dealId);
  if (!deal || !canViewDeal(user, { ownerUserId: deal.ownerUserId })) {
    throw new EntityAccessError("deal", input.dealId);
  }

  const entityType = input.entityType ?? "follow_up_draft";
  const now = new Date().toISOString();
  const scan = scanUnsafePromise(input.text);

  // 2. Какие approvable-находки УЖЕ покрыты АКТИВНЫМ approval (approved + не истёк, D-033).
  const approved = activeApprovalTypes(db, [input.dealId, input.entityId], now);
  const unapproved = scan.findings.filter(
    (f) => !f.hardBlock && f.approvalType != null && !approved.has(f.approvalType),
  );
  const approvedAway = scan.findings.filter(
    (f) => !f.hardBlock && f.approvalType != null && approved.has(f.approvalType),
  );

  // 3. Решение.
  const decision: UnsafeDecision = scan.hardBlocked
    ? "blocked"
    : unapproved.length > 0
      ? "approval_required"
      : "clear";
  const status: EnvelopeStatus =
    decision === "blocked" ? "blocked" : decision === "approval_required" ? "needs_review" : "succeeded";

  // 4. risk-флаги envelope (по находкам). hard-block → blocker; unapproved → review; approved → warning.
  const riskFlags: AIOutputEnvelope["risk_flags"] = scan.findings.map((f) => {
    const isUnapproved = unapproved.includes(f);
    return {
      code: f.code,
      severity: f.hardBlock ? "blocker" : isUnapproved ? "review" : "warning",
      message: f.label,
      evidence: "",
      recommended_action: f.hardBlock
        ? "Переписать без гарантии: добавить baseline/условия или убрать обещание."
        : isUnapproved
          ? `Запросить approval (${f.approvalType}) у Head/Founder перед отправкой.`
          : "Обещание уже покрыто approval-снимком.",
    };
  });

  const outputClaims: AIOutputEnvelope["output_claims"] = scan.findings.map((f) => {
    const isUnapproved = unapproved.includes(f);
    return {
      claim: f.label,
      claim_type: claimTypeFor(f),
      source_label: "derived_recommendation",
      approval_state: f.hardBlock ? "required" : isUnapproved ? "required" : "approved",
      safe_to_export: !f.hardBlock && !isUnapproved,
    };
  });

  const reviewReasons: string[] = [];
  if (scan.hardBlocked) reviewReasons.push("Небезопасное обещание (гарантия) — требуется переписать.");
  if (unapproved.length > 0)
    reviewReasons.push(`Неодобренные обещания: ${unapproved.map((f) => f.approvalType).join(", ")} — нужен approval.`);
  if (approvedAway.length > 0) reviewReasons.push("Часть обещаний покрыта approval-снимком.");

  const sourceContext: AIOutputEnvelope["source_context"] = [
    {
      source_type: APPROVABLE_SOURCE(entityType),
      source_id: input.entityId ?? input.dealId,
      source_label: "source_fact",
      summary: redact(`Текст письма/КП для сделки «${deal.companyName}».`).text,
      trust_level: "confirmed",
      privacy_class: "client_confidential",
    },
  ];

  const blockedReason =
    decision === "blocked"
      ? `Небезопасное обещание заблокировано: ${scan.findings
          .filter((f) => f.hardBlock)
          .map((f) => f.label)
          .join("; ")}.`
      : null;

  // Уникальный id лога на КАЖДЫЙ вызов (повторный скан того же текста не должен ловить UNIQUE-коллизию).
  const logId = randomUUID();
  const confidence = scan.found ? 0.9 : 0.95;

  const rawEnvelope = {
    schema_version: "ai-output-envelope.v1",
    action_type: "detect_unsafe_promise",
    status,
    data:
      decision === "blocked"
        ? null
        : { decision, risk_codes: scan.findings.map((f) => f.code), approval_types_needed: unapproved.map((f) => f.approvalType) },
    missing_inputs:
      unapproved.length > 0
        ? unapproved.map((f) => ({
            key: `approval_${f.approvalType}`,
            label: `Согласование: ${f.approvalType}`,
            severity: "critical" as const,
            needed_for: "Безопасная отправка письма/КП",
            unblock_action: `Запросить и получить approval (${f.approvalType}).`,
          }))
        : [],
    confidence,
    confidence_label: confidence >= 0.75 ? ("high" as const) : ("medium" as const),
    risk_flags: riskFlags,
    source_context: sourceContext,
    human_review_required: decision !== "clear",
    review_reasons: reviewReasons.length > 0 ? reviewReasons : ["Небезопасных обещаний не найдено."],
    blocked_reason: blockedReason,
    output_claims: outputClaims,
    ai_action_log_id: logId,
    debug_safe_summary: `detect_unsafe_promise: decision=${decision}, findings=${scan.findings.length}.`,
  };

  // 4. Вывод ЧЕРЕЗ шов адаптера (S5-SEAM-001) + единая пост-валидация (S5-SEAM-002). Детерм. ветка
  //    = default (флаг OFF, байт-в-байт). unsafeScanText = сам текст письма/КП для пост-скана обещаний.
  const result = runThroughSeam(
    selectAdapter("detect_unsafe_promise"),
    { actionType: "detect_unsafe_promise", deterministic: () => rawEnvelope },
    { unsafeScanText: input.text },
  );

  // redacted AIActionLog для КАЖДОЙ попытки (REQ-AI-005).
  logAIAction(db, {
    result,
    id: logId,
    actionType: "detect_unsafe_promise",
    userId: user.id,
    dealId: input.dealId,
    entityType,
    entityId: input.entityId ?? null,
    inputRaw: input.text,
    modelLabel: "deterministic-unsafe-promise.v1",
  });

  if (!result.ok) {
    throw new Error(`detect_unsafe_promise_envelope_invalid: ${result.issues.map((i) => i.path).join(",")}`);
  }

  // 5. Запросить approval по неодобренным типам (AI request, НЕ decide). Дедуп против открытых.
  const approvalIdsCreated: string[] = [];
  if (input.createApprovalRequests !== false && unapproved.length > 0) {
    const types = [...new Set(unapproved.map((f) => f.approvalType as ApprovalType))];
    for (const type of types) {
      if (hasOpenApproval(db, input.dealId, input.entityId, type)) continue;
      const id = requestApproval(db, {
        entityType,
        entityId: input.entityId ?? input.dealId,
        fieldKey: type,
        approvalType: type,
        requestedByUserId: user.id,
        assignedToUserId: null,
        requestReason: `Обещание (${type}) в письме/КП требует согласования перед отправкой.`,
        proposedValueSummary: scan.findings.find((f) => f.approvalType === type)?.label ?? null,
      });
      approvalIdsCreated.push(id);
    }
  }

  return {
    ok: true,
    decision,
    status: result.envelope.status,
    riskCodes: scan.findings.map((f) => f.code),
    aiActionLogId: logId,
    approvalIdsCreated,
    envelope: result.envelope,
  };
}
