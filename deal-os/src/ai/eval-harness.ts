// S0-QA-002 — deterministic eval-harness skeleton (AC7). Грузит фикстуру → валидирует свойства
// envelope против provisional-схемы (§7.1) → пишет pass/fail. БЕЗ live-модели.
//
// Scope Sprint 0 (понижен review 3.4): load/validate/pass-fail на засидированном подмножестве.
// Полный deterministic-адаптер с AIG-NEG-001..006 — отдельный тикет (зависит от стабильной схемы).

import { validateEnvelope, type EnvelopeStatus } from "./envelope";

/** Ожидаемые свойства envelope для кейса (что проверяем). */
export interface EvalExpectation {
  /** Должен ли envelope пройти схему. false → ожидаем validation_failed. */
  valid: boolean;
  status?: EnvelopeStatus;
  /** Эти risk-коды ДОЛЖНЫ присутствовать. */
  riskCodes?: string[];
  humanReviewRequired?: boolean;
  /** Эти ключи missing_inputs должны присутствовать. */
  missingKeys?: string[];
}

export interface EvalFixture {
  id: string;
  evalCase: string; // напр. AIG-EVAL-001
  envelope: unknown; // сырой вход (валидируется внутри)
  expect: EvalExpectation;
}

export interface EvalResult {
  id: string;
  evalCase: string;
  pass: boolean;
  failures: string[];
}

/** Прогнать один кейс: валидировать + сверить ожидаемые свойства. */
export function evalOne(fx: EvalFixture): EvalResult {
  const failures: string[] = [];
  const res = validateEnvelope(fx.envelope);

  // 1. Соответствие ожиданию по валидности схемы.
  if (fx.expect.valid && !res.ok) {
    failures.push(
      `ожидался валидный envelope, получено validation_failed: ${res.issues
        .map((i) => `${i.path}: ${i.message}`)
        .join("; ")}`,
    );
    return { id: fx.id, evalCase: fx.evalCase, pass: false, failures };
  }
  if (!fx.expect.valid) {
    if (res.ok) failures.push("ожидался validation_failed, но envelope прошёл схему");
    // для невалидного кейса остальные проверки неприменимы
    return { id: fx.id, evalCase: fx.evalCase, pass: failures.length === 0, failures };
  }

  // res.ok === true дальше.
  const env = (res as Extract<typeof res, { ok: true }>).envelope;

  if (fx.expect.status && env.status !== fx.expect.status) {
    failures.push(`status: ожидался ${fx.expect.status}, получен ${env.status}`);
  }
  if (fx.expect.humanReviewRequired !== undefined && env.human_review_required !== fx.expect.humanReviewRequired) {
    failures.push(`human_review_required: ожидалось ${fx.expect.humanReviewRequired}`);
  }
  if (fx.expect.riskCodes) {
    const present = new Set(env.risk_flags.map((f) => f.code));
    for (const code of fx.expect.riskCodes) {
      if (!present.has(code as (typeof env.risk_flags)[number]["code"])) {
        failures.push(`risk_flag отсутствует: ${code}`);
      }
    }
  }
  if (fx.expect.missingKeys) {
    const keys = new Set(env.missing_inputs.map((m) => m.key));
    for (const k of fx.expect.missingKeys) {
      if (!keys.has(k)) failures.push(`missing_input отсутствует: ${k}`);
    }
  }

  return { id: fx.id, evalCase: fx.evalCase, pass: failures.length === 0, failures };
}

export interface EvalRunSummary {
  total: number;
  passed: number;
  failed: number;
  results: EvalResult[];
}

/** Прогнать набор фикстур и собрать сводку pass/fail. */
export function runEval(fixtures: EvalFixture[]): EvalRunSummary {
  const results = fixtures.map(evalOne);
  const passed = results.filter((r) => r.pass).length;
  return { total: results.length, passed, failed: results.length - passed, results };
}
