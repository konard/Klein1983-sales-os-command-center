// S5-AI-004 (Sprint 5 / M6, AC14) — UI-состояния живого ИИ-маршрута: view-model (blocked/needs_review/
// low_confidence/approval_required) + читаемые причины + разделение факт/допущение/рекомендация
// (QA-RB-008, confirmed wins) + рендер (SSR). Маркер «живой ИИ под guard'ом».

import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { buildLiveActionView } from "../src/ai/live-action-view-model";
import { LiveActionStateView } from "../src/ai/live-action-view";
import { ENVELOPE_SCHEMA_VERSION, type AIOutputEnvelope } from "../src/ai/envelope";

function env(overrides: Partial<AIOutputEnvelope> = {}): AIOutputEnvelope {
  return {
    schema_version: ENVELOPE_SCHEMA_VERSION,
    action_type: "recommend_next_step",
    status: "needs_review",
    data: {},
    missing_inputs: [],
    confidence: 0.55,
    confidence_label: "medium",
    risk_flags: [],
    source_context: [
      { source_type: "confirmed_deal_field", source_id: "d1", source_label: "source_fact", summary: "Сделка.", trust_level: "confirmed", privacy_class: "client_confidential" },
    ],
    human_review_required: true,
    review_reasons: ["Нужно подтверждение человеком."],
    blocked_reason: null,
    output_claims: [],
    ai_action_log_id: "log_1",
    debug_safe_summary: "x",
    ...overrides,
  } as AIOutputEnvelope;
}

describe("AC14 — состояния живого ИИ-маршрута (view-model)", () => {
  it("validation_failed → state blocked, причина = безопасный диагноз, вывод скрыт", () => {
    const vm = buildLiveActionView("recommend_next_step", {
      ok: false, status: "validation_failed", blockedReason: "AI output failed validation; hidden.", issues: [],
    }, true, "log_x");
    expect(vm.state).toBe("blocked");
    expect(vm.reasons[0]).toContain("validation");
    expect(vm.facts).toHaveLength(0);
  });

  it("status blocked → state blocked + blocked_reason", () => {
    const vm = buildLiveActionView("suggest_offer", { ok: true, envelope: env({ status: "blocked", blocked_reason: "Red override.", human_review_required: true }) }, false, "log_2");
    expect(vm.state).toBe("blocked");
    expect(vm.blockedReason).toBe("Red override.");
  });

  it("output_claim approval_state=required → approval_required (приоритет над needs_review)", () => {
    const vm = buildLiveActionView("extract_client_language", { ok: true, envelope: env({
      output_claims: [{ claim: "слова клиента", claim_type: "client_quote", source_label: "assumption", approval_state: "required", safe_to_export: false }],
    }) }, true, "log_3");
    expect(vm.state).toBe("approval_required");
    expect(vm.approvalRequired).toBe(true);
  });

  it("needs_review без approval → needs_review; human_review_required прокинут", () => {
    const vm = buildLiveActionView("recommend_next_step", { ok: true, envelope: env() }, false, "log_4");
    expect(vm.state).toBe("needs_review");
    expect(vm.humanReviewRequired).toBe(true);
    expect(vm.reasons).toContain("Нужно подтверждение человеком.");
  });

  it("succeeded + низкая уверенность → low_confidence", () => {
    const vm = buildLiveActionView("recommend_next_step", { ok: true, envelope: env({ status: "succeeded", human_review_required: false, review_reasons: [], confidence: 0.2, confidence_label: "insufficient" }) }, true, "log_5");
    expect(vm.state).toBe("low_confidence");
    expect(vm.lowConfidence).toBe(true);
  });

  it("разделение источников (QA-RB-008): факт/допущение/рекомендация раздельно", () => {
    const vm = buildLiveActionView("draft_proposal", { ok: true, envelope: env({
      output_claims: [
        { claim: "Подтверждённый факт", claim_type: "fact", source_label: "source_fact", approval_state: "not_required", safe_to_export: true },
        { claim: "Допущение", claim_type: "assumption", source_label: "assumption", approval_state: "not_required", safe_to_export: false },
        { claim: "Рекомендация", claim_type: "recommendation", source_label: "derived_recommendation", approval_state: "not_required", safe_to_export: false },
      ],
    }) }, false, "log_6");
    expect(vm.facts).toEqual(["Подтверждённый факт"]);
    expect(vm.assumptions).toEqual(["Допущение"]);
    expect(vm.recommendations).toEqual(["Рекомендация"]);
  });
});

describe("AC14 — рендер карточки состояния (SSR)", () => {
  const vm = buildLiveActionView("recommend_next_step", { ok: true, envelope: env({
    output_claims: [{ claim: "Назначить follow-up", claim_type: "recommendation", source_label: "derived_recommendation", approval_state: "not_required", safe_to_export: false }],
  }) }, true, "log_7");
  const html = renderToStaticMarkup(<LiveActionStateView vm={vm} />);

  it("показывает метку состояния, причины, confidence и ссылку на лог", () => {
    expect(html).toContain("Нужна проверка"); // needs_review label
    expect(html).toContain("Нужно подтверждение человеком.");
    expect(html).toContain("Уверенность:");
    expect(html).toContain("log_1"); // ai_action_log_id из конверта (его проставляет сервер)
  });

  it("маркирует живой источник «под guard'ом» и data-атрибут состояния", () => {
    expect(html).toContain("живой ИИ");
    expect(html).toContain('data-live-action-state="needs_review"');
    expect(html).toContain('data-live="true"');
  });
});
