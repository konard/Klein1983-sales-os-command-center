// Инфра-подмиграция (Ф2, pre-mortem P11) — создаётся ОТДЕЛЬНО и РАНЬШЕ доменных таблиц,
// чтобы потребители Ф4-Ф5 (audit/analytics/ai-log/seed-trace) не встали разом.
// Источник полей: Architecture Data Spec §7.6. Только инфра-таблицы — без FK на домен
// (actor_user_id/user_id/deal_id хранятся как TEXT-ссылки, не enforced FK: лог должен
// переживать удаление/архивацию сущности и не блокировать запись аудита).

import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

const now = sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`;

/** audit_logs — история человеческих/системных изменений (§7.6 / §11.2). */
export const auditLogs = sqliteTable(
  "audit_logs",
  {
    id: text("id").primaryKey(),
    actorUserId: text("actor_user_id"),
    actorType: text("actor_type").notNull().default("user"), // user | system | ai
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    oldValueSummary: text("old_value_summary"),
    newValueSummary: text("new_value_summary"),
    reason: text("reason"),
    requestId: text("request_id"),
    privacyClass: text("privacy_class").notNull().default("client_confidential"),
    createdAt: text("created_at").notNull().default(now),
  },
  (t) => [
    index("idx_audit_entity").on(t.entityType, t.entityId),
    index("idx_audit_actor").on(t.actorUserId),
    index("idx_audit_created").on(t.createdAt),
    index("idx_audit_privacy").on(t.privacyClass),
  ],
);

/** analytics_events — локальные продуктовые метрики (§7.6 / §11.3). Не уходят к третьим. */
export const analyticsEvents = sqliteTable(
  "analytics_events",
  {
    id: text("id").primaryKey(),
    eventName: text("event_name").notNull(),
    userId: text("user_id"),
    dealId: text("deal_id"),
    entityType: text("entity_type"),
    entityId: text("entity_id"),
    payloadJson: text("payload_json"),
    createdAt: text("created_at").notNull().default(now),
  },
  (t) => [
    index("idx_events_name_created").on(t.eventName, t.createdAt),
    index("idx_events_user").on(t.userId),
    index("idx_events_deal").on(t.dealId),
  ],
);

/** ai_action_logs — конверт каждого AI-действия (§7.6 / §11.1). Без raw-промптов/секретов. */
export const aiActionLogs = sqliteTable(
  "ai_action_logs",
  {
    id: text("id").primaryKey(),
    actionType: text("action_type").notNull(),
    userId: text("user_id"),
    dealId: text("deal_id"),
    entityType: text("entity_type"),
    entityId: text("entity_id"),
    status: text("status").notNull().default("created"),
    inputSummary: text("input_summary"),
    inputHash: text("input_hash"),
    outputSummary: text("output_summary"),
    outputJson: text("output_json"),
    confidence: integer("confidence"), // 0..100
    missingInputsJson: text("missing_inputs_json"),
    riskFlagsJson: text("risk_flags_json"),
    blockedReason: text("blocked_reason"),
    sourceContextJson: text("source_context_json"),
    humanReviewRequired: integer("human_review_required").notNull().default(0),
    humanApproved: integer("human_approved").notNull().default(0),
    approvedByUserId: text("approved_by_user_id"),
    modelLabel: text("model_label"),
    createdAt: text("created_at").notNull().default(now),
  },
  (t) => [
    index("idx_ai_logs_action_created").on(t.actionType, t.createdAt),
    index("idx_ai_logs_user").on(t.userId),
    index("idx_ai_logs_deal").on(t.dealId),
    index("idx_ai_logs_status").on(t.status),
    index("idx_ai_logs_review").on(t.humanReviewRequired),
  ],
);

/** seed_runs — трасса прогонов seed/import (§7.6). Пишет name/version/status (AC2). */
export const seedRuns = sqliteTable(
  "seed_runs",
  {
    id: text("id").primaryKey(),
    seedName: text("seed_name").notNull(),
    version: text("version").notNull(),
    status: text("status").notNull(), // succeeded | skipped | failed
    appliedByUserId: text("applied_by_user_id"),
    summary: text("summary"),
    createdAt: text("created_at").notNull().default(now),
  },
  (t) => [index("idx_seed_name_version").on(t.seedName, t.version)],
);
