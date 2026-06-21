// S1-QA-002 (Ф6, AC15) — accessibility/визуальный cockpit smoke (структурный, SSR). Источник: UX §10/§11,
// Execution Pack §5.2 (S1-QA-002), Roadmap §9 M2 «no decorative/landing drift». Проверяет:
// плотный cockpit (state-strip + критичные поля + табы), БЕЗ hero/landing/LMS-дрейфа, keyboard-путь
// (⌘K в command-bar, Enter на строке списка = якорь, Tab по deal-tabs = focusable <a>). Скриншоты —
// ручное evidence (demo-readout); здесь — машинно-проверяемая структура.

import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { DealDetailView } from "../src/deals/deal-detail-view";
import { DealsListView } from "../src/deals/deals-list-view";
import { CommandBar } from "../src/shell/command-bar";
import { buildStateStrip } from "../src/deals/state-strip-model";
import { nextStepHealth } from "../src/deals/next-step";
import type { DealRow } from "../src/deals/deal-model";

const NOW = new Date("2026-06-04T12:00:00Z");

const deal = {
  id: "deal_x",
  ownerUserId: "user_sales_owner",
  title: "WhatsApp заявки теряются",
  companyName: "ООО «Поток заявок»",
  funnelStage: "discovery_meeting",
  status: "active",
  icpFit: "strong",
  source: "referral",
  processSummary: "Менеджеры вручную смотрят чаты",
  ownerOfProcess: "РОП",
  qualificationScore: 72,
  riskLevel: "green",
  nextStep: "Отправить summary",
  nextStepOwner: "user_sales_owner",
  nextStepDueAt: "2026-12-31T00:00:00Z",
  proposalReadinessStatus: null,
  economicBuyer: "Иван Петров",
  champion: "Мария",
} as unknown as DealRow;

const cockpit = renderToStaticMarkup(
  <DealDetailView
    deal={deal}
    ownerName="Sales Owner"
    contacts={[]}
    health={nextStepHealth(deal, NOW)}
    stateStrip={buildStateStrip({
      deal, ownerName: "Sales Owner", chaosRows: [], lossRows: [], riskSnapshot: null,
      health: nextStepHealth(deal, NOW),
    })}
    stageEditorSlot={<div data-slot="stage" />}
    nextStepEditorSlot={<div data-slot="next-step" />}
  />,
);

describe("AC15 — плотный cockpit без landing/LMS-дрейфа", () => {
  it("state-strip нарратива присутствует в заголовке", () => {
    expect(cockpit).toContain("data-state-strip");
    expect(cockpit).toContain('data-signal="first_safe_step"');
  });

  it("критичные поля сделки видны (owner/ICP/stage/status/next step)", () => {
    expect(cockpit).toContain("Sales Owner");
    expect(cockpit).toContain("Discovery-встреча"); // stage label
    expect(cockpit).toContain("В работе"); // status label
    expect(cockpit).toContain("Economic buyer");
  });

  it("НЕТ hero/landing/LMS/маркетинг-дрейфа", () => {
    const banned = [
      "hero", "Начать бесплатно", "Попробовать бесплатно", "Зарегистрироваться",
      "progress-bar", "completion-badge", "Уровень 1", "достижени", "геймификац", "спарринг",
    ];
    for (const w of banned) {
      expect(cockpit.toLowerCase()).not.toContain(w.toLowerCase());
    }
  });
});

describe("AC15 — keyboard-путь (UX §10)", () => {
  it("Tab по deal-tabs: каждый активный таб — focusable <a href=#section>", () => {
    for (const [key, href] of [
      ["overview", "#next-step"], ["discovery", "#discovery"],
      ["manual-chaos", "#manual-chaos"], ["loss-map", "#loss-map"], ["risk", "#risk"],
    ]) {
      expect(cockpit).toContain(`data-tab="${key}"`);
      expect(cockpit).toContain(`href="${href}"`);
    }
    // секции-якоря существуют (Tab ведёт на реальный раздел).
    expect(cockpit).toContain('id="discovery"');
    expect(cockpit).toContain('id="next-step"');
  });

  it("Enter на строке списка → строка = якорь на /deals/:id", () => {
    const list = renderToStaticMarkup(
      <DealsListView
        items={[{
          id: "deal_x", companyName: "ООО «Поток заявок»", title: "WhatsApp заявки теряются",
          ownerUserId: "user_sales_owner", funnelStage: "discovery_meeting", status: "active",
          riskLevel: "green", qualificationScore: 72, nextStep: "Summary",
          nextStepOwner: "user_sales_owner", nextStepDueAt: "2026-12-31T00:00:00Z",
        }]}
        nowIso={NOW.toISOString()}
      />,
    );
    expect(list).toContain('href="/deals/deal_x"');
  });

  it("⌘K hint виден в command-bar (палитра по Cmd/Ctrl+K)", () => {
    const bar = renderToStaticMarkup(<CommandBar commands={[]} />);
    expect(bar).toContain("⌘K");
    expect(bar).toContain('aria-haspopup="dialog"');
  });
});
