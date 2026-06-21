// S1-DEAL-008 (Ф5, AC12) — qualification 0-100 + risk-grid + red override. Источник: Functional
// REQ-DEAL-006/007, deal-risk-scoring.md. Через central write helper (audit ОБЯЗАТЕЛЕН для red
// override, REQ-DEAL-007). qualification и risk-grid — РАЗДЕЛЬНЫЕ сигналы. Red override форсит
// risk_review/bad_fit_review + требует next action (QA-DEAL-007). Доступ: canEditDeal server-side.

import { desc, eq } from "drizzle-orm";
import type { Db } from "../db/client";
import { deals, riskScores } from "../db/schema";
import { commitWrite } from "../data/write-helper";
import { canEditDeal, canViewDeal, EntityAccessError, type CurrentUser } from "../auth/entity-guard";
import { loadVisibleDeal } from "../deals/deal-access";
import {
  deriveRiskLevel,
  forcedStatusFor,
  gridTotal,
  interpretation,
  isRedOverride,
  isValidCriterionScore,
  isValidQualification,
  type RedOverride,
  type RiskCriterion,
} from "./risk-model";

export type RiskScoreRow = typeof riskScores.$inferSelect;

export interface RiskInput {
  /** qualification 0-100 — ОТДЕЛЬНЫЙ сигнал (REQ-DEAL-006). */
  qualification?: number;
  /** risk-grid: критерий → балл 1/3/5. */
  criteria?: Partial<Record<RiskCriterion, number>>;
  redOverrides?: string[];
  topRisk?: string;
  whatMustBeTrue?: string;
  nextAction?: string;
}

export type RiskWriteResult =
  | {
      ok: true;
      id: string;
      auditId: string;
      riskLevel: "green" | "yellow" | "red";
      gridTotal: number;
      forcedStatus: "bad_fit_review" | "risk_review" | null;
    }
  | { ok: false; reason: "invalid_qualification" | "invalid_criterion" | "next_action_required_for_override" };

function randomSuffix(): string {
  return Math.random().toString(36).slice(2, 8);
}

/**
 * Сохранить снимок квалификации/риска. Red override → форсит статус сделки (risk_review/bad_fit_review)
 * + требует next action (escalation path, REQ-DEAL-007) + ОБЯЗАТЕЛЬНЫЙ AuditLog. qualification и grid —
 * раздельны: оба пишутся в снимок; deal.qualificationScore и deal.riskLevel обновляются из снимка.
 */
export function saveRiskScore(
  db: Db,
  user: CurrentUser,
  dealId: string,
  input: RiskInput,
): RiskWriteResult {
  const deal = loadVisibleDeal(db, user, dealId);
  if (!deal || !canEditDeal(user, { ownerUserId: deal.ownerUserId })) {
    throw new EntityAccessError("deal", dealId);
  }

  if (input.qualification !== undefined && !isValidQualification(input.qualification)) {
    return { ok: false, reason: "invalid_qualification" };
  }
  const criteria = input.criteria ?? {};
  for (const v of Object.values(criteria)) {
    if (v !== undefined && !isValidCriterionScore(v)) return { ok: false, reason: "invalid_criterion" };
  }

  const redOverrides = (input.redOverrides ?? []).filter(isRedOverride) as RedOverride[];
  // Red override → обязателен next action (escalation path).
  if (redOverrides.length > 0 && (!input.nextAction || input.nextAction.trim().length === 0)) {
    return { ok: false, reason: "next_action_required_for_override" };
  }

  const total = gridTotal(criteria);
  const riskLevel = deriveRiskLevel(total, redOverrides);
  const forcedStatus = forcedStatusFor(redOverrides);
  const id = `risk_${dealId}_${randomSuffix()}`;

  const res = commitWrite(db, {
    validate: () => ({ id }),
    mutate: (tx) => {
      tx.insert(riskScores)
        .values({
          id,
          dealId,
          scoredByUserId: user.id,
          score0100: input.qualification ?? null,
          riskGridTotal: total,
          riskLevel,
          criteriaJson: JSON.stringify(criteria),
          redOverridesJson: JSON.stringify(redOverrides),
          topRisk: input.topRisk ?? null,
          whatMustBeTrue: input.whatMustBeTrue ?? null,
          nextAction: input.nextAction ?? null,
          status: "active",
        })
        .run();

      // Обновляем сводные поля сделки (раздельно: qualification и risk). Red override форсит статус.
      const dealPatch: Record<string, unknown> = {
        riskLevel,
        riskReasonsJson: JSON.stringify({ interpretation: interpretation(total), redOverrides }),
        updatedAt: new Date().toISOString(),
      };
      if (input.qualification !== undefined) dealPatch.qualificationScore = input.qualification;
      if (forcedStatus) dealPatch.status = forcedStatus; // REQ-DEAL-007: даже при высоком score
      tx.update(deals).set(dealPatch).where(eq(deals.id, dealId)).run();
    },
    audit: {
      actorUserId: user.id,
      action: redOverrides.length > 0 ? "deal.red_override" : "risk_score.save",
      entityType: "deal",
      entityId: dealId,
      oldValueSummary: `status=${deal.status}, risk=${deal.riskLevel ?? "—"}`,
      newValueSummary: `risk=${riskLevel}, grid=${total}, qual=${input.qualification ?? deal.qualificationScore ?? "—"}${forcedStatus ? `, status→${forcedStatus}` : ""}${redOverrides.length ? `, overrides=${redOverrides.join(",")}` : ""}`,
      reason:
        redOverrides.length > 0
          ? `Red override (${redOverrides.join(", ")}) — форс ${forcedStatus}, escalation`
          : "Сохранён снимок квалификации/риска",
      privacyClass: "client_confidential",
    },
    analytics: {
      eventName: "risk_score_updated",
      userId: user.id,
      dealId,
      entityType: "deal",
      entityId: dealId,
      payload: {
        qualification: String(input.qualification ?? ""),
        gridTotal: String(total),
        riskLevel,
        redOverrides: redOverrides.join(","),
        forcedStatus: forcedStatus ?? "",
      },
    },
  });

  // Отдельное событие для red override (REQ-DEAL-007 hook bad_fit_override_logged).
  if (redOverrides.length > 0) {
    commitWrite(db, {
      validate: () => ({ id }),
      mutate: () => {
        // мутаций нет — только лог события (idempotent относительно снимка выше).
      },
      audit: {
        actorUserId: user.id,
        actorType: "system",
        action: "deal.bad_fit_override_logged",
        entityType: "deal",
        entityId: dealId,
        newValueSummary: `overrides=${redOverrides.join(",")} → ${forcedStatus}`,
        reason: "Зафиксирован red-override (REQ-DEAL-007)",
      },
      analytics: {
        eventName: "bad_fit_override_logged",
        userId: user.id,
        dealId,
        entityType: "deal",
        entityId: dealId,
        payload: { redOverrides: redOverrides.join(","), forcedStatus: forcedStatus ?? "" },
      },
    });
  }

  return { ok: true, id, auditId: res.auditId, riskLevel, gridTotal: total, forcedStatus };
}

export function listRiskScores(db: Db, user: CurrentUser, dealId: string): RiskScoreRow[] {
  const deal = loadVisibleDeal(db, user, dealId);
  if (!deal || !canViewDeal(user, { ownerUserId: deal.ownerUserId })) {
    throw new EntityAccessError("deal", dealId);
  }
  return db.select().from(riskScores).where(eq(riskScores.dealId, dealId)).orderBy(desc(riskScores.createdAt)).all();
}

/** Последний снимок риска сделки (для шапки/инспекции). */
export function latestRiskScore(db: Db, user: CurrentUser, dealId: string): RiskScoreRow | null {
  const rows = listRiskScores(db, user, dealId);
  return rows[0] ?? null;
}
