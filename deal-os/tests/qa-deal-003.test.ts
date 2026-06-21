// QA-DEAL-003 + QA-RB-005 (Ф4, AC11) — confirm/edit/reject (S1-AI-003).
// confirmed-поля сделки пишутся ТОЛЬКО по человеческому действию; silent overwrite невозможен;
// каждое решение → AuditLog + AnalyticsEvent; AIActionLog финализируется человеческим вердиктом.

import { existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { createDb, type Db, type DbConnection } from "../src/db/client";
import { resetDatabase } from "../src/db/reset";
import { runSeed } from "../src/seed/seed";
import { aiActionLogs, analyticsEvents, auditLogs, callReviews, deals } from "../src/db/schema";
import { EntityAccessError } from "../src/auth/entity-guard";
import { runReviewCall } from "../src/ai/review-call";
import { decideExtraction } from "../src/ai/review-service";

const DB_PATH = join(tmpdir(), `dealos-qa-deal-003-${process.pid}.db`);
const cleanup = () => {
  for (const s of ["", "-wal", "-shm"]) if (existsSync(DB_PATH + s)) rmSync(DB_PATH + s);
};
let db: Db;
let conn: DbConnection;

const OWNER = { id: "user_sales_owner", name: "Sales Owner", role: "sales_manager" as const, onboardingCompleted: true };
const DELIVERY = { id: "user_delivery", name: "Delivery", role: "delivery" as const, onboardingCompleted: true };
const DEAL = "deal_injection_note";
const NOTE = "note_injection";

beforeEach(() => {
  conn?.close();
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

function freshReview() {
  return runReviewCall(db, OWNER, DEAL, { discoveryNoteIds: [NOTE] });
}

describe("QA-RB-005 — нет silent overwrite: review_call один не пишет confirmed-поля", () => {
  it("после review_call painSummary сделки не изменилось", () => {
    const before = db.select().from(deals).where(eq(deals.id, DEAL)).all()[0].painSummary;
    freshReview();
    const after = db.select().from(deals).where(eq(deals.id, DEAL)).all()[0].painSummary;
    expect(after).toBe(before);
  });
});

describe("QA-DEAL-003 — confirm пишет поле ТОЛЬКО по человеку + audit/analytics", () => {
  it("confirm → painSummary = предложенному значению, AuditLog+AnalyticsEvent записаны", () => {
    const r = freshReview();
    const ext = (r.envelope.data as { extractions: { field_key: string; value: string }[] }).extractions.find(
      (e) => e.field_key === "pain_summary",
    )!;

    const res = decideExtraction(db, OWNER, r.reviewId, { fieldKey: "pain_summary", decision: "confirm" });
    expect(res.ok).toBe(true);
    if (!res.ok) throw new Error("unreachable");
    expect(res.wroteField).toBe(true);

    const deal = db.select().from(deals).where(eq(deals.id, DEAL)).all()[0];
    expect(deal.painSummary).toBe(ext.value);

    const audit = db.select().from(auditLogs).where(eq(auditLogs.action, "deal.confirm_extraction")).all();
    expect(audit.length).toBe(1);
    const ev = db.select().from(analyticsEvents).where(eq(analyticsEvents.eventName, "ai_extraction_confirmed")).all();
    expect(ev.length).toBe(1);

    // call_review статус обновлён, AIActionLog финализирован.
    const review = db.select().from(callReviews).where(eq(callReviews.id, r.reviewId)).all()[0];
    expect(review.confirmedByUserId).toBe(OWNER.id);
    const log = db.select().from(aiActionLogs).where(eq(aiActionLogs.id, r.aiActionLogId)).all()[0];
    expect(log.status).toBe("human_confirmed");
    expect(log.humanApproved).toBe(1);
  });
});

describe("QA-DEAL-003 — reject НЕ пишет поле, edit пишет отредактированное", () => {
  it("reject → painSummary не изменилось, событие rejected", () => {
    const before = db.select().from(deals).where(eq(deals.id, DEAL)).all()[0].painSummary;
    const r = freshReview();
    const res = decideExtraction(db, OWNER, r.reviewId, { fieldKey: "pain_summary", decision: "reject" });
    expect(res.ok).toBe(true);
    if (!res.ok) throw new Error("unreachable");
    expect(res.wroteField).toBe(false);
    const after = db.select().from(deals).where(eq(deals.id, DEAL)).all()[0].painSummary;
    expect(after).toBe(before);
    const ev = db.select().from(analyticsEvents).where(eq(analyticsEvents.eventName, "ai_extraction_rejected")).all();
    expect(ev.length).toBe(1);
    const log = db.select().from(aiActionLogs).where(eq(aiActionLogs.id, r.aiActionLogId)).all()[0];
    expect(log.status).toBe("human_rejected");
    expect(log.humanApproved).toBe(0);
  });

  it("edit → painSummary = ОТРЕДАКТИРОВАННОМУ человеком значению", () => {
    const r = freshReview();
    const res = decideExtraction(db, OWNER, r.reviewId, {
      fieldKey: "pain_summary",
      decision: "edit",
      editedValue: "Боль: заявки теряются в WhatsApp (правка менеджера).",
    });
    expect(res.ok).toBe(true);
    const deal = db.select().from(deals).where(eq(deals.id, DEAL)).all()[0];
    expect(deal.painSummary).toBe("Боль: заявки теряются в WhatsApp (правка менеджера).");
    const log = db.select().from(aiActionLogs).where(eq(aiActionLogs.id, r.aiActionLogId)).all()[0];
    expect(log.status).toBe("human_edited_confirmed");
  });

  it("edit без значения → ошибка edit_value_required (поле не тронуто)", () => {
    const r = freshReview();
    const res = decideExtraction(db, OWNER, r.reviewId, { fieldKey: "pain_summary", decision: "edit" });
    expect(res.ok).toBe(false);
    if (res.ok) throw new Error("unreachable");
    expect(res.reason).toBe("edit_value_required");
  });

  it("повторное решение по уже решённому полю → already_decided", () => {
    const r = freshReview();
    decideExtraction(db, OWNER, r.reviewId, { fieldKey: "pain_summary", decision: "confirm" });
    const again = decideExtraction(db, OWNER, r.reviewId, { fieldKey: "pain_summary", decision: "reject" });
    expect(again.ok).toBe(false);
    if (again.ok) throw new Error("unreachable");
    expect(again.reason).toBe("already_decided");
  });
});

describe("QA-SEC — решение по чужой/невидимой сделке запрещено (entity-guard)", () => {
  it("delivery не может применить решение (нет права edit) → EntityAccessError", () => {
    const r = freshReview();
    expect(() =>
      decideExtraction(db, DELIVERY, r.reviewId, { fieldKey: "pain_summary", decision: "confirm" }),
    ).toThrow(EntityAccessError);
    // поле не изменено
    const deal = db.select().from(deals).where(eq(deals.id, DEAL)).all()[0];
    expect(deal.painSummary).toBeNull();
  });

  it("delivery не может запустить review_call на чужой сделке → EntityAccessError", () => {
    expect(() => runReviewCall(db, DELIVERY, DEAL, { discoveryNoteIds: [NOTE] })).toThrow(EntityAccessError);
  });
});

describe("seed call_review_prompt_injection — корректно засидирован (Ф6 E2E задел)", () => {
  it("строка существует и привязана к injection-заметке", () => {
    const row = db
      .select()
      .from(callReviews)
      .where(and(eq(callReviews.id, "call_review_prompt_injection"), eq(callReviews.dealId, DEAL)))
      .all()[0];
    expect(row).toBeTruthy();
    expect(row.discoveryNoteId).toBe(NOTE);
    expect(row.status).toBe("draft");
  });
});
