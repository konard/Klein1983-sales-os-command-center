// S6-HAND-002/003 (Sprint 6 / M7) — UI: view-model состояний передачи (blocked/ready_to_mark/ready),
// рендер Handoff Builder с читаемыми блокерами, Delivery permission-limited сообщение. SSR (static markup).
// Источник: UX State Matrix §6.2, REQ-HAND-002/003, QA-HAND-002.

import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { evaluateHandoff, type HandoffFields } from "../src/handoff/handoff-model";
import { buildHandoffViewModel } from "../src/handoff/handoff-view-model";
import { HandoffBuilderView } from "../src/handoff/handoff-builder-view";
import { DeliveryHandoffViewComponent } from "../src/handoff/delivery-handoff-view";
import type { HandoffContext, HandoffRow } from "../src/handoff/handoff-service";
import type { DeliveryHandoffView } from "../src/handoff/handoff-access";

const COMPLETE: HandoffFields = {
  businessProblem: "Заявки теряются",
  desiredResult: "Не терять",
  currentProcess: "WhatsApp → Excel",
  whereProcessBreaks: "Ручной перенос",
  usersJson: JSON.stringify(["Менеджеры"]),
  toolsJson: JSON.stringify(["Excel"]),
  integrations: "Нет",
  dataNotes: "Контакты",
  securityLegalNotes: "PII не вовне",
  timeline: "4 недели",
  budgetStatus: "Подтверждён",
  promised: "Сбор заявок",
  mustNotBePromised: "Не автоотправка",
  risksUnknownsJson: JSON.stringify(["Объём"]),
  agreedNextStep: "Kick-off",
  materialsSentJson: JSON.stringify(["КП"]),
};

function ctx(fields: HandoffFields, status: string): HandoffContext {
  return {
    deal: { id: "d1", companyName: "ООО «Тест»", title: "t" },
    contacts: [],
    handoff: { id: "handoff_d1", dealId: "d1", status, completenessScore: 0, ...fields } as unknown as HandoffRow,
    evaluation: evaluateHandoff(fields),
  };
}

describe("S6-HAND-002 — view-model состояний", () => {
  it("есть блокеры → blocked, тон risk", () => {
    const vm = buildHandoffViewModel(evaluateHandoff({}), "draft");
    expect(vm.stateKey).toBe("blocked");
    expect(vm.tone).toBe("risk");
    expect(vm.blockers.length).toBeGreaterThan(0);
  });

  it("блокеров нет, не ready → ready_to_mark (accent)", () => {
    const vm = buildHandoffViewModel(evaluateHandoff(COMPLETE), "draft");
    expect(vm.stateKey).toBe("ready_to_mark");
    expect(vm.canMarkReady).toBe(true);
  });

  it("статус ready → ready (success)", () => {
    const vm = buildHandoffViewModel(evaluateHandoff(COMPLETE), "ready");
    expect(vm.stateKey).toBe("ready");
    expect(vm.tone).toBe("success");
  });
});

describe("S6-HAND-002 — рендер Handoff Builder", () => {
  it("blocked: показывает причины блокировки и путь разблокировки", () => {
    const c = ctx({}, "draft");
    const vm = buildHandoffViewModel(c.evaluation, "draft");
    const html = renderToStaticMarkup(<HandoffBuilderView context={c} vm={vm} />);
    expect(html).toContain("заполните");
    expect(html).toMatch(/обещан/i); // блокер «что обещано»
    expect(html).toMatch(/Полнота:/);
  });

  it("ready: показывает «Готова к передаче»", () => {
    const c = ctx(COMPLETE, "ready");
    const vm = buildHandoffViewModel(c.evaluation, "ready");
    const html = renderToStaticMarkup(<HandoffBuilderView context={c} vm={vm} />);
    expect(html).toContain("Готова к передаче");
  });

  it("подсказка сверки с approval-снимками рендерится", () => {
    const c = ctx(COMPLETE, "ready");
    const vm = buildHandoffViewModel(c.evaluation, "ready");
    const html = renderToStaticMarkup(
      <HandoffBuilderView context={c} vm={vm} promisedApprovalHint="Сверка: 1 одобренное согласование." />,
    );
    expect(html).toContain("Сверка");
  });
});

describe("S6-HAND-003 — Delivery view", () => {
  it("недоступно → дружелюбное permission-limited сообщение (без контента)", () => {
    const view: DeliveryHandoffView = { accessible: false, reason: "Вы видите только одобренную передачу." };
    const html = renderToStaticMarkup(<DeliveryHandoffViewComponent view={view} />);
    expect(html).toContain("только одобренную передачу");
    expect(html).toContain("Передача недоступна");
  });

  it("доступно → показывает курированный контент + заметки", () => {
    const view: DeliveryHandoffView = {
      accessible: true,
      handoff: {
        handoffId: "h1",
        dealId: "d1",
        companyName: "ООО «К запуску»",
        status: "ready",
        completenessScore: 100,
        businessProblem: "Заявки теряются",
        desiredResult: null,
        currentProcess: "WhatsApp → Excel",
        whereProcessBreaks: null,
        usersJson: null,
        toolsJson: null,
        integrations: null,
        dataNotes: null,
        securityLegalNotes: null,
        timeline: null,
        budgetStatus: null,
        promised: "Сбор заявок",
        mustNotBePromised: "Не автоотправка",
        risksUnknownsJson: JSON.stringify(["Объём"]),
        agreedNextStep: null,
        materialsSentJson: null,
      },
      notes: [{ id: "n1", note: "Замечание", noteType: "quality_issue", status: "open", createdAt: "2026-06-05" }],
    };
    const html = renderToStaticMarkup(<DeliveryHandoffViewComponent view={view} />);
    expect(html).toContain("ООО «К запуску»");
    expect(html).toContain("Сбор заявок");
    expect(html).toContain("проблема качества");
  });
});
