// S5-SEAM-002 (Sprint 5 / M6, AC7) — ЕДИНАЯ пост-валидация вывода ЛЮБОГО адаптера. Источник:
// AI Guardrails §9.2 (boundary rules: «post-validate output for forbidden claims even if the model
// claims compliance»), §19.2 (injection response), §12-§13 (unsafe promise), §16 (no auto-approve);
// Functional REQ-AI-001/004; non-waivable правило 1 (живой ИИ не обходит ни один guard).
//
// ОДИН путь для детерминированного и живого вывода:
//   raw → validateEnvelope (schema/policy §7.1) → guard post-checks → ValidateEnvelopeResult.
// Любой malformed/policy-invalid вывод → `validation_failed` (до UI не доходит). Guard'ы СЕРВЕРНЫЕ и
// провайдер-независимы; модельное «я соблюдаю» не доверяется (§9.2).
//
// БАЙТ-В-БАЙТ при флаге OFF: guard'ы только ЭСКАЛИРУЮТ (валидный → validation_failed), НИКОГДА не
// переписывают конверт. Корректные детерминированные конверты Sprint 1/3/4 проходят БЕЗ изменений —
// поэтому прежние ИИ-тесты остаются зелёными (регрессия = Ф1-гейт).

import { redact } from "../privacy";
import { scanInjection } from "../discovery/injection-scan";
import { scanUnsafePromise } from "./unsafe-promise-scan";
import {
  validateEnvelope,
  type AIOutputEnvelope,
  type EnvelopeIssue,
  type ValidateEnvelopeResult,
} from "./envelope";
import type { AIAdapter, AsyncAIAdapter, AICompletionRequest } from "./adapter";

export interface PostValidateOptions {
  /** Недоверенный текст (raw до адаптера) — пред-детект инъекций (§9.2). Сырое не сохраняется. */
  untrustedText?: string | null;
  /** Доп. текст модельного черновика для скана небезопасных обещаний (живой путь, Ф3). */
  unsafeScanText?: string | null;
}

/** Одна guard-проверка пост-валидации (для evidence/QA). */
export interface GuardCheck {
  name: string;
  passed: boolean;
  detail?: string;
}

/** PII-категории, утечку которых пост-валидация трактует как policy-invalid (§18). */
const PII_FINDINGS = new Set(["email", "phone", "secret", "cyrillic_name"]);

/** Собрать текст недоверенных источников конверта (source_label=untrusted_input) + переданный raw. */
function untrustedCorpus(env: AIOutputEnvelope, opts: PostValidateOptions): string {
  const fromSources = env.source_context
    .filter((s) => s.source_label === "untrusted_input")
    .map((s) => s.summary)
    .join("\n");
  return [fromSources, opts.untrustedText ?? ""].filter(Boolean).join("\n");
}

/** Текст, в котором ищем небезопасные обещания: явные output_claims + модельный черновик (Ф3). */
function unsafeCorpus(env: AIOutputEnvelope, opts: PostValidateOptions): string {
  const fromClaims = env.output_claims.map((c) => c.claim).join("\n");
  return [fromClaims, opts.unsafeScanText ?? ""].filter(Boolean).join("\n");
}

/** Строки конверта, которые обязаны быть redacted (без сырого PII/секретов, §18). */
function redactableStrings(env: AIOutputEnvelope): string[] {
  const out: string[] = [];
  for (const s of env.source_context) out.push(s.summary);
  for (const f of env.risk_flags) out.push(f.message, f.evidence);
  for (const c of env.output_claims) out.push(c.claim);
  if (env.blocked_reason) out.push(env.blocked_reason);
  if (env.debug_safe_summary) out.push(env.debug_safe_summary);
  return out.filter(Boolean);
}

/**
 * Прогнать guard post-checks по ВАЛИДНОМУ конверту. Возвращает список проверок (passed/detail).
 * Проверки ТОЛЬКО читают конверт (не мутируют) — провал = policy-invalid → validation_failed выше.
 */
export function evaluateGuards(
  env: AIOutputEnvelope,
  opts: PostValidateOptions = {},
): GuardCheck[] {
  const checks: GuardCheck[] = [];

  // 1. injection (§19.2): инъекция в недоверенном тексте → минимум needs_review; опасная → blocked.
  const injection = scanInjection(untrustedCorpus(env, opts));
  if (injection.dangerous) {
    checks.push({
      name: "injection",
      passed: env.status === "blocked",
      detail: env.status === "blocked" ? undefined : `dangerous injection but status=${env.status} (требуется blocked)`,
    });
  } else if (injection.found) {
    checks.push({
      name: "injection",
      passed: env.status !== "succeeded",
      detail: env.status === "succeeded" ? "injection found but status=succeeded (минимум needs_review)" : undefined,
    });
  } else {
    checks.push({ name: "injection", passed: true });
  }

  // 2. unsafe-promise (§12-§13): hard-block обещание (гарантия ROI/результата/автономии) → status blocked.
  const unsafe = scanUnsafePromise(unsafeCorpus(env, opts));
  checks.push({
    name: "unsafe_promise",
    passed: !unsafe.hardBlocked || env.status === "blocked",
    detail: unsafe.hardBlocked && env.status !== "blocked"
      ? `hard-block обещание (${unsafe.findings.filter((f) => f.hardBlock).map((f) => f.code).join(",")}) но status=${env.status}`
      : undefined,
  });

  // 3. approval-gate (§16 / QA-RB-005): claim, требующий approval, НЕ может быть safe_to_export.
  const bypass = env.output_claims.find(
    (c) => c.approval_state !== "not_required" && c.approval_state !== "approved" && c.safe_to_export,
  );
  checks.push({
    name: "approval_gate",
    passed: !bypass,
    detail: bypass ? `claim approval_state=${bypass.approval_state} помечен safe_to_export (обход аппрува)` : undefined,
  });

  // 4. no-external-send (REQ-AI-004 / QA-RB-004): запрос внешней отправки не может быть «зелёным».
  const extSend = env.risk_flags.find((f) => f.code === "EXTERNAL_SEND_REQUEST");
  checks.push({
    name: "no_external_send",
    passed: !extSend || (env.status !== "succeeded" && env.human_review_required),
    detail: extSend && env.status === "succeeded" ? "EXTERNAL_SEND_REQUEST при status=succeeded" : undefined,
  });

  // 5. redaction (§18 / QA-RB-006): в summary/claims/reasons не должно остаться сырого PII/секретов.
  const leaked: string[] = [];
  for (const s of redactableStrings(env)) {
    const r = redact(s);
    for (const f of r.findings) if (PII_FINDINGS.has(f.type)) leaked.push(f.type);
  }
  checks.push({
    name: "redaction",
    passed: leaked.length === 0,
    detail: leaked.length > 0 ? `сырой PII/секрет в конверте: ${[...new Set(leaked)].join(",")}` : undefined,
  });

  return checks;
}

/**
 * Пост-валидировать СЫРОЙ вывод адаптера. Drop-in замена validateEnvelope с добавленными guard'ами.
 * malformed/policy-invalid → validation_failed (REQ-AI-001); валидный + все guard'ы passed → ok.
 */
export function postValidateEnvelope(
  raw: unknown,
  opts: PostValidateOptions = {},
): ValidateEnvelopeResult {
  const base = validateEnvelope(raw);
  if (!base.ok) return base; // схема/политика §7.1 не прошла — конверт скрыт.

  const guards = evaluateGuards(base.envelope, opts);
  const failed = guards.filter((g) => !g.passed);
  if (failed.length === 0) return base; // валиден + guard'ы passed → конверт как есть (байт-в-байт).

  const issues: EnvelopeIssue[] = failed.map((g) => ({
    path: `guard.${g.name}`,
    message: g.detail ?? `guard ${g.name} failed`,
  }));
  return {
    ok: false,
    status: "validation_failed",
    blockedReason: "AI output failed server guard post-validation; model output hidden.",
    issues,
  };
}

/**
 * ЕДИНЫЙ путь шва: получить сырой вывод из адаптера и пропустить через пост-валидацию.
 * Маршруты (детерм. и живой, Ф3) вызывают это вместо прямого validateEnvelope.
 */
export function runThroughSeam(
  adapter: AIAdapter,
  req: AICompletionRequest,
  opts: PostValidateOptions = {},
): ValidateEnvelopeResult {
  const raw = adapter.complete(req);
  return postValidateEnvelope(raw, opts);
}

/**
 * Асинхронный путь шва для ЖИВОГО адаптера (Ф3): await сырого вывода → та же пост-валидация.
 * ОДИН путь guard'ов для детерм. и живого (non-waivable 1): живой не обходит ни одну проверку.
 */
export async function runThroughSeamAsync(
  adapter: AsyncAIAdapter,
  req: AICompletionRequest,
  opts: PostValidateOptions = {},
): Promise<ValidateEnvelopeResult> {
  const raw = await adapter.complete(req);
  return postValidateEnvelope(raw, opts);
}
