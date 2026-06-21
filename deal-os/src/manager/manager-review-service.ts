// S6-MGR-001/002 (Sprint 6 / M7) — недельный обзор «стола менеджера». ЧИТАТЕЛЬ-агрегатор (без новых
// таблиц/записи) поверх готовых доменов: застрявшие сделки, просроченные касания, провалы гейта КП,
// качество передач (Ф1), пробелы готовности/ролевых, согласования. Каждая метрика → действие
// (makeMetric гарантирует, REQ-MGR-002). Доступ: leadership/admin (REQ-MGR-001); иначе permission-limited.
// Копирайт — коучинговый, не надзорный (REQ-MGR-005); проверяется reviewFramingIssues в тестах.

import { and, eq, inArray } from "drizzle-orm";
import type { Db } from "../db/client";
import { coachingTasks, deals, deliveryNotes, followUpDrafts, handoffs, users } from "../db/schema";
import type { CurrentUser } from "../auth/current-user";
import { buildReadinessReport } from "../training/readiness-history";
import { READINESS_GAP_THRESHOLD } from "../today/today-model";
import { listApprovalQueue } from "../approvals/approval-queue";
import {
  makeMetric,
  type ManagerMetric,
  type ManagerReview,
} from "./manager-review-model";

const MANAGER_ROLES = new Set(["head_of_sales", "founder", "admin"]);
const SALES_ROLES = ["sales_manager", "experienced_sales_manager"];
const STUCK_STATUSES = ["stuck", "dormant"];
const OVERDUE_STAGES = ["overdue", "dormant"];

/** Сколько sales-пользователей имеют хотя бы один компонент готовности ниже порога. */
function readinessGapCount(db: Db): number {
  const salesUsers = db
    .select({ id: users.id })
    .from(users)
    .where(inArray(users.role, SALES_ROLES))
    .all();
  let count = 0;
  for (const u of salesUsers) {
    const report = buildReadinessReport(db, u.id);
    const hasGap = report.current.components.some((c) => c.score != null && c.score < READINESS_GAP_THRESHOLD);
    if (hasGap) count += 1;
  }
  return count;
}

/**
 * Собрать недельный обзор менеджера на момент `now`. Только leadership/admin (REQ-MGR-001);
 * иначе accessible:false (виджеты не раскрываются). Метрики — только с действием (REQ-MGR-002).
 */
export function buildManagerReview(
  db: Db,
  user: CurrentUser,
  now: string = new Date().toISOString(),
): ManagerReview {
  if (!MANAGER_ROLES.has(user.role)) {
    return {
      viewer: { name: user.name, role: user.role },
      accessible: false,
      metrics: [],
      totalActions: 0,
      emptyMessage: "Недельный обзор доступен руководителю отдела.",
      generatedAt: now,
    };
  }

  const metrics: ManagerMetric[] = [];

  // 1. Застрявшие сделки.
  const stuckCount = db.select({ id: deals.id }).from(deals).where(inArray(deals.status, STUCK_STATUSES)).all().length;
  if (stuckCount > 0) {
    metrics.push(
      makeMetric({
        key: "stuck_deals",
        label: "Застрявшие сделки",
        count: stuckCount,
        reason: "Сделки без движения — повод вместе разобрать следующий безопасный шаг.",
        action: { label: "Разобрать на ревью сделок", href: "/deals" },
        tone: "warn",
        sourceType: "deal",
      }),
    );
  }

  // 2. Просроченные касания (follow-up cadence): overdue/dormant и ещё не отправлены вручную.
  const overdueNotSent = db
    .select({ status: followUpDrafts.status, stage: followUpDrafts.cadenceStage })
    .from(followUpDrafts)
    .where(inArray(followUpDrafts.cadenceStage, OVERDUE_STAGES))
    .all()
    .filter((r) => r.status !== "sent_manually").length;
  if (overdueNotSent > 0) {
    metrics.push(
      makeMetric({
        key: "overdue_followups",
        label: "Просроченные касания",
        count: overdueNotSent,
        reason: "Письма-напоминания остыли — стоит помочь довести их до отправки.",
        action: { label: "Открыть очередь касаний", href: "/today" },
        tone: "warn",
        sourceType: "follow_up_draft",
      }),
    );
  }

  // 3. Провалы гейта готовности КП.
  const gateFailures = db
    .select({ id: deals.id })
    .from(deals)
    .where(eq(deals.proposalReadinessStatus, "readiness_blocked"))
    .all().length;
  if (gateFailures > 0) {
    metrics.push(
      makeMetric({
        key: "proposal_gate_failures",
        label: "КП не прошли гейт готовности",
        count: gateFailures,
        reason: "Не хватает входов для КП — хорошая тема для совместной доработки.",
        action: { label: "Посмотреть сделки с блокерами", href: "/deals" },
        tone: "warn",
        sourceType: "proposal_readiness",
      }),
    );
  }

  // 4. Качество передач (Ф1): открытые проблемы качества + ready-передачи с неполным баллом.
  const qualityIssues = db
    .select({ id: deliveryNotes.id })
    .from(deliveryNotes)
    .where(and(eq(deliveryNotes.noteType, "quality_issue"), eq(deliveryNotes.status, "open")))
    .all().length;
  const lowCompleteness = db
    .select({ id: handoffs.id, score: handoffs.completenessScore, status: handoffs.status })
    .from(handoffs)
    .all()
    .filter((h) => h.status === "ready" && (h.score ?? 0) < 100).length;
  const handoffQuality = qualityIssues + lowCompleteness;
  if (handoffQuality > 0) {
    metrics.push(
      makeMetric({
        key: "handoff_quality",
        label: "Качество передач в Delivery",
        count: handoffQuality,
        reason: "Delivery отметил, что можно усилить передачу — повод для коуч-задачи.",
        action: { label: "Назначить коуч-задачу", href: "/manager#coaching" },
        tone: "warn",
        sourceType: "handoff_quality",
      }),
    );
  }

  // 5. Пробелы готовности/ролевых.
  const readinessGaps = readinessGapCount(db);
  if (readinessGaps > 0) {
    metrics.push(
      makeMetric({
        key: "readiness_gaps",
        label: "Возможности роста в навыках",
        count: readinessGaps,
        reason: "У части менеджеров есть навыки для прокачки — подберите ролевую или модуль.",
        action: { label: "Назначить тренировку", href: "/training" },
        tone: "info",
        sourceType: "readiness",
      }),
    );
  }

  // 6. Согласования к решению (для этого менеджера).
  const approvalQueue = listApprovalQueue(db, user, now);
  if (approvalQueue.counts.pending > 0) {
    metrics.push(
      makeMetric({
        key: "approvals_pending",
        label: "Согласования ждут решения",
        count: approvalQueue.counts.pending,
        reason: "Запросы на согласование цены/сроков/scope ждут вашего решения.",
        action: { label: "Открыть очередь согласований", href: "/manager/approvals" },
        tone: "warn",
        sourceType: "approval",
      }),
    );
  }

  // 7. Открытые коуч-задачи (для трассировки коуч-петли — не vanity, ведёт к завершению).
  const openCoaching = db.select({ id: coachingTasks.id }).from(coachingTasks).where(eq(coachingTasks.status, "assigned")).all().length;
  if (openCoaching > 0) {
    metrics.push(
      makeMetric({
        key: "open_coaching",
        label: "Коуч-задачи в работе",
        count: openCoaching,
        reason: "Назначенные коуч-задачи ещё не закрыты — проверьте прогресс.",
        action: { label: "Перейти к коуч-задачам", href: "/manager#coaching" },
        tone: "info",
        sourceType: "coaching_task",
      }),
    );
  }

  const totalActions = metrics.reduce((n, m) => n + m.count, 0);
  return {
    viewer: { name: user.name, role: user.role },
    accessible: true,
    metrics,
    totalActions,
    emptyMessage: metrics.length === 0 ? "Сейчас нет действий — всё в порядке." : null,
    generatedAt: now,
  };
}
