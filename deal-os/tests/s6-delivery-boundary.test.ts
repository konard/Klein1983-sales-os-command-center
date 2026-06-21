// S6-HAND-003/004 (Sprint 6 / M7) — СЕРВЕРНАЯ граница Delivery (REQ-HAND-003, R-028, QA-SEC-003)
// + quality-flag → coaching task (REQ-HAND-004). НЕГАТИВНЫЙ тест: Delivery НЕ видит draft-передачу,
// НЕ читает коуч-задачи, проекция НЕ содержит приватных полей (coaching/ai-logs).

import { existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createDb, type Db, type DbConnection } from "../src/db/client";
import { resetDatabase } from "../src/db/reset";
import { runSeed } from "../src/seed/seed";
import { analyticsEvents } from "../src/db/schema";
import { EntityAccessError } from "../src/auth/entity-guard";
import { ensureHandoff, updateHandoff } from "../src/handoff/handoff-service";
import { loadDeliveryHandoffView, flagHandoffQuality, addDeliveryNote } from "../src/handoff/handoff-access";
import { listCoachingTasks } from "../src/coaching/coaching-service";

const DB_PATH = join(tmpdir(), `dealos-s6deliv-${process.pid}.db`);
const cleanup = () => {
  for (const s of ["", "-wal", "-shm"]) if (existsSync(DB_PATH + s)) rmSync(DB_PATH + s);
};
let db: Db;
let conn: DbConnection;

const OWNER = { id: "user_sales_owner", role: "sales_manager" as const };
const HEAD = { id: "user_head", role: "head_of_sales" as const };
const DELIVERY = { id: "user_delivery", role: "delivery" as const };
const WON = "deal_won_handoff_ready"; // ready handoff из seed
const EMPTY = "deal_empty_ai_request";
const HANDOFF_WON = "handoff_deal_won_handoff_ready";

function fresh() {
  conn?.close();
  cleanup();
  resetDatabase(DB_PATH);
  const c = createDb(DB_PATH);
  db = c.db;
  conn = c.conn;
  runSeed(db);
}

beforeAll(fresh);
beforeEach(fresh);
afterAll(() => {
  conn?.close();
  cleanup();
});

describe("S6-HAND-003 — Delivery видит ТОЛЬКО approved/review-ready", () => {
  it("ready-передача → доступна Delivery (курированный контент)", () => {
    const view = loadDeliveryHandoffView(db, DELIVERY, WON);
    expect(view.accessible).toBe(true);
    if (view.accessible) {
      expect(view.handoff.promised).toBeTruthy();
      expect(view.handoff.companyName).toBeTruthy();
    }
  });

  it("draft-передача → Delivery НЕ видит (permission-limited, дружелюбное сообщение)", () => {
    ensureHandoff(db, OWNER, EMPTY); // создаёт draft
    const view = loadDeliveryHandoffView(db, DELIVERY, EMPTY);
    expect(view.accessible).toBe(false);
    if (!view.accessible) expect(view.reason).toMatch(/только одобренную передачу/i);
  });

  it("НЕТ передачи вовсе → permission-limited (не 404/пусто)", () => {
    const view = loadDeliveryHandoffView(db, DELIVERY, "deal_good_discovery_day0");
    expect(view.accessible).toBe(false);
  });

  it("негатив: проекция Delivery НЕ содержит приватных полей (coaching/ai-logs/reviewedBy)", () => {
    const view = loadDeliveryHandoffView(db, DELIVERY, WON);
    expect(view.accessible).toBe(true);
    if (view.accessible) {
      const keys = Object.keys(view.handoff);
      expect(keys).not.toContain("reviewedByUserId");
      expect(keys.some((k) => /coaching/i.test(k))).toBe(false);
      expect(keys.some((k) => /aiActionLog|ai_action/i.test(k))).toBe(false);
    }
  });

  it("негатив: Delivery НЕ может читать коуч-задачи (EntityAccessError)", () => {
    expect(() => listCoachingTasks(db, DELIVERY, { dealId: WON })).toThrow(EntityAccessError);
  });

  it("негатив: Delivery НЕ может редактировать поля передачи", () => {
    expect(() => updateHandoff(db, DELIVERY, WON, { promised: "x" })).toThrow(EntityAccessError);
  });
});

describe("S6-HAND-004 — quality-flag → coaching task (REQ-HAND-004)", () => {
  it("Delivery помечает проблему качества → delivery-заметка + coaching task на владельца", () => {
    const res = flagHandoffQuality(db, DELIVERY, HANDOFF_WON, "Раздел рисков слишком общий");
    expect(res.ok).toBe(true);
    expect(res.coachingTaskId).toBeTruthy();

    // delivery-заметка видна в проекции, помечена как проблема качества
    const view = loadDeliveryHandoffView(db, DELIVERY, WON);
    expect(view.accessible).toBe(true);
    if (view.accessible) {
      expect(view.notes.some((n) => n.noteType === "quality_issue")).toBe(true);
    }

    // coaching task видит менеджер (head), назначена владельцу сделки
    const tasks = listCoachingTasks(db, HEAD, { dealId: WON });
    const created = tasks.find((t) => t.id === res.coachingTaskId);
    expect(created?.assignedToUserId).toBe("user_sales_owner");
    expect(created?.taskType).toBe("handoff_quality");

    // событие coaching_task_assigned записано
    const events = db.select().from(analyticsEvents).where(eq(analyticsEvents.eventName, "coaching_task_assigned")).all();
    expect(events.length).toBeGreaterThanOrEqual(1);
  });

  it("Delivery добавляет обычную заметку к ready-передаче", () => {
    const res = addDeliveryNote(db, DELIVERY, HANDOFF_WON, "Уточнить доступы к каналам заявок");
    expect(res.ok).toBe(true);
    const view = loadDeliveryHandoffView(db, DELIVERY, WON);
    if (view.accessible) expect(view.notes.some((n) => n.note?.includes("доступы"))).toBe(true);
  });

  it("нельзя добавить заметку к draft-передаче (не delivery-visible)", () => {
    ensureHandoff(db, OWNER, EMPTY);
    expect(() => addDeliveryNote(db, DELIVERY, `handoff_${EMPTY}`, "x")).toThrow(EntityAccessError);
  });
});
