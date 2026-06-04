// S4-TC-001/002 (Sprint 4 / M5, AC9–AC13) — модель «Сводки дня». ЧИСТАЯ (без React/DB/Date):
// принимает уже посчитанные доменные сигналы (state-strip, readiness-gate, follow-up cadence,
// spaced-review, approval-queue) и собирает дневную доску приоритетов + очереди.
//
// Источники: Functional REQ-TC-001 (виджеты: активные/застрявшие сделки, просроченные письма, риск,
// обучение, согласования, первый безопасный шаг), REQ-TC-002 (КАЖДЫЙ виджет несёт reason + safe
// next action + owner + due date когда применимо — карточка «без действия» ЗАПРЕЩЕНА, exit-gate M5),
// REQ-TC-003 (очередь писем Day0/2-3/7/overdue/dormant), REQ-TC-004 (очередь готовности КП
// ready/blocked/approval_pending), REQ-TC-005 (обучение: due/overdue повторения + пробелы готовности).
// QA Test Plan QA-TC-001..005. БЕЗ REQ-TC-006 (ИИ-подсказка следующего шага = M6, non-goal).

import { CADENCE_LABELS, type CadenceStage } from "../followup/cadence";
import type { SignalTone } from "../deals/state-strip-model";

/** Виджеты дневной доски (REQ-TC-001) — каноничный порядок «по срочности сверху». */
export const TODAY_WIDGET_KINDS = [
  "risk_alert",
  "stuck_deal",
  "overdue_followup",
  "approval_due",
  "training_due",
  "active_deal",
] as const;
export type TodayWidgetKind = (typeof TODAY_WIDGET_KINDS)[number];

export const TODAY_WIDGET_LABELS: Record<TodayWidgetKind, string> = {
  risk_alert: "Риск-алерты",
  stuck_deal: "Застрявшие сделки",
  overdue_followup: "Просроченные письма",
  approval_due: "Согласования к решению",
  training_due: "Обучение к выполнению",
  active_deal: "Активные сделки",
};

/**
 * Карточка дневной доски. КОНТРАКТ exit-gate M5 (REQ-TC-002): `reason` и `action` ОБЯЗАТЕЛЬНЫ и
 * непусты (карточка «без действия» запрещена); `owner`/`date` — когда применимо. Конструируется
 * только через `makeCard` → невозможно выпустить карточку без причины/действия.
 */
export interface TodayCard {
  readonly kind: TodayWidgetKind;
  readonly entityType: string;
  readonly entityId: string;
  /** О чём карточка (компания / модуль / запрос). */
  readonly title: string;
  /** Почему карточка здесь (REQ-TC-002 — reason обязателен, непуст). */
  readonly reason: string;
  /** Безопасное следующее действие (REQ-TC-002 — action обязателен, непуст). */
  readonly action: string;
  /** Ответственный (REQ-TC-002 — owner когда применимо). */
  readonly owner: string | null;
  /** Срок (REQ-TC-002 — due date когда применимо). */
  readonly date: string | null;
  readonly tone: SignalTone;
  /** Куда перейти, чтобы выполнить действие (внутренний маршрут). */
  readonly href: string | null;
}

function isBlank(v: string | null | undefined): boolean {
  return !v || v.trim().length === 0;
}

/** Ошибка нарушения exit-gate: карточка Сводки без причины/действия (REQ-TC-002, QA-TC-002). */
export class NoActionCardError extends Error {
  constructor(
    public readonly kind: string,
    public readonly entityId: string,
    public readonly field: "reason" | "action",
  ) {
    super(`no_action_card_forbidden: ${kind}:${entityId} missing ${field}`);
    this.name = "NoActionCardError";
  }
}

export interface MakeCardInput {
  kind: TodayWidgetKind;
  entityType: string;
  entityId: string;
  title: string;
  reason: string;
  action: string;
  owner?: string | null;
  date?: string | null;
  tone?: SignalTone;
  href?: string | null;
}

/**
 * Единственный конструктор карточки. Бросает `NoActionCardError`, если reason или action пусты —
 * структурный enforce «карточка без действия запрещена» (non-waivable exit-gate M5, QA-TC-002).
 */
export function makeCard(input: MakeCardInput): TodayCard {
  if (isBlank(input.reason)) throw new NoActionCardError(input.kind, input.entityId, "reason");
  if (isBlank(input.action)) throw new NoActionCardError(input.kind, input.entityId, "action");
  return {
    kind: input.kind,
    entityType: input.entityType,
    entityId: input.entityId,
    title: input.title.trim(),
    reason: input.reason.trim(),
    action: input.action.trim(),
    owner: isBlank(input.owner) ? null : input.owner!.trim(),
    date: isBlank(input.date) ? null : input.date!.trim(),
    tone: input.tone ?? "neutral",
    href: input.href ?? null,
  };
}

/** Защитный фильтр (defense-in-depth): отбрасывает карточку без причины/действия, не бросая. */
export function assertActionable(card: TodayCard): boolean {
  return !isBlank(card.reason) && !isBlank(card.action);
}

// ────────────────────────────────────────────────────────────────────────────
// Очереди (S4-TC-002) — срезы REQ-TC-003/004/005 поверх тех же доменных данных.
// ────────────────────────────────────────────────────────────────────────────

/** Запись очереди писем (REQ-TC-003) — один черновик в этапе ритма. */
export interface EmailQueueEntry {
  draftId: string;
  dealId: string;
  company: string;
  cadenceStage: CadenceStage;
  summary: string | null;
  owner: string | null;
  date: string | null;
  /** Уже помечено «отправлено вручную» (внешней отправки нет — маркер). */
  sentManually: boolean;
}

/** Очередь писем, сгруппированная по этапам ритма (REQ-TC-003). */
export interface EmailQueue {
  groups: { stage: CadenceStage; label: string; entries: EmailQueueEntry[] }[];
  total: number;
}

/** Канонический порядок групп ритма (REQ-FU-004): свежие сверху, спящие снизу. */
const CADENCE_ORDER: CadenceStage[] = ["day_0", "day_2_3", "day_7", "overdue", "dormant"];

/** Сгруппировать черновики писем по этапам ритма; пустые группы не показываем. */
export function groupEmailQueue(entries: EmailQueueEntry[]): EmailQueue {
  const byStage = new Map<CadenceStage, EmailQueueEntry[]>();
  for (const e of entries) {
    const list = byStage.get(e.cadenceStage) ?? [];
    list.push(e);
    byStage.set(e.cadenceStage, list);
  }
  const groups = CADENCE_ORDER.filter((s) => (byStage.get(s)?.length ?? 0) > 0).map((stage) => ({
    stage,
    label: CADENCE_LABELS[stage],
    entries: byStage.get(stage)!,
  }));
  return { groups, total: entries.length };
}

/** Статус готовности КП в очереди (REQ-TC-004) — нормализован к трём корзинам. */
export type ProposalQueueBucket = "ready" | "approval_pending" | "blocked";

export interface ProposalQueueEntry {
  dealId: string;
  company: string;
  bucket: ProposalQueueBucket;
  /** Верхний блокер / следующее действие к КП (из readiness-gate). */
  nextAction: string | null;
  owner: string | null;
}

export interface ProposalQueue {
  ready: ProposalQueueEntry[];
  approvalPending: ProposalQueueEntry[];
  blocked: ProposalQueueEntry[];
  counts: { ready: number; approvalPending: number; blocked: number };
}

/** Свернуть readiness-status в корзину очереди (export_ready → ready). */
export function proposalBucketOf(status: "export_ready" | "approval_pending" | "blocked"): ProposalQueueBucket {
  return status === "export_ready" ? "ready" : status;
}

/** Разнести записи готовности КП по корзинам ready/approval_pending/blocked (REQ-TC-004). */
export function groupProposalQueue(entries: ProposalQueueEntry[]): ProposalQueue {
  const ready = entries.filter((e) => e.bucket === "ready");
  const approvalPending = entries.filter((e) => e.bucket === "approval_pending");
  const blocked = entries.filter((e) => e.bucket === "blocked");
  return {
    ready,
    approvalPending,
    blocked,
    counts: { ready: ready.length, approvalPending: approvalPending.length, blocked: blocked.length },
  };
}

/** Запись очереди обучения (REQ-TC-005) — повторение или пробел готовности. */
export interface TrainingQueueEntry {
  id: string;
  type: "review" | "readiness_gap";
  label: string;
  /** due/overdue для повторения; для пробела — «низкий компонент». */
  state: "overdue" | "due_today" | "gap";
  date: string | null;
}

export interface TrainingQueue {
  /** Просроченные повторения (overdue_review). */
  overdueReviews: TrainingQueueEntry[];
  /** Повторения к выполнению сегодня. */
  dueReviews: TrainingQueueEntry[];
  /** Пробелы готовности (низкие компоненты последнего снимка). */
  readinessGaps: TrainingQueueEntry[];
  counts: { overdue: number; due: number; gaps: number };
}

/** Порог «пробела готовности» по компоненту (шкала 0–100). Ниже — тренировать. */
export const READINESS_GAP_THRESHOLD = 50;

// ────────────────────────────────────────────────────────────────────────────
// Доска целиком.
// ────────────────────────────────────────────────────────────────────────────

export interface TodayBoard {
  /** Имя/роль текущего пользователя — для шапки. */
  viewer: { name: string; role: string };
  /** Видит ли пользователь сделки (Sales own/team; Head/Founder all; Delivery/Content — нет). */
  hasDealAccess: boolean;
  /** Карточки по виджетам (каждая — с reason+action+owner+date). */
  widgets: { kind: TodayWidgetKind; label: string; cards: TodayCard[] }[];
  emailQueue: EmailQueue;
  proposalQueue: ProposalQueue;
  trainingQueue: TrainingQueue;
  /** Итог: всего карточек к действию (для шапки «N приоритетов»). */
  totalCards: number;
  /** Момент сборки (ISO) — детерминированно инжектится. */
  generatedAt: string;
}

/**
 * Собрать виджеты из плоского списка карточек: группировка по kind в каноничном порядке,
 * пустые виджеты опускаются. Каждая карточка проходит `assertActionable` (defense-in-depth —
 * даже если конструктор обойдён, no-action карточка не попадёт на доску, QA-TC-002).
 */
export function buildWidgets(cards: TodayCard[]): TodayBoard["widgets"] {
  const actionable = cards.filter(assertActionable);
  return TODAY_WIDGET_KINDS.map((kind) => ({
    kind,
    label: TODAY_WIDGET_LABELS[kind],
    cards: actionable.filter((c) => c.kind === kind),
  })).filter((w) => w.cards.length > 0);
}
