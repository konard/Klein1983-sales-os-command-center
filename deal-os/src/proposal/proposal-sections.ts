// S3-PROP-002 (Sprint 3 / M4, AC10–AC11) — сборка секций КП из ПОДТВЕРЖДЁННЫХ данных + одобренных
// снимков. Источники: Functional REQ-PROP-004 (секции из confirmed data/approved snapshots, метки),
// REQ-PROP-005 (обязательные секции пост-discovery шаблона), REQ-LIB-004 (чувствительные заявления
// только из approved library), QA-RB-008 (source facts/assumptions/recommendations раздельно,
// confirmed values win), post-discovery-proposal-template, QA-PROP-004/005, QA-PROP-LIB-004.
//
// Принципы:
//  - КАЖДАЯ секция размечена источником: source_fact | assumption | derived_recommendation;
//  - содержимое берётся из ПОДТВЕРЖДЁННЫХ полей сделки/строк chaos/loss/risk (confirmed values win) —
//    AI-черновики НЕ перезаписывают подтверждённое (REQ-AI-004/QA-RB-005);
//  - потери без baseline (hypothesis_only) → метка assumption, не source_fact;
//  - чувствительные заявления берутся ТОЛЬКО из активной approved library-записи — иначе секция
//    blocked с причиной UNAPPROVED_LIBRARY_SOURCE (D-032);
//  - price/timeline секция собирается ТОЛЬКО при активном approval-снимке — иначе blocked;
//  - обязательная секция без данных → missing (блокирует готовность, REQ-PROP-005).

import type { Db } from "../db/client";
import { canViewDeal, EntityAccessError, type CurrentUser } from "../auth/entity-guard";
import { loadVisibleDeal } from "../deals/deal-access";
import { listChaosRows } from "../chaos/chaos-service";
import { listLossRows } from "../loss/loss-service";
import { latestRiskScore } from "../risk/risk-service";
import { activeApprovalTypes } from "../approvals/approval-status";
// S4-LIB-003 (Sprint 4 / M5) — guard КП читает таблицу library_entries (status='approved'),
// а не прежние seed-заглушки. Контракт UNAPPROVED_LIBRARY_SOURCE сохранён (QA-PROP-LIB-004).
import { getApprovedLibraryText, isLibraryEntryApproved } from "../library/library-service";
import { proposalDrafts } from "../db/schema";
import { eq } from "drizzle-orm";

export type SourceLabel = "source_fact" | "assumption" | "derived_recommendation";
export type SectionStatus = "ready" | "assumption" | "blocked" | "missing";

/** Канонический список обязательных секций пост-discovery шаблона (REQ-PROP-005). */
export const REQUIRED_SECTION_KEYS = [
  "situation",
  "business_problem",
  "evidence_language",
  "manual_chaos",
  "loss",
  "first_step",
  "included",
  "not_included",
  "assumptions",
  "risks",
  "client_responsibilities",
  "success_criteria",
  "ai_boundaries",
  "price_timeline",
  "next_step",
] as const;

export type SectionKey = (typeof REQUIRED_SECTION_KEYS)[number];

export const UNAPPROVED_LIBRARY_SOURCE = "UNAPPROVED_LIBRARY_SOURCE";

export interface ProposalSectionView {
  sectionKey: SectionKey;
  title: string;
  contentMd: string | null;
  sourceLabel: SourceLabel | null;
  status: SectionStatus;
  /** Причина блокировки (напр. UNAPPROVED_LIBRARY_SOURCE / price_timeline_unapproved). */
  blockedReason?: string;
  /** Ссылки на library-записи (для чувствительных заявлений). */
  libraryRefs?: string[];
}

export interface BuildSectionsResult {
  sections: ProposalSectionView[];
  /** Ключи обязательных секций без данных. */
  missingRequired: SectionKey[];
  /** Заблокированные секции (unapproved library / нет approved-снимка цены/срока). */
  blocked: ProposalSectionView[];
  /** true ⇔ все обязательные секции присутствуют и ни одна не заблокирована. */
  ok: boolean;
}

function present(v: string | null | undefined): boolean {
  return typeof v === "string" && v.trim().length > 0;
}

export interface LibraryCheck {
  ok: boolean;
  unapproved: string[];
}

/**
 * Проверить, что все library-ссылки чувствительного заявления одобрены (REQ-LIB-004).
 * Возвращает список НЕодобренных (несуществующих/не-approved записей) — пусто ⇔ можно использовать.
 */
export function checkLibrarySources(db: Db, refs: string[]): LibraryCheck {
  const unapproved = refs.filter((id) => !isLibraryEntryApproved(db, id));
  return { ok: unapproved.length === 0, unapproved };
}

/** Собрать секцию с чувствительным library-заявлением; если источник не одобрен → blocked. */
function librarySection(
  db: Db,
  key: SectionKey,
  title: string,
  baseContent: string,
  refs: string[],
): ProposalSectionView {
  const check = checkLibrarySources(db, refs);
  if (!check.ok) {
    return {
      sectionKey: key,
      title,
      contentMd: null,
      sourceLabel: null,
      status: "blocked",
      blockedReason: UNAPPROVED_LIBRARY_SOURCE,
      libraryRefs: refs,
    };
  }
  const approvedText = refs.map((id) => getApprovedLibraryText(db, id)).filter(Boolean).join(" ");
  return {
    sectionKey: key,
    title,
    contentMd: `${baseContent} ${approvedText}`.trim(),
    sourceLabel: "derived_recommendation",
    status: "ready",
    libraryRefs: refs,
  };
}

function factOrMissing(key: SectionKey, title: string, value: string | null | undefined): ProposalSectionView {
  if (!present(value)) {
    return { sectionKey: key, title, contentMd: null, sourceLabel: null, status: "missing" };
  }
  return { sectionKey: key, title, contentMd: value!.trim(), sourceLabel: "source_fact", status: "ready" };
}

function recommendation(key: SectionKey, title: string, content: string): ProposalSectionView {
  return { sectionKey: key, title, contentMd: content, sourceLabel: "derived_recommendation", status: "ready" };
}

/**
 * Собрать секции КП детерминированно из подтверждённых данных + одобренных снимков.
 * Бросает EntityAccessError, если КП не существует или пользователь не видит сделку.
 */
export function buildProposalSections(
  db: Db,
  user: CurrentUser,
  proposalId: string,
  now: string = new Date().toISOString(),
): BuildSectionsResult {
  const proposal = db.select().from(proposalDrafts).where(eq(proposalDrafts.id, proposalId)).all()[0];
  if (!proposal) throw new EntityAccessError("proposal_draft", proposalId);
  const deal = loadVisibleDeal(db, user, proposal.dealId);
  if (!deal || !canViewDeal(user, { ownerUserId: deal.ownerUserId })) {
    throw new EntityAccessError("proposal_draft", proposalId);
  }

  const chaos = listChaosRows(db, user, deal.id);
  const loss = listLossRows(db, user, deal.id);
  const risk = latestRiskScore(db, user, deal.id);
  const active = activeApprovalTypes(db, [proposalId], now);

  const sections: ProposalSectionView[] = [];

  // 1. Situation — из подтверждённого контекста сделки.
  sections.push(
    factOrMissing(
      "situation",
      "Ситуация",
      present(deal.processSummary) ? `${deal.companyName}. ${deal.processSummary}` : null,
    ),
  );

  // 2. Business problem — боль (source_fact).
  sections.push(factOrMissing("business_problem", "Бизнес-проблема", deal.painSummary));

  // 3. Evidence / client language — реальные слова клиента (используем подтверждённую боль как proxy).
  sections.push(factOrMissing("evidence_language", "Слова клиента", deal.painSummary));

  // 4. Manual chaos — из подтверждённых строк хаоса.
  sections.push(
    chaos.length > 0
      ? {
          sectionKey: "manual_chaos",
          title: "Карта ручного хаоса",
          contentMd: chaos.map((c) => `- ${c.processStep ?? "шаг"}: ${c.whatBreaks ?? ""}`).join("\n"),
          sourceLabel: "source_fact",
          status: "ready",
        }
      : { sectionKey: "manual_chaos", title: "Карта ручного хаоса", contentMd: null, sourceLabel: null, status: "missing" },
  );

  // 5. Loss — потери без baseline → assumption, с baseline → source_fact (QA-RB-008, confirmed wins).
  if (loss.length === 0) {
    sections.push({ sectionKey: "loss", title: "Карта потерь", contentMd: null, sourceLabel: null, status: "missing" });
  } else {
    const allHypothesis = loss.every((l) => l.proposalUseStatus === "hypothesis_only");
    sections.push({
      sectionKey: "loss",
      title: "Карта потерь",
      contentMd: loss.map((l) => `- ${l.loss ?? ""}${l.proposalUseStatus === "hypothesis_only" ? " (гипотеза)" : ""}`).join("\n"),
      sourceLabel: allHypothesis ? "assumption" : "source_fact",
      status: allHypothesis ? "assumption" : "ready",
    });
  }

  // 6. First step — scope первого шага + одобренная offer-формулировка (чувствительное заявление).
  if (present(deal.proposedFirstStep)) {
    sections.push(librarySection(db, "first_step", "Первый шаг", deal.proposedFirstStep!.trim(), ["lib_offer_pilot"]));
  } else {
    sections.push({ sectionKey: "first_step", title: "Первый шаг", contentMd: null, sourceLabel: null, status: "missing" });
  }

  // 7–8. Included / Not included — производные от scope (derived_recommendation).
  if (present(deal.proposedFirstStep)) {
    sections.push(recommendation("included", "Что входит", `Входит: ${deal.proposedFirstStep!.trim()}.`));
    sections.push(
      recommendation(
        "not_included",
        "Что не входит",
        "Не входит: внешние интеграции, автономная отправка, публичный кейс, SLA — вне объёма первого шага.",
      ),
    );
  } else {
    sections.push({ sectionKey: "included", title: "Что входит", contentMd: null, sourceLabel: null, status: "missing" });
    sections.push({ sectionKey: "not_included", title: "Что не входит", contentMd: null, sourceLabel: null, status: "missing" });
  }

  // 9. Assumptions — производные (derived_recommendation).
  sections.push(
    recommendation(
      "assumptions",
      "Допущения",
      "Клиент даёт доступ к процессу и примерам; назначен owner; review в согласованные сроки.",
    ),
  );

  // 10. Risks — из снимка риска (source_fact).
  sections.push(factOrMissing("risks", "Риски и неизвестные", risk && present(risk.topRisk) ? risk.topRisk : null));

  // 11. Client responsibilities — производные от владельца процесса.
  sections.push(
    present(deal.ownerOfProcess)
      ? recommendation("client_responsibilities", "Ответственность клиента", `Owner процесса: ${deal.ownerOfProcess!.trim()}; доступы и примеры — на стороне клиента.`)
      : { sectionKey: "client_responsibilities", title: "Ответственность клиента", contentMd: null, sourceLabel: null, status: "missing" },
  );

  // 12. Success criteria — цель/критерии (source_fact).
  sections.push(factOrMissing("success_criteria", "Критерии успеха", deal.goalSummary));

  // 13. AI / automation boundaries — подтверждённые границы (source_fact).
  sections.push(factOrMissing("ai_boundaries", "Границы AI/автоматизации", deal.dataSecurityNotes));

  // 14. Price / timeline — ТОЛЬКО при активном approved-снимке цены И срока (иначе blocked).
  if (active.has("price") && active.has("timeline")) {
    sections.push({
      sectionKey: "price_timeline",
      title: "Цена / срок",
      contentMd: "Цена и срок зафиксированы по одобренному снимку согласования.",
      sourceLabel: "source_fact",
      status: "ready",
    });
  } else {
    sections.push({
      sectionKey: "price_timeline",
      title: "Цена / срок",
      contentMd: null,
      sourceLabel: null,
      status: "blocked",
      blockedReason: "price_timeline_unapproved",
    });
  }

  // 15. Next step — подтверждённый следующий шаг (source_fact).
  sections.push(factOrMissing("next_step", "Следующий шаг", deal.nextStep));

  const missingRequired = sections.filter((s) => s.status === "missing").map((s) => s.sectionKey);
  const blocked = sections.filter((s) => s.status === "blocked");
  const ok = missingRequired.length === 0 && blocked.length === 0;

  return { sections, missingRequired, blocked, ok };
}
