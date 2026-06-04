import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { AiCoachContent, AiCoachCollapsed } from "../src/shell/ai-coach-content";
import {
  ADVISOR_STATES,
  SAMPLE_ADVISOR,
  CRITICAL_FIELDS,
  unresolvedCount,
  type AdvisorStatus,
} from "../src/shell/advisor-model";

// QA-AI-UI-001 (Sprint 1, AC1 / REQ-SHELL-004) — состояния панели «Советник»: 7 статусов,
// каждый с reason + action; свёрнутый вид — badge с числом нерешённых; панель НИКОГДА не
// прячет критичные поля сделки.
describe("QA-AI-UI-001 — состояния панели «Советник»", () => {
  it("модель покрывает ровно 7 статусов из AC1", () => {
    const statuses = ADVISOR_STATES.map((s) => s.status).sort();
    const expected: AdvisorStatus[] = [
      "approval_required",
      "blocked",
      "draft",
      "low_confidence",
      "needs_review",
      "rejected",
      "suggested",
    ];
    expect(statuses).toEqual(expected);
  });

  const html = renderToStaticMarkup(<AiCoachContent items={SAMPLE_ADVISOR} />);

  it("рендерит метку каждого из 7 состояний", () => {
    for (const label of [
      "Заблокировано",
      "Нужно согласование",
      "Нужна проверка",
      "Низкая уверенность",
      "Предложено",
      "Черновик",
      "Отклонено",
    ]) {
      expect(html).toContain(label);
    }
  });

  it("каждое состояние несёт reason и action (не только статус)", () => {
    for (const item of SAMPLE_ADVISOR) {
      expect(html).toContain(item.reason);
      expect(html).toContain(item.action);
    }
  });

  it("панель НИКОГДА не прячет критичные поля — явный страж + перечень полей в рабочей области", () => {
    expect(html).toContain("Критичные поля сделки");
    expect(html).toContain("всегда в рабочей области, не в этой панели");
    for (const f of CRITICAL_FIELDS) {
      expect(html).toContain(f);
    }
  });

  it("свёрнутый вид показывает badge с числом нерешённых", () => {
    const count = unresolvedCount(SAMPLE_ADVISOR);
    expect(count).toBe(5); // blocked, approval_required, needs_review, low_confidence, suggested
    const collapsed = renderToStaticMarkup(<AiCoachCollapsed count={count} />);
    expect(collapsed).toContain(String(count));
    expect(collapsed).toContain("нерешённых");
  });

  it("свёрнутый вид без нерешённых не показывает badge-число", () => {
    const collapsed = renderToStaticMarkup(<AiCoachCollapsed count={0} />);
    // нет числа 0 как badge и aria без «нерешённых»
    expect(collapsed).not.toContain("нерешённых");
  });

  it("draft и rejected не считаются нерешёнными", () => {
    expect(unresolvedCount([{ status: "draft", title: "t", reason: "r", action: "a" }])).toBe(0);
    expect(unresolvedCount([{ status: "rejected", title: "t", reason: "r", action: "a" }])).toBe(0);
  });
});
