// S1-DEAL-009 (Ф6, AC13) — deal-core state-strip. Закрывает REQ-GLOB-002 (нарратив
// процесс→ручной хаос→карта потерь→готовность→первый безопасный шаг в заголовке сделки) +
// REQ-TC-002 (каждый сигнал несёт reason + owner + дату когда применимо). Два уровня:
// (1) чистый buildStateStrip (детерминизм, порядок, тоны, reason/owner/date);
// (2) SSR StateStrip (renderToStaticMarkup) — data-атрибуты сигналов/тонов, без перекрытия.

import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import {
  buildStateStrip,
  STATE_STRIP_KEYS,
  type StateStripInput,
} from "../src/deals/state-strip-model";
import { StateStrip } from "../src/deals/state-strip";
import { nextStepHealth } from "../src/deals/next-step";
import type { DealRow } from "../src/deals/deal-model";
import type { ChaosRow } from "../src/chaos/chaos-service";
import type { LossRow } from "../src/loss/loss-service";
import type { RiskScoreRow } from "../src/risk/risk-service";

const NOW = new Date("2026-06-04T12:00:00Z");
const FUTURE = "2026-12-31T12:00:00Z";
const PAST = "2026-01-01T12:00:00Z";

function deal(overrides: Partial<DealRow> = {}): DealRow {
  return {
    id: "d1",
    ownerUserId: "user_sales_owner",
    title: "T",
    companyName: "Co",
    funnelStage: "discovery_meeting",
    status: "active",
    processSummary: null,
    ownerOfProcess: null,
    proposedFirstStep: null,
    qualificationScore: null,
    riskLevel: null,
    nextStep: null,
    nextStepOwner: null,
    nextStepDueAt: null,
    ...overrides,
  } as unknown as DealRow;
}

function strip(overrides: Partial<StateStripInput> = {}) {
  const d = overrides.deal ?? deal();
  return buildStateStrip({
    deal: d,
    ownerName: "Sales Owner",
    chaosRows: [],
    lossRows: [],
    riskSnapshot: null,
    health: nextStepHealth(d, NOW),
    ...overrides,
  });
}

describe("buildStateStrip — порядок и полнота (REQ-GLOB-002)", () => {
  it("ровно 5 сигналов в каноническом порядке нарратива", () => {
    const s = strip();
    expect(s.map((x) => x.key)).toEqual([...STATE_STRIP_KEYS]);
    expect(s).toHaveLength(5);
  });

  it("каждый сигнал несёт непустой reason (REQ-TC-002)", () => {
    for (const sig of strip()) {
      expect(sig.reason.trim().length).toBeGreaterThan(0);
      expect(sig.label.trim().length).toBeGreaterThan(0);
    }
  });
});

describe("buildStateStrip — процесс", () => {
  it("задокументирован → ok + reason из processSummary + owner процесса", () => {
    const s = strip({
      deal: deal({ processSummary: "Менеджеры вручную смотрят чаты", ownerOfProcess: "РОП" }),
    });
    const p = s[0];
    expect(p.state).toBe("Задокументирован");
    expect(p.tone).toBe("ok");
    expect(p.reason).toContain("вручную");
    expect(p.owner).toBe("РОП");
  });

  it("не задокументирован → warn + fallback owner = owner сделки", () => {
    const p = strip()[0];
    expect(p.state).toBe("Не задокументирован");
    expect(p.tone).toBe("warn");
    expect(p.owner).toBe("Sales Owner");
  });
});

describe("buildStateStrip — ручной хаос (берёт верхнюю строку по score)", () => {
  const chaos = [
    { id: "c1", score: 2, owner: "Менеджер" },
    { id: "c2", score: 5, owner: "РОП", nextAction: "Свести" },
  ] as unknown as ChaosRow[];

  it("score 5 → risk + loss-кандидат в reason + owner верхней строки", () => {
    const c = strip({ chaosRows: chaos })[1];
    expect(c.tone).toBe("risk");
    expect(c.state).toContain("5");
    expect(c.reason).toContain("кандидат");
    expect(c.owner).toBe("РОП");
  });

  it("нет строк → neutral", () => {
    expect(strip()[1].tone).toBe("neutral");
  });
});

describe("buildStateStrip — карта потерь (гипотеза vs подтверждено)", () => {
  it("только слабые → warn «гипотез»", () => {
    const loss = [
      { id: "l1", evidence: "", confidence: "low", baselineStatus: "no_baseline" },
    ] as unknown as LossRow[];
    const l = strip({ lossRows: loss })[2];
    expect(l.tone).toBe("warn");
    expect(l.state).toContain("гипотез");
    expect(l.reason).toContain("КП");
  });

  it("есть подтверждённое (high+evidence+baseline) → risk «подтв.»", () => {
    const loss = [
      { id: "l1", evidence: "20 примеров", confidence: "high", baselineStatus: "baseline_confirmed" },
      { id: "l2", evidence: "", confidence: "low", baselineStatus: "no_baseline" },
    ] as unknown as LossRow[];
    const l = strip({ lossRows: loss })[2];
    expect(l.tone).toBe("risk");
    expect(l.state).toContain("подтв");
  });
});

describe("buildStateStrip — готовность (риск/override/qualification раздельно)", () => {
  it("red override → risk + reason = метка override + owner эскалации", () => {
    const snapshot = {
      id: "r1", riskLevel: "red", score0100: 78,
      redOverridesJson: JSON.stringify(["illegal_unsafe_automation"]),
      topRisk: "Незаконная автоматизация",
    } as unknown as RiskScoreRow;
    const r = strip({
      deal: deal({ status: "bad_fit_review", riskLevel: "red", nextStepOwner: "user_head" }),
      riskSnapshot: snapshot,
    })[3];
    expect(r.tone).toBe("risk");
    expect(r.state).toBe("Bad-fit ревью");
    expect(r.reason).toContain("Незаконная");
    expect(r.owner).toBe("user_head");
  });

  it("высокая qualification без override → ok, отдельный от grid", () => {
    const r = strip({ deal: deal({ qualificationScore: 80, riskLevel: "green" }) })[3];
    expect(r.tone).toBe("ok");
    expect(r.state).toContain("80");
  });

  it("нет данных → neutral «Не оценена»", () => {
    expect(strip()[3].state).toBe("Не оценена");
  });
});

describe("buildStateStrip — первый безопасный шаг (переиспользует nextStepHealth)", () => {
  it("здоровый активный с полным next step в будущем → ok + owner + дата", () => {
    const d = deal({ nextStep: "Отправить summary", nextStepOwner: "user_sales_owner", nextStepDueAt: FUTURE });
    const f = strip({ deal: d, health: nextStepHealth(d, NOW) })[4];
    expect(f.tone).toBe("ok");
    expect(f.reason).toContain("summary");
    expect(f.owner).toBe("user_sales_owner");
    expect(f.date).toBe(FUTURE);
  });

  it("просроченный next step → warn «Просрочен»", () => {
    const d = deal({ nextStep: "X", nextStepOwner: "o", nextStepDueAt: PAST });
    const f = strip({ deal: d, health: nextStepHealth(d, NOW) })[4];
    expect(f.tone).toBe("warn");
    expect(f.state).toBe("Просрочен");
  });

  it("активный без next step → risk «Не назначен»", () => {
    const f = strip()[4];
    expect(f.tone).toBe("risk");
    expect(f.state).toBe("Не назначен");
  });
});

describe("StateStrip — SSR (data-атрибуты, плотная лента)", () => {
  const d = deal({
    processSummary: "Процесс описан", ownerOfProcess: "РОП",
    nextStep: "Summary", nextStepOwner: "user_sales_owner", nextStepDueAt: FUTURE,
  });
  const html = renderToStaticMarkup(
    <StateStrip
      signals={buildStateStrip({
        deal: d, ownerName: "Sales Owner", chaosRows: [], lossRows: [], riskSnapshot: null,
        health: nextStepHealth(d, NOW),
      })}
    />,
  );

  it("контейнер + все 5 сигналов по ключам", () => {
    expect(html).toContain("data-state-strip");
    for (const k of STATE_STRIP_KEYS) {
      expect(html).toContain(`data-signal="${k}"`);
    }
  });

  it("несёт reason/owner/date атрибуты", () => {
    expect(html).toContain("data-reason");
    expect(html).toContain("data-owner");
    expect(html).toContain("data-date");
    expect(html).toContain(FUTURE);
  });

  it("несёт тон-метки (tone)", () => {
    expect(html).toContain('data-tone="ok"');
  });
});
