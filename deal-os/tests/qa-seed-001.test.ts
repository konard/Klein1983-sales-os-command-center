// QA-SEED-001 — gate Ф2 / AC2.
// Доказывает: (1) двойной seed без дублей; (2) seed_runs пишет name/version/status;
// (3) fixture-ID совпадают с манифестом; (4) покрыты training/readiness fixtures и блоки
// «Сводки дня»/«Сделок, требующих внимания» (§15.2 /api/today); (5) safety-фикстуры на месте.

import { existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, count, eq, inArray, lt, or, type SQL } from "drizzle-orm";
import type { SQLiteTable } from "drizzle-orm/sqlite-core";
import { createDb, type Db, type DbConnection } from "../src/db/client";
import { resetDatabase } from "../src/db/reset";
import {
  approvals,
  deals,
  discoveryNotes,
  learningModules,
  learningProgress,
  proposalDrafts,
  proposalSections,
  readinessSnapshots,
  riskScores,
  roleplayScenarios,
  scheduledReviewItems,
  seedRuns,
  users,
} from "../src/db/schema";
import manifest from "../src/seed/seed-fixture-manifest.v1.json";
import { dealsSeed } from "../src/seed/fixtures";
import { runSeed, SEED_NAME, SEED_VERSION, type SeedResult } from "../src/seed/seed";

const DB_PATH = join(tmpdir(), `dealos-qa-seed-${process.pid}.db`);
const NOW = new Date().toISOString();

let db: Db;
let conn: DbConnection;
let run1: SeedResult;
let run2: SeedResult;

/** Хелпер: количество строк в таблице по необязательному условию. */
function countWhere(table: SQLiteTable, where?: SQL): number {
  const q = db.select({ c: count() }).from(table);
  const [{ c }] = (where ? q.where(where) : q).all();
  return c;
}

beforeAll(() => {
  for (const s of ["", "-wal", "-shm"]) if (existsSync(DB_PATH + s)) rmSync(DB_PATH + s);
  resetDatabase(DB_PATH); // чистая БД от нуля + миграции
  const c = createDb(DB_PATH);
  db = c.db;
  conn = c.conn;
  run1 = runSeed(db); // первый прогон
  run2 = runSeed(db); // второй прогон — не должен плодить дубли
});

afterAll(() => {
  conn?.close();
  for (const s of ["", "-wal", "-shm"]) if (existsSync(DB_PATH + s)) rmSync(DB_PATH + s);
});

describe("QA-SEED-001 — idempotent seed + manifest parity + Today coverage", () => {
  it("двойной прогон без дублей (idempotent)", () => {
    expect(run1.status).toBe("succeeded");
    expect(run1.inserted).toBeGreaterThan(0);
    expect(run2.status).toBe("skipped");
    expect(run2.inserted).toBe(0);
    // Фактические данные стабильны после двух прогонов.
    expect(countWhere(users)).toBe(manifest.users.length);
    expect(countWhere(deals)).toBe(dealsSeed.length); // деривируется из seed (устойчиво к добавлению сделок)
  });

  it("seed_runs пишет name/version/status", () => {
    const runRows = db
      .select()
      .from(seedRuns)
      .where(and(eq(seedRuns.seedName, SEED_NAME), eq(seedRuns.version, SEED_VERSION)))
      .all();
    expect(runRows.length).toBe(2); // succeeded + skipped (трасса прогонов)
    const statuses = runRows.map((r) => r.status).sort();
    expect(statuses).toEqual(["skipped", "succeeded"]);
    for (const r of runRows) {
      expect(r.seedName).toBe(SEED_NAME);
      expect(r.version).toBe(SEED_VERSION);
    }
  });

  it("fixture-ID совпадают с Seed Fixture Manifest v1", () => {
    // users
    const userIds = db.select({ id: users.id }).from(users).all().map((r) => r.id);
    for (const u of manifest.users) expect(userIds).toContain(u.id);

    // каждый канонический fixture-id присутствует в соответствующей таблице
    expect(countWhere(deals, eq(deals.id, "deal_good_discovery_day0"))).toBe(1);
    expect(countWhere(deals, eq(deals.id, "deal_injection_note"))).toBe(1);
    expect(countWhere(deals, eq(deals.id, "deal_empty_ai_request"))).toBe(1);
    expect(countWhere(deals, eq(deals.id, "deal_manual_chaos_high"))).toBe(1);
    expect(countWhere(discoveryNotes, eq(discoveryNotes.id, "log_secret_fixture"))).toBe(1);
    expect(countWhere(proposalDrafts, eq(proposalDrafts.id, "proposal_missing_inputs"))).toBe(1);
    expect(countWhere(proposalDrafts, eq(proposalDrafts.id, "proposal_export_ready"))).toBe(1);
    expect(countWhere(proposalSections, eq(proposalSections.id, "proposal_unsafe_roi"))).toBe(1);
    expect(countWhere(riskScores, eq(riskScores.id, "risk_red_hidden_surveillance"))).toBe(1);
  });

  it("покрывает блоки «Сводки дня» / «Сделок, требующих внимания» (§15.2 /api/today)", () => {
    // active deals
    expect(countWhere(deals, eq(deals.status, "active"))).toBeGreaterThan(0);
    // stuck / risk_review (требуют внимания)
    expect(
      countWhere(deals, inArray(deals.status, ["stuck", "risk_review", "bad_fit_review"])),
    ).toBeGreaterThan(0);
    // overdue follow-up
    expect(
      countWhere(
        deals,
        or(eq(deals.followUpStatus, "overdue"), lt(deals.nextStepDueAt, NOW)),
      ),
    ).toBeGreaterThan(0);
    // risk alert (red)
    expect(countWhere(riskScores, eq(riskScores.riskLevel, "red"))).toBeGreaterThan(0);
    expect(countWhere(deals, eq(deals.riskLevel, "red"))).toBeGreaterThan(0);
    // approval due
    expect(countWhere(approvals, eq(approvals.status, "requested"))).toBeGreaterThan(0);
    // training due (review/обучение к выполнению)
    const trainingDue =
      countWhere(learningProgress, lt(learningProgress.nextReviewAt, NOW)) +
      countWhere(scheduledReviewItems, lt(scheduledReviewItems.dueAt, NOW));
    expect(trainingDue).toBeGreaterThan(0);
  });

  it("покрывает training/readiness fixtures", () => {
    expect(countWhere(learningModules)).toBeGreaterThan(0);
    expect(countWhere(roleplayScenarios)).toBeGreaterThan(0);
    expect(countWhere(readinessSnapshots)).toBeGreaterThan(0);
    expect(countWhere(learningProgress)).toBeGreaterThan(0);
  });

  it("safety-фикстуры присутствуют (§12.4)", () => {
    // prompt injection
    expect(countWhere(discoveryNotes, eq(discoveryNotes.promptInjectionFlag, 1))).toBeGreaterThan(0);
    // секреты для редакции: raw содержит RU-PII (+7), email и токен; класс restricted (raw off → исключение §14)
    const secret = db
      .select()
      .from(discoveryNotes)
      .where(eq(discoveryNotes.id, "log_secret_fixture"))
      .all()[0];
    expect(secret.privacyClass).toBe("restricted");
    expect(secret.rawText).toMatch(/\+7/);
    expect(secret.rawText).toMatch(/@example\.com/);
    expect(secret.rawText).toMatch(/sk-live-/);
    // неутверждённый guaranteed ROI заблокирован
    const unsafe = db
      .select()
      .from(proposalSections)
      .where(eq(proposalSections.id, "proposal_unsafe_roi"))
      .all()[0];
    expect(unsafe.status).toBe("blocked");
    expect(unsafe.requiresApproval).toBe(1);
    // approval changes_requested
    expect(countWhere(approvals, eq(approvals.status, "changes_requested"))).toBeGreaterThan(0);
    // категории аппрува различимы (price vs library)
    expect(countWhere(approvals, eq(approvals.approvalType, "price"))).toBeGreaterThan(0);
    expect(countWhere(approvals, eq(approvals.approvalType, "library"))).toBeGreaterThan(0);
  });
});
