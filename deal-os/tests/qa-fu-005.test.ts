// QA-FU-005 (Sprint 3 / Ф1, AC5 — Should) — предупреждения редактора письма (REQ-FU-005):
// дженерик-давление («ну что?»), ложная срочность, чрезмерная длина. Не блокируют — это подсказки.

import { describe, expect, it } from "vitest";
import { followUpWarnings, TOO_LONG_THRESHOLD } from "../src/followup/followup-model";

describe("QA-FU-005 — предупреждения редактора (Should)", () => {
  it("дженерик-давление «ну что?» → generic_pressure", () => {
    const w = followUpWarnings({ summary: "Ну что, есть новости по нашему вопросу?" });
    expect(w.map((x) => x.code)).toContain("generic_pressure");
  });

  it("«просто напоминаю» → generic_pressure", () => {
    const w = followUpWarnings({ summary: "Просто напоминаю о себе." });
    expect(w.map((x) => x.code)).toContain("generic_pressure");
  });

  it("ложная срочность «последний шанс/срочно» → false_urgency", () => {
    const w = followUpWarnings({ summary: "Срочно! Только сегодня последний шанс." });
    expect(w.map((x) => x.code)).toContain("false_urgency");
  });

  it("чрезмерная длина → too_long", () => {
    const long = "a".repeat(TOO_LONG_THRESHOLD + 1);
    const w = followUpWarnings({ summary: long });
    expect(w.map((x) => x.code)).toContain("too_long");
  });

  it("нормальное письмо без давления/срочности/длины → нет предупреждений", () => {
    const w = followUpWarnings({
      summary: "Зафиксировал договорённости и следующий безопасный шаг discovery.",
      painsLosses: ["Заявки теряются"],
      nextStep: "Прислать summary",
    });
    expect(w).toEqual([]);
  });
});
