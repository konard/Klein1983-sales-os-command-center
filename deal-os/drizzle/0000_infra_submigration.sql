CREATE TABLE `ai_action_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`action_type` text NOT NULL,
	`user_id` text,
	`deal_id` text,
	`entity_type` text,
	`entity_id` text,
	`status` text DEFAULT 'created' NOT NULL,
	`input_summary` text,
	`input_hash` text,
	`output_summary` text,
	`output_json` text,
	`confidence` integer,
	`missing_inputs_json` text,
	`risk_flags_json` text,
	`blocked_reason` text,
	`source_context_json` text,
	`human_review_required` integer DEFAULT 0 NOT NULL,
	`human_approved` integer DEFAULT 0 NOT NULL,
	`approved_by_user_id` text,
	`model_label` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_ai_logs_action_created` ON `ai_action_logs` (`action_type`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_ai_logs_user` ON `ai_action_logs` (`user_id`);--> statement-breakpoint
CREATE INDEX `idx_ai_logs_deal` ON `ai_action_logs` (`deal_id`);--> statement-breakpoint
CREATE INDEX `idx_ai_logs_status` ON `ai_action_logs` (`status`);--> statement-breakpoint
CREATE INDEX `idx_ai_logs_review` ON `ai_action_logs` (`human_review_required`);--> statement-breakpoint
CREATE TABLE `analytics_events` (
	`id` text PRIMARY KEY NOT NULL,
	`event_name` text NOT NULL,
	`user_id` text,
	`deal_id` text,
	`entity_type` text,
	`entity_id` text,
	`payload_json` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_events_name_created` ON `analytics_events` (`event_name`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_events_user` ON `analytics_events` (`user_id`);--> statement-breakpoint
CREATE INDEX `idx_events_deal` ON `analytics_events` (`deal_id`);--> statement-breakpoint
CREATE TABLE `audit_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`actor_user_id` text,
	`actor_type` text DEFAULT 'user' NOT NULL,
	`action` text NOT NULL,
	`entity_type` text NOT NULL,
	`entity_id` text NOT NULL,
	`old_value_summary` text,
	`new_value_summary` text,
	`reason` text,
	`request_id` text,
	`privacy_class` text DEFAULT 'client_confidential' NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_audit_entity` ON `audit_logs` (`entity_type`,`entity_id`);--> statement-breakpoint
CREATE INDEX `idx_audit_actor` ON `audit_logs` (`actor_user_id`);--> statement-breakpoint
CREATE INDEX `idx_audit_created` ON `audit_logs` (`created_at`);--> statement-breakpoint
CREATE INDEX `idx_audit_privacy` ON `audit_logs` (`privacy_class`);--> statement-breakpoint
CREATE TABLE `seed_runs` (
	`id` text PRIMARY KEY NOT NULL,
	`seed_name` text NOT NULL,
	`version` text NOT NULL,
	`status` text NOT NULL,
	`applied_by_user_id` text,
	`summary` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_seed_name_version` ON `seed_runs` (`seed_name`,`version`);