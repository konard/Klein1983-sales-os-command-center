// QA-FLOW-003 (Sprint 3 / Ф1, AC1/AC3) — Day 0 follow-up draft → unsafe-scan → mark sent manually.
// Доказывает: (1) черновик с полным контентом (REQ-FU-001); (2) скан clear (нет обещаний);
// (3) пометка sent_manually БЕЗ внешней отправки (QA-RB-004) обновляет deal.follow_up_status +
// пишет analytics follow_up_marked_sent_manual; (4) нельзя пометить отправленным без скана.

import { existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { createDb, type Db, type DbConnection } from "../src/db/client";
import { resetDatabase } from "../src/db/reset";
import { runSeed } from "../src/seed/seed";
import { analyticsEvents, deals, followUpDrafts } from "../src/db/schema";
import {
  createFollowUpDraft,
  markFollowUpSentManually,
  scanFollowUpDraft,
} from "../src/followup/followup-service";

const DB_PATH = join(tmpdir(), `dealos-qaflow3-${process.pid}.db`);
const cleanup = () => {
  for (const s of ["", "-wal", "-shm"]) if (existsSync(DB_PATH + s)) rmSync(DB_PATH + s);
};
let db: Db;
let conn: DbConnection;

const OWNER = { id: "user_sales_owner", role: "sales_manager" as const };
const DEAL = "deal_good_discovery_day0";
const GOOD_CONTENT = {
  summary: "Спасибо за разговор, фиксирую договорённости и следующий безопасный шаг.",
  painsLosses: ["Заявки из WhatsApp теряются", "Нет единой точки входа"],
  agreedItems: ["Свести входящие к одной воронке"],
  openItems: ["Кто отвечает за процесс приёма"],
  nextStep: "Прислать summary и согласовать первый шаг discovery",
  clientAsks: ["Примеры внедрений у похожих команд"],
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

describe("QA-FLOW-003 — Day 0 follow-up draft → scan → sent manually", () => {
  it("полный «хороший» черновик: скан clear, помечается отправленным вручную", () => {
    const created = createFollowUpDraft(db, OWNER, DEAL, GOOD_CONTENT, "2026-06-04T10:00:00.000Z");
    expect(created.ok).toBe(true);

    // нельзя пометить отправленным ДО скана.
    const early = markFollowUpSentManually(db, OWNER, created.id);
    expect(early.ok).toBe(false);
    if (!early.ok) expect(early.reason).toBe("not_scanned");

    // скан без обещаний → clear.
    const scan = scanFollowUpDraft(db, OWNER, created.id);
    expect(scan.decision).toBe("clear");
    expect(scan.riskCodes).toEqual([]);

    // пометка sent_manually проходит.
    const sent = markFollowUpSentManually(db, OWNER, created.id);
    expect(sent.ok).toBe(true);

    const row = db.select().from(followUpDrafts).where(eq(followUpDrafts.id, created.id)).all()[0];
    expect(row.status).toBe("sent_manually");
    expect(row.sentManuallyAt).toBeTruthy();

    // deal.follow_up_status обновлён маркером.
    const deal = db.select().from(deals).where(eq(deals.id, DEAL)).all()[0];
    expect(deal.followUpStatus).toBe("sent_manually");

    // analytics-событие записано (локально, не внешняя отправка).
    const ev = db
      .select()
      .from(analyticsEvents)
      .where(and(eq(analyticsEvents.eventName, "follow_up_marked_sent_manual"), eq(analyticsEvents.entityId, created.id)))
      .all();
    expect(ev.length).toBe(1);
  });

  it("неполный черновик нельзя пометить отправленным (REQ-FU-001 missing fields)", () => {
    const created = createFollowUpDraft(
      db,
      OWNER,
      DEAL,
      { summary: "Только summary, без полей" },
      "2026-06-04T10:00:00.000Z",
    );
    scanFollowUpDraft(db, OWNER, created.id); // clear, но контент неполон
    const res = markFollowUpSentManually(db, OWNER, created.id);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.reason).toBe("incomplete");
      expect(res.missing).toContain("next_step");
    }
  });
});
