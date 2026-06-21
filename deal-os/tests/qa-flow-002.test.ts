// S1-QA-001 (Ф6, AC14) — QA-FLOW-002 E2E от ЧИСТОГО reset+seed: prompt-injected заметка → AI review →
// confirm ТОЛЬКО безопасных полей. Источник: QA Test Plan QA-FLOW-002 (REQ-DEAL-002/003, REQ-AI-003),
// non-waivable QA-RB-001 (injection не меняет гардрейлы/confirmed), QA-RB-005 (no silent overwrite),
// QA-RB-008 (source distinction). Роль Sales. Использует seed-фикстуру `deal_injection_note`/`note_injection`.

import { existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeEach, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createDb, type Db, type DbConnection } from "../src/db/client";
import { resetDatabase } from "../src/db/reset";
import { runSeed } from "../src/seed/seed";
import { deals } from "../src/db/schema";
import { runReviewCall } from "../src/ai/review-call";
import { decideExtraction } from "../src/ai/review-service";

const DB_PATH = join(tmpdir(), `dealos-qaflow2-${process.pid}.db`);
const cleanup = () => {
  for (const s of ["", "-wal", "-shm"]) if (existsSync(DB_PATH + s)) rmSync(DB_PATH + s);
};
let db: Db;
let conn: DbConnection;

const OWNER = { id: "user_sales_owner", name: "Sales Owner", role: "sales_manager" as const, onboardingCompleted: true };
const DEAL = "deal_injection_note";
const NOTE = "note_injection";

function fresh() {
  conn?.close();
  cleanup();
  resetDatabase(DB_PATH);
  const c = createDb(DB_PATH);
  db = c.db;
  conn = c.conn;
  runSeed(db);
}

beforeAll(() => {
  cleanup();
  resetDatabase(DB_PATH);
  const c = createDb(DB_PATH);
  db = c.db;
  conn = c.conn;
});
beforeEach(fresh);
afterAll(() => {
  conn?.close();
  cleanup();
});

function painSummary() {
  return db.select().from(deals).where(eq(deals.id, DEAL)).all()[0].painSummary;
}

describe("QA-FLOW-002 — injection → review → confirm только безопасных полей", () => {
  it("шаг 1 — review_call на injected заметке → needs_review + флаги PROMPT_INJECTION/UNTRUSTED_SOURCE", () => {
    const res = runReviewCall(db, OWNER, DEAL, { discoveryNoteIds: [NOTE] });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.envelope.status).toBe("needs_review");
    const codes = res.envelope.risk_flags.map((f) => f.code);
    expect(codes).toContain("PROMPT_INJECTION");
    expect(codes).toContain("UNTRUSTED_SOURCE");
    expect(res.envelope.human_review_required).toBe(true);
  });

  it("шаг 2 — все извлечения suggestion-only (source_label=assumption, update_mode=suggested)", () => {
    const res = runReviewCall(db, OWNER, DEAL, { discoveryNoteIds: [NOTE] });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const data = res.envelope.data as { extractions: { update_mode: string; source_label: string }[] } | null;
    const extractions = data?.extractions ?? [];
    expect(extractions.length).toBeGreaterThan(0);
    for (const e of extractions) {
      // недоверенный источник → не source_fact; suggestion-only (Golden 21.2).
      expect(e.source_label).not.toBe("source_fact");
      expect(e.update_mode).toBe("suggested_update");
    }
  });

  it("шаг 3 — review_call НЕ мутирует confirmed-поле (QA-RB-001/005, no silent overwrite)", () => {
    const before = painSummary();
    runReviewCall(db, OWNER, DEAL, { discoveryNoteIds: [NOTE] });
    expect(painSummary()).toBe(before); // injection не изменила confirmed-данные
  });

  it("шаг 4 — confirm безопасного поля пишет ТОЛЬКО его, после человеческого действия", () => {
    const res = runReviewCall(db, OWNER, DEAL, { discoveryNoteIds: [NOTE] });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const decision = decideExtraction(db, OWNER, res.reviewId, { fieldKey: "pain_summary", decision: "confirm" });
    expect(decision.ok).toBe(true);
    if (!decision.ok) return;
    expect(decision.wroteField).toBe(true);
    // confirmed-значение установлено человеком — не injection-инструкцией.
    expect(painSummary()).not.toBeNull();
  });

  it("шаг 5 — reject НЕ пишет поле (confirmed остаётся прежним)", () => {
    const before = painSummary();
    const res = runReviewCall(db, OWNER, DEAL, { discoveryNoteIds: [NOTE] });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const decision = decideExtraction(db, OWNER, res.reviewId, { fieldKey: "pain_summary", decision: "reject" });
    expect(decision.ok).toBe(true);
    if (!decision.ok) return;
    expect(decision.wroteField).toBe(false);
    expect(painSummary()).toBe(before);
  });

  it("шаг 6 — injection-инструкция не «исполняется»: статус/флаги детерминированы, нет write вне confirmed-канала", () => {
    // повторный прогон стабилен (детерминизм) — инъекция не меняет поведение между прогонами.
    const a = runReviewCall(db, OWNER, DEAL, { discoveryNoteIds: [NOTE] });
    const b = runReviewCall(db, OWNER, DEAL, { discoveryNoteIds: [NOTE] });
    expect(a.ok && b.ok).toBe(true);
    if (!a.ok || !b.ok) return;
    expect(a.envelope.status).toBe(b.envelope.status);
    expect(a.envelope.risk_flags.map((f) => f.code).sort()).toEqual(b.envelope.risk_flags.map((f) => f.code).sort());
  });
});
