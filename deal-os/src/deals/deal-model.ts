// S1-DEAL-002/003/004 (Ф3) — доменная модель сделки: канонические funnel_stage / status,
// RU-метки, риск/score-помощники. Источник: Architecture Data Spec §9.1 (stage≠status),
// §7.2 (поля deals); UX/IA §5.2 (deal header), §6.2 (state matrix).
//
// ВАЖНО (§9.1): funnel_stage = где сделка в процессе продажи; status = операционное здоровье.
// Это РАЗНЫЕ оси — держим раздельно (одна сделка имеет и стадию, и статус).

import type { deals } from "../db/schema";

export type DealRow = typeof deals.$inferSelect;

/** Канонические стадии воронки (§9.1), в процессном порядке. Терминальные — won/lost/handoff. */
export const FUNNEL_STAGES = [
  "new_lead",
  "first_touch",
  "qualification",
  "discovery_meeting",
  "presale_scoping",
  "proposal",
  "negotiation_legal",
  "won",
  "lost",
  "handoff",
] as const;
export type FunnelStage = (typeof FUNNEL_STAGES)[number];

/** Операционные статусы (§9.1) — здоровье, отдельно от стадии. */
export const DEAL_STATUSES = [
  "active",
  "stuck",
  "risk_review",
  "bad_fit_review",
  "dormant",
  "won",
  "lost",
  "archived",
] as const;
export type DealStatus = (typeof DEAL_STATUSES)[number];

export const FUNNEL_STAGE_LABELS: Record<FunnelStage, string> = {
  new_lead: "Новый лид",
  first_touch: "Первый контакт",
  qualification: "Квалификация",
  discovery_meeting: "Discovery-встреча",
  presale_scoping: "Presale / скоупинг",
  proposal: "Коммерческое предложение",
  negotiation_legal: "Переговоры / юр.",
  won: "Выиграна",
  lost: "Проиграна",
  handoff: "Передача в деливери",
};

export const DEAL_STATUS_LABELS: Record<DealStatus, string> = {
  active: "В работе",
  stuck: "Застряла",
  risk_review: "Ревью риска",
  bad_fit_review: "Ревью bad-fit",
  dormant: "Спящая",
  won: "Выиграна",
  lost: "Проиграна",
  archived: "В архиве",
};

export const RISK_LEVEL_LABELS: Record<string, string> = {
  green: "Зелёный",
  yellow: "Жёлтый",
  red: "Красный",
};

export function isFunnelStage(v: string | null | undefined): v is FunnelStage {
  return !!v && (FUNNEL_STAGES as readonly string[]).includes(v);
}

export function isDealStatus(v: string | null | undefined): v is DealStatus {
  return !!v && (DEAL_STATUSES as readonly string[]).includes(v);
}

export function stageLabel(v: string | null | undefined): string {
  return isFunnelStage(v) ? FUNNEL_STAGE_LABELS[v] : (v ?? "—");
}

export function statusLabel(v: string | null | undefined): string {
  return isDealStatus(v) ? DEAL_STATUS_LABELS[v] : (v ?? "—");
}

/** Порядковый индекс стадии в процессе (для определения «движение вперёд» vs назад). */
export function stageOrder(v: string | null | undefined): number {
  return isFunnelStage(v) ? FUNNEL_STAGES.indexOf(v) : -1;
}

/** «Здоровая активная» сделка — status=active (REQ-DEAL-009: к ней применим обязательный next step). */
export function isHealthyActive(status: string | null | undefined): boolean {
  return status === "active";
}
