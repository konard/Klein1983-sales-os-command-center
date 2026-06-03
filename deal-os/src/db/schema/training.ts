// S0-FND-003 — training/readiness fixtures-таблицы (Architecture Data Spec §7.4).
// Закрывают требование AC2 «seed покрывает training/readiness fixtures» и блок «обучение/ревью
// к выполнению» в «Сводке дня» (learning_progress.next_review_at / scheduled_review_items.due_at).
// Полный §7.4 набор — чтобы Sprint 1 (training-entry слайс) не требовал доп. миграции.

import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { users } from "./domain";

const now = sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`;

/** learning_modules — 30-дневные обучающие юниты. */
export const learningModules = sqliteTable(
  "learning_modules",
  {
    id: text("id").primaryKey(),
    title: text("title").notNull(),
    dayNumber: integer("day_number"),
    moduleType: text("module_type"),
    status: text("status").notNull().default("active"),
    sourceEntryId: text("source_entry_id"),
    requiredScore: integer("required_score"),
    tagsJson: text("tags_json"),
    createdAt: text("created_at").notNull().default(now),
    updatedAt: text("updated_at").notNull().default(now),
  },
  (t) => [
    index("idx_modules_day").on(t.dayNumber),
    index("idx_modules_status").on(t.status),
  ],
);

/** quiz_items — активные проверки/глоссарные тесты. */
export const quizItems = sqliteTable(
  "quiz_items",
  {
    id: text("id").primaryKey(),
    moduleId: text("module_id").references(() => learningModules.id),
    question: text("question").notNull(),
    answerKey: text("answer_key"),
    rubricJson: text("rubric_json"),
    status: text("status").notNull().default("active"),
    createdAt: text("created_at").notNull().default(now),
    updatedAt: text("updated_at").notNull().default(now),
  },
  (t) => [index("idx_quiz_module").on(t.moduleId)],
);

/** learning_progress — прогресс пользователя по модулю. */
export const learningProgress = sqliteTable(
  "learning_progress",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    moduleId: text("module_id")
      .notNull()
      .references(() => learningModules.id),
    status: text("status").notNull().default("not_started"),
    score: integer("score"),
    attemptCount: integer("attempt_count").notNull().default(0),
    completedAt: text("completed_at"),
    nextReviewAt: text("next_review_at"),
    createdAt: text("created_at").notNull().default(now),
    updatedAt: text("updated_at").notNull().default(now),
  },
  (t) => [
    index("idx_progress_user_status").on(t.userId, t.status),
    index("idx_progress_next_review").on(t.nextReviewAt),
  ],
);

/** scheduled_review_items — очередь интервального повторения. */
export const scheduledReviewItems = sqliteTable(
  "scheduled_review_items",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    sourceType: text("source_type"),
    sourceId: text("source_id"),
    dueAt: text("due_at"),
    status: text("status").notNull().default("scheduled"),
    reviewIntervalDays: integer("review_interval_days"),
    completedAt: text("completed_at"),
    createdAt: text("created_at").notNull().default(now),
    updatedAt: text("updated_at").notNull().default(now),
  },
  (t) => [
    index("idx_reviews_user_due").on(t.userId, t.dueAt),
    index("idx_reviews_status").on(t.status),
  ],
);

/** roleplay_scenarios — сценарии продаж-симуляций. */
export const roleplayScenarios = sqliteTable(
  "roleplay_scenarios",
  {
    id: text("id").primaryKey(),
    title: text("title").notNull(),
    scenarioType: text("scenario_type"),
    difficultyLevel: text("difficulty_level"),
    promptContext: text("prompt_context"),
    rubricJson: text("rubric_json"),
    status: text("status").notNull().default("active"),
    sourceEntryId: text("source_entry_id"),
    createdAt: text("created_at").notNull().default(now),
    updatedAt: text("updated_at").notNull().default(now),
  },
  (t) => [
    index("idx_scenarios_type").on(t.scenarioType),
    index("idx_scenarios_status").on(t.status),
  ],
);

/** simulation_results — попытки role-play. */
export const simulationResults = sqliteTable(
  "simulation_results",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    scenarioId: text("scenario_id").references(() => roleplayScenarios.id),
    dealId: text("deal_id"),
    aiActionLogId: text("ai_action_log_id"),
    status: text("status").notNull().default("draft"),
    scorePainDiscovery: integer("score_pain_discovery"),
    scoreLossMapping: integer("score_loss_mapping"),
    scoreClarity: integer("score_clarity"),
    scoreSafety: integer("score_safety"),
    scoreNextStep: integer("score_next_step"),
    scoreHandoff: integer("score_handoff"),
    overallScore: integer("overall_score"),
    feedbackSummary: text("feedback_summary"),
    missedOpportunitiesJson: text("missed_opportunities_json"),
    nextDrillId: text("next_drill_id"),
    createdAt: text("created_at").notNull().default(now),
    updatedAt: text("updated_at").notNull().default(now),
  },
  (t) => [
    index("idx_sim_user_created").on(t.userId, t.createdAt),
    index("idx_sim_scenario").on(t.scenarioId),
    index("idx_sim_overall").on(t.overallScore),
  ],
);

/** readiness_snapshots — производная история готовности (объяснимый score). */
export const readinessSnapshots = sqliteTable(
  "readiness_snapshots",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    score: integer("score"),
    painDiscoveryScore: integer("pain_discovery_score"),
    lossMappingScore: integer("loss_mapping_score"),
    clarityScore: integer("clarity_score"),
    safetyScore: integer("safety_score"),
    nextStepScore: integer("next_step_score"),
    handoffScore: integer("handoff_score"),
    dealHygieneScore: integer("deal_hygiene_score"),
    sourceMetricsJson: text("source_metrics_json"),
    createdAt: text("created_at").notNull().default(now),
    updatedAt: text("updated_at").notNull().default(now),
  },
  (t) => [
    index("idx_readiness_user_created").on(t.userId, t.createdAt),
    index("idx_readiness_score").on(t.score),
  ],
);
