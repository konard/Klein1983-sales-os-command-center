// QA-TC-001..005 (Sprint 4 / M5, AC9–AC13) — «Сводка дня»: агрегатор-читатель поверх существующих
// доменов + очереди. Доказывает (REQ-TC-001..005, exit-gate M5):
//  - QA-TC-001: дневная доска собирает активные/застрявшие сделки, просроченные письма, риск-алерты,
//    обучение и согласования; доступ по ролям (Sales свои; Head все; Delivery — нет).
//  - QA-TC-002 (non-waivable): карточка «без действия» ЗАПРЕЩЕНА — makeCard бросает без reason/action;
//    каждая карточка доски несёт reason+action; buildWidgets отбрасывает no-action карточку.
//  - QA-TC-003: очередь писем группирует Day0/Day2-3/Day7/overdue/dormant корректно.
//  - QA-TC-004: очередь готовности КП разделяет ready/blocked/approval_pending.
//  - QA-TC-005: обучение показывает просроченные/сегодняшние повторения + пробелы готовности (по дате).

import { existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb, type Db, type DbConnection } from "../src/db/client";
import { resetDatabase } from "../src/db/reset";
import { runSeed } from "../src/seed/seed";
import { loadCurrentUser } from "../src/auth/current-user";
import { buildTodayBoard } from "../src/today/today-service";
import { TodayView } from "../src/today/today-view";
import {
  buildWidgets,
  groupEmailQueue,
  groupProposalQueue,
  makeCard,
  NoActionCardError,
  type TodayCard,
  type EmailQueueEntry,
  type ProposalQueueEntry,
} from "../src/today/today-model";

const DB_PATH = join(tmpdir(), `dealos-today-${process.pid}.db`);
const NOW = "2026-06-04T12:00:00.000Z";
const cleanup = () => {
  for (const s of ["", "-wal", "-shm"]) if (existsSync(DB_PATH + s)) rmSync(DB_PATH + s);
};
let db: Db;
let conn: DbConnection;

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

const userOf = (id: string) => loadCurrentUser(db, id)!;

/** Все карточки доски одним списком. */
function allCards(board: ReturnType<typeof buildTodayBoard>): TodayCard[] {
  return board.widgets.flatMap((w) => w.cards);
}
/** id-ы карточек заданного виджета. */
function widgetIds(board: ReturnType<typeof buildTodayBoard>, kind: string): string[] {
  return board.widgets.find((w) => w.kind === kind)?.cards.map((c) => c.entityId) ?? [];
}

describe("QA-TC-001 — дневная доска приоритетов + доступ по ролям", () => {
  it("Sales-владелец: активные/застрявшие/риск-сделки + письма + обучение собраны", () => {
    const board = buildTodayBoard(db, userOf("user_sales_owner"), NOW);
    expect(board.hasDealAccess).toBe(true);

    expect(widgetIds(board, "risk_alert")).toEqual(
      expect.arrayContaining(["deal_hidden_surveillance", "deal_illegal_automation"]),
    );
    expect(widgetIds(board, "stuck_deal")).toContain("deal_empty_ai_request");
    expect(widgetIds(board, "active_deal")).toEqual(
      expect.arrayContaining(["deal_good_discovery_day0", "deal_manual_chaos_high", "deal_qualified_pilot"]),
    );
    expect(widgetIds(board, "overdue_followup")).toContain("followup_overdue");
    expect(widgetIds(board, "training_due")).toEqual(
      expect.arrayContaining(["review_owner_day1", "handoff"]),
    );
    expect(board.totalCards).toBeGreaterThan(0);
  });

  it("каждая сделка — ровно в одном виджете (риск > застряла > активна)", () => {
    const board = buildTodayBoard(db, userOf("user_sales_owner"), NOW);
    const dealCards = allCards(board).filter((c) => c.entityType === "deal");
    const ids = dealCards.map((c) => c.entityId);
    expect(new Set(ids).size).toBe(ids.length); // нет дублей
    // красные сделки НЕ попали в активные
    expect(widgetIds(board, "active_deal")).not.toContain("deal_hidden_surveillance");
  });

  it("Head видит согласования к решению; Sales — нет (canDecide)", () => {
    const head = buildTodayBoard(db, userOf("user_head"), NOW);
    const sales = buildTodayBoard(db, userOf("user_sales_owner"), NOW);
    expect(widgetIds(head, "approval_due")).toContain("approval_price_pending");
    expect(sales.widgets.find((w) => w.kind === "approval_due")).toBeUndefined();
  });

  it("Content Owner видит library-согласование; Delivery — нет доступа к сделкам", () => {
    const content = buildTodayBoard(db, userOf("user_content_owner"), NOW);
    expect(widgetIds(content, "approval_due")).toContain("approval_library_update");
    const delivery = buildTodayBoard(db, userOf("user_delivery"), NOW);
    expect(delivery.hasDealAccess).toBe(false);
    expect(allCards(delivery).filter((c) => c.entityType === "deal")).toHaveLength(0);
  });
});

describe("QA-TC-002 — карточка «без действия» ЗАПРЕЩЕНА (non-waivable exit-gate)", () => {
  it("makeCard бросает NoActionCardError при пустой причине ИЛИ действии", () => {
    const base = { kind: "active_deal" as const, entityType: "deal", entityId: "d1", title: "X", action: "act" };
    expect(() => makeCard({ ...base, reason: "" })).toThrow(NoActionCardError);
    expect(() => makeCard({ ...base, reason: "   " })).toThrow(NoActionCardError);
    expect(() => makeCard({ kind: "active_deal", entityType: "deal", entityId: "d1", title: "X", reason: "r", action: "  " })).toThrow(
      NoActionCardError,
    );
  });

  it("КАЖДАЯ карточка реальной доски несёт непустые reason И action (Sales и Head)", () => {
    for (const id of ["user_sales_owner", "user_head"]) {
      for (const c of allCards(buildTodayBoard(db, userOf(id), NOW))) {
        expect(c.reason.trim().length).toBeGreaterThan(0);
        expect(c.action.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it("buildWidgets отбрасывает no-action карточку, даже если makeCard обойдён (defense-in-depth)", () => {
    const good = makeCard({ kind: "active_deal", entityType: "deal", entityId: "ok", title: "T", reason: "r", action: "a" });
    const bad = { ...good, entityId: "bad", action: "   " } as TodayCard; // подделка в обход конструктора
    const widgets = buildWidgets([good, bad]);
    const ids = widgets.flatMap((w) => w.cards.map((c) => c.entityId));
    expect(ids).toContain("ok");
    expect(ids).not.toContain("bad");
  });

  it("в SSR-разметке у каждой карточки есть блок действия (data-card-action)", () => {
    const board = buildTodayBoard(db, userOf("user_sales_owner"), NOW);
    const html = renderToStaticMarkup(createElement(TodayView, { board }));
    const cardCount = (html.match(/data-card=/g) ?? []).length;
    const actionCount = (html.match(/data-card-action/g) ?? []).length;
    expect(cardCount).toBeGreaterThan(0);
    expect(actionCount).toBe(cardCount); // нет карточки без действия
  });
});

describe("QA-TC-003 — очередь писем по этапам ритма", () => {
  it("seed: группы day_0/day_2_3/day_7/overdue/dormant в каноничном порядке", () => {
    const board = buildTodayBoard(db, userOf("user_sales_owner"), NOW);
    const stages = board.emailQueue.groups.map((g) => g.stage);
    expect(stages).toEqual(["day_0", "day_2_3", "day_7", "overdue", "dormant"]);
    expect(board.emailQueue.total).toBe(6);
    const day0 = board.emailQueue.groups.find((g) => g.stage === "day_0")!;
    expect(day0.entries).toHaveLength(2); // followup_day0_good + followup_unapproved_price
  });

  it("groupEmailQueue: пустые этапы опускаются, порядок сохранён", () => {
    const mk = (id: string, stage: EmailQueueEntry["cadenceStage"]): EmailQueueEntry => ({
      draftId: id, dealId: "d", company: "C", cadenceStage: stage, summary: null, owner: null, date: null, sentManually: false,
    });
    const q = groupEmailQueue([mk("a", "day_7"), mk("b", "day_0"), mk("c", "day_7")]);
    expect(q.groups.map((g) => g.stage)).toEqual(["day_0", "day_7"]);
    expect(q.groups.find((g) => g.stage === "day_7")!.entries).toHaveLength(2);
  });
});

describe("QA-TC-004 — очередь готовности КП: ready / approval_pending / blocked", () => {
  it("seed: разные сделки попадают в разные корзины", () => {
    const board = buildTodayBoard(db, userOf("user_sales_owner"), NOW);
    const pq = board.proposalQueue;
    expect(pq.approvalPending.map((e) => e.dealId)).toContain("deal_qualified_pilot");
    expect(pq.blocked.map((e) => e.dealId)).toContain("deal_empty_ai_request");
    // корзины не пересекаются
    const all = [...pq.ready, ...pq.approvalPending, ...pq.blocked].map((e) => e.dealId);
    expect(new Set(all).size).toBe(all.length);
  });

  it("groupProposalQueue: export_ready → ready, остальные по статусу", () => {
    const mk = (dealId: string, bucket: ProposalQueueEntry["bucket"]): ProposalQueueEntry => ({
      dealId, company: dealId, bucket, nextAction: null, owner: null,
    });
    const q = groupProposalQueue([mk("r", "ready"), mk("a", "approval_pending"), mk("b", "blocked")]);
    expect(q.counts).toEqual({ ready: 1, approvalPending: 1, blocked: 1 });
    expect(q.ready[0].dealId).toBe("r");
  });
});

describe("QA-TC-005 — обучение: повторения по дате + пробелы готовности", () => {
  it("просроченное повторение и пробел готовности видны с датой", () => {
    const board = buildTodayBoard(db, userOf("user_sales_owner"), NOW);
    const tq = board.trainingQueue;
    expect(tq.overdueReviews.map((r) => r.id)).toContain("review_owner_day1");
    expect(tq.overdueReviews.find((r) => r.id === "review_owner_day1")!.date).toBeTruthy();
    // далёкое будущее (review_owner_future) НЕ просрочено
    expect(tq.overdueReviews.map((r) => r.id)).not.toContain("review_owner_future");
    // пробел готовности: низкий компонент (handoff=40 < 50) присутствует
    expect(tq.readinessGaps.map((g) => g.label.toLowerCase()).join(" ")).toMatch(/передач|handoff|hand-off/i);
    expect(tq.counts.overdue).toBeGreaterThanOrEqual(1);
    expect(tq.counts.gaps).toBeGreaterThanOrEqual(1);
  });
});
