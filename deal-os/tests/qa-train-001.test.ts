import { existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { count, eq } from "drizzle-orm";
import { createDb, type Db, type DbConnection } from "../src/db/client";
import { resetDatabase } from "../src/db/reset";
import { learningModules, quizItems, users } from "../src/db/schema";
import manifest from "../src/seed/seed-fixture-manifest.v1.json";
import { runSeed } from "../src/seed/seed";
import {
  ALL_QUIZ_ITEMS,
  GLOSSARY_ITEMS,
  EXAM_ITEMS,
  MODULE_DAY1,
  MODULE_GLOSSARY,
  MODULE_READINESS_EXAM,
  SEEDED_MODULES,
} from "../src/training/content";
import { PATH_QUIZ_ITEMS } from "../src/training/path-content";

// QA-TRAIN-001 (Ф2, AC3) — seeded training-контент входа: Day 1 / glossary / readiness-exam /
// скелет 30-day path засидированы БЕЗ зависимости от Knowledge Library; fixture-ID = manifest.

const DB_PATH = join(tmpdir(), `dealos-qa-train-001-${process.pid}.db`);
let db: Db;
let conn: DbConnection;

beforeAll(() => {
  for (const s of ["", "-wal", "-shm"]) if (existsSync(DB_PATH + s)) rmSync(DB_PATH + s);
  resetDatabase(DB_PATH);
  const c = createDb(DB_PATH);
  db = c.db;
  conn = c.conn;
  runSeed(db);
});

afterAll(() => {
  conn?.close();
  for (const s of ["", "-wal", "-shm"]) if (existsSync(DB_PATH + s)) rmSync(DB_PATH + s);
});

describe("QA-TRAIN-001 — seeded training-контент (AC3)", () => {
  it("30-day path засидирован: Day 1 + glossary + exam + горизонт (8 модулей контента)", () => {
    const rows = db.select({ id: learningModules.id }).from(learningModules).all();
    const ids = rows.map((r) => r.id);
    for (const m of SEEDED_MODULES) expect(ids).toContain(m.id);
    // ключевые узлы входа присутствуют
    for (const id of [MODULE_DAY1, MODULE_GLOSSARY, MODULE_READINESS_EXAM, "module_first_week", "module_days_8_14", "module_days_15_30"]) {
      expect(ids).toContain(id);
    }
  });

  it("активные проверки (glossary + exam) засидированы с answerKey и вариантами", () => {
    const rows = db.select().from(quizItems).all();
    // S4-TRN-001: набор расширен квизами пути (дни 8-14) сверх онбординг-набора.
    expect(rows.length).toBe(ALL_QUIZ_ITEMS.length + PATH_QUIZ_ITEMS.length);
    for (const q of ALL_QUIZ_ITEMS) {
      const row = rows.find((r) => r.id === q.id);
      expect(row, `quiz ${q.id} засижен`).toBeTruthy();
      expect(row!.answerKey).toBe(q.answerKey);
      const rubric = JSON.parse(row!.rubricJson ?? "{}") as { kind: string; options: unknown[] };
      expect(rubric.options.length).toBeGreaterThanOrEqual(2);
    }
    // подмножество REQ-TRAIN-001: и glossary, и exam присутствуют
    expect(rows.filter((r) => r.moduleId === MODULE_GLOSSARY).length).toBe(GLOSSARY_ITEMS.length);
    expect(rows.filter((r) => r.moduleId === MODULE_READINESS_EXAM).length).toBe(EXAM_ITEMS.length);
  });

  it("fixture-ID training-контента совпадают с Seed Fixture Manifest v1 (parity)", () => {
    const moduleIds = db.select({ id: learningModules.id }).from(learningModules).all().map((r) => r.id);
    const quizIds = db.select({ id: quizItems.id }).from(quizItems).all().map((r) => r.id);
    const seeded = new Set([...moduleIds, ...quizIds]);
    const trainingManifestIds = manifest.fixtures
      .filter((f) => f.entity === "learning_module" || f.entity === "quiz_item")
      .map((f) => f.id);
    expect(trainingManifestIds.length).toBeGreaterThan(0);
    for (const id of trainingManifestIds) expect(seeded.has(id)).toBe(true);
  });

  it("manifest-required training fixtures реально присутствуют в БД (manifest ⊆ seeded)", () => {
    expect(db.select({ c: count() }).from(learningModules).where(eq(learningModules.id, MODULE_GLOSSARY)).all()[0].c).toBe(1);
    expect(db.select({ c: count() }).from(quizItems).where(eq(quizItems.id, "quiz_exam_next_step")).all()[0].c).toBe(1);
  });

  it("seed выставил onboarding_completed: owner=онбордженный, other=новый", () => {
    const owner = db.select({ f: users.onboardingCompleted }).from(users).where(eq(users.id, "user_sales_owner")).all()[0];
    const other = db.select({ f: users.onboardingCompleted }).from(users).where(eq(users.id, "user_sales_other")).all()[0];
    expect(owner.f).toBe(1);
    expect(other.f).toBe(0);
  });
});
