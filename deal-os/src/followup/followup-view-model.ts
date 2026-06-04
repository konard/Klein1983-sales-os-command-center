// S3-FU-001/003 (Sprint 3 / Ф1) — чистая сборка вью-модели письма для SSR-презентации.
// Импортирует только модель/cadence (без БД) → безопасно и тестируемо.

import { CADENCE_LABELS, isCadenceStage, type CadenceStage } from "./cadence";
import {
  evaluateCompleteness,
  followUpStateLabel,
  followUpWarnings,
  type FollowUpContent,
  type FollowUpWarning,
} from "./followup-model";

/** Минимальный ряд follow-up (поля, нужные вью) — без зависимости от drizzle-типа. */
export interface FollowUpRowLike {
  id: string;
  cadenceStage: string;
  summary: string | null;
  painsLossesJson: string | null;
  agreedItemsJson: string | null;
  openItemsJson: string | null;
  nextStep: string | null;
  clientAsksJson: string | null;
  ownerName: string | null;
  dueDate: string | null;
  sendTiming: string | null;
  status: string;
  unsafePromiseStatus: string;
  unsafeRiskCodesJson: string | null;
}

export interface FollowUpDraftView {
  id: string;
  cadenceStage: CadenceStage;
  cadenceLabel: string;
  summary: string | null;
  painsLosses: string[];
  nextStep: string | null;
  ownerName: string | null;
  dueDate: string | null;
  sendTiming: string | null;
  status: string;
  unsafePromiseStatus: string;
  riskCodes: string[];
  stateLabel: string;
  complete: boolean;
  missing: string[];
  warnings: FollowUpWarning[];
}

function parseArr(j: string | null): string[] {
  if (!j) return [];
  try {
    const v = JSON.parse(j);
    return Array.isArray(v) ? v.map((x) => String(x)) : [];
  } catch {
    return [];
  }
}

function rowContent(row: FollowUpRowLike): FollowUpContent {
  return {
    summary: row.summary,
    painsLosses: parseArr(row.painsLossesJson),
    agreedItems: parseArr(row.agreedItemsJson),
    openItems: parseArr(row.openItemsJson),
    nextStep: row.nextStep,
    clientAsks: parseArr(row.clientAsksJson),
    ownerName: row.ownerName,
    dueDate: row.dueDate,
    sendTiming: row.sendTiming,
  };
}

export function buildFollowUpView(row: FollowUpRowLike): FollowUpDraftView {
  const content = rowContent(row);
  const completeness = evaluateCompleteness(content);
  const cadenceStage: CadenceStage = isCadenceStage(row.cadenceStage) ? row.cadenceStage : "day_0";
  return {
    id: row.id,
    cadenceStage,
    cadenceLabel: CADENCE_LABELS[cadenceStage],
    summary: row.summary,
    painsLosses: content.painsLosses ?? [],
    nextStep: row.nextStep,
    ownerName: row.ownerName,
    dueDate: row.dueDate,
    sendTiming: row.sendTiming,
    status: row.status,
    unsafePromiseStatus: row.unsafePromiseStatus,
    riskCodes: parseArr(row.unsafeRiskCodesJson),
    stateLabel: followUpStateLabel({
      status: row.status,
      cadenceStage,
      unsafePromiseStatus: row.unsafePromiseStatus,
      complete: completeness.complete,
    }),
    complete: completeness.complete,
    missing: completeness.missing,
    warnings: followUpWarnings(content),
  };
}
