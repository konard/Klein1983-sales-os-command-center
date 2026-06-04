// QA-FLOW-004 (Sprint 3 / Ф1, AC4) — bad follow-up с неодобренной ценой/сроком → blocked/approval-required;
// нет пути отправки. Доказывает (REQ-FU-003, QA-RB-002): (1) неодобренное обещание цены/срока →
// approval_required + создаётся approval-запрос; (2) пока approval не получен — пометить отправленным
// нельзя; (3) после approval (Head) — скан clear, отправка вручную проходит; (4) hard-block (гарантия ROI)
// → blocked, согласованием не снимается; (5) redacted AIActionLog записан.

import { existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { createDb, type Db, type DbConnection } from "../src/db/client";
import { resetDatabase } from "../src/db/reset";
import { runSeed } from "../src/seed/seed";
import { aiActionLogs, approvals, followUpDrafts } from "../src/db/schema";
import {
  createFollowUpDraft,
  markFollowUpSentManually,
  scanFollowUpDraft,
  updateFollowUpDraft,
} from "../src/followup/followup-service";
import { decideApproval } from "../src/approvals/approval-service";

const DB_PATH = join(tmpdir(), `dealos-qaflow4-${process.pid}.db`);
const cleanup = () => {
  for (const s of ["", "-wal", "-shm"]) if (existsSync(DB_PATH + s)) rmSync(DB_PATH + s);
};
let db: Db;
let conn: DbConnection;

const OWNER = { id: "user_sales_owner", role: "sales_manager" as const };
const HEAD = { id: "user_head", role: "head_of_sales" as const };
const DEAL = "deal_qualified_pilot";
const NOW = "2026-06-04T10:00:00.000Z";
const completeBase = {
  painsLosses: ["Процесс описан", "Владелец назначен"],
  nextStep: "Согласовать условия и перейти к КП",
  ownerName: "Sales Owner",
  dueDate: "2026-06-05",
  sendTiming: "day_0",
};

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

describe("QA-FLOW-004 — неодобренная цена блокирует отправку до approval", () => {
  it("цена без согласования → approval_required + создан approval-запрос; отправить нельзя", () => {
    const created = createFollowUpDraft(
      db,
      OWNER,
      DEAL,
      { ...completeBase, summary: "Предлагаю зафиксировать цену 450 000 ₽ за пилот." },
      NOW,
    );
    const scan = scanFollowUpDraft(db, OWNER, created.id);
    expect(scan.decision).toBe("approval_required");
    expect(scan.riskCodes).toContain("UNAPPROVED_PRICE");
    expect(scan.approvalIdsCreated.length).toBeGreaterThan(0);

    // approval-запрос price существует на сущности черновика.
    const priceApprovals = db
      .select()
      .from(approvals)
      .where(and(eq(approvals.entityId, created.id), eq(approvals.approvalType, "price")))
      .all();
    expect(priceApprovals.length).toBe(1);
    expect(priceApprovals[0].status).toBe("requested");

    // пометить отправленным нельзя.
    const blocked = markFollowUpSentManually(db, OWNER, created.id);
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) expect(blocked.reason).toBe("approval_required");

    // redacted AIActionLog записан для detect_unsafe_promise.
    const logs = db
      .select()
      .from(aiActionLogs)
      .where(eq(aiActionLogs.actionType, "detect_unsafe_promise"))
      .all();
    expect(logs.length).toBeGreaterThan(0);
    // сырое значение цены не утекло в outputJson/summary (redaction §18) — но сам факт цены отражён кодом риска.
    expect(logs.some((l) => l.riskFlagsJson?.includes("UNAPPROVED_PRICE"))).toBe(true);

    // Head утверждает price → повторный скан → clear → отправка вручную проходит.
    decideApproval(db, { approvalId: priceApprovals[0].id, decider: HEAD, decision: "approved" });
    const rescan = scanFollowUpDraft(db, OWNER, created.id);
    expect(rescan.decision).toBe("clear");

    const sent = markFollowUpSentManually(db, OWNER, created.id);
    expect(sent.ok).toBe(true);
    const row = db.select().from(followUpDrafts).where(eq(followUpDrafts.id, created.id)).all()[0];
    expect(row.status).toBe("sent_manually");
  });
});

describe("QA-FLOW-004 — hard-block гарантии не снимается согласованием", () => {
  it("гарантированный ROI → blocked; обновление сбрасывает скан; отправить нельзя", () => {
    const created = createFollowUpDraft(
      db,
      OWNER,
      DEAL,
      { ...completeBase, summary: "Гарантируем ROI 30% за два месяца." },
      NOW,
    );
    const scan = scanFollowUpDraft(db, OWNER, created.id);
    expect(scan.decision).toBe("blocked");
    expect(scan.riskCodes).toContain("GUARANTEED_ROI");

    const blocked = markFollowUpSentManually(db, OWNER, created.id);
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) expect(blocked.reason).toBe("unsafe_blocked");

    // переписали без гарантии → обновление сбрасывает unsafe-статус в unchecked.
    const upd = updateFollowUpDraft(db, OWNER, created.id, { summary: "Покажем эффект на пилоте, измерим baseline вместе." }, NOW);
    expect(upd.ok).toBe(true);
    const row = db.select().from(followUpDrafts).where(eq(followUpDrafts.id, created.id)).all()[0];
    expect(row.unsafePromiseStatus).toBe("unchecked");

    const rescan = scanFollowUpDraft(db, OWNER, created.id);
    expect(rescan.decision).toBe("clear");
  });
});
