CREATE TABLE `library_entries` (
	`id` text PRIMARY KEY NOT NULL,
	`category` text NOT NULL,
	`title` text NOT NULL,
	`body` text,
	`status` text DEFAULT 'draft' NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`source_label` text,
	`owner_user_id` text,
	`approval_id` text,
	`suggested_by_user_id` text,
	`last_reviewed_at` text,
	`privacy_class` text DEFAULT 'internal' NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`owner_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`suggested_by_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_library_entries_status` ON `library_entries` (`status`);--> statement-breakpoint
CREATE INDEX `idx_library_entries_category` ON `library_entries` (`category`);