// S0-FND-003 — доменная schema v0. Источник полей: Architecture Data Spec §7.2-§7.3.
// Объём v0 = таблицы из плана Ф2 (users, deals, contacts, discovery_notes, call_reviews,
// manual_chaos_rows, loss_rows, risk_scores, approvals) + teams (родитель users/deals) +
// proposal_drafts/proposal_sections (нужны для fixture-ID из манифеста). Остальные таблицы
// схемы (handoffs, follow_up_drafts, library_*, manager_*, export_logs) — вне scope Ф2.
//
// FK включены (foreign_keys=ON) внутри доменного графа; инфра-логи на домен НЕ ссылаются (см. infra.ts).

import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

const now = sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`;

/** teams — внутренняя команда/пилот-группа (§7.2). */
export const teams = sqliteTable(
  "teams",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    status: text("status").notNull().default("active"),
    createdAt: text("created_at").notNull().default(now),
    updatedAt: text("updated_at").notNull().default(now),
  },
  (t) => [index("idx_teams_status").on(t.status)],
);

/** users — пользователь/роль (§7.2). Роли — §5 route map. */
export const users = sqliteTable(
  "users",
  {
    id: text("id").primaryKey(),
    teamId: text("team_id").references(() => teams.id),
    name: text("name").notNull(),
    email: text("email"),
    role: text("role").notNull(), // sales_manager | head_of_sales | delivery | content_owner | admin | ...
    status: text("status").notNull().default("active"),
    // S1-TE-001/003 (Ф2) — мягкий разовый onboarding-гейт (S1-DEC-001): boolean, НЕ числовой порог.
    // false → новый менеджер ограничен входом /training; разовое прохождение Day-1 (active-check) → true навсегда.
    onboardingCompleted: integer("onboarding_completed").notNull().default(0),
    managerUserId: text("manager_user_id"),
    createdAt: text("created_at").notNull().default(now),
    updatedAt: text("updated_at").notNull().default(now),
  },
  (t) => [
    index("idx_users_team_role").on(t.teamId, t.role),
    index("idx_users_status").on(t.status),
  ],
);

/** deals — центральный объект сделки (§7.2). Поля для блоков «Сводки дня»/«Сделок, требующих
 *  внимания» (§15.2 /api/today): status, next_step_due_at, follow_up_status,
 *  proposal_readiness_status, risk_level. funnel_stage и status — раздельно (§9.1). */
export const deals = sqliteTable(
  "deals",
  {
    id: text("id").primaryKey(),
    teamId: text("team_id").references(() => teams.id),
    ownerUserId: text("owner_user_id")
      .notNull()
      .references(() => users.id),
    title: text("title").notNull(),
    companyName: text("company_name").notNull(),
    source: text("source"),
    funnelStage: text("funnel_stage").notNull().default("new_lead"),
    status: text("status").notNull().default("active"), // active|stuck|risk_review|bad_fit_review|dormant|won|lost|archived
    icpFit: text("icp_fit"),
    offerFit: text("offer_fit"),
    painSummary: text("pain_summary"),
    goalSummary: text("goal_summary"),
    processSummary: text("process_summary"),
    ownerOfProcess: text("owner_of_process"),
    economicBuyer: text("economic_buyer"),
    champion: text("champion"),
    stakeholdersJson: text("stakeholders_json"),
    urgency: text("urgency"),
    budgetStatus: text("budget_status"),
    technicalContext: text("technical_context"),
    dataSecurityNotes: text("data_security_notes"),
    proposedFirstStep: text("proposed_first_step"),
    qualificationScore: integer("qualification_score"),
    riskLevel: text("risk_level"), // green|yellow|red
    riskReasonsJson: text("risk_reasons_json"),
    nextStep: text("next_step"),
    nextStepOwner: text("next_step_owner"),
    nextStepDueAt: text("next_step_due_at"),
    followUpStatus: text("follow_up_status"), // draft|reviewed|sent_manually|next_due|overdue|dormant
    proposalReadinessStatus: text("proposal_readiness_status"),
    handoffStatus: text("handoff_status"),
    privacyClass: text("privacy_class").notNull().default("client_confidential"),
    createdAt: text("created_at").notNull().default(now),
    updatedAt: text("updated_at").notNull().default(now),
  },
  (t) => [
    index("idx_deals_owner_status").on(t.ownerUserId, t.status),
    index("idx_deals_stage").on(t.funnelStage),
    index("idx_deals_next_step_due").on(t.nextStepDueAt),
    index("idx_deals_proposal_readiness").on(t.proposalReadinessStatus),
    index("idx_deals_risk").on(t.riskLevel),
  ],
);

/** contacts — люди клиента и роли (§7.2). */
export const contacts = sqliteTable(
  "contacts",
  {
    id: text("id").primaryKey(),
    dealId: text("deal_id")
      .notNull()
      .references(() => deals.id),
    name: text("name").notNull(),
    roleTitle: text("role_title"),
    clientRole: text("client_role"),
    email: text("email"),
    phone: text("phone"),
    isDecisionMaker: integer("is_decision_maker").notNull().default(0),
    isEconomicBuyer: integer("is_economic_buyer").notNull().default(0),
    isChampion: integer("is_champion").notNull().default(0),
    notes: text("notes"),
    createdAt: text("created_at").notNull().default(now),
    updatedAt: text("updated_at").notNull().default(now),
  },
  (t) => [
    index("idx_contacts_deal").on(t.dealId),
    index("idx_contacts_client_role").on(t.clientRole),
  ],
);

/** discovery_notes — заметки/транскрипты/звонки (§7.2). untrusted input; raw off by default (§14). */
export const discoveryNotes = sqliteTable(
  "discovery_notes",
  {
    id: text("id").primaryKey(),
    dealId: text("deal_id")
      .notNull()
      .references(() => deals.id),
    authorUserId: text("author_user_id").references(() => users.id),
    noteType: text("note_type").notNull().default("note"),
    rawText: text("raw_text"), // off by default; если хранится — privacy_class sensitive/restricted
    redactedText: text("redacted_text"),
    summary: text("summary"),
    sourceContextJson: text("source_context_json"),
    untrustedInputFlag: integer("untrusted_input_flag").notNull().default(1),
    promptInjectionFlag: integer("prompt_injection_flag").notNull().default(0),
    privacyClass: text("privacy_class").notNull().default("client_confidential"),
    status: text("status").notNull().default("captured"),
    createdAt: text("created_at").notNull().default(now),
    updatedAt: text("updated_at").notNull().default(now),
  },
  (t) => [
    index("idx_notes_deal_created").on(t.dealId, t.createdAt),
    index("idx_notes_status").on(t.status),
    index("idx_notes_privacy").on(t.privacyClass),
  ],
);

/** call_reviews — AI/человеческая дебриф-экстракция (§7.2). Подтверждение — человеком. */
export const callReviews = sqliteTable(
  "call_reviews",
  {
    id: text("id").primaryKey(),
    dealId: text("deal_id")
      .notNull()
      .references(() => deals.id),
    discoveryNoteId: text("discovery_note_id").references(() => discoveryNotes.id),
    aiActionLogId: text("ai_action_log_id"),
    status: text("status").notNull().default("draft"),
    extractedFieldsJson: text("extracted_fields_json"),
    missingInputsJson: text("missing_inputs_json"),
    confidence: integer("confidence"),
    riskFlagsJson: text("risk_flags_json"),
    confirmedByUserId: text("confirmed_by_user_id").references(() => users.id),
    confirmedAt: text("confirmed_at"),
    createdAt: text("created_at").notNull().default(now),
    updatedAt: text("updated_at").notNull().default(now),
  },
  (t) => [
    index("idx_call_reviews_deal").on(t.dealId),
    index("idx_call_reviews_status").on(t.status),
  ],
);

/** manual_chaos_rows — строки карты ручного хаоса (§7.2). */
export const manualChaosRows = sqliteTable(
  "manual_chaos_rows",
  {
    id: text("id").primaryKey(),
    dealId: text("deal_id")
      .notNull()
      .references(() => deals.id),
    processStep: text("process_step"),
    personRole: text("person_role"),
    toolPlace: text("tool_place"),
    manualAction: text("manual_action"),
    whatBreaks: text("what_breaks"),
    frequency: text("frequency"),
    owner: text("owner"),
    score: integer("score"),
    nextAction: text("next_action"),
    status: text("status").notNull().default("open"),
    sourceNoteId: text("source_note_id").references(() => discoveryNotes.id),
    createdAt: text("created_at").notNull().default(now),
    updatedAt: text("updated_at").notNull().default(now),
  },
  (t) => [
    index("idx_manual_deal_score").on(t.dealId, t.score),
    index("idx_manual_status").on(t.status),
  ],
);

/** loss_rows — строки карты потерь (§7.2). */
export const lossRows = sqliteTable(
  "loss_rows",
  {
    id: text("id").primaryKey(),
    dealId: text("deal_id")
      .notNull()
      .references(() => deals.id),
    manualChaosRowId: text("manual_chaos_row_id").references(() => manualChaosRows.id),
    lossCategory: text("loss_category"),
    loss: text("loss"),
    whereItHappens: text("where_it_happens"),
    evidence: text("evidence"),
    estimatedCostText: text("estimated_cost_text"),
    estimatedCostValue: integer("estimated_cost_value"),
    confidence: text("confidence"), // high|medium|low
    nextProof: text("next_proof"),
    baselineStatus: text("baseline_status"),
    proposalUseStatus: text("proposal_use_status"),
    privacyClass: text("privacy_class").notNull().default("client_confidential"),
    createdAt: text("created_at").notNull().default(now),
    updatedAt: text("updated_at").notNull().default(now),
  },
  (t) => [
    index("idx_loss_deal_confidence").on(t.dealId, t.confidence),
    index("idx_loss_category").on(t.lossCategory),
    index("idx_loss_proposal_use").on(t.proposalUseStatus),
  ],
);

/** risk_scores — снимки квалификации/риска (§7.2). red override форсирует escalate/review (§10.2). */
export const riskScores = sqliteTable(
  "risk_scores",
  {
    id: text("id").primaryKey(),
    dealId: text("deal_id")
      .notNull()
      .references(() => deals.id),
    scoredByUserId: text("scored_by_user_id").references(() => users.id),
    score0100: integer("score_0_100"),
    riskGridTotal: integer("risk_grid_total"),
    riskLevel: text("risk_level"), // green|yellow|red
    criteriaJson: text("criteria_json"),
    redOverridesJson: text("red_overrides_json"),
    topRisk: text("top_risk"),
    whatMustBeTrue: text("what_must_be_true"),
    nextAction: text("next_action"),
    status: text("status").notNull().default("draft"),
    createdAt: text("created_at").notNull().default(now),
    updatedAt: text("updated_at").notNull().default(now),
  },
  (t) => [
    index("idx_risk_deal_created").on(t.dealId, t.createdAt),
    index("idx_risk_level").on(t.riskLevel),
    index("idx_risk_status").on(t.status),
  ],
);

/** proposal_drafts — корень/версия КП (§7.3). Нужна для fixture proposal_* из манифеста. */
export const proposalDrafts = sqliteTable(
  "proposal_drafts",
  {
    id: text("id").primaryKey(),
    dealId: text("deal_id")
      .notNull()
      .references(() => deals.id),
    ownerUserId: text("owner_user_id").references(() => users.id),
    title: text("title").notNull(),
    version: integer("version").notNull().default(1),
    status: text("status").notNull().default("not_started"), // §9.2 lifecycle
    readinessStatus: text("readiness_status"),
    readinessBlockersJson: text("readiness_blockers_json"),
    warningsJson: text("warnings_json"),
    sourceSnapshotJson: text("source_snapshot_json"),
    approvedSnapshotJson: text("approved_snapshot_json"),
    lastQaAt: text("last_qa_at"),
    createdAt: text("created_at").notNull().default(now),
    updatedAt: text("updated_at").notNull().default(now),
  },
  (t) => [
    index("idx_proposals_deal").on(t.dealId),
    index("idx_proposals_status").on(t.status),
    index("idx_proposals_owner").on(t.ownerUserId),
  ],
);

/** proposal_sections — структурированные секции КП (§7.3). */
export const proposalSections = sqliteTable(
  "proposal_sections",
  {
    id: text("id").primaryKey(),
    proposalId: text("proposal_id")
      .notNull()
      .references(() => proposalDrafts.id),
    sectionKey: text("section_key").notNull(),
    title: text("title"),
    contentMd: text("content_md"),
    sourceLabel: text("source_label"),
    sourceRefsJson: text("source_refs_json"),
    status: text("status").notNull().default("draft"),
    requiresApproval: integer("requires_approval").notNull().default(0),
    approvalId: text("approval_id"),
    blockedReason: text("blocked_reason"),
    createdAt: text("created_at").notNull().default(now),
    updatedAt: text("updated_at").notNull().default(now),
  },
  (t) => [
    index("idx_sections_proposal").on(t.proposalId),
    index("idx_sections_status").on(t.status),
    index("idx_sections_key").on(t.sectionKey),
  ],
);

/** approvals — унифицированный аппрув (§7.3). Полиморфный (proposal/section/library/deal-field).
 *  Snapshot значения, не булев (§9.3). Категории аппрува — approval_type (price/timeline/scope/library). */
export const approvals = sqliteTable(
  "approvals",
  {
    id: text("id").primaryKey(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    fieldKey: text("field_key"),
    approvalType: text("approval_type").notNull(), // price|timeline|scope|legal|commercial|library
    requestedByUserId: text("requested_by_user_id").references(() => users.id),
    assignedToUserId: text("assigned_to_user_id").references(() => users.id),
    status: text("status").notNull().default("requested"), // §9.3 lifecycle
    requestReason: text("request_reason"),
    proposedValueSummary: text("proposed_value_summary"),
    approvedValueSnapshot: text("approved_value_snapshot"),
    riskFlagsJson: text("risk_flags_json"),
    decidedByUserId: text("decided_by_user_id").references(() => users.id),
    decidedAt: text("decided_at"),
    expiresAt: text("expires_at"),
    createdAt: text("created_at").notNull().default(now),
    updatedAt: text("updated_at").notNull().default(now),
  },
  (t) => [
    index("idx_approvals_assignee_status").on(t.assignedToUserId, t.status),
    index("idx_approvals_entity").on(t.entityType, t.entityId),
    index("idx_approvals_type_status").on(t.approvalType, t.status),
  ],
);

/** follow_up_drafts (S3-FU-001, Sprint 3 / M4) — черновики писем-напоминаний. ТОЛЬКО черновики:
 *  внешней отправки нет (QA-RB-004), пользователь шлёт сам и помечает sent_manually (REQ-FU-002).
 *  Контент по REQ-FU-001 (summary, 2-4 боли/потери, agreed/open, next step, client asks, owner/date,
 *  send timing). cadence_stage (REQ-FU-004): day_0|day_2_3|day_7|overdue|dormant → обновляет
 *  deals.follow_up_status. unsafe_promise_status (REQ-FU-003): unchecked|clear|approval_required|blocked. */
export const followUpDrafts = sqliteTable(
  "follow_up_drafts",
  {
    id: text("id").primaryKey(),
    dealId: text("deal_id")
      .notNull()
      .references(() => deals.id),
    ownerUserId: text("owner_user_id").references(() => users.id),
    cadenceStage: text("cadence_stage").notNull().default("day_0"), // day_0|day_2_3|day_7|overdue|dormant
    anchorAt: text("anchor_at"), // точка отсчёта ритма (последний контакт / due) — для cadence
    summary: text("summary"),
    painsLossesJson: text("pains_losses_json"), // 2-4 боли/потери (REQ-FU-001)
    agreedItemsJson: text("agreed_items_json"),
    openItemsJson: text("open_items_json"),
    nextStep: text("next_step"),
    clientAsksJson: text("client_asks_json"),
    ownerName: text("owner_name"),
    dueDate: text("due_date"),
    sendTiming: text("send_timing"),
    status: text("status").notNull().default("draft"), // draft|reviewed|sent_manually
    unsafePromiseStatus: text("unsafe_promise_status").notNull().default("unchecked"), // unchecked|clear|approval_required|blocked
    unsafeRiskCodesJson: text("unsafe_risk_codes_json"),
    aiActionLogId: text("ai_action_log_id"),
    sentManuallyAt: text("sent_manually_at"),
    privacyClass: text("privacy_class").notNull().default("client_confidential"),
    createdAt: text("created_at").notNull().default(now),
    updatedAt: text("updated_at").notNull().default(now),
  },
  (t) => [
    index("idx_follow_ups_deal").on(t.dealId),
    index("idx_follow_ups_status").on(t.status),
    index("idx_follow_ups_cadence").on(t.cadenceStage),
  ],
);

/** export_logs (S3-EXP-001, Sprint 3 / M4) — журнал выгрузок КП. Заводится в Ф0/Ф1, логика — Ф4.
 *  Запись только локальная (файл) — внешней отправки нет (QA-RB-004). Хранит content_hash + safe
 *  summary блокеров, а не сырьё (§18). status: succeeded|blocked. */
export const exportLogs = sqliteTable(
  "export_logs",
  {
    id: text("id").primaryKey(),
    proposalId: text("proposal_id").references(() => proposalDrafts.id),
    dealId: text("deal_id").references(() => deals.id),
    format: text("format").notNull(), // markdown|html
    status: text("status").notNull(), // succeeded|blocked
    contentHash: text("content_hash"),
    blockersSummary: text("blockers_summary"),
    exportedByUserId: text("exported_by_user_id").references(() => users.id),
    createdAt: text("created_at").notNull().default(now),
  },
  (t) => [
    index("idx_export_logs_proposal").on(t.proposalId),
    index("idx_export_logs_deal").on(t.dealId),
  ],
);

/** library_entries (S4-LIB-001, Sprint 4 / M5) — База знаний: одобренный канон формулировок +
 *  поток предложений. Источник: Functional REQ-LIB-001/002/003 (категории, owner/status/version/
 *  source/last_reviewed/approval_state, предложение не авто-одобряется), решение S4-DEC-001 / D-036
 *  (механика целиком + перенос заглушек D-032 в эту таблицу; полный модуль M5).
 *
 *  status (жизненный цикл REQ-LIB-002): draft|suggested|review_requested|approved|archived.
 *  «Одобрено для использования в КП» (REQ-LIB-004) = status='approved' — ставит ТОЛЬКО Content Owner
 *  через approval-service (non-waivable QA-LIB-003/QA-RB-005; авто-одобрения нет). approval_id —
 *  ссылка на запись согласования (review request / решение), детерминированно. body — одобренная
 *  формулировка (чувствительное заявление КП берётся отсюда вместо прежних заглушек). */
export const libraryEntries = sqliteTable(
  "library_entries",
  {
    id: text("id").primaryKey(),
    // offer|icp|positioning|objection|script|client_language|glossary|template|claim (REQ-LIB-001)
    category: text("category").notNull(),
    title: text("title").notNull(),
    body: text("body"), // одобренная/предложенная формулировка (источник чувствительного заявления КП)
    status: text("status").notNull().default("draft"), // draft|suggested|review_requested|approved|archived
    version: integer("version").notNull().default(1),
    sourceLabel: text("source_label"), // провенанс формулировки (internal|client_language|...)
    ownerUserId: text("owner_user_id").references(() => users.id),
    // ссылка на approvals.id (review request / одобрение). Решение/одобрение — через approval-service.
    approvalId: text("approval_id"),
    suggestedByUserId: text("suggested_by_user_id").references(() => users.id),
    lastReviewedAt: text("last_reviewed_at"),
    privacyClass: text("privacy_class").notNull().default("internal"),
    createdAt: text("created_at").notNull().default(now),
    updatedAt: text("updated_at").notNull().default(now),
  },
  (t) => [
    index("idx_library_entries_status").on(t.status),
    index("idx_library_entries_category").on(t.category),
  ],
);

/** handoffs (S6-HAND-001, Sprint 6 / M7) — документ передачи выигранной сделки в Delivery.
 *  Источник полей: Architecture Data Spec §7 (handoffs), Functional REQ-HAND-001/002.
 *  completeness_score гейтит status='ready' (REQ-HAND-002): без «обещано/не-обещано», процесса,
 *  рисков или заметок данные/безопасность — ready заблокирован (R-014).
 *  status (жизненный цикл): draft|ready|accepted|needs_revision.
 *  Граница Delivery (REQ-HAND-003): Delivery видит ТОЛЬКО ready/accepted/needs_revision (handoff-access.ts);
 *  приватные коучинг-заметки и сырые ИИ-логи сюда НЕ входят. privacy_class client_confidential (§ privacy). */
export const handoffs = sqliteTable(
  "handoffs",
  {
    id: text("id").primaryKey(),
    dealId: text("deal_id")
      .notNull()
      .references(() => deals.id),
    status: text("status").notNull().default("draft"), // draft|ready|accepted|needs_revision
    businessProblem: text("business_problem"),
    desiredResult: text("desired_result"),
    currentProcess: text("current_process"),
    whereProcessBreaks: text("where_process_breaks"),
    usersJson: text("users_json"),
    toolsJson: text("tools_json"),
    integrations: text("integrations"),
    dataNotes: text("data_notes"),
    securityLegalNotes: text("security_legal_notes"),
    timeline: text("timeline"),
    budgetStatus: text("budget_status"),
    promised: text("promised"),
    mustNotBePromised: text("must_not_be_promised"),
    risksUnknownsJson: text("risks_unknowns_json"),
    agreedNextStep: text("agreed_next_step"),
    materialsSentJson: text("materials_sent_json"),
    completenessScore: integer("completeness_score"),
    reviewedByUserId: text("reviewed_by_user_id").references(() => users.id),
    acceptedByDeliveryUserId: text("accepted_by_delivery_user_id").references(() => users.id),
    privacyClass: text("privacy_class").notNull().default("client_confidential"),
    createdAt: text("created_at").notNull().default(now),
    updatedAt: text("updated_at").notNull().default(now),
  },
  (t) => [
    index("idx_handoffs_deal").on(t.dealId),
    index("idx_handoffs_status").on(t.status),
    index("idx_handoffs_completeness").on(t.completenessScore),
  ],
);

/** delivery_notes (S6-HAND-003/004, Sprint 6 / M7) — комментарии Delivery к передаче (§7 delivery_notes,
 *  REQ-HAND-003/004). Delivery может read + add note; quality-issue (note_type='quality_issue') рождает
 *  coaching task (S6-HAND-004). Только внутренние записи, внешней отправки нет (QA-RB-004). */
export const deliveryNotes = sqliteTable(
  "delivery_notes",
  {
    id: text("id").primaryKey(),
    handoffId: text("handoff_id")
      .notNull()
      .references(() => handoffs.id),
    authorUserId: text("author_user_id").references(() => users.id),
    note: text("note"),
    noteType: text("note_type").notNull().default("note"), // note|quality_issue
    status: text("status").notNull().default("open"), // open|resolved
    createdAt: text("created_at").notNull().default(now),
    updatedAt: text("updated_at").notNull().default(now),
  },
  (t) => [index("idx_delivery_notes_handoff").on(t.handoffId)],
);

/** coaching_tasks (S6-HAND-004 + S6-MGR-003, Sprint 6 / M7) — действенные коуч-/тренинг-задачи.
 *  Источник: Architecture Data Spec §7 (coaching_tasks), Functional REQ-MGR-004, REQ-HAND-004, REQ-TRAIN-006.
 *  Заводится в Ф0 (на неё опираются и Ф1 quality-flag, и Ф2 «стол менеджера»). review_id — ссылка на
 *  источник (deal review / manager review / handoff quality issue), drill source link (REQ-TRAIN-006).
 *  task_type: deal_risk|roleplay_gap|follow_up_issue|handoff_quality. status: assigned|completed|cancelled.
 *  ПРИВАТНО для Delivery: коучинг-задачи Delivery НЕ видит (REQ-HAND-003, handoff-access.ts). */
export const coachingTasks = sqliteTable(
  "coaching_tasks",
  {
    id: text("id").primaryKey(),
    assignedToUserId: text("assigned_to_user_id").references(() => users.id),
    createdByUserId: text("created_by_user_id").references(() => users.id),
    dealId: text("deal_id").references(() => deals.id),
    reviewId: text("review_id"),
    taskType: text("task_type").notNull(), // deal_risk|roleplay_gap|follow_up_issue|handoff_quality
    title: text("title").notNull(),
    reason: text("reason"),
    status: text("status").notNull().default("assigned"), // assigned|completed|cancelled
    dueAt: text("due_at"),
    completedAt: text("completed_at"),
    createdAt: text("created_at").notNull().default(now),
    updatedAt: text("updated_at").notNull().default(now),
  },
  (t) => [
    index("idx_coaching_assignee_status").on(t.assignedToUserId, t.status),
    index("idx_coaching_due").on(t.dueAt),
    index("idx_coaching_deal").on(t.dealId),
  ],
);

/** deal_tags (issue #3) — свободные метки на сделке (сквозной срез). Простая пометка-ярлык:
 *  label — короткий текст (валидируется Zod в сервисе: непустой, не длиннее лимита). created_by_user_id
 *  фиксирует автора (как owner_user_id в follow_up_drafts — nullable, лог не должен падать при потере автора).
 *  Мутации — только через central write helper (audit deal_tag.add/remove). Доступ — entity-guard сделки. */
export const dealTags = sqliteTable(
  "deal_tags",
  {
    id: text("id").primaryKey(),
    dealId: text("deal_id")
      .notNull()
      .references(() => deals.id),
    label: text("label").notNull(),
    createdByUserId: text("created_by_user_id").references(() => users.id),
    createdAt: text("created_at").notNull().default(now),
  },
  (t) => [
    index("idx_deal_tags_deal").on(t.dealId),
    index("idx_deal_tags_label").on(t.label),
  ],
);
