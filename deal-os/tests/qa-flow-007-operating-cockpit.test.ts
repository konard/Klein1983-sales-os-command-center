// S4-QA-001 (Sprint 4 / M5, AC14) — operating-cockpit E2E «один день менеджера» от ЧИСТОГО reset
// (db:reset→db:seed, БЕЗ ручных правок БД). Сводит три модуля M5 (Сводка дня + Тренажёрный зал +
// База знаний) в один нарратив и доказывает СВОДНЫЙ exit-gate M5 (Roadmap §9 + §11 non-waivable):
//  1. Открыть Сводку дня → приоритеты с причиной/действием/ответственным/сроком (карточка «без
//     действия» запрещена) + очереди писем/готовности КП/обучения.
//  2. Закрыть активную проверку обучения — НЕ чтением (пустое доказательство отклоняется).
//  3. Предложить запись в Базу знаний — остаётся review_requested, НЕ одобряется само; guard КП её
//     не пускает (только approved источник).
//  4. История готовности обновилась после практики.
//  5. Доска пересобирается из реального состояния (закрытое повторение уходит из очереди).
// Срез: QA-TC-001..005, QA-TRAIN-001/002, QA-LIB-003, QA-RB-005/008 в одном прогоне.

import { existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb, type Db, type DbConnection } from "../src/db/client";
import { resetDatabase } from "../src/db/reset";
import { runSeed } from "../src/seed/seed";
import { loadCurrentUser } from "../src/auth/current-user";
import { buildTodayBoard } from "../src/today/today-service";
import { startModule, submitModuleCheck, getModuleProgress } from "../src/training/progress-service";
import { completeRoleplay } from "../src/training/roleplay-service";
import { buildReadinessReport } from "../src/training/readiness-history";
import { completeReview } from "../src/training/spaced-review";
import { suggestLibraryEntry, isLibraryEntryApproved, getApprovedLibraryText } from "../src/library/library-service";

const DB_PATH = join(tmpdir(), `dealos-cockpit-${process.pid}.db`);
const NOW = "2026-06-04T12:00:00.000Z";
const cleanup = () => {
  for (const s of ["", "-wal", "-shm"]) if (existsSync(DB_PATH + s)) rmSync(DB_PATH + s);
};
let db: Db;
let conn: DbConnection;

const OWNER = { id: "user_sales_owner", role: "sales_manager" as const };

beforeAll(() => {
  cleanup();
  resetDatabase(DB_PATH); // ЧИСТЫЙ reset
  const c = createDb(DB_PATH);
  db = c.db;
  conn = c.conn;
  runSeed(db); // seed без ручных правок
});
afterAll(() => {
  conn?.close();
  cleanup();
});

const user = () => loadCurrentUser(db, OWNER.id)!;

describe("Шаг 1 — Сводка дня: приоритеты с причиной/действием/ответственным/сроком", () => {
  it("доска несёт приоритеты, и КАЖДАЯ карточка имеет непустые reason+action (no-action запрещён)", () => {
    const board = buildTodayBoard(db, user(), NOW);
    expect(board.totalCards).toBeGreaterThan(0);
    const kinds = new Set(board.widgets.map((w) => w.kind));
    expect(kinds.has("risk_alert")).toBe(true);
    expect(kinds.has("active_deal")).toBe(true);
    for (const c of board.widgets.flatMap((w) => w.cards)) {
      expect(c.reason.trim().length).toBeGreaterThan(0);
      expect(c.action.trim().length).toBeGreaterThan(0);
    }
  });

  it("очереди: письма по ритму, готовность КП разделена, обучение с просрочкой/пробелом", () => {
    const board = buildTodayBoard(db, user(), NOW);
    expect(board.emailQueue.groups.map((g) => g.stage)).toEqual(["day_0", "day_2_3", "day_7", "overdue", "dormant"]);
    expect(board.proposalQueue.approvalPending.length + board.proposalQueue.blocked.length).toBeGreaterThan(0);
    expect(board.trainingQueue.counts.overdue).toBeGreaterThanOrEqual(1);
    expect(board.trainingQueue.counts.gaps).toBeGreaterThanOrEqual(1);
  });
});

describe("Шаг 2 — обучение закрывается активной проверкой, НЕ чтением (non-waivable)", () => {
  it("пустое доказательство → passive_completion_forbidden; модуль не completed", () => {
    startModule(db, { userId: OWNER.id, moduleId: "module_days_8_14", now: NOW });
    expect(() =>
      submitModuleCheck(db, {
        moduleId: "module_days_8_14",
        learnerUserId: OWNER.id,
        by: OWNER,
        proof: { type: "quiz", answers: {} },
        now: NOW,
      }),
    ).toThrow(/passive_completion_forbidden/);
    const state = getModuleProgress(db, OWNER.id).find((m) => m.id === "module_days_8_14")!.state;
    expect(state).not.toBe("completed");
  });

  it("валидная активная проверка (верный тест) → completed + запланировано повторение", () => {
    const res = submitModuleCheck(db, {
      moduleId: "module_days_8_14",
      learnerUserId: OWNER.id,
      by: OWNER,
      proof: { type: "quiz", answers: { quiz_qual_separate: "a", quiz_qual_score_meaning: "a", quiz_risk_grid: "a" } },
      now: NOW,
    });
    expect(res.status).toBe("completed");
    expect(res.reviewScheduledId).toBeTruthy();
  });
});

describe("Шаг 3 — предложение в Базу знаний остаётся suggested (нет авто-одобрения, guard КП держит)", () => {
  it("suggestLibraryEntry → review_requested; не approved; guard КП не пускает", () => {
    const { entryId } = suggestLibraryEntry(db, {
      by: OWNER,
      category: "offer",
      title: "Уточнённая формулировка оффера",
      body: "Помогаем не терять входящие заявки и ускоряем первый ответ — на пилоте.",
      assignedToUserId: "user_content_owner",
    });
    expect(isLibraryEntryApproved(db, entryId)).toBe(false); // авто-одобрения нет (QA-LIB-003/QA-RB-005)
    expect(getApprovedLibraryText(db, entryId)).toBeUndefined(); // guard КП: неодобрённый источник недоступен
  });
});

describe("Шаг 4 — история готовности обновилась после практики", () => {
  it("ролевая по рубрике (детерминированно) → история готовности пополнилась снимком", () => {
    const before = buildReadinessReport(db, OWNER.id).history.length;
    const rp = completeRoleplay({
      db,
      userId: OWNER.id,
      scenarioId: "scenario_too_expensive",
      selectedMoveIds: ["too_exp_pain", "too_exp_loss", "too_exp_scope_down", "too_exp_next_step"],
      now: NOW,
    });
    expect(rp.status).toBe("succeeded"); // эталонные ходы → succeeded (не needs_review)
    const after = buildReadinessReport(db, OWNER.id);
    expect(after.history.length).toBeGreaterThan(before); // практика обновила историю
    expect(after.hasHistory).toBe(true);
    // объяснимо: разбивка по 6 компонентам, не одна цифра
    expect(after.current.components).toHaveLength(6);
  });
});

describe("Шаг 5 — доска пересобирается из реального состояния", () => {
  it("закрытие просроченного повторения убирает его из очереди обучения Сводки", () => {
    const before = buildTodayBoard(db, user(), NOW);
    expect(before.trainingQueue.overdueReviews.map((r) => r.id)).toContain("review_owner_day1");

    completeReview(db, { itemId: "review_owner_day1", userId: OWNER.id, now: NOW });

    const after = buildTodayBoard(db, user(), NOW);
    expect(after.trainingQueue.overdueReviews.map((r) => r.id)).not.toContain("review_owner_day1");
  });
});
