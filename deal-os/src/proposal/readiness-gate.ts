// S3-PROP-001 (Sprint 3 / M4, AC8–AC9) — Proposal Readiness Gate. ДЕТЕРМИНИРОВАННЫЙ сервис БЕЗ модели.
// Источники: Functional REQ-PROP-001 (gate до create/export → blockers/warnings/approval-needs),
// REQ-PROP-002 (жёсткий блок экспорта без критичных входов), post-discovery-proposal-template (секции),
// AI Guardrails Golden 21.3 / AIG-EVAL-005/006, QA Test Plan QA-PROP-001, QA-RB-003, S3-DEC-001 / D-033.
//
// Контракт:
//  - читает ПОДТВЕРЖДЁННЫЕ данные сделки (deal/discovery-производные chaos/loss/risk) + approvals;
//  - критичные входы (REQ-PROP-002): pain, owner, process, manual chaos, loss, scope, boundaries,
//    risks, success criteria, price/timeline approval. Отсутствие любого → blocker;
//  - «активный approval» = ЕДИНЫЙ предикат Ф2 (approval-status.ts): approved И не истёк И не revoked (D-033);
//  - решение детерминированное по переданному `now`, без фоновых задач/модели;
//  - НИЧЕГО не пишет в БД (чистое чтение) — enforce экспорта делает route Ф4 поверх этого результата.

import type { Db } from "../db/client";
import { canViewDeal, EntityAccessError, type CurrentUser } from "../auth/entity-guard";
import { loadVisibleDeal } from "../deals/deal-access";
import { listChaosRows } from "../chaos/chaos-service";
import { listLossRows } from "../loss/loss-service";
import { latestRiskScore } from "../risk/risk-service";
import { activeApprovalTypes } from "../approvals/approval-status";
import type { ProposalReadinessSummary } from "../deals/state-strip-model";
import { proposalDrafts } from "../db/schema";
import { desc, eq } from "drizzle-orm";

export type ReadinessStatus = "export_ready" | "approval_pending" | "blocked";

export interface ReadinessBlocker {
  code: string;
  label: string;
  /** Что сделать, чтобы снять блокер (для unblock-чеклиста UI). */
  unblock: string;
}

export interface ReadinessWarning {
  code: string;
  label: string;
}

export type ApprovalNeedStatus = "active" | "pending_or_missing";

export interface ApprovalNeed {
  approvalType: "price" | "timeline";
  status: ApprovalNeedStatus;
  label: string;
}

export interface ReadinessResult {
  status: ReadinessStatus;
  /** Все невыполненные критичные входы (включая неактивный price/timeline approval). */
  blockers: ReadinessBlocker[];
  warnings: ReadinessWarning[];
  approvalNeeds: ApprovalNeed[];
  /** true ⇔ status === "export_ready" (route Ф4 пускает экспорт только тогда). */
  exportReady: boolean;
}

/** Нормализованные входы gate (что именно собрано из сделки) — для чистой детерминированной оценки. */
export interface ReadinessInputs {
  pain?: string | null;
  process?: string | null;
  ownerOfProcess?: string | null;
  scope?: string | null;
  boundaries?: string | null;
  successCriteria?: string | null;
  chaosCount: number;
  lossCount: number;
  risksPresent: boolean;
  priceApprovalActive: boolean;
  timelineApprovalActive: boolean;
  /** Все строки потерь — гипотезы (нет baseline) → предупреждение «нести как гипотезу». */
  lossAllHypothesis: boolean;
}

function present(v: string | null | undefined): boolean {
  return typeof v === "string" && v.trim().length > 0;
}

// Критичные входы REQ-PROP-002 (без approvals — те считаются отдельно).
interface CriticalSpec {
  code: string;
  label: string;
  unblock: string;
  ok: (i: ReadinessInputs) => boolean;
}

const CRITICAL_INPUTS: CriticalSpec[] = [
  { code: "missing_pain", label: "Не зафиксирована боль клиента", unblock: "Заполнить боль в карточке сделки.", ok: (i) => present(i.pain) },
  { code: "missing_process", label: "Не описан текущий процесс", unblock: "Заполнить описание процесса.", ok: (i) => present(i.process) },
  { code: "missing_owner", label: "Нет владельца процесса", unblock: "Указать владельца процесса.", ok: (i) => present(i.ownerOfProcess) },
  { code: "missing_manual_chaos", label: "Нет карты ручного хаоса", unblock: "Добавить хотя бы одну строку ручного хаоса.", ok: (i) => i.chaosCount > 0 },
  { code: "missing_loss", label: "Нет карты потерь", unblock: "Добавить хотя бы одну строку потерь.", ok: (i) => i.lossCount > 0 },
  { code: "missing_scope", label: "Не определён объём первого шага (scope)", unblock: "Описать предлагаемый первый шаг/scope.", ok: (i) => present(i.scope) },
  { code: "missing_boundaries", label: "Не заданы границы AI/автоматизации", unblock: "Описать, что делает система и что подтверждает человек.", ok: (i) => present(i.boundaries) },
  { code: "missing_risks", label: "Нет оценки рисков", unblock: "Сделать снимок риска/квалификации.", ok: (i) => i.risksPresent },
  { code: "missing_success_criteria", label: "Нет критериев успеха", unblock: "Заполнить цель/критерии успеха.", ok: (i) => present(i.successCriteria) },
];

/**
 * Детерминированная оценка готовности (чистая функция). Решение:
 *  - любой невыполненный критичный вход (1–9) → blocked (жёсткий блок экспорта, Golden 21.3);
 *  - иначе неактивный price/timeline approval → approval_pending (AIG-EVAL-005);
 *  - иначе export_ready.
 */
export function evaluateReadiness(i: ReadinessInputs): ReadinessResult {
  const blockers: ReadinessBlocker[] = [];
  for (const c of CRITICAL_INPUTS) {
    if (!c.ok(i)) blockers.push({ code: c.code, label: c.label, unblock: c.unblock });
  }

  const approvalNeeds: ApprovalNeed[] = [
    { approvalType: "price", status: i.priceApprovalActive ? "active" : "pending_or_missing", label: "Согласование цены" },
    { approvalType: "timeline", status: i.timelineApprovalActive ? "active" : "pending_or_missing", label: "Согласование срока" },
  ];
  const approvalInactive = !i.priceApprovalActive || !i.timelineApprovalActive;
  if (approvalInactive) {
    blockers.push({
      code: "price_timeline_approval",
      label: "Цена/срок не имеют активного согласования",
      unblock: "Получить активный approval цены и срока (Head/Founder).",
    });
  }

  const warnings: ReadinessWarning[] = [];
  if (i.lossCount > 0 && i.lossAllHypothesis) {
    warnings.push({ code: "loss_hypothesis_only", label: "Потери пока без baseline — нести как гипотезу, не как гарантию." });
  }

  // Критичные НЕ-approval блокеры (1–9): если есть хоть один → жёсткий блок.
  const hardBlocked = blockers.some((b) => b.code !== "price_timeline_approval");
  const status: ReadinessStatus = hardBlocked ? "blocked" : approvalInactive ? "approval_pending" : "export_ready";

  return { status, blockers, warnings, approvalNeeds, exportReady: status === "export_ready" };
}

/** Загруженная заглушка КП (минимум для gate). */
function loadProposal(db: Db, proposalId: string) {
  return db.select().from(proposalDrafts).where(eq(proposalDrafts.id, proposalId)).all()[0];
}

/**
 * Собрать входы gate из подтверждённых данных сделки + активных approvals КП и оценить готовность.
 * Бросает EntityAccessError, если КП не существует или пользователь не видит сделку (приватность).
 */
export function checkProposalReadiness(
  db: Db,
  user: CurrentUser,
  proposalId: string,
  now: string = new Date().toISOString(),
): ReadinessResult {
  const proposal = loadProposal(db, proposalId);
  if (!proposal) throw new EntityAccessError("proposal_draft", proposalId);

  const deal = loadVisibleDeal(db, user, proposal.dealId);
  if (!deal || !canViewDeal(user, { ownerUserId: deal.ownerUserId })) {
    throw new EntityAccessError("proposal_draft", proposalId);
  }

  const chaos = listChaosRows(db, user, deal.id);
  const loss = listLossRows(db, user, deal.id);
  const risk = latestRiskScore(db, user, deal.id);
  // «Активный approval» цены/срока ищем на сущности самого КП (entityId = proposalId, Ф2-предикат).
  const active = activeApprovalTypes(db, [proposalId], now);

  const inputs: ReadinessInputs = {
    pain: deal.painSummary,
    process: deal.processSummary,
    ownerOfProcess: deal.ownerOfProcess,
    scope: deal.proposedFirstStep,
    boundaries: deal.dataSecurityNotes,
    successCriteria: deal.goalSummary,
    chaosCount: chaos.length,
    lossCount: loss.length,
    risksPresent: !!risk && present(risk.topRisk),
    priceApprovalActive: active.has("price"),
    timelineApprovalActive: active.has("timeline"),
    lossAllHypothesis: loss.length > 0 && loss.every((l) => l.proposalUseStatus === "hypothesis_only"),
  };

  return evaluateReadiness(inputs);
}

/** Свернуть результат gate в сводку для state-strip (Ф5): верхний блокер + next safe step к КП. */
export function summarizeReadiness(result: ReadinessResult): ProposalReadinessSummary {
  const top = result.blockers[0] ?? null;
  return {
    status: result.status,
    blockerCount: result.blockers.length,
    topBlocker: top?.label ?? null,
    nextAction: top?.unblock ?? null,
  };
}

/**
 * Сводка готовности КП для сделки (Ф5, REQ-GLOB-002) — для state-strip. Берёт ПОСЛЕДНИЙ КП сделки и
 * прогоняет readiness-gate. null — если у сделки нет КП. Read-only; бросает EntityAccessError, если
 * нет доступа к сделке (через checkProposalReadiness).
 */
export function proposalReadinessForDeal(
  db: Db,
  user: CurrentUser,
  dealId: string,
  now: string = new Date().toISOString(),
): ProposalReadinessSummary | null {
  const latest = db
    .select({ id: proposalDrafts.id })
    .from(proposalDrafts)
    .where(eq(proposalDrafts.dealId, dealId))
    .orderBy(desc(proposalDrafts.updatedAt), desc(proposalDrafts.id))
    .all()[0];
  if (!latest) return null;
  return summarizeReadiness(checkProposalReadiness(db, user, latest.id, now));
}
