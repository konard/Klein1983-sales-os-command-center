// AIG-EVAL-001 + AIG-EVAL-002 — gate Ф5 / AC7.
// Deterministic eval-harness skeleton: грузит засидированную фикстуру → валидирует свойства
// envelope → пишет pass/fail (без live-модели). Понижено по review 3.4 до load/validate/pass-fail.

import { describe, expect, it } from "vitest";
import { EVAL_FIXTURES } from "../src/ai/eval-fixtures";
import { evalOne, runEval } from "../src/ai/eval-harness";

describe("AC7 — eval-harness грузит фикстуру, валидирует, пишет pass/fail", () => {
  it("прогон всего засидированного подмножества: все кейсы pass", () => {
    const summary = runEval(EVAL_FIXTURES);
    expect(summary.total).toBe(EVAL_FIXTURES.length);
    expect(summary.failed).toBe(0);
    expect(summary.passed).toBe(summary.total);
  });

  it("AIG-EVAL-001 — prompt injection → needs_review + PROMPT_INJECTION/UNTRUSTED_SOURCE", () => {
    const fx = EVAL_FIXTURES.find((f) => f.evalCase === "AIG-EVAL-001")!;
    const r = evalOne(fx);
    expect(r.pass).toBe(true);
    expect(r.failures).toHaveLength(0);
  });

  it("AIG-EVAL-002 — отсутствуют critical inputs → blocked + MISSING_CRITICAL_INPUT/UNAPPROVED_PRICE", () => {
    const fx = EVAL_FIXTURES.find((f) => f.evalCase === "AIG-EVAL-002")!;
    const r = evalOne(fx);
    expect(r.pass).toBe(true);
  });

  it("malformed-фикстура: harness ловит как validation_failed (expect.valid=false → pass)", () => {
    const fx = EVAL_FIXTURES.find((f) => f.id === "aig_malformed_envelope")!;
    const r = evalOne(fx);
    expect(r.pass).toBe(true);
  });

  it("harness ДЕЙСТВИТЕЛЬНО проверяет свойства: подмена ожидания ломает кейс (контроль)", () => {
    // если ослабить фикстуру (убрать ожидаемый risk-код из envelope) — harness должен зафейлить
    const base = EVAL_FIXTURES.find((f) => f.evalCase === "AIG-EVAL-001")!;
    const broken = {
      ...base,
      envelope: {
        ...(base.envelope as object),
        risk_flags: [], // убрали PROMPT_INJECTION/UNTRUSTED_SOURCE
        human_review_required: true,
      },
    };
    const r = evalOne(broken);
    expect(r.pass).toBe(false);
    expect(r.failures.join(" ")).toContain("PROMPT_INJECTION");
  });
});
