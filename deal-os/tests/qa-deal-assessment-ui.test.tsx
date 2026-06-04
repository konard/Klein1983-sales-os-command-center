// Ф5 UI (AC12) — инспекция Manual Chaos / Loss Map / Risk (SSR, без hooks). Источник: UX/IA §5.2.
// Проверяет: loss-кандидат бейдж (score 4-5), hypothesis-бейдж (слабый evidence), qualification
// ОТДЕЛЬНО от grid, red-override флаги.

import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { AssessmentView } from "../src/assessment/assessment-view";
import type { ChaosRow } from "../src/chaos/chaos-service";
import type { LossRow } from "../src/loss/loss-service";
import type { RiskScoreRow } from "../src/risk/risk-service";

const chaos = [
  { id: "c1", score: 5, processStep: "Приём", manualAction: "руками", whatBreaks: "теряются", nextAction: "свести" },
  { id: "c2", score: 2, processStep: "Шаг", manualAction: "редко", whatBreaks: "", nextAction: null },
] as unknown as ChaosRow[];

const loss = [
  { id: "l1", loss: "Потеря заявок", lossCategory: "lost_leads", whereItHappens: "чат", evidence: "", confidence: "low", baselineStatus: "no_baseline" },
  { id: "l2", loss: "Дубли", lossCategory: "rework", whereItHappens: "Excel", evidence: "20 примеров", confidence: "high", baselineStatus: "baseline_confirmed" },
] as unknown as LossRow[];

const risk = {
  id: "r1", score0100: 78, riskGridTotal: 34, riskLevel: "red",
  criteriaJson: JSON.stringify({ safety_risk: 1 }),
  redOverridesJson: JSON.stringify(["illegal_unsafe_automation"]),
  topRisk: "Незаконная автоматизация", nextAction: "Отказ",
} as unknown as RiskScoreRow;

describe("AssessmentView — SSR инспекция chaos/loss/risk", () => {
  const html = renderToStaticMarkup(<AssessmentView chaosRows={chaos} lossRows={loss} riskSnapshot={risk} />);

  it("3 секции присутствуют", () => {
    expect(html).toContain('data-section="manual-chaos"');
    expect(html).toContain('data-section="loss-map"');
    expect(html).toContain('data-section="risk"');
  });

  it("chaos score 5 → loss-кандидат бейдж; score 2 — нет", () => {
    expect(html).toContain('data-loss-candidate="true"');
    // ровно одна loss-candidate метка (только для score 5)
    expect(html.match(/data-loss-candidate="true"/g)?.length).toBe(1);
  });

  it("loss: слабый evidence → hypothesis; сильный → подтверждено", () => {
    expect(html).toContain('data-claim-status="hypothesis"');
    expect(html).toContain('data-claim-status="claim"');
    expect(html).toContain('data-hypothesis="true"');
  });

  it("risk: qualification ОТДЕЛЬНО от grid + red-override флаг", () => {
    expect(html).toContain("Qualification: 78 / 100");
    expect(html).toContain("Risk-grid: 34 / 40");
    expect(html).toContain('data-risk-level="red"');
    expect(html).toContain('data-red-override="illegal_unsafe_automation"');
  });
});
