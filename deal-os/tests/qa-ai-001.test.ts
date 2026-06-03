// QA-AI-001 + QA-AI-002 — gate Ф5 / AC6.
// QA-AI-001: validated AIOutputEnvelope перед UI/финализацией; malformed → validation_failed
//            (модельный вывод не доходит как валидный). + AIActionLog для КАЖДОЙ попытки.
// QA-AI-002: required-поля envelope присутствуют (missing_inputs, confidence, risk_flags,
//            source_context, human_review_required, blocked_reason, ai_action_log_id).
// AC6: AIActionLog пишет redacted source_context/risk/missing/confidence.

import { existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createDb, type Db, type DbConnection } from "../src/db/client";
import { resetDatabase } from "../src/db/reset";
import { aiActionLogs } from "../src/db/schema";
import { validateEnvelope } from "../src/ai/envelope";
import { logAIAction } from "../src/ai/ai-action-log";
import { EVAL_FIXTURES } from "../src/ai/eval-fixtures";

const DB_PATH = join(tmpdir(), `dealos-qa-ai-${process.pid}.db`);
const cleanup = () => {
  for (const s of ["", "-wal", "-shm"]) if (existsSync(DB_PATH + s)) rmSync(DB_PATH + s);
};
let db: Db;
let conn: DbConnection;

const goodEnvelope = EVAL_FIXTURES.find((f) => f.id === "aig_eval_001_prompt_injection")!.envelope;
const malformed = EVAL_FIXTURES.find((f) => f.id === "aig_malformed_envelope")!.envelope;

beforeAll(() => {
  cleanup();
  resetDatabase(DB_PATH);
  const c = createDb(DB_PATH);
  db = c.db;
  conn = c.conn;
});
afterAll(() => {
  conn?.close();
  cleanup();
});

describe("QA-AI-001 — валидатор envelope: валидный проходит, malformed → validation_failed", () => {
  it("валидный envelope проходит схему", () => {
    const res = validateEnvelope(goodEnvelope);
    expect(res.ok).toBe(true);
  });

  it("malformed (confidence>1, source_context пуст, blocked без reason, лишнее поле) → validation_failed", () => {
    const res = validateEnvelope(malformed);
    expect(res.ok).toBe(false);
    if (res.ok) throw new Error("unreachable");
    expect(res.status).toBe("validation_failed");
    expect(res.blockedReason.length).toBeGreaterThan(0);
    expect(res.issues.length).toBeGreaterThan(0);
  });

  it("provisional-схема жёсткая: blocked обязан нести blocked_reason + human_review_required", () => {
    const badBlocked = { ...(goodEnvelope as object), status: "blocked", blocked_reason: null };
    expect(validateEnvelope(badBlocked).ok).toBe(false);
  });
});

describe("QA-AI-002 — required-поля envelope присутствуют", () => {
  it("валидный envelope содержит все обязательные свойства (§7.1)", () => {
    const res = validateEnvelope(goodEnvelope);
    if (!res.ok) throw new Error("expected valid");
    const e = res.envelope;
    for (const key of [
      "missing_inputs",
      "confidence",
      "confidence_label",
      "risk_flags",
      "source_context",
      "human_review_required",
      "review_reasons",
      "blocked_reason",
      "output_claims",
      "ai_action_log_id",
    ] as const) {
      expect(e[key]).toBeDefined();
    }
    expect(e.source_context.length).toBeGreaterThanOrEqual(1);
    expect(e.confidence).toBeGreaterThanOrEqual(0);
    expect(e.confidence).toBeLessThanOrEqual(1);
  });
});

describe("AC6 — AIActionLog пишет redacted source_context/risk/missing/confidence", () => {
  it("успешный envelope с PII в полях → лог без сырого PII, confidence как int 0..100", () => {
    // подсунем PII в source_context/risk, чтобы доказать редакцию ДО лога
    const piiEnv = JSON.parse(JSON.stringify(goodEnvelope));
    piiEnv.source_context[0].summary = "клиент Иван Петров, +7 916 123-45-67, ivan@example.com";
    piiEnv.risk_flags[0].evidence = "ключ sk-live-ABCDEF1234567890QWERTY в заметке";
    const res = validateEnvelope(piiEnv);
    expect(res.ok).toBe(true);

    const logRes = logAIAction(db, {
      result: res,
      actionType: "review_call",
      userId: "user_sales_owner",
      dealId: "deal_injection_note",
      inputRaw: "сырой контекст с почтой ivan@example.com",
    });
    expect(logRes.status).toBe("needs_review");
    expect(logRes.redactionApplied).toBe(true);

    const row = db.select().from(aiActionLogs).where(eq(aiActionLogs.id, logRes.id)).all()[0];
    const blob = JSON.stringify(row);
    expect(blob).not.toContain("+7 916 123-45-67");
    expect(blob).not.toContain("ivan@example.com");
    expect(blob).not.toContain("sk-live-ABCDEF1234567890QWERTY");
    // redacted-маркеры присутствуют в source_context/risk
    expect(row.sourceContextJson).toContain("[phone redacted]");
    expect(row.riskFlagsJson).toContain("[secret redacted]");
    // confidence хранится как int 0..100 (0.55 → 55)
    expect(row.confidence).toBe(55);
    // структурные поля записаны
    expect(row.missingInputsJson).toBeDefined();
    expect(row.humanReviewRequired).toBe(1);
    // input хеширован, не сырьём
    expect(row.inputHash?.startsWith("sha256:")).toBe(true);
    expect(row.inputSummary).not.toContain("ivan@example.com");
  });

  it("REQ-AI-005: validation_failed тоже логируется (без output_json)", () => {
    const res = validateEnvelope(malformed);
    const logRes = logAIAction(db, {
      result: res,
      actionType: "draft_proposal",
      userId: "user_sales_owner",
    });
    expect(logRes.status).toBe("validation_failed");
    const row = db.select().from(aiActionLogs).where(eq(aiActionLogs.id, logRes.id)).all()[0];
    expect(row.status).toBe("validation_failed");
    expect(row.outputJson).toBeNull();
    expect(row.blockedReason).toBeTruthy();
  });
});
