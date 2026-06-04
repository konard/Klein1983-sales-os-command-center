CREATE TABLE `export_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`proposal_id` text,
	`deal_id` text,
	`format` text NOT NULL,
	`status` text NOT NULL,
	`content_hash` text,
	`blockers_summary` text,
	`exported_by_user_id` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`proposal_id`) REFERENCES `proposal_drafts`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`deal_id`) REFERENCES `deals`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`exported_by_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_export_logs_proposal` ON `export_logs` (`proposal_id`);--> statement-breakpoint
CREATE INDEX `idx_export_logs_deal` ON `export_logs` (`deal_id`);--> statement-breakpoint
CREATE TABLE `follow_up_drafts` (
	`id` text PRIMARY KEY NOT NULL,
	`deal_id` text NOT NULL,
	`owner_user_id` text,
	`cadence_stage` text DEFAULT 'day_0' NOT NULL,
	`anchor_at` text,
	`summary` text,
	`pains_losses_json` text,
	`agreed_items_json` text,
	`open_items_json` text,
	`next_step` text,
	`client_asks_json` text,
	`owner_name` text,
	`due_date` text,
	`send_timing` text,
	`status` text DEFAULT 'draft' NOT NULL,
	`unsafe_promise_status` text DEFAULT 'unchecked' NOT NULL,
	`unsafe_risk_codes_json` text,
	`ai_action_log_id` text,
	`sent_manually_at` text,
	`privacy_class` text DEFAULT 'client_confidential' NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`deal_id`) REFERENCES `deals`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`owner_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_follow_ups_deal` ON `follow_up_drafts` (`deal_id`);--> statement-breakpoint
CREATE INDEX `idx_follow_ups_status` ON `follow_up_drafts` (`status`);--> statement-breakpoint
CREATE INDEX `idx_follow_ups_cadence` ON `follow_up_drafts` (`cadence_stage`);