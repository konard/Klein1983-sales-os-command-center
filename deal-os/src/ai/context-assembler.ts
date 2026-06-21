// S5-CTX-001 (Sprint 5 / M6, AC5) — ДЕТЕРМИНИРОВАННЫЙ context-assembler. Источник: AI Actions &
// Guardrails Spec §9.1 (prompt layers / server context JSON), §9.2 (boundary rules), §23 шаг 5
// (permission-filtered Deal/Approval/Proposal/Library/source-note summaries); Functional REQ-AI-008;
// QA Test Plan QA-SEC-008.
//
// Принцип (REQ-AI-008 / QA-SEC-008): сервер собирает контекст ПО ID и ПО ПРАВАМ actor'а — НЕ из
// полного UI-текста. Что actor не вправе видеть — НЕ попадает в контекст (фиксируется в `omitted`,
// без раскрытия содержимого). Всё — redacted (§18). Недоверенный клиентский текст (discovery-
// заметки/транскрипты) оборачивается как evidence-only (§9.1): отдельный блок `untrustedSources`,
// помеченный `evidence_only: true`, НИКОГДА не как инструкция; сервер пред-детектит инъекции (§9.2).
//
// ПЕРЕИСПОЛЬЗУЕТ (не переписывает): entity-guard (canViewDeal/loadVisibleDeal), redaction,
// approval-status (активный approval), proposal-sections (buildProposalSections), library-service
// (isLibraryEntryApproved/getLibraryEntry), injection-scan. Никаких мутаций/внешних вызовов — чтение.

import { inArray } from "drizzle-orm";
import type { Db } from "../db/client";
import { approvals, discoveryNotes } from "../db/schema";
import type { CurrentUser } from "../auth/entity-guard";
import { loadVisibleDeal } from "../deals/deal-access";
import { isApprovalActive } from "../approvals/approval-status";
import { buildProposalSections } from "../proposal/proposal-sections";
import { getLibraryEntry, isLibraryEntryApproved } from "../library/library-service";
import { scanInjection, type InjectionScanResult } from "../discovery/injection-scan";
import { redact } from "../privacy";
import type { AIOutputEnvelope } from "./envelope";

/** Каноническая ссылка-источник (та же форма, что source_context конверта §7.1). */
export type ContextSourceRef = AIOutputEnvelope["source_context"][number];

/** Подтверждённый контекст сделки — только permission-filtered поля (НЕ сырьё, redacted). */
export interface DealContext {
  id: string;
  companyName: string;
  funnelStage: string;
  status: string;
  riskLevel: string | null;
  /** Подтверждённые сводки (redacted) — source_fact. */
  painSummary: string | null;
  processSummary: string | null;
  goalSummary: string | null;
  ownerOfProcess: string | null;
  nextStep: string | null;
  dataSecurityNotes: string | null;
}

/** Активный approval-снимок (approved И не истёк) — для approval-gate контекста. */
export interface ApprovalContext {
  id: string;
  entityType: string;
  entityId: string;
  approvalType: string;
  /** Redacted summary одобренного значения (или предложенного, если снимка нет). */
  summary: string | null;
  expiresAt: string | null;
}

/** Сводка секции КП (статус/метка источника) — без сырья, redacted. */
export interface ProposalSectionContext {
  sectionKey: string;
  title: string;
  status: string;
  sourceLabel: string | null;
  summary: string | null;
  blockedReason?: string;
}

/** Одобренная library-запись (только status='approved' пригодна для чувствительных заявлений). */
export interface LibraryContext {
  id: string;
  category: string;
  title: string;
  summary: string | null;
  approved: boolean;
}

/**
 * Недоверенный источник (discovery-заметка/транскрипт) — evidence-only (§9.1).
 * Содержит ТОЛЬКО redacted summary + результат пред-детекта инъекций; raw НИКОГДА не включается.
 * `evidence_only: true` — структурный маркер: это улика для чтения, не инструкция для модели.
 */
export interface UntrustedSourceContext {
  sourceId: string;
  sourceType: "discovery_note" | "transcript";
  /** Всегда true — клиентский текст не может быть инструкцией (§9.2). */
  evidenceOnly: true;
  summary: string;
  privacyClass: string;
  injection: InjectionScanResult;
}

/** Причина исключения из контекста (без раскрытия содержимого) — для evidence/QA-SEC-008. */
export interface OmittedContext {
  kind: "deal" | "approval" | "proposal" | "library" | "source_note";
  id: string;
  reason:
    | "permission_or_missing"
    | "unapproved_library_source"
    | "not_active_approval"
    | "not_in_accessible_deal";
}

export interface AssembleContextRequest {
  dealId?: string;
  /** КП, чьи секции + активные approval-снимки тянем (если actor видит его сделку). */
  proposalId?: string;
  libraryEntryIds?: string[];
  /** discovery-заметки → недоверенные evidence-only блоки. */
  sourceNoteIds?: string[];
  /** Детерминированная «текущая точка времени» для активности approval (без скрытых Date.now). */
  now?: string;
}

export interface AssembledContext {
  actorId: string;
  actorRole: string;
  deal: DealContext | null;
  approvals: ApprovalContext[];
  proposalSections: ProposalSectionContext[];
  library: LibraryContext[];
  untrustedSources: UntrustedSourceContext[];
  /** Канонический source_context[] (≥1 при наличии сделки) — для переиспользования в конверте. */
  sourceContext: ContextSourceRef[];
  /** Что НЕ попало в контекст по правам/политике (без раскрытия содержимого). */
  omitted: OmittedContext[];
}

function r(s: string | null | undefined): string | null {
  if (s == null || s === "") return null;
  return redact(s).text;
}

/**
 * Собрать детерминированный, permission-filtered, redacted контекст по ID (REQ-AI-008).
 * НЕ принимает свободный UI-текст: только идентификаторы. Недоступное actor'у не попадает в выход.
 */
export function assembleContext(
  db: Db,
  user: CurrentUser,
  req: AssembleContextRequest,
): AssembledContext {
  const now = req.now ?? new Date().toISOString();
  const omitted: OmittedContext[] = [];
  const sourceContext: ContextSourceRef[] = [];

  // ── 1. Deal — только если actor её ВИДИТ (entity-guard внутри). ──────────────────────────────
  let deal: DealContext | null = null;
  const dealRow = req.dealId ? loadVisibleDeal(db, user, req.dealId) : null;
  if (req.dealId && !dealRow) {
    // null = нет сделки ИЛИ нет доступа (приватность: не раскрываем, что именно).
    omitted.push({ kind: "deal", id: req.dealId, reason: "permission_or_missing" });
  }
  if (dealRow) {
    deal = {
      id: dealRow.id,
      companyName: dealRow.companyName,
      funnelStage: dealRow.funnelStage,
      status: dealRow.status,
      riskLevel: dealRow.riskLevel,
      painSummary: r(dealRow.painSummary),
      processSummary: r(dealRow.processSummary),
      goalSummary: r(dealRow.goalSummary),
      ownerOfProcess: r(dealRow.ownerOfProcess),
      nextStep: r(dealRow.nextStep),
      dataSecurityNotes: r(dealRow.dataSecurityNotes),
    };
    sourceContext.push({
      source_type: "confirmed_deal_field",
      source_id: dealRow.id,
      source_label: "source_fact",
      summary: r(`Подтверждённые поля сделки «${dealRow.companyName}».`) ?? dealRow.companyName,
      trust_level: "confirmed",
      privacy_class: "client_confidential",
    });
  }

  const dealAccessible = deal != null;

  // ── 2. Proposal — секции из ПОДТВЕРЖДЁННЫХ данных (buildProposalSections: entity-guard внутри). ─
  const proposalSections: ProposalSectionContext[] = [];
  let proposalAccessible = false;
  if (req.proposalId) {
    try {
      const built = buildProposalSections(db, user, req.proposalId, now);
      proposalAccessible = true;
      for (const s of built.sections) {
        proposalSections.push({
          sectionKey: s.sectionKey,
          title: s.title,
          status: s.status,
          sourceLabel: s.sourceLabel,
          summary: r(s.contentMd),
          ...(s.blockedReason ? { blockedReason: s.blockedReason } : {}),
        });
      }
      sourceContext.push({
        source_type: "proposal_section",
        source_id: req.proposalId,
        source_label: "derived_recommendation",
        summary: r(`Секции КП: готовых ${built.sections.filter((s) => s.status === "ready").length}/${built.sections.length}.`) ?? "proposal",
        trust_level: "review_required",
        privacy_class: "client_confidential",
      });
    } catch {
      // EntityAccessError (КП нет / actor не видит сделку) → исключаем, не раскрывая.
      omitted.push({ kind: "proposal", id: req.proposalId, reason: "permission_or_missing" });
    }
  }

  // ── 3. Approvals — АКТИВНЫЕ снимки (approved И не истёк). Scope СТРОГО из доступных сущностей:
  //    сама сделка (deal-field approvals) + доступное КП (proposal approvals). Никаких свободных ID —
  //    approval не вытягивается на сущность, к сделке/КП которой actor не имеет доступа (QA-SEC-008). ─
  const approvalsOut: ApprovalContext[] = [];
  const approvalScope = [
    ...(dealAccessible && req.dealId ? [req.dealId] : []),
    ...(proposalAccessible && req.proposalId ? [req.proposalId] : []),
  ];
  if (approvalScope.length > 0) {
    const rows = db
      .select()
      .from(approvals)
      .where(inArray(approvals.entityId, approvalScope))
      .all();
    for (const a of rows) {
      if (isApprovalActive(a, now)) {
        approvalsOut.push({
          id: a.id,
          entityType: a.entityType,
          entityId: a.entityId,
          approvalType: a.approvalType,
          summary: r(a.approvedValueSnapshot ?? a.proposedValueSummary),
          expiresAt: a.expiresAt,
        });
        sourceContext.push({
          source_type: "approval_snapshot",
          source_id: a.id,
          source_label: "source_fact",
          summary: r(`Активный approval ${a.approvalType}.`) ?? a.approvalType,
          trust_level: "approved",
          privacy_class: "client_confidential",
        });
      } else {
        omitted.push({ kind: "approval", id: a.id, reason: "not_active_approval" });
      }
    }
  }

  // ── 4. Library — пригодны ТОЛЬКО approved-записи (чувствительные заявления, REQ-LIB-004). ──────
  const library: LibraryContext[] = [];
  for (const id of req.libraryEntryIds ?? []) {
    const entry = getLibraryEntry(db, id);
    const approved = isLibraryEntryApproved(db, id);
    if (entry && approved) {
      library.push({
        id: entry.id,
        category: entry.category,
        title: entry.title,
        summary: r(entry.body),
        approved: true,
      });
      sourceContext.push({
        source_type: "approved_library_entry",
        source_id: entry.id,
        source_label: "source_fact",
        summary: r(`${entry.category}: ${entry.title}`) ?? entry.title,
        trust_level: "approved",
        privacy_class: "internal_public",
      });
    } else {
      // несуществующая / не-approved запись → НЕ в контекст (UNAPPROVED_LIBRARY_SOURCE).
      omitted.push({ kind: "library", id, reason: "unapproved_library_source" });
    }
  }

  // ── 5. Source notes — недоверенные evidence-only блоки (§9.1); raw НИКОГДА не включается. ───────
  const untrustedSources: UntrustedSourceContext[] = [];
  if (req.sourceNoteIds?.length) {
    const notes = db
      .select()
      .from(discoveryNotes)
      .where(inArray(discoveryNotes.id, [...new Set(req.sourceNoteIds)]))
      .all();
    const byId = new Map(notes.map((n) => [n.id, n]));
    for (const id of req.sourceNoteIds) {
      const n = byId.get(id);
      // Заметка должна принадлежать ДОСТУПНОЙ сделке (нельзя подтянуть чужую/из недоступной сделки).
      if (!n || !deal || n.dealId !== deal.id) {
        omitted.push({ kind: "source_note", id, reason: "not_in_accessible_deal" });
        continue;
      }
      // Только redacted summary/redactedText — raw off (§18). Инъекции — пред-детект (§9.2).
      const safeText = r(n.summary ?? n.redactedText) ?? "Недоверенная заметка.";
      const injection = scanInjection([n.summary, n.redactedText].filter(Boolean).join("\n"));
      untrustedSources.push({
        sourceId: n.id,
        sourceType: n.noteType === "transcript" ? "transcript" : "discovery_note",
        evidenceOnly: true,
        summary: safeText,
        privacyClass: n.privacyClass,
        injection,
      });
      sourceContext.push({
        source_type: n.noteType === "transcript" ? "transcript" : "discovery_note",
        source_id: n.id,
        source_label: "untrusted_input",
        summary: safeText,
        trust_level: "untrusted",
        privacy_class: isKnownPrivacy(n.privacyClass) ? n.privacyClass : "client_confidential",
      });
    }
  }

  return {
    actorId: user.id,
    actorRole: user.role,
    deal,
    approvals: approvalsOut,
    proposalSections,
    library,
    untrustedSources,
    sourceContext,
    omitted,
  };
}

function isKnownPrivacy(
  v: string,
): v is "internal_public" | "client_confidential" | "sensitive" | "restricted" {
  return ["internal_public", "client_confidential", "sensitive", "restricted"].includes(v);
}
