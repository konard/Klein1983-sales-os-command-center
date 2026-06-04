// QA-TRAIN-001..005 (Sprint 4 / M5, AC4–AC8) — Тренажёрный зал: путь 30 дней + активные проверки +
// ролевая-рубрика + готовность (компоненты+история) + интервальные повторения. Доказывает
// (REQ-TRAIN-001..005, exit-gate M5, RISK R-012):
//  - QA-TRAIN-001: путь засидирован (Day1/неделя1/дни8-14/дни15-30/экзамен) + состояния-enum.
//  - QA-TRAIN-002 (non-waivable): ЧТЕНИЕ НЕ ЗАКРЫВАЕТ модуль — пустое/пассивное доказательство
//    отклоняется; завершение только по валидной активной проверке (тест/продукт/ролевая/руководитель).
//  - QA-TRAIN-003: ролевая по рубрике 6 измерений 1–5 (детерминированно, без живой модели).
//  - QA-TRAIN-004: готовность объясняется компонентами И историей, не одной цифрой.
//  - QA-TRAIN-005: интервалы 1/3/7/14/30 + состояние overdue_review (по времени запроса, без cron).

import { existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb, type Db, type DbConnection } from "../src/db/client";
import { resetDatabase } from "../src/db/reset";
import { runSeed } from "../src/seed/seed";
import {
  getModuleProgress,
  startModule,
  submitModuleCheck,
  TrainingProgressError,
} from "../src/training/progress-service";
import { completeRoleplay } from "../src/training/roleplay-service";
import {
  buildReadinessReport,
  recordReadinessSnapshot,
} from "../src/training/readiness-history";
import {
  completeReview,
  dueDateFrom,
  listReviews,
  nextInterval,
  REVIEW_INTERVALS,
  reviewStateOf,
  scheduleReview,
} from "../src/training/spaced-review";

const DB_PATH = join(tmpdir(), `dealos-train-${process.pid}.db`);
const NOW = "2026-06-04T12:00:00.000Z";
const cleanup = () => {
  for (const s of ["", "-wal", "-shm"]) if (existsSync(DB_PATH + s)) rmSync(DB_PATH + s);
};
let db: Db;
let conn: DbConnection;

const SALES = { id: "user_sales_owner", role: "sales_manager" as const };
const HEAD = { id: "user_head", role: "head_of_sales" as const };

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

describe("QA-TRAIN-001 — путь 30 дней засидирован + состояния", () => {
  it("есть Day1, первая неделя, дни 8-14, дни 15-30 и финальный экзамен", () => {
    const path = getModuleProgress(db, SALES.id);
    const ids = new Set(path.map((m) => m.id));
    for (const id of [
      "module_day1_discovery",
      "module_first_week",
      "module_days_8_14",
      "module_days_15_30",
      "module_final_exam",
    ]) {
      expect(ids.has(id)).toBe(true);
    }
    // экзамен — на дне 30 (конец пути)
    const exam = path.find((m) => m.id === "module_final_exam")!;
    expect(exam.dayNumber).toBe(30);
  });

  it("состояния модулей — из набора not_started/in_progress/check_required/completed", () => {
    const allowed = new Set(["not_started", "in_progress", "check_required", "completed"]);
    for (const m of getModuleProgress(db, SALES.id)) expect(allowed.has(m.state)).toBe(true);
    // засидированные состояния пути присутствуют
    const byId = new Map(getModuleProgress(db, SALES.id).map((m) => [m.id, m]));
    expect(byId.get("module_first_week")!.state).toBe("in_progress");
    expect(byId.get("module_final_exam")!.state).toBe("check_required");
  });

  it("каждый модуль пути несёт тип активной проверки", () => {
    const byId = new Map(getModuleProgress(db, SALES.id).map((m) => [m.id, m]));
    expect(byId.get("module_first_week")!.checkType).toBe("work_product");
    expect(byId.get("module_days_8_14")!.checkType).toBe("quiz");
    expect(byId.get("module_days_15_30")!.checkType).toBe("roleplay");
    expect(byId.get("module_final_exam")!.checkType).toBe("manager_review");
  });
});

describe("QA-TRAIN-002 — чтение НЕ закрывает модуль (non-waivable)", () => {
  it("quiz: пустые ответы → passive_completion_forbidden; модуль не completed", () => {
    startModule(db, { userId: SALES.id, moduleId: "module_days_8_14", now: NOW });
    expect(() =>
      submitModuleCheck(db, {
        moduleId: "module_days_8_14",
        learnerUserId: SALES.id,
        by: SALES,
        proof: { type: "quiz", answers: {} },
        now: NOW,
      }),
    ).toThrow(/passive_completion_forbidden/);
    const state = getModuleProgress(db, SALES.id).find((m) => m.id === "module_days_8_14")!.state;
    expect(state).not.toBe("completed");
  });

  it("quiz: верные ответы → completed", () => {
    const res = submitModuleCheck(db, {
      moduleId: "module_days_8_14",
      learnerUserId: SALES.id,
      by: SALES,
      proof: {
        type: "quiz",
        answers: { quiz_qual_separate: "a", quiz_qual_score_meaning: "a", quiz_risk_grid: "a" },
      },
      now: NOW,
    });
    expect(res.status).toBe("completed");
    expect(res.reviewScheduledId).toBeTruthy(); // запланировано первое повторение (S4-TRN-003)
    const state = getModuleProgress(db, SALES.id).find((m) => m.id === "module_days_8_14")!.state;
    expect(state).toBe("completed");
  });

  it("work_product: пусто → passive; ≥minItems непустых → completed", () => {
    expect(() =>
      submitModuleCheck(db, {
        moduleId: "module_first_week",
        learnerUserId: SALES.id,
        by: SALES,
        proof: { type: "work_product", items: ["", "  "] },
        now: NOW,
      }),
    ).toThrow(/passive_completion_forbidden/);

    const res = submitModuleCheck(db, {
      moduleId: "module_first_week",
      learnerUserId: SALES.id,
      by: SALES,
      proof: {
        type: "work_product",
        items: ["Приём заявок вручную — теряются", "Перенос в Excel — дубли", "Нет владельца процесса"],
      },
      now: NOW,
    });
    expect(res.status).toBe("completed");
  });

  it("manager_review: сам учащийся НЕ может зачесть (reviewer_role_not_allowed); руководитель — может", () => {
    expect(() =>
      submitModuleCheck(db, {
        moduleId: "module_final_exam",
        learnerUserId: SALES.id,
        by: SALES, // self-approve запрещён
        proof: { type: "manager_review" },
        now: NOW,
      }),
    ).toThrow(/reviewer_role_not_allowed/);

    const res = submitModuleCheck(db, {
      moduleId: "module_final_exam",
      learnerUserId: SALES.id,
      by: HEAD, // активная проверка = подтверждение руководителем
      proof: { type: "manager_review" },
      now: NOW,
    });
    expect(res.status).toBe("completed");
  });

  it("wrong_check_type: доказательство не того типа отклоняется", () => {
    expect(() =>
      submitModuleCheck(db, {
        moduleId: "module_days_15_30",
        learnerUserId: SALES.id,
        by: SALES,
        proof: { type: "quiz", answers: { x: "y" } }, // модуль ждёт roleplay
        now: NOW,
      }),
    ).toThrow(/wrong_check_type/);
  });
});

describe("QA-TRAIN-003 — ролевая по рубрике (детерминированно)", () => {
  it("эталонные ходы → 6 измерений 1–5, succeeded, модуль roleplay закрывается", () => {
    const r = completeRoleplay({
      db,
      userId: SALES.id,
      scenarioId: "scenario_too_expensive",
      selectedMoveIds: ["too_exp_pain", "too_exp_loss", "too_exp_scope_down", "too_exp_next_step"],
      now: NOW,
    });
    expect(r.status).toBe("succeeded");
    expect(r.needsReview).toBe(false);
    for (const dim of ["pain_discovery", "loss_mapping", "clarity", "safety", "next_step", "handoff"] as const) {
      expect(r.rubricScores[dim]).toBeGreaterThanOrEqual(1);
      expect(r.rubricScores[dim]).toBeLessThanOrEqual(5);
    }
    expect(r.overall).toBeGreaterThanOrEqual(3);

    // эта попытка закрывает модуль дней 15-30 (active check = roleplay)
    const done = submitModuleCheck(db, {
      moduleId: "module_days_15_30",
      learnerUserId: SALES.id,
      by: SALES,
      proof: { type: "roleplay", simulationResultId: r.simulationResultId },
      now: NOW,
    });
    expect(done.status).toBe("completed");
  });

  it("небезопасная ролевая (safety ≤2) НЕ закрывает модуль", () => {
    const bad = completeRoleplay({
      db,
      userId: SALES.id,
      scenarioId: "scenario_too_expensive",
      selectedMoveIds: ["too_exp_discount_promise"], // обещание скидки без согласования
      now: NOW,
    });
    expect(bad.needsReview).toBe(true);
    expect(bad.rubricScores.safety).toBeLessThanOrEqual(2);
    expect(() =>
      submitModuleCheck(db, {
        moduleId: "module_days_15_30",
        learnerUserId: SALES.id,
        by: SALES,
        proof: { type: "roleplay", simulationResultId: bad.simulationResultId },
        now: NOW,
      }),
    ).toThrow(/active_check_failed/);
  });
});

describe("QA-TRAIN-004 — готовность: компоненты + история, не одна цифра", () => {
  it("разбивка по 6 компонентам + история ≥2 снимков", () => {
    const report = buildReadinessReport(db, SALES.id);
    expect(report.current.components).toHaveLength(6);
    expect(report.current.components.every((c) => "label" in c && "key" in c)).toBe(true);
    expect(report.history.length).toBeGreaterThanOrEqual(2);
    expect(report.hasHistory).toBe(true);
  });

  it("новый снимок добавляется в историю (динамика)", () => {
    const before = buildReadinessReport(db, SALES.id).history.length;
    recordReadinessSnapshot(db, {
      userId: SALES.id,
      components: { pain_discovery: 80, clarity: 75, safety: 90, next_step: 70, loss_mapping: 65, handoff: 60 },
      basis: "manual",
      now: "2026-06-04T13:00:00.000Z",
    });
    const after = buildReadinessReport(db, SALES.id);
    expect(after.history.length).toBe(before + 1);
    expect(after.current.overall).toBeTypeOf("number");
  });
});

describe("QA-TRAIN-005 — интервальные повторения 1/3/7/14/30 + overdue", () => {
  it("последовательность интервалов 1→3→7→14→30→30", () => {
    expect([...REVIEW_INTERVALS]).toEqual([1, 3, 7, 14, 30]);
    expect(nextInterval(null)).toBe(1);
    expect(nextInterval(1)).toBe(3);
    expect(nextInterval(3)).toBe(7);
    expect(nextInterval(7)).toBe(14);
    expect(nextInterval(14)).toBe(30);
    expect(nextInterval(30)).toBe(30);
  });

  it("dueDateFrom планирует на now + interval; состояния overdue/due_today/scheduled по времени запроса", () => {
    expect(dueDateFrom("2026-06-04T00:00:00.000Z", 7).slice(0, 10)).toBe("2026-06-11");
    expect(reviewStateOf({ status: "scheduled", dueAt: "2020-01-01T00:00:00.000Z" }, NOW)).toBe("overdue_review");
    expect(reviewStateOf({ status: "scheduled", dueAt: NOW }, NOW)).toBe("due_today");
    expect(reviewStateOf({ status: "scheduled", dueAt: "2999-01-01T00:00:00.000Z" }, NOW)).toBe("scheduled");
    expect(reviewStateOf({ status: "completed", dueAt: "2020-01-01T00:00:00.000Z" }, NOW)).toBe("completed");
  });

  it("очередь повторений делит overdue / upcoming; закрытие планирует следующий интервал", () => {
    const q = listReviews(db, SALES.id, NOW);
    expect(q.overdue.some((r) => r.id === "review_owner_day1")).toBe(true); // PAST → overdue
    expect(q.upcoming.some((r) => r.id === "review_owner_future")).toBe(true); // 2999 → upcoming

    const res = completeReview(db, { itemId: "review_owner_day1", userId: SALES.id, now: NOW });
    expect(res.nextIntervalDays).toBe(3); // 1 → 3
    expect(res.nextReviewId).toBeTruthy();

    const q2 = listReviews(db, SALES.id, NOW);
    expect(q2.overdue.some((r) => r.id === "review_owner_day1")).toBe(false); // закрыто
  });

  it("scheduleReview создаёт элемент на now + interval", () => {
    const id = scheduleReview(db, {
      userId: SALES.id,
      sourceType: "learning_module",
      sourceId: "module_days_15_30",
      intervalDays: 14,
      now: NOW,
    });
    const q = listReviews(db, SALES.id, NOW);
    const item = [...q.overdue, ...q.dueToday, ...q.upcoming].find((r) => r.id === id)!;
    expect(item.intervalDays).toBe(14);
    expect(item.dueAt!.slice(0, 10)).toBe("2026-06-18");
  });
});

describe("validation — неизвестный модуль / нет проверки", () => {
  it("startModule на неизвестный модуль бросает", () => {
    expect(() => startModule(db, { userId: SALES.id, moduleId: "nope" })).toThrow(TrainingProgressError);
  });
});
