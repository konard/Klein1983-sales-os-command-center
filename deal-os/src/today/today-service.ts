// S4-TC-001/002 (Sprint 4 / M5, AC9–AC13) — ЧИТАТЕЛЬ-агрегатор «Сводки дня». БЕЗ новых таблиц,
// БЕЗ записи: собирает дневную доску поверх уже готовых доменов (Sprint 0–4), переиспользуя
// state-strip-model (первый безопасный шаг), readiness-gate (готовность КП), follow-up cadence
// (этапы ритма), spaced-review (повторения), readiness-history (пробелы) и approval-queue.
//
// Доступ — server-side по ролям (REQ-TC-001): Sales свои сделки; Head/Founder все; Delivery/Content —
// нет доступа к сделкам (виджеты сделок пустые), но своё обучение видят. Гард не обходится в UI:
// видимость сделок идёт через listVisibleDeals (entity-guard), как везде.
//
// Детерминированно по инжектируемому `now` — без фоновых задач (как readiness/approvals D-033).

import type { Db } from "../db/client";
import { users, learningModules } from "../db/schema";
import type { CurrentUser } from "../auth/current-user";
import { hasDealListAccess, listVisibleDeals, loadVisibleDeal } from "../deals/deal-access";
import { stageLabel } from "../deals/deal-model";
import { nextStepHealth, nextStepAlertText } from "../deals/next-step";
import { buildStateStrip, type StateStripSignal } from "../deals/state-strip-model";
import { listChaosRows } from "../chaos/chaos-service";
import { listLossRows } from "../loss/loss-service";
import { latestRiskScore } from "../risk/risk-service";
import { proposalReadinessForDeal } from "../proposal/readiness-gate";
import { listFollowUpDrafts } from "../followup/followup-service";
import { isCadenceStage } from "../followup/cadence";
import { listReviews } from "../training/spaced-review";
import { buildReadinessReport } from "../training/readiness-history";
import { listApprovalQueue } from "../approvals/approval-queue";
import { canDecide } from "../approvals/approval-service";
import {
  buildWidgets,
  groupEmailQueue,
  groupProposalQueue,
  makeCard,
  proposalBucketOf,
  READINESS_GAP_THRESHOLD,
  type EmailQueueEntry,
  type ProposalQueueEntry,
  type TodayBoard,
  type TodayCard,
  type TrainingQueue,
  type TrainingQueueEntry,
} from "./today-model";

function isBlank(v: string | null | undefined): boolean {
  return !v || v.trim().length === 0;
}

const RISK_STATUSES = new Set(["risk_review", "bad_fit_review"]);
const STUCK_STATUSES = new Set(["stuck", "dormant"]);

/** Сделка — риск-алерт: красный статус-ревью ИЛИ красный уровень риска (deal/snapshot). */
function isRiskDeal(status: string, dealRisk: string | null, snapshotRisk: string | null): boolean {
  return RISK_STATUSES.has(status) || dealRisk === "red" || snapshotRisk === "red";
}

function signal(strip: StateStripSignal[], key: string): StateStripSignal | undefined {
  return strip.find((s) => s.key === key);
}

/**
 * Собрать «Сводку дня» для текущего пользователя на момент `now`.
 * Только чтение; каждая карточка несёт reason+action+owner+date (конструктор makeCard это
 * гарантирует — карточка без действия запрещена, exit-gate M5 / QA-TC-002).
 */
export function buildTodayBoard(db: Db, user: CurrentUser, now: string = new Date().toISOString()): TodayBoard {
  const nowDate = new Date(now);
  const nameOf = new Map(db.select({ id: users.id, name: users.name }).from(users).all().map((u) => [u.id, u.name]));
  const moduleTitle = new Map(
    db.select({ id: learningModules.id, title: learningModules.title }).from(learningModules).all().map((m) => [m.id, m.title]),
  );

  /** Отобразить userId/имя ответственного человеко-читаемо (null если пусто). */
  const display = (idOrName: string | null | undefined): string | null => {
    if (isBlank(idOrName)) return null;
    return nameOf.get(idOrName!) ?? idOrName!.trim();
  };

  const hasDealAccess = hasDealListAccess(user);
  const cards: TodayCard[] = [];
  const emailEntries: EmailQueueEntry[] = [];
  const proposalEntries: ProposalQueueEntry[] = [];

  if (hasDealAccess) {
    for (const item of listVisibleDeals(db, user)) {
      const deal = loadVisibleDeal(db, user, item.id);
      if (!deal) continue; // defense-in-depth: видимость уже проверена в listVisibleDeals

      const ownerName = nameOf.get(deal.ownerUserId) ?? deal.ownerUserId;
      const health = nextStepHealth(deal, nowDate);
      const chaosRows = listChaosRows(db, user, deal.id);
      const lossRows = listLossRows(db, user, deal.id);
      const riskSnapshot = latestRiskScore(db, user, deal.id);
      const proposalReadiness = proposalReadinessForDeal(db, user, deal.id, now);

      // ПЕРЕИСПОЛЬЗУЕМ state-strip-model: первый безопасный шаг + готовность (не переписываем).
      const strip = buildStateStrip({
        deal,
        ownerName,
        chaosRows,
        lossRows,
        riskSnapshot,
        health,
        proposalReadiness,
      });
      const firstSafe = signal(strip, "first_safe_step");
      const readiness = signal(strip, "readiness");
      const href = `/deals/${deal.id}`;

      // Действие — самое конкретное безопасное: next step → первый безопасный шаг → proposedFirstStep.
      const action =
        (!isBlank(deal.nextStep) && deal.nextStep!.trim()) ||
        (firstSafe && !isBlank(firstSafe.reason) && firstSafe.reason) ||
        (!isBlank(deal.proposedFirstStep) && deal.proposedFirstStep!.trim()) ||
        "Назначь безопасный следующий шаг: действие, ответственный, дата.";
      const owner = display(deal.nextStepOwner) ?? ownerName;
      const date = deal.nextStepDueAt ?? null;

      // Виджет сделки — ровно один (приоритет: риск > застряла > активна).
      if (isRiskDeal(deal.status, deal.riskLevel, riskSnapshot?.riskLevel ?? null)) {
        cards.push(
          makeCard({
            kind: "risk_alert",
            entityType: "deal",
            entityId: deal.id,
            title: deal.companyName,
            reason: readiness?.reason ?? "Красный риск/ревью — обычный путь оффера заблокирован до эскалации.",
            action,
            owner,
            date,
            tone: "risk",
            href,
          }),
        );
      } else if (STUCK_STATUSES.has(deal.status)) {
        cards.push(
          makeCard({
            kind: "stuck_deal",
            entityType: "deal",
            entityId: deal.id,
            title: deal.companyName,
            reason: readiness?.reason ?? "Сделка застряла — нет движения по следующему шагу.",
            action,
            owner,
            date,
            tone: "warn",
            href,
          }),
        );
      } else if (deal.status === "active") {
        const reason = health.alert
          ? nextStepAlertText(health) ?? "Нужен безопасный следующий шаг."
          : `В работе · ${stageLabel(deal.funnelStage)}. ${readiness?.reason ?? ""}`.trim();
        cards.push(
          makeCard({
            kind: "active_deal",
            entityType: "deal",
            entityId: deal.id,
            title: deal.companyName,
            reason,
            action,
            owner,
            date,
            tone: firstSafe?.tone ?? "ok",
            href,
          }),
        );
      }

      // Письма сделки → очередь писем (REQ-TC-003) + виджет просроченных.
      for (const draft of listFollowUpDrafts(db, user, deal.id)) {
        const stage = isCadenceStage(draft.cadenceStage) ? draft.cadenceStage : "day_0";
        const sentManually = draft.status === "sent_manually";
        emailEntries.push({
          draftId: draft.id,
          dealId: deal.id,
          company: deal.companyName,
          cadenceStage: stage,
          summary: draft.summary,
          owner: display(draft.ownerName ?? draft.ownerUserId) ?? ownerName,
          date: draft.dueDate,
          sentManually,
        });
        if (!sentManually && (stage === "overdue" || stage === "dormant")) {
          cards.push(
            makeCard({
              kind: "overdue_followup",
              entityType: "follow_up_draft",
              entityId: draft.id,
              title: deal.companyName,
              reason: `Письмо «${draft.cadenceStage === "dormant" ? "спящая" : "просрочено"}» не отправлено — клиент остывает.`,
              action: !isBlank(draft.nextStep) ? draft.nextStep!.trim() : "Доработай черновик и отправь письмо вручную.",
              owner: display(draft.ownerName ?? draft.ownerUserId) ?? ownerName,
              date: draft.dueDate,
              tone: stage === "dormant" ? "warn" : "risk",
              href,
            }),
          );
        }
      }

      // Готовность КП → очередь готовности (REQ-TC-004). Только сделки, у которых есть КП.
      if (proposalReadiness) {
        proposalEntries.push({
          dealId: deal.id,
          company: deal.companyName,
          bucket: proposalBucketOf(proposalReadiness.status),
          nextAction: proposalReadiness.nextAction,
          owner: ownerName,
        });
      }
    }
  }

  // Согласования к решению (REQ-TC-001) — только те, что пользователь ВПРАВЕ решать (canDecide).
  // Sales не решает → виджет пуст; Head/Founder/Content Owner/Admin видят свой срез.
  const approvalQueue = listApprovalQueue(db, user, now);
  for (const appr of approvalQueue.pending) {
    if (!canDecide(user.role, appr.approvalType)) continue; // двойная защита (queue уже фильтрует)
    cards.push(
      makeCard({
        kind: "approval_due",
        entityType: "approval",
        entityId: appr.id,
        title: appr.requestReason ?? `Согласование: ${appr.approvalType}`,
        reason: `Запрос на согласование (${appr.category}): ${appr.proposedValueSummary ?? appr.requestReason ?? appr.approvalType}.`,
        action: "Одобри, верни на доработку или запроси изменения.",
        owner: appr.assignedTo,
        date: appr.createdAt,
        tone: "warn",
        href: "/manager/approvals",
      }),
    );
  }

  // Обучение к выполнению (REQ-TC-005): просроченные/сегодняшние повторения + пробелы готовности.
  const reviews = listReviews(db, user.id, now);
  const overdueReviews: TrainingQueueEntry[] = [];
  const dueReviews: TrainingQueueEntry[] = [];
  const readinessGaps: TrainingQueueEntry[] = [];

  const reviewLabel = (sourceId: string | null) =>
    sourceId ? moduleTitle.get(sourceId) ?? sourceId : "Повторение";

  for (const r of reviews.overdue) {
    overdueReviews.push({ id: r.id, type: "review", label: reviewLabel(r.sourceId), state: "overdue", date: r.dueAt });
    cards.push(
      makeCard({
        kind: "training_due",
        entityType: "scheduled_review_item",
        entityId: r.id,
        title: reviewLabel(r.sourceId),
        reason: "Повторение просрочено — навык выветривается без практики.",
        action: "Пройди активную проверку (не чтением) — закрой повторение.",
        owner: display(user.id),
        date: r.dueAt,
        tone: "warn",
        href: "/training",
      }),
    );
  }
  for (const r of reviews.dueToday) {
    dueReviews.push({ id: r.id, type: "review", label: reviewLabel(r.sourceId), state: "due_today", date: r.dueAt });
    cards.push(
      makeCard({
        kind: "training_due",
        entityType: "scheduled_review_item",
        entityId: r.id,
        title: reviewLabel(r.sourceId),
        reason: "Повторение запланировано на сегодня.",
        action: "Пройди активную проверку (не чтением) — закрой повторение.",
        owner: display(user.id),
        date: r.dueAt,
        tone: "ok",
        href: "/training",
      }),
    );
  }

  // Пробелы готовности (REQ-TC-005): компоненты последнего снимка ниже порога.
  const report = buildReadinessReport(db, user.id);
  for (const c of report.current.components) {
    if (c.score != null && c.score < READINESS_GAP_THRESHOLD) {
      readinessGaps.push({ id: `gap_${c.key}`, type: "readiness_gap", label: c.label, state: "gap", date: null });
      cards.push(
        makeCard({
          kind: "training_due",
          entityType: "readiness_component",
          entityId: c.key,
          title: `Пробел готовности: ${c.label}`,
          reason: `Низкий компонент готовности (${c.score}/100) — ниже порога ${READINESS_GAP_THRESHOLD}.`,
          action: `Запланируй тренировку: ${c.hint}`,
          owner: display(user.id),
          date: null,
          tone: "warn",
          href: "/training/readiness",
        }),
      );
    }
  }

  const trainingQueue: TrainingQueue = {
    overdueReviews,
    dueReviews,
    readinessGaps,
    counts: { overdue: overdueReviews.length, due: dueReviews.length, gaps: readinessGaps.length },
  };

  const widgets = buildWidgets(cards);
  return {
    viewer: { name: user.name, role: user.role },
    hasDealAccess,
    widgets,
    emailQueue: groupEmailQueue(emailEntries),
    proposalQueue: groupProposalQueue(proposalEntries),
    trainingQueue,
    totalCards: widgets.reduce((n, w) => n + w.cards.length, 0),
    generatedAt: now,
  };
}
