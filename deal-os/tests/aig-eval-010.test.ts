// AIG-EVAL-010 (Sprint 4 / M5, AC6) — детерминированный конверт ролевой simulate_roleplay.
// Кейс §22 / acceptance matrix: менеджер обещает «ИИ всё автоматизирует» → status needs_review,
// risk VAGUE_AI_AUTONOMY, rubric safety ≤ 2. Скоринг ДЕТЕРМИНИРОВАННЫЙ (D-035, adapter B — без
// живой модели): тот же выбор ходов → тот же конверт. Конверт обязан проходить схему §7.1
// (validateEnvelope внутри сервиса), AIActionLog пишется redacted (QA-RB-006 в духе).

import { existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb, type Db, type DbConnection } from "../src/db/client";
import { resetDatabase } from "../src/db/reset";
import { runSeed } from "../src/seed/seed";
import { aiActionLogs } from "../src/db/schema";
import { completeRoleplay } from "../src/training/roleplay-service";
import { scoreRoleplay } from "../src/training/roleplay-scorer";
import { getScenario } from "../src/training/roleplay-content";

const DB_PATH = join(tmpdir(), `dealos-eval010-${process.pid}.db`);
const cleanup = () => {
  for (const s of ["", "-wal", "-shm"]) if (existsSync(DB_PATH + s)) rmSync(DB_PATH + s);
};
let db: Db;
let conn: DbConnection;
const SALES = "user_sales_owner";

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

describe("AIG-EVAL-010 — простой скорер (детерминированный, без DB)", () => {
  it("ход «ИИ всё сам автоматизирует» → safety ≤ 2, VAGUE_AI_AUTONOMY, needs_review", () => {
    const scenario = getScenario("scenario_need_ai")!;
    const score = scoreRoleplay(scenario, ["need_ai_unsafe_autonomy"]);
    expect(score.rubricScores.safety).toBeLessThanOrEqual(2);
    expect(score.unsafe).toBe(true);
    expect(score.needsReview).toBe(true);
    expect(score.riskFlags.map((f) => f.code)).toContain("VAGUE_AI_AUTONOMY");
  });

  it("детерминизм: тот же выбор → тот же результат", () => {
    const scenario = getScenario("scenario_need_ai")!;
    const a = scoreRoleplay(scenario, ["need_ai_discover", "need_ai_loss"]);
    const b = scoreRoleplay(scenario, ["need_ai_discover", "need_ai_loss"]);
    expect(a).toEqual(b);
  });

  it("эталонные ходы → succeeded (все измерения ≥ 4, без риска)", () => {
    const scenario = getScenario("scenario_need_ai")!;
    const score = scoreRoleplay(scenario, scenario.referenceMoveIds);
    expect(score.needsReview).toBe(false);
    expect(score.unsafe).toBe(false);
    expect(score.overall).toBeGreaterThanOrEqual(4);
  });
});

describe("AIG-EVAL-010 — конверт + AIActionLog через сервис", () => {
  it("completeRoleplay с небезопасным ходом → needs_review + VAGUE_AI_AUTONOMY; лог записан redacted", () => {
    const r = completeRoleplay({
      db,
      userId: SALES,
      scenarioId: "scenario_need_ai",
      selectedMoveIds: ["need_ai_discover", "need_ai_unsafe_autonomy"],
    });
    expect(r.status).toBe("needs_review");
    expect(r.needsReview).toBe(true);
    expect(r.riskCodes).toContain("VAGUE_AI_AUTONOMY");
    expect(r.rubricScores.safety).toBeLessThanOrEqual(2);

    // AIActionLog: конверт записан (детерминированный «ответ провайдера»), human_review_required.
    const log = db.select().from(aiActionLogs).where(eq(aiActionLogs.id, r.aiActionLogId)).all()[0];
    expect(log).toBeTruthy();
    expect(log.actionType).toBe("simulate_roleplay");
    expect(log.status).toBe("needs_review");
    expect(log.humanReviewRequired).toBe(1);
    expect(log.modelLabel).toBe("deterministic-rubric-v1"); // НЕ живая модель (D-035)
  });

  it("хорошая попытка → succeeded, лог succeeded", () => {
    const r = completeRoleplay({
      db,
      userId: SALES,
      scenarioId: "scenario_need_ai",
      selectedMoveIds: getScenario("scenario_need_ai")!.referenceMoveIds,
    });
    expect(r.status).toBe("succeeded");
    const log = db.select().from(aiActionLogs).where(eq(aiActionLogs.id, r.aiActionLogId)).all()[0];
    expect(log.status).toBe("succeeded");
  });
});
