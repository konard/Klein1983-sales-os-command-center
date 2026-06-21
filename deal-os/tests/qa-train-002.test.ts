import { existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, count, eq } from "drizzle-orm";
import { createDb, type Db, type DbConnection } from "../src/db/client";
import { resetDatabase } from "../src/db/reset";
import { analyticsEvents, auditLogs, users } from "../src/db/schema";
import { runSeed } from "../src/seed/seed";
import { evaluateOnboarding } from "../src/training/onboarding-check";
import { completeOnboarding } from "../src/training/onboarding-service";
import { ALL_QUIZ_ITEMS, GLOSSARY_ITEMS } from "../src/training/content";

// QA-TRAIN-002 (Ф2, AC4) — Day-1 active-check: ЧТЕНИЕ НЕ завершает (passive forbidden, negative);
// пройденная проверка выставляет onboarding_completed=true через central write helper (audit+analytics).

const DB_PATH = join(tmpdir(), `dealos-qa-train-002-${process.pid}.db`);
let db: Db;
let conn: DbConnection;

/** Полностью верная отправка (все glossary + exam с правильным answerKey). */
function correctAnswers(): Record<string, string> {
  return Object.fromEntries(ALL_QUIZ_ITEMS.map((q) => [q.id, q.answerKey]));
}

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

const flagOf = (id: string) =>
  db.select({ f: users.onboardingCompleted }).from(users).where(eq(users.id, id)).all()[0].f;

describe("QA-TRAIN-002 — passive completion forbidden (negative, REQ-TRAIN-002)", () => {
  it("пустая отправка («прочитал») НЕ проходит проверку", () => {
    const r = evaluateOnboarding({ answers: {} });
    expect(r.passed).toBe(false);
    expect(r.reason).toBe("passive_completion_forbidden");
  });

  it("частично/неверно отвеченная отправка НЕ проходит (active_check_failed)", () => {
    const onlyGlossary = Object.fromEntries(GLOSSARY_ITEMS.map((q) => [q.id, q.answerKey]));
    const r = evaluateOnboarding({ answers: onlyGlossary }); // exam не отвечен
    expect(r.glossaryPassed).toBe(true);
    expect(r.examPassed).toBe(false);
    expect(r.passed).toBe(false);
    expect(r.reason).toBe("active_check_failed");
  });

  it("полностью верная отправка проходит", () => {
    const r = evaluateOnboarding({ answers: correctAnswers() });
    expect(r.passed).toBe(true);
    expect(r.reason).toBeNull();
    expect(r.correct).toBe(r.total);
  });
});

describe("QA-TRAIN-002 — completeOnboarding выставляет флаг только при зачёте", () => {
  const NEW_USER = "user_sales_other"; // seed: онбординг не пройден (флаг 0)

  it("стартовое состояние нового менеджера: флаг = 0", () => {
    expect(flagOf(NEW_USER)).toBe(0);
  });

  it("пассивная отправка НЕ меняет флаг и ничего не пишет в audit", () => {
    const before = db.select({ c: count() }).from(auditLogs).where(eq(auditLogs.action, "onboarding_completed")).all()[0].c;
    const res = completeOnboarding(db, NEW_USER, { answers: {} });
    expect(res.ok).toBe(false);
    expect(res.onboardingCompleted).toBe(false);
    expect(flagOf(NEW_USER)).toBe(0); // гейт остаётся закрытым
    const after = db.select({ c: count() }).from(auditLogs).where(eq(auditLogs.action, "onboarding_completed")).all()[0].c;
    expect(after).toBe(before);
  });

  it("пройденный active-check выставляет флаг=1 и пишет audit + analytics", () => {
    const res = completeOnboarding(db, NEW_USER, { answers: correctAnswers() });
    expect(res.ok).toBe(true);
    expect(res.onboardingCompleted).toBe(true);
    expect(flagOf(NEW_USER)).toBe(1);

    const audit = db
      .select()
      .from(auditLogs)
      .where(and(eq(auditLogs.action, "onboarding_completed"), eq(auditLogs.entityId, NEW_USER)))
      .all();
    expect(audit.length).toBe(1);
    expect(audit[0].entityType).toBe("user");

    const events = db
      .select()
      .from(analyticsEvents)
      .where(and(eq(analyticsEvents.eventName, "onboarding_completed"), eq(analyticsEvents.userId, NEW_USER)))
      .all();
    expect(events.length).toBe(1);
  });

  it("повторный вызов идемпотентен: флаг остаётся 1, без второго audit", () => {
    const res = completeOnboarding(db, NEW_USER, { answers: correctAnswers() });
    expect(res.ok).toBe(true);
    expect(flagOf(NEW_USER)).toBe(1);
    const audit = db
      .select({ c: count() })
      .from(auditLogs)
      .where(and(eq(auditLogs.action, "onboarding_completed"), eq(auditLogs.entityId, NEW_USER)))
      .all()[0].c;
    expect(audit).toBe(1); // не задвоился
  });

  it("несуществующий пользователь → user_not_found, без записи", () => {
    const res = completeOnboarding(db, "user_ghost", { answers: correctAnswers() });
    expect(res.ok).toBe(false);
    expect(res.reason).toBe("user_not_found");
  });
});
