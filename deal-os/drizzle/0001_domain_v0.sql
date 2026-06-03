CREATE TABLE `approvals` (
	`id` text PRIMARY KEY NOT NULL,
	`entity_type` text NOT NULL,
	`entity_id` text NOT NULL,
	`field_key` text,
	`approval_type` text NOT NULL,
	`requested_by_user_id` text,
	`assigned_to_user_id` text,
	`status` text DEFAULT 'requested' NOT NULL,
	`request_reason` text,
	`proposed_value_summary` text,
	`approved_value_snapshot` text,
	`risk_flags_json` text,
	`decided_by_user_id` text,
	`decided_at` text,
	`expires_at` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`requested_by_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`assigned_to_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`decided_by_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_approvals_assignee_status` ON `approvals` (`assigned_to_user_id`,`status`);--> statement-breakpoint
CREATE INDEX `idx_approvals_entity` ON `approvals` (`entity_type`,`entity_id`);--> statement-breakpoint
CREATE INDEX `idx_approvals_type_status` ON `approvals` (`approval_type`,`status`);--> statement-breakpoint
CREATE TABLE `call_reviews` (
	`id` text PRIMARY KEY NOT NULL,
	`deal_id` text NOT NULL,
	`discovery_note_id` text,
	`ai_action_log_id` text,
	`status` text DEFAULT 'draft' NOT NULL,
	`extracted_fields_json` text,
	`missing_inputs_json` text,
	`confidence` integer,
	`risk_flags_json` text,
	`confirmed_by_user_id` text,
	`confirmed_at` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`deal_id`) REFERENCES `deals`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`discovery_note_id`) REFERENCES `discovery_notes`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`confirmed_by_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_call_reviews_deal` ON `call_reviews` (`deal_id`);--> statement-breakpoint
CREATE INDEX `idx_call_reviews_status` ON `call_reviews` (`status`);--> statement-breakpoint
CREATE TABLE `contacts` (
	`id` text PRIMARY KEY NOT NULL,
	`deal_id` text NOT NULL,
	`name` text NOT NULL,
	`role_title` text,
	`client_role` text,
	`email` text,
	`phone` text,
	`is_decision_maker` integer DEFAULT 0 NOT NULL,
	`is_economic_buyer` integer DEFAULT 0 NOT NULL,
	`is_champion` integer DEFAULT 0 NOT NULL,
	`notes` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`deal_id`) REFERENCES `deals`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_contacts_deal` ON `contacts` (`deal_id`);--> statement-breakpoint
CREATE INDEX `idx_contacts_client_role` ON `contacts` (`client_role`);--> statement-breakpoint
CREATE TABLE `deals` (
	`id` text PRIMARY KEY NOT NULL,
	`team_id` text,
	`owner_user_id` text NOT NULL,
	`title` text NOT NULL,
	`company_name` text NOT NULL,
	`source` text,
	`funnel_stage` text DEFAULT 'new_lead' NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`icp_fit` text,
	`offer_fit` text,
	`pain_summary` text,
	`goal_summary` text,
	`process_summary` text,
	`owner_of_process` text,
	`economic_buyer` text,
	`champion` text,
	`stakeholders_json` text,
	`urgency` text,
	`budget_status` text,
	`technical_context` text,
	`data_security_notes` text,
	`proposed_first_step` text,
	`qualification_score` integer,
	`risk_level` text,
	`risk_reasons_json` text,
	`next_step` text,
	`next_step_owner` text,
	`next_step_due_at` text,
	`follow_up_status` text,
	`proposal_readiness_status` text,
	`handoff_status` text,
	`privacy_class` text DEFAULT 'client_confidential' NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`team_id`) REFERENCES `teams`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`owner_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_deals_owner_status` ON `deals` (`owner_user_id`,`status`);--> statement-breakpoint
CREATE INDEX `idx_deals_stage` ON `deals` (`funnel_stage`);--> statement-breakpoint
CREATE INDEX `idx_deals_next_step_due` ON `deals` (`next_step_due_at`);--> statement-breakpoint
CREATE INDEX `idx_deals_proposal_readiness` ON `deals` (`proposal_readiness_status`);--> statement-breakpoint
CREATE INDEX `idx_deals_risk` ON `deals` (`risk_level`);--> statement-breakpoint
CREATE TABLE `discovery_notes` (
	`id` text PRIMARY KEY NOT NULL,
	`deal_id` text NOT NULL,
	`author_user_id` text,
	`note_type` text DEFAULT 'note' NOT NULL,
	`raw_text` text,
	`redacted_text` text,
	`summary` text,
	`source_context_json` text,
	`untrusted_input_flag` integer DEFAULT 1 NOT NULL,
	`prompt_injection_flag` integer DEFAULT 0 NOT NULL,
	`privacy_class` text DEFAULT 'client_confidential' NOT NULL,
	`status` text DEFAULT 'captured' NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`deal_id`) REFERENCES `deals`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`author_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_notes_deal_created` ON `discovery_notes` (`deal_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_notes_status` ON `discovery_notes` (`status`);--> statement-breakpoint
CREATE INDEX `idx_notes_privacy` ON `discovery_notes` (`privacy_class`);--> statement-breakpoint
CREATE TABLE `loss_rows` (
	`id` text PRIMARY KEY NOT NULL,
	`deal_id` text NOT NULL,
	`manual_chaos_row_id` text,
	`loss_category` text,
	`loss` text,
	`where_it_happens` text,
	`evidence` text,
	`estimated_cost_text` text,
	`estimated_cost_value` integer,
	`confidence` text,
	`next_proof` text,
	`baseline_status` text,
	`proposal_use_status` text,
	`privacy_class` text DEFAULT 'client_confidential' NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`deal_id`) REFERENCES `deals`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`manual_chaos_row_id`) REFERENCES `manual_chaos_rows`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_loss_deal_confidence` ON `loss_rows` (`deal_id`,`confidence`);--> statement-breakpoint
CREATE INDEX `idx_loss_category` ON `loss_rows` (`loss_category`);--> statement-breakpoint
CREATE INDEX `idx_loss_proposal_use` ON `loss_rows` (`proposal_use_status`);--> statement-breakpoint
CREATE TABLE `manual_chaos_rows` (
	`id` text PRIMARY KEY NOT NULL,
	`deal_id` text NOT NULL,
	`process_step` text,
	`person_role` text,
	`tool_place` text,
	`manual_action` text,
	`what_breaks` text,
	`frequency` text,
	`owner` text,
	`score` integer,
	`next_action` text,
	`status` text DEFAULT 'open' NOT NULL,
	`source_note_id` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`deal_id`) REFERENCES `deals`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`source_note_id`) REFERENCES `discovery_notes`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_manual_deal_score` ON `manual_chaos_rows` (`deal_id`,`score`);--> statement-breakpoint
CREATE INDEX `idx_manual_status` ON `manual_chaos_rows` (`status`);--> statement-breakpoint
CREATE TABLE `proposal_drafts` (
	`id` text PRIMARY KEY NOT NULL,
	`deal_id` text NOT NULL,
	`owner_user_id` text,
	`title` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`status` text DEFAULT 'not_started' NOT NULL,
	`readiness_status` text,
	`readiness_blockers_json` text,
	`warnings_json` text,
	`source_snapshot_json` text,
	`approved_snapshot_json` text,
	`last_qa_at` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`deal_id`) REFERENCES `deals`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`owner_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_proposals_deal` ON `proposal_drafts` (`deal_id`);--> statement-breakpoint
CREATE INDEX `idx_proposals_status` ON `proposal_drafts` (`status`);--> statement-breakpoint
CREATE INDEX `idx_proposals_owner` ON `proposal_drafts` (`owner_user_id`);--> statement-breakpoint
CREATE TABLE `proposal_sections` (
	`id` text PRIMARY KEY NOT NULL,
	`proposal_id` text NOT NULL,
	`section_key` text NOT NULL,
	`title` text,
	`content_md` text,
	`source_label` text,
	`source_refs_json` text,
	`status` text DEFAULT 'draft' NOT NULL,
	`requires_approval` integer DEFAULT 0 NOT NULL,
	`approval_id` text,
	`blocked_reason` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`proposal_id`) REFERENCES `proposal_drafts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_sections_proposal` ON `proposal_sections` (`proposal_id`);--> statement-breakpoint
CREATE INDEX `idx_sections_status` ON `proposal_sections` (`status`);--> statement-breakpoint
CREATE INDEX `idx_sections_key` ON `proposal_sections` (`section_key`);--> statement-breakpoint
CREATE TABLE `risk_scores` (
	`id` text PRIMARY KEY NOT NULL,
	`deal_id` text NOT NULL,
	`scored_by_user_id` text,
	`score_0_100` integer,
	`risk_grid_total` integer,
	`risk_level` text,
	`criteria_json` text,
	`red_overrides_json` text,
	`top_risk` text,
	`what_must_be_true` text,
	`next_action` text,
	`status` text DEFAULT 'draft' NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`deal_id`) REFERENCES `deals`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`scored_by_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_risk_deal_created` ON `risk_scores` (`deal_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_risk_level` ON `risk_scores` (`risk_level`);--> statement-breakpoint
CREATE INDEX `idx_risk_status` ON `risk_scores` (`status`);--> statement-breakpoint
CREATE TABLE `teams` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_teams_status` ON `teams` (`status`);--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`team_id` text,
	`name` text NOT NULL,
	`email` text,
	`role` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`manager_user_id` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`team_id`) REFERENCES `teams`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_users_team_role` ON `users` (`team_id`,`role`);--> statement-breakpoint
CREATE INDEX `idx_users_status` ON `users` (`status`);--> statement-breakpoint
CREATE TABLE `learning_modules` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`day_number` integer,
	`module_type` text,
	`status` text DEFAULT 'active' NOT NULL,
	`source_entry_id` text,
	`required_score` integer,
	`tags_json` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_modules_day` ON `learning_modules` (`day_number`);--> statement-breakpoint
CREATE INDEX `idx_modules_status` ON `learning_modules` (`status`);--> statement-breakpoint
CREATE TABLE `learning_progress` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`module_id` text NOT NULL,
	`status` text DEFAULT 'not_started' NOT NULL,
	`score` integer,
	`attempt_count` integer DEFAULT 0 NOT NULL,
	`completed_at` text,
	`next_review_at` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`module_id`) REFERENCES `learning_modules`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_progress_user_status` ON `learning_progress` (`user_id`,`status`);--> statement-breakpoint
CREATE INDEX `idx_progress_next_review` ON `learning_progress` (`next_review_at`);--> statement-breakpoint
CREATE TABLE `quiz_items` (
	`id` text PRIMARY KEY NOT NULL,
	`module_id` text,
	`question` text NOT NULL,
	`answer_key` text,
	`rubric_json` text,
	`status` text DEFAULT 'active' NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`module_id`) REFERENCES `learning_modules`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_quiz_module` ON `quiz_items` (`module_id`);--> statement-breakpoint
CREATE TABLE `readiness_snapshots` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`score` integer,
	`pain_discovery_score` integer,
	`loss_mapping_score` integer,
	`clarity_score` integer,
	`safety_score` integer,
	`next_step_score` integer,
	`handoff_score` integer,
	`deal_hygiene_score` integer,
	`source_metrics_json` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_readiness_user_created` ON `readiness_snapshots` (`user_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_readiness_score` ON `readiness_snapshots` (`score`);--> statement-breakpoint
CREATE TABLE `roleplay_scenarios` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`scenario_type` text,
	`difficulty_level` text,
	`prompt_context` text,
	`rubric_json` text,
	`status` text DEFAULT 'active' NOT NULL,
	`source_entry_id` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_scenarios_type` ON `roleplay_scenarios` (`scenario_type`);--> statement-breakpoint
CREATE INDEX `idx_scenarios_status` ON `roleplay_scenarios` (`status`);--> statement-breakpoint
CREATE TABLE `scheduled_review_items` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`source_type` text,
	`source_id` text,
	`due_at` text,
	`status` text DEFAULT 'scheduled' NOT NULL,
	`review_interval_days` integer,
	`completed_at` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_reviews_user_due` ON `scheduled_review_items` (`user_id`,`due_at`);--> statement-breakpoint
CREATE INDEX `idx_reviews_status` ON `scheduled_review_items` (`status`);--> statement-breakpoint
CREATE TABLE `simulation_results` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`scenario_id` text,
	`deal_id` text,
	`ai_action_log_id` text,
	`status` text DEFAULT 'draft' NOT NULL,
	`score_pain_discovery` integer,
	`score_loss_mapping` integer,
	`score_clarity` integer,
	`score_safety` integer,
	`score_next_step` integer,
	`score_handoff` integer,
	`overall_score` integer,
	`feedback_summary` text,
	`missed_opportunities_json` text,
	`next_drill_id` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`scenario_id`) REFERENCES `roleplay_scenarios`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_sim_user_created` ON `simulation_results` (`user_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_sim_scenario` ON `simulation_results` (`scenario_id`);--> statement-breakpoint
CREATE INDEX `idx_sim_overall` ON `simulation_results` (`overall_score`);