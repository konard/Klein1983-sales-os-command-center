// S0-FND-004 — идемпотентный seed runner (npm run db:seed).
// Гарантии (AC2):
//  1. Двойной прогон без дублей — onConflictDoNothing по PRIMARY KEY (id).
//  2. seed_runs пишет name/version/status (succeeded на первом прогоне, skipped — когда вставок 0).
//  3. fixture-ID совпадают с Seed Fixture Manifest v1 — assertManifestParity падает при расхождении.
//  4. Покрыты training/readiness fixtures и блоки «Сводки дня»/«Сделок, требующих внимания» (см. fixtures.ts).

import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import type { SQLiteTable } from "drizzle-orm/sqlite-core";
import { count } from "drizzle-orm";
import type { Db } from "../db/client";
import { createDb, resolveDbPath } from "../db/client";
import { runMigrations } from "../db/migrate";
import {
  approvals,
  callReviews,
  coachingTasks,
  contacts,
  deals,
  deliveryNotes,
  discoveryNotes,
  followUpDrafts,
  handoffs,
  learningModules,
  learningProgress,
  libraryEntries,
  lossRows,
  manualChaosRows,
  proposalDrafts,
  proposalSections,
  quizItems,
  readinessSnapshots,
  riskScores,
  roleplayScenarios,
  scheduledReviewItems,
  seedRuns,
  teams,
  users,
} from "../db/schema";
import manifest from "./seed-fixture-manifest.v1.json";
import {
  approvalsSeed,
  callReviewsSeed,
  coachingTasksSeed,
  contactsSeed,
  dealsSeed,
  deliveryNotesSeed,
  discoveryNotesSeed,
  followUpDraftsSeed,
  handoffsSeed,
  learningModulesSeed,
  learningProgressSeed,
  libraryEntriesSeed,
  lossRowsSeed,
  manualChaosRowsSeed,
  proposalDraftsSeed,
  proposalSectionsSeed,
  quizItemsSeed,
  readinessSnapshotsSeed,
  riskScoresSeed,
  roleplayScenariosSeed,
  scheduledReviewItemsSeed,
  teamsSeed,
  usersSeed,
} from "./fixtures";

export const SEED_NAME = "sprint0_core_seed";
export const SEED_VERSION = manifest.version; // seed_run_phase8_v1

// Порядок ВСТАВКИ соблюдает FK (родители раньше детей).
const SEED_TABLES: { table: SQLiteTable; rows: Record<string, unknown>[] }[] = [
  { table: teams, rows: teamsSeed },
  { table: users, rows: usersSeed },
  { table: deals, rows: dealsSeed },
  { table: contacts, rows: contactsSeed },
  { table: discoveryNotes, rows: discoveryNotesSeed },
  { table: callReviews, rows: callReviewsSeed }, // FK: deal_id → deals, discovery_note_id → discovery_notes
  { table: manualChaosRows, rows: manualChaosRowsSeed },
  { table: lossRows, rows: lossRowsSeed }, // FK: deal_id → deals, manual_chaos_row_id → manual_chaos_rows
  { table: riskScores, rows: riskScoresSeed },
  { table: proposalDrafts, rows: proposalDraftsSeed },
  { table: proposalSections, rows: proposalSectionsSeed },
  { table: approvals, rows: approvalsSeed },
  { table: libraryEntries, rows: libraryEntriesSeed }, // FK: owner/suggested_by → users (после users)
  { table: followUpDrafts, rows: followUpDraftsSeed }, // FK: deal_id → deals, owner_user_id → users
  { table: learningModules, rows: learningModulesSeed },
  { table: quizItems, rows: quizItemsSeed }, // FK: quiz_items.module_id → learning_modules
  { table: roleplayScenarios, rows: roleplayScenariosSeed },
  { table: learningProgress, rows: learningProgressSeed },
  { table: scheduledReviewItems, rows: scheduledReviewItemsSeed },
  { table: readinessSnapshots, rows: readinessSnapshotsSeed },
  { table: handoffs, rows: handoffsSeed }, // FK: deal_id → deals (M7)
  { table: deliveryNotes, rows: deliveryNotesSeed }, // FK: handoff_id → handoffs, author → users
  { table: coachingTasks, rows: coachingTasksSeed }, // FK: assignee/creator → users, deal_id → deals
];

/** Все id, которые реально создаёт seed (по всем таблицам). */
function seededIds(): Set<string> {
  const ids = new Set<string>();
  for (const { rows } of SEED_TABLES) {
    for (const r of rows) ids.add(r.id as string);
  }
  return ids;
}

/**
 * Жёсткая сверка с манифестом (AC2): каждый канонический id (users + fixtures) ДОЛЖЕН
 * присутствовать среди создаваемых seed-строк. Падает на любом расхождении.
 */
export function assertManifestParity(): { checked: number } {
  const ids = seededIds();
  const required = [
    ...manifest.users.map((u) => u.id),
    ...manifest.fixtures.map((f) => f.id),
  ];
  const missing = required.filter((id) => !ids.has(id));
  if (missing.length > 0) {
    throw new Error(
      `[seed] fixture-ID не совпадают с манифестом ${SEED_VERSION}: отсутствуют ${missing.join(", ")}`,
    );
  }
  return { checked: required.length };
}

function totalFixtureRows(db: Db): number {
  let sum = 0;
  for (const { table } of SEED_TABLES) {
    const [{ c }] = db.select({ c: count() }).from(table).all();
    sum += c;
  }
  return sum;
}

export type SeedResult = {
  status: "succeeded" | "skipped";
  inserted: number;
  manifestChecked: number;
  version: string;
};

/** Идемпотентный прогон seed на переданном drizzle-клиенте. */
export function runSeed(db: Db): SeedResult {
  const { checked } = assertManifestParity();

  const before = totalFixtureRows(db);
  db.transaction((tx) => {
    for (const { table, rows } of SEED_TABLES) {
      if (rows.length === 0) continue;
      tx.insert(table).values(rows).onConflictDoNothing().run();
    }
  });
  const after = totalFixtureRows(db);
  const inserted = after - before;
  const status: SeedResult["status"] = inserted > 0 ? "succeeded" : "skipped";

  db.insert(seedRuns)
    .values({
      id: randomUUID(),
      seedName: SEED_NAME,
      version: SEED_VERSION,
      status,
      summary: `inserted=${inserted}, total=${after}, manifest_checked=${checked} (idempotent onConflictDoNothing)`,
    })
    .run();

  return { status, inserted, manifestChecked: checked, version: SEED_VERSION };
}

// CLI: tsx src/seed/seed.ts — мигрирует (если нужно) и сидирует БД по DB_PATH.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const path = resolveDbPath();
  runMigrations(path); // безопасно: миграции идемпотентны (drizzle отслеживает применённые)
  const { db, conn } = createDb(path);
  const res = runSeed(db);
  conn.close();
  console.log(
    `[db:seed] ${res.status}: inserted=${res.inserted}, manifest_checked=${res.manifestChecked}, version=${res.version} → ${path}`,
  );
}
