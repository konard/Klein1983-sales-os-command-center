CREATE TABLE `coaching_tasks` (
	`id` text PRIMARY KEY NOT NULL,
	`assigned_to_user_id` text,
	`created_by_user_id` text,
	`deal_id` text,
	`review_id` text,
	`task_type` text NOT NULL,
	`title` text NOT NULL,
	`reason` text,
	`status` text DEFAULT 'assigned' NOT NULL,
	`due_at` text,
	`completed_at` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`assigned_to_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`created_by_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`deal_id`) REFERENCES `deals`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_coaching_assignee_status` ON `coaching_tasks` (`assigned_to_user_id`,`status`);--> statement-breakpoint
CREATE INDEX `idx_coaching_due` ON `coaching_tasks` (`due_at`);--> statement-breakpoint
CREATE INDEX `idx_coaching_deal` ON `coaching_tasks` (`deal_id`);--> statement-breakpoint
CREATE TABLE `delivery_notes` (
	`id` text PRIMARY KEY NOT NULL,
	`handoff_id` text NOT NULL,
	`author_user_id` text,
	`note` text,
	`note_type` text DEFAULT 'note' NOT NULL,
	`status` text DEFAULT 'open' NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`handoff_id`) REFERENCES `handoffs`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`author_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_delivery_notes_handoff` ON `delivery_notes` (`handoff_id`);--> statement-breakpoint
CREATE TABLE `handoffs` (
	`id` text PRIMARY KEY NOT NULL,
	`deal_id` text NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`business_problem` text,
	`desired_result` text,
	`current_process` text,
	`where_process_breaks` text,
	`users_json` text,
	`tools_json` text,
	`integrations` text,
	`data_notes` text,
	`security_legal_notes` text,
	`timeline` text,
	`budget_status` text,
	`promised` text,
	`must_not_be_promised` text,
	`risks_unknowns_json` text,
	`agreed_next_step` text,
	`materials_sent_json` text,
	`completeness_score` integer,
	`reviewed_by_user_id` text,
	`accepted_by_delivery_user_id` text,
	`privacy_class` text DEFAULT 'client_confidential' NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`deal_id`) REFERENCES `deals`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`reviewed_by_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`accepted_by_delivery_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_handoffs_deal` ON `handoffs` (`deal_id`);--> statement-breakpoint
CREATE INDEX `idx_handoffs_status` ON `handoffs` (`status`);--> statement-breakpoint
CREATE INDEX `idx_handoffs_completeness` ON `handoffs` (`completeness_score`);