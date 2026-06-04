// S6-MGR-001/002/003/004 (Sprint 6 / M7) — недельный обзор: агрегаты, «каждая метрика → действие»
// (REQ-MGR-002, нет vanity), доступ (REQ-MGR-001), коуч-задача из источника (REQ-MGR-004), не-надзорный
// копирайт (REQ-MGR-005, QA-UX-MGR-005). Источник: Functional §13, R-017.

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
import { buildManagerReview } from "../src/manager/manager-review-service";
import { framingIssues, reviewFramingIssues, makeMetric, VanityMetricError } from "../src/manager/manager-review-model";
import { managerAssignCoaching, listCoachingTasks } from "../src/coaching/coaching-service";

const DB_PATH = join(tmpdir(), `dealos-s6mgr-${process.pid}.db`);
const cleanup = () => {
  for (const s of ["", "-wal", "-shm"]) if (existsSync(DB_PATH + s)) rmSync(DB_PATH + s);
};
let db: Db;
let conn: DbConnection;

const HEAD = { id: "user_head", name: "Head", role: "head_of_sales" as const, onboardingCompleted: true };
const SALES = { id: "user_sales_owner", name: "Owner", role: "sales_manager" as const, onboardingCompleted: true };
const NOW = "2026-06-05T12:00:00.000Z";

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

describe("S6-MGR-001/002 — недельный обзор: агрегаты + действия", () => {
  it("head видит обзор (accessible) с метриками", () => {
    const review = buildManagerReview(db, HEAD, NOW);
    expect(review.accessible).toBe(true);
    expect(review.metrics.length).toBeGreaterThan(0);
  });

  it("каждая метрика несёт действие (label + href) — нет vanity (REQ-MGR-002)", () => {
    const review = buildManagerReview(db, HEAD, NOW);
    for (const m of review.metrics) {
      expect(m.action.label.length).toBeGreaterThan(0);
      expect(m.action.href.length).toBeGreaterThan(0);
      expect(m.reason.length).toBeGreaterThan(0);
    }
  });

  it("застрявшая сделка из seed → метрика stuck_deals", () => {
    const review = buildManagerReview(db, HEAD, NOW);
    expect(review.metrics.map((m) => m.key)).toContain("stuck_deals");
  });

  it("totalActions = сумма count метрик", () => {
    const review = buildManagerReview(db, HEAD, NOW);
    const sum = review.metrics.reduce((n, m) => n + m.count, 0);
    expect(review.totalActions).toBe(sum);
  });

  it("makeMetric бросает VanityMetricError без действия (REQ-MGR-002)", () => {
    expect(() =>
      makeMetric({ key: "x", label: "X", count: 1, reason: "r", action: { label: "", href: "" }, sourceType: "t" }),
    ).toThrow(VanityMetricError);
  });
});

describe("S6-MGR-001 — доступ", () => {
  it("sales → НЕ accessible (permission-limited, читаемое сообщение)", () => {
    const review = buildManagerReview(db, SALES, NOW);
    expect(review.accessible).toBe(false);
    expect(review.metrics).toHaveLength(0);
    expect(review.emptyMessage).toBeTruthy();
  });
});

describe("S6-MGR-004 / QA-UX-MGR-005 — не-надзорный копирайт (R-017)", () => {
  it("обзор не содержит надзорных формулировок", () => {
    const review = buildManagerReview(db, HEAD, NOW);
    expect(reviewFramingIssues(review.metrics)).toEqual([]);
  });

  it("аудитор ловит надзорные слова (контроль/слежка/слабый/штраф)", () => {
    expect(framingIssues("Менеджер под контролем")).toContain("контрол");
    expect(framingIssues("слежка за слабыми продавцами")).toEqual(expect.arrayContaining(["слежк", "слаб"]));
    expect(framingIssues("Назначить ролевую — возможность роста")).toEqual([]);
  });
});

describe("S6-MGR-003 — менеджер назначает коуч-задачу из источника", () => {
  it("head назначает coaching task (drill source link) → coaching_task_assigned", () => {
    const res = managerAssignCoaching(db, HEAD, {
      assignedToUserId: "user_sales_owner",
      dealId: "deal_empty_ai_request",
      taskType: "deal_risk",
      title: "Отработать квалификацию по застрявшей сделке",
      reviewId: "deal_empty_ai_request",
    });
    expect(res.ok).toBe(true);
    const tasks = listCoachingTasks(db, HEAD);
    expect(tasks.some((t) => t.title.includes("квалификацию") && t.reviewId === "deal_empty_ai_request")).toBe(true);
    const events = db.select().from(analyticsEvents).where(eq(analyticsEvents.eventName, "coaching_task_assigned")).all();
    expect(events.length).toBeGreaterThanOrEqual(1);
  });

  it("sales НЕ может назначать коуч-задачи (EntityAccessError)", () => {
    expect(() =>
      managerAssignCoaching(db, SALES, { assignedToUserId: "user_sales_other", taskType: "deal_risk", title: "x" }),
    ).toThrow(EntityAccessError);
  });
});
