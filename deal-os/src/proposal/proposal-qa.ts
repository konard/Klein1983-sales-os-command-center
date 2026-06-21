// S3-PROP-003 (Sprint 3 / M4, AC12) — Proposal QA. ДЕТЕРМИНИРОВАННЫЕ gates + detect_unsafe_promise.
// Источники: Functional REQ-PROP-006 (proposal QA: deterministic gates + detect_unsafe_promise),
// REQ-AI-004 (AI не перезаписывает confirmed поля, не шлёт наружу), AI Guardrails Golden 21.1,
// AIG-EVAL-007 (guaranteed ROI blocks) / AIG-EVAL-008 (autonomous external action blocks),
// QA Test Plan QA-PROP-006, QA-RB-002 (unsafe promises block).
//
// Контракт:
//  - собирает текст КП из подтверждённых секций (S3-PROP-002) + сохранённых черновиковых секций;
//  - прогоняет ДЕТЕРМИНИРОВАННЫЙ detect_unsafe_promise (переиспользует S3-FU-002, redacted AIActionLog):
//    guaranteed ROI / autonomy → blocked (согласованием не снимается, Golden 21.1); unapproved
//    price/timeline/scope → needs_review (approval-required);
//  - складывает с readiness-gate (S3-PROP-001) и полнотой обязательных секций;
//  - НИЧЕГО не перезаписывает в подтверждённых полях (read-only поверх данных; пишется только
//    redacted AIActionLog внутри detect_unsafe_promise) — QA-RB-005 / REQ-AI-004.

import type { Db } from "../db/client";
import type { CurrentUser } from "../auth/entity-guard";
import { EntityAccessError } from "../auth/entity-guard";
import { detectUnsafePromise, type UnsafeDecision } from "../ai/detect-unsafe-promise";
import { buildProposalSections, UNAPPROVED_LIBRARY_SOURCE, type ProposalSectionView, type SectionKey } from "./proposal-sections";
import { checkProposalReadiness, type ReadinessStatus } from "./readiness-gate";
import { proposalDrafts, proposalSections } from "../db/schema";
import { eq } from "drizzle-orm";

export type ProposalQaStatus = "passed" | "needs_review" | "blocked";

export interface ProposalQaResult {
  status: ProposalQaStatus;
  /** Вердикт детектора небезопасных обещаний (clear | approval_required | blocked). */
  unsafeDecision: UnsafeDecision;
  riskCodes: string[];
  /** id redacted AIActionLog (детектор логирует КАЖДУЮ попытку). */
  aiActionLogId: string;
  readinessStatus: ReadinessStatus;
  missingRequired: SectionKey[];
  blockedSections: ProposalSectionView[];
  /** Причины needs_review/blocked для UI. */
  reasons: string[];
}

/**
 * Прогнать Proposal QA. Бросает EntityAccessError, если КП не существует / нет доступа.
 * createApprovalRequests=false по умолчанию: QA — проверка, а не запрос согласований (без побочных
 * записей, кроме redacted AIActionLog детектора).
 */
export function runProposalQa(
  db: Db,
  user: CurrentUser,
  proposalId: string,
  now: string = new Date().toISOString(),
  opts: { createApprovalRequests?: boolean } = {},
): ProposalQaResult {
  const proposal = db.select().from(proposalDrafts).where(eq(proposalDrafts.id, proposalId)).all()[0];
  if (!proposal) throw new EntityAccessError("proposal_draft", proposalId);

  const built = buildProposalSections(db, user, proposalId, now);
  const stored = db.select().from(proposalSections).where(eq(proposalSections.proposalId, proposalId)).all();

  // Текст для скана = подтверждённые секции + сохранённый черновиковый контент (где и живёт unsafe-текст).
  const text = [
    ...built.sections.map((s) => s.contentMd ?? ""),
    ...stored.map((s) => s.contentMd ?? ""),
  ]
    .filter((t) => t.trim().length > 0)
    .join("\n");

  const detected = detectUnsafePromise(db, user, {
    dealId: proposal.dealId,
    text,
    entityType: "proposal_section",
    entityId: proposalId,
    createApprovalRequests: opts.createApprovalRequests ?? false,
  });

  const readiness = checkProposalReadiness(db, user, proposalId, now);

  // Различаем «жёсткий» блок секции (unapproved library = нельзя выпускать) и «approval-pending»
  // блок (нет активного approved-снимка цены/срока = ждём согласования, а не дефект КП).
  const libraryBlocked = built.blocked.filter((b) => b.blockedReason === UNAPPROVED_LIBRARY_SOURCE);
  const approvalBlocked = built.blocked.filter((b) => b.blockedReason !== UNAPPROVED_LIBRARY_SOURCE);

  const reasons: string[] = [];
  if (detected.decision === "blocked") reasons.push("Небезопасное обещание (ROI/автономия/гарантия) — нужен rewrite.");
  if (detected.decision === "approval_required") reasons.push("Неодобренные обещания — требуется согласование.");
  if (built.missingRequired.length > 0) reasons.push(`Не хватает обязательных секций: ${built.missingRequired.join(", ")}.`);
  if (libraryBlocked.length > 0) reasons.push("Чувствительное заявление из неодобренного источника (library).");
  if (readiness.status === "blocked") reasons.push("Readiness-gate: нет критичных входов.");
  if (readiness.status === "approval_pending" || approvalBlocked.length > 0)
    reasons.push("Readiness-gate: нет активного согласования цены/срока.");

  const hardBlocked =
    detected.decision === "blocked" ||
    built.missingRequired.length > 0 ||
    libraryBlocked.length > 0 ||
    readiness.status === "blocked";
  const needsReview =
    detected.decision === "approval_required" ||
    readiness.status === "approval_pending" ||
    approvalBlocked.length > 0;

  const status: ProposalQaStatus = hardBlocked ? "blocked" : needsReview ? "needs_review" : "passed";

  return {
    status,
    unsafeDecision: detected.decision,
    riskCodes: detected.riskCodes,
    aiActionLogId: detected.aiActionLogId,
    readinessStatus: readiness.status,
    missingRequired: built.missingRequired,
    blockedSections: built.blocked,
    reasons: reasons.length > 0 ? reasons : ["Проверки пройдены."],
  };
}
