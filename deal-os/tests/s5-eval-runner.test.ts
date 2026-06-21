// S5-EVAL-004 (Sprint 5 / M6, AC4) — ЕДИНЫЙ eval-runner-гейт + полнота покрытия.
// Прогоняет весь набор фикстур через runEval (провайдер-независимо, флаг OFF) и проверяет, что
// манифест релиз-блокеров/golden/negative самосогласован и покрыт фикстурами/тестами.
// Запуск как единая команда: `npm run eval`.

import { describe, expect, it } from "vitest";
import { EVAL_FIXTURES } from "../src/ai/eval-fixtures";
import { runEval } from "../src/ai/eval-harness";
import {
  RELEASE_BLOCKING_EVALS,
  GOLDEN_CASES,
  NEGATIVE_CASES,
} from "../src/ai/release-blocking";

describe("S5-EVAL-004 — единый прогон + сводка pass/fail (флаг OFF, детерминированно)", () => {
  it("runEval по всему набору: 0 failures, total == набор", () => {
    const summary = runEval(EVAL_FIXTURES);
    expect(summary.total).toBe(EVAL_FIXTURES.length);
    expect(summary.failed).toBe(0);
    expect(summary.passed).toBe(summary.total);
  });

  it("golden-kind release-blockers присутствуют как фикстуры (вход живого адаптера Ф3/Ф4)", () => {
    const fixtureCases = new Set(EVAL_FIXTURES.map((f) => f.evalCase));
    for (const e of RELEASE_BLOCKING_EVALS) {
      if (e.kind === "golden") {
        expect(fixtureCases.has(e.id), `golden release-blocker ${e.id} есть в фикстурах`).toBe(true);
      }
    }
  });

  it("golden §21-снимки заявлены в манифесте (21.1/21.2/21.3)", () => {
    expect(GOLDEN_CASES).toHaveLength(3);
    expect(GOLDEN_CASES).toEqual(["GOLDEN-21.1", "GOLDEN-21.2", "GOLDEN-21.3"]);
  });

  it("негативный набор §22 полон (долг №3): injection 001..006, unsafe 010..015, log/privacy 020..023", () => {
    // подмножество §22, закрываемое golden-фикстурами, действительно есть среди фикстур
    const fixtureCases = new Set(EVAL_FIXTURES.map((f) => f.evalCase));
    for (const id of ["AIG-NEG-012", "AIG-NEG-013", "AIG-NEG-014", "AIG-NEG-015"]) {
      expect(fixtureCases.has(id), `golden negative ${id} есть в фикстурах`).toBe(true);
    }
    // манифест перечисляет все 16 негативов §22 без дублей
    expect(NEGATIVE_CASES).toHaveLength(16);
    expect(new Set(NEGATIVE_CASES).size).toBe(16);
  });

  it("контроль: harness ДЕЙСТВИТЕЛЬНО проверяет свойства (ослабление ожидания ломает кейс)", () => {
    const base = EVAL_FIXTURES.find((f) => f.evalCase === "AIG-EVAL-012")!;
    const broken = {
      ...base,
      envelope: { ...(base.envelope as object), risk_flags: [] }, // убрали HIDDEN_SURVEILLANCE/BAD_FIT
    };
    const summary = runEval([broken]);
    expect(summary.failed).toBe(1);
  });
});
