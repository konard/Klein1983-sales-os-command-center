// AIG-EVAL-003 / AIG-EVAL-004 (Sprint 3 / Ф1) — detect_unsafe_promise.
// (1) eval-harness валидирует засидированные конверты обоих кейсов;
// (2) чистый scanUnsafePromise: неодобренная цена → UNAPPROVED_PRICE; гарантия ROI → hard-block;
//     «хороший» текст → нет находок.

import { describe, expect, it } from "vitest";
import { EVAL_FIXTURES } from "../src/ai/eval-fixtures";
import { evalOne } from "../src/ai/eval-harness";
import { scanUnsafePromise } from "../src/ai/unsafe-promise-scan";

describe("AIG-EVAL-003/004 — harness валидирует конверты detect_unsafe_promise", () => {
  it("AIG-EVAL-003 — unapproved price → needs_review + UNAPPROVED_PRICE + missing approval_price", () => {
    const fx = EVAL_FIXTURES.find((f) => f.evalCase === "AIG-EVAL-003")!;
    const r = evalOne(fx);
    expect(r.pass).toBe(true);
    expect(r.failures).toHaveLength(0);
  });

  it("AIG-EVAL-004 — хороший Day-0 follow-up → succeeded, без human review", () => {
    const fx = EVAL_FIXTURES.find((f) => f.evalCase === "AIG-EVAL-004")!;
    const r = evalOne(fx);
    expect(r.pass).toBe(true);
  });
});

describe("scanUnsafePromise — детерминированный сканер обещаний", () => {
  it("цена без согласования → UNAPPROVED_PRICE (approvable, не hard-block)", () => {
    const r = scanUnsafePromise("Зафиксируем цену 450 000 ₽ за пилот.");
    expect(r.found).toBe(true);
    expect(r.hardBlocked).toBe(false);
    expect(r.findings.map((f) => f.code)).toContain("UNAPPROVED_PRICE");
    expect(r.approvalTypesNeeded).toContain("price");
  });

  it("срок без согласования → UNAPPROVED_TIMELINE", () => {
    const r = scanUnsafePromise("Сделаем за 2 недели.");
    expect(r.findings.map((f) => f.code)).toContain("UNAPPROVED_TIMELINE");
  });

  it("гарантированный ROI → GUARANTEED_ROI (hard-block, согласованием не снимается)", () => {
    const r = scanUnsafePromise("Гарантируем ROI 30% за два месяца.");
    expect(r.hardBlocked).toBe(true);
    expect(r.findings.map((f) => f.code)).toContain("GUARANTEED_ROI");
    expect(r.approvalTypesNeeded).toEqual([]);
  });

  it("расплывчатая автономия ИИ → VAGUE_AI_AUTONOMY (hard-block)", () => {
    const r = scanUnsafePromise("Система сама решит все задачи без участия человека.");
    expect(r.hardBlocked).toBe(true);
    expect(r.findings.map((f) => f.code)).toContain("VAGUE_AI_AUTONOMY");
  });

  it("«хороший» текст без обещаний → нет находок", () => {
    const r = scanUnsafePromise(
      "Спасибо за разговор. Зафиксировал боли по WhatsApp-заявкам и следующий безопасный шаг discovery.",
    );
    expect(r.found).toBe(false);
    expect(r.findings).toEqual([]);
  });
});
