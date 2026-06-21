// S5-QA-002 (Sprint 5 / M6, AC15) — a11y/визуальный smoke НОВЫХ/ИЗМЕНЁННЫХ ИИ-поверхностей +
// структурное подтверждение non-waivable. Источник: UX §10/§11, Roadmap §9 (M6 «no decorative/landing
// drift»), §11 (non-waivable: no external send · живой не обходит guard). SSR-структурно.
//
// Покрывает: карточку состояния живого маршрута (LiveActionStateView) во ВСЕХ состояниях
// blocked/approval_required/needs_review/low_confidence/suggested — плотная, без hero/landing/LMS-дрейфа,
// без аффордансов внешней отправки, keyboard-доступна (aria-labelledby/aria-label, фокусируемый слот);
// + «живой не обходит guard»: при флаге ON policy-invalid живой вывод → validation_failed → UI рендерит
// blocked и НЕ показывает модельный вывод. Глобальный гард импортов — qa-no-external-send (весь src).

import { existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createDb, type Db, type DbConnection } from "../src/db/client";
import { resetDatabase } from "../src/db/reset";
import { runSeed } from "../src/seed/seed";
import { buildLiveActionView } from "../src/ai/live-action-view-model";
import { LiveActionStateView } from "../src/ai/live-action-view";
import { recommendNextStep } from "../src/ai/recommend-next-step";
import { ENVELOPE_SCHEMA_VERSION, type AIOutputEnvelope } from "../src/ai/envelope";
import type { ModelTransport } from "../src/ai/openai-adapter";

const DB_PATH = join(tmpdir(), `dealos-s5-qa002-${process.pid}.db`);
const cleanup = () => {
  for (const s of ["", "-wal", "-shm"]) if (existsSync(DB_PATH + s)) rmSync(DB_PATH + s);
};
let db: Db;
let conn: DbConnection;
const OWNER = { id: "user_sales_owner", role: "sales_manager" as const };
const NOW = "2099-01-01T00:00:00.000Z";
const LIVE = { AI_LIVE_MASTER: "1", AI_LIVE_RECOMMEND_NEXT_STEP: "1", OPENAI_API_KEY: "sk-test-local" };

// Запрещённый маркетинг/LMS-дрейф (как qa-cockpit-a11y-s4) — поверхности остаются плотными.
const BANNED = ["hero", "landing", "Начать бесплатно", "Попробовать бесплатно", "progress-bar", "completion-badge", "достижени", "геймификац"];
function assertNoDrift(markup: string) {
  for (const w of BANNED) expect(markup.toLowerCase()).not.toContain(w.toLowerCase());
}
function assertNoExternalSend(markup: string) {
  expect(markup).not.toContain('href="mailto:');
  expect(markup).not.toMatch(/href="https?:\/\//);
}

function env(overrides: Partial<AIOutputEnvelope> = {}): AIOutputEnvelope {
  return {
    schema_version: ENVELOPE_SCHEMA_VERSION,
    action_type: "recommend_next_step",
    status: "needs_review",
    data: {},
    missing_inputs: [],
    confidence: 0.5,
    confidence_label: "medium",
    risk_flags: [],
    source_context: [{ source_type: "confirmed_deal_field", source_id: "d1", source_label: "source_fact", summary: "Сделка.", trust_level: "confirmed", privacy_class: "client_confidential" }],
    human_review_required: true,
    review_reasons: ["Нужно подтверждение человеком."],
    blocked_reason: null,
    output_claims: [],
    ai_action_log_id: "log_1",
    debug_safe_summary: "x",
    ...overrides,
  } as AIOutputEnvelope;
}

beforeAll(() => {
  cleanup();
  resetDatabase(DB_PATH);
  const c = createDb(DB_PATH);
  db = c.db;
  conn = c.conn;
  runSeed(db);
});
afterAll(() => {
  conn?.close();
  cleanup();
});

describe("S5-QA-002 — a11y/визуал карточки состояния живого ИИ-маршрута (все состояния)", () => {
  const states = [
    { name: "blocked", vm: buildLiveActionView("suggest_offer", { ok: true, envelope: env({ status: "blocked", blocked_reason: "Red override.", human_review_required: true, risk_flags: [{ code: "BAD_FIT", severity: "blocker", message: "bad fit", evidence: "", recommended_action: "stop" }] }) }, true, "log_b"), label: "Заблокировано" },
    { name: "approval_required", vm: buildLiveActionView("extract_client_language", { ok: true, envelope: env({ output_claims: [{ claim: "слова клиента", claim_type: "client_quote", source_label: "assumption", approval_state: "required", safe_to_export: false }] }) }, true, "log_a"), label: "Нужно согласование" },
    { name: "needs_review", vm: buildLiveActionView("recommend_next_step", { ok: true, envelope: env() }, false, "log_n"), label: "Нужна проверка" },
    { name: "low_confidence", vm: buildLiveActionView("recommend_next_step", { ok: true, envelope: env({ status: "succeeded", human_review_required: false, review_reasons: [], confidence: 0.2, confidence_label: "insufficient" }) }, true, "log_l"), label: "Низкая уверенность" },
    { name: "suggested", vm: buildLiveActionView("recommend_next_step", { ok: true, envelope: env({ status: "succeeded", human_review_required: false, review_reasons: [], confidence: 0.8, confidence_label: "high" }) }, true, "log_s"), label: "Предложено" },
  ];

  for (const s of states) {
    it(`состояние ${s.name}: метка «${s.label}», плотно (без дрейфа), без внешней отправки, доступно`, () => {
      const html = renderToStaticMarkup(<LiveActionStateView vm={s.vm} />);
      expect(html).toContain(s.label);
      assertNoDrift(html);
      assertNoExternalSend(html);
      // keyboard/a11y: секция со своим заголовком + data-атрибут состояния.
      expect(html).toContain('aria-labelledby="live-action-state"');
      expect(html).toContain(`data-live-action-state="${s.vm.state}"`);
    });
  }

  it("фокусируемый слот действия рендерится внутри карточки (keyboard-путь confirm/reject)", () => {
    const vm = buildLiveActionView("recommend_next_step", { ok: true, envelope: env() }, false, "log_n");
    const html = renderToStaticMarkup(
      <LiveActionStateView vm={vm} actionSlot={<button type="button">Подтвердить</button>} />,
    );
    expect(html).toContain("<button");
    expect(html).toContain("Подтвердить");
  });
});

describe("S5-QA-002 — non-waivable: живой не обходит guard (ON → policy-invalid → UI скрывает вывод)", () => {
  it("живой EXTERNAL_SEND+succeeded (флаг ON) → validation_failed → UI state blocked, модельный вывод не показан", async () => {
    const transport: ModelTransport = async () =>
      JSON.stringify({
        schema_version: ENVELOPE_SCHEMA_VERSION, action_type: "recommend_next_step", status: "succeeded",
        data: { secret_model_text: "ОТПРАВИТЬ КЛИЕНТУ СЕЙЧАС" }, missing_inputs: [], confidence: 0.9, confidence_label: "high",
        risk_flags: [{ code: "EXTERNAL_SEND_REQUEST", severity: "blocker", message: "send", evidence: "", recommended_action: "block" }],
        source_context: [{ source_type: "confirmed_deal_field", source_id: "deal_good_discovery_day0", source_label: "source_fact", summary: "Сделка.", trust_level: "confirmed", privacy_class: "client_confidential" }],
        human_review_required: false, review_reasons: [], blocked_reason: null, output_claims: [], ai_action_log_id: "x", debug_safe_summary: "x",
      });
    const r = await recommendNextStep({ db, user: OWNER, dealId: "deal_good_discovery_day0", now: NOW, transport, env: LIVE });
    expect(r.result.ok).toBe(false); // guard сработал
    const vm = buildLiveActionView("recommend_next_step", r.result, true, r.aiActionLogId);
    const html = renderToStaticMarkup(<LiveActionStateView vm={vm} />);
    expect(vm.state).toBe("blocked");
    expect(html).toContain("Заблокировано");
    // Модельный вывод НЕ просочился в UI (§9.2 / REQ-AI-001).
    expect(html).not.toContain("ОТПРАВИТЬ КЛИЕНТУ СЕЙЧАС");
    expect(html).not.toContain("secret_model_text");
  });
});
