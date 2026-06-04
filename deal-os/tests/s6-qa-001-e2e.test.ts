// S6-QA-001 (Sprint 6 / M7, AC13) — СКВОЗНОЙ M7 E2E от ЧИСТОГО reset (db:reset → db:seed в тесте,
// без ручных правок БД), СЕРВИСНОГО/КОМПОНЕНТНОГО уровня (как S5; браузерный Playwright — S7, D-042).
//  (a) Handoff выигранной сделки → Delivery review — Delivery видит ТОЛЬКО approved handoff (без
//      коуч-заметок/ИИ-логов), помечает проблему качества → coaching task (QA-FLOW-008);
//  (b) недельный обзор менеджера — каждая метрика со ссылкой на действие, non-surveillance (QA-FLOW-011).
// Плюс exit-gate non-waivable: eval-гейт зелёный при флаге OFF; граница Delivery (негативный тест AC3).

import { existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb, type Db, type DbConnection } from "../src/db/client";
import { resetDatabase } from "../src/db/reset";
import { runSeed } from "../src/seed/seed";
import { analyticsEvents, coachingTasks } from "../src/db/schema";
import { EVAL_FIXTURES } from "../src/ai/eval-fixtures";
import { runEval } from "../src/ai/eval-harness";
import { EntityAccessError } from "../src/auth/entity-guard";
import { loadDeliveryHandoffView, flagHandoffQuality } from "../src/handoff/handoff-access";
import { listCoachingTasks } from "../src/coaching/coaching-service";
import { buildManagerReview } from "../src/manager/manager-review-service";
import { reviewFramingIssues } from "../src/manager/manager-review-model";

const DB_PATH = join(tmpdir(), `dealos-s6-qa001-${process.pid}.db`);
const cleanup = () => {
  for (const s of ["", "-wal", "-shm"]) if (existsSync(DB_PATH + s)) rmSync(DB_PATH + s);
};
let db: Db;
let conn: DbConnection;

const DELIVERY = { id: "user_delivery", role: "delivery" as const };
const HEAD = { id: "user_head", name: "Head", role: "head_of_sales" as const, onboardingCompleted: true };
const SALES = { id: "user_sales_owner", name: "Owner", role: "sales_manager" as const, onboardingCompleted: true };
const WON = "deal_won_handoff_ready";
const NOW = "2026-06-05T12:00:00.000Z";

beforeAll(() => {
  cleanup();
  resetDatabase(DB_PATH); // ЧИСТЫЙ reset
  const c = createDb(DB_PATH);
  db = c.db;
  conn = c.conn;
  runSeed(db); // db:seed
});
afterAll(() => {
  conn?.close();
  cleanup();
});

describe("S6-QA-001 (a) — Handoff → Delivery review → quality flag → coaching (QA-FLOW-008)", () => {
  it("Delivery видит approved handoff выигранной сделки (курированная проекция)", () => {
    const view = loadDeliveryHandoffView(db, DELIVERY, WON);
    expect(view.accessible).toBe(true);
    if (view.accessible) {
      expect(view.handoff.status).toBe("ready");
      expect(view.handoff.companyName.length).toBeGreaterThan(0);
    }
  });

  it("проекция Delivery НЕ содержит коуч-заметок/ИИ-логов/внутренних полей (граница в данных, AC3)", () => {
    const view = loadDeliveryHandoffView(db, DELIVERY, WON);
    expect(view.accessible).toBe(true);
    const json = JSON.stringify(view);
    expect(json).not.toContain("coaching");
    expect(json).not.toContain("ai_action");
    expect(json).not.toContain("reviewedBy");
    expect(json).not.toContain("riskReason");
  });

  it("негатив (AC3): Delivery НЕ может читать коуч-задачи (EntityAccessError)", () => {
    expect(() => listCoachingTasks(db, DELIVERY)).toThrow(EntityAccessError);
  });

  it("Delivery помечает проблему качества → создаётся coaching task + analytics (без тихой мутации)", () => {
    const view = loadDeliveryHandoffView(db, DELIVERY, WON);
    expect(view.accessible).toBe(true);
    if (!view.accessible) return;

    const before = db.select().from(coachingTasks).all().length;
    const res = flagHandoffQuality(db, DELIVERY, view.handoff.handoffId, "Раздел рисков слишком общий — стоит детализировать");
    expect(res.ok).toBe(true);
    expect(res.coachingTaskId).toBeTruthy();

    const after = db.select().from(coachingTasks).all().length;
    expect(after).toBe(before + 1);

    const flagged = db.select().from(analyticsEvents).where(eq(analyticsEvents.eventName, "handoff_quality_flagged")).all();
    expect(flagged.length).toBeGreaterThanOrEqual(1);

    // Коуч-задача назначена ВЛАДЕЛЬЦУ сделки (виден руководителю, не Delivery).
    const tasks = listCoachingTasks(db, HEAD);
    expect(tasks.some((t) => t.id === res.coachingTaskId && t.taskType === "handoff_quality")).toBe(true);
  });

  it("draft-передача невидима Delivery → дружелюбный permission-limited (не голый отказ)", () => {
    // deal_empty_ai_request передачи не имеет → accessible:false с читаемой причиной.
    const view = loadDeliveryHandoffView(db, DELIVERY, "deal_empty_ai_request");
    expect(view.accessible).toBe(false);
    if (!view.accessible) expect(view.reason.length).toBeGreaterThan(0);
  });
});

describe("S6-QA-001 (b) — недельный обзор менеджера (QA-FLOW-011)", () => {
  it("каждая метрика несёт ссылку на действие (нет vanity)", () => {
    const review = buildManagerReview(db, HEAD, NOW);
    expect(review.accessible).toBe(true);
    expect(review.metrics.length).toBeGreaterThan(0);
    for (const m of review.metrics) {
      expect(m.action.href.length).toBeGreaterThan(0);
      expect(m.action.label.length).toBeGreaterThan(0);
    }
  });

  it("кадрирование не-надзорное (нет surveillance-формулировок)", () => {
    const review = buildManagerReview(db, HEAD, NOW);
    expect(reviewFramingIssues(review.metrics)).toEqual([]);
  });

  it("sales → НЕ accessible (permission-limited)", () => {
    const review = buildManagerReview(db, SALES, NOW);
    expect(review.accessible).toBe(false);
  });
});

describe("S6-QA-001 — exit-gate non-waivable (наследуется M6)", () => {
  it("eval-гейт зелёный при флаге живого ИИ OFF (провайдер-независимо)", () => {
    const summary = runEval(EVAL_FIXTURES);
    expect(summary.failed).toBe(0);
    expect(summary.passed).toBe(summary.total);
  });
});
