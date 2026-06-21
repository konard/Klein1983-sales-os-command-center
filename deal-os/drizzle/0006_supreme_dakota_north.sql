CREATE TABLE `deal_tags` (
	`id` text PRIMARY KEY NOT NULL,
	`deal_id` text NOT NULL,
	`label` text NOT NULL,
	`created_by_user_id` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`deal_id`) REFERENCES `deals`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`created_by_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_deal_tags_deal` ON `deal_tags` (`deal_id`);--> statement-breakpoint
CREATE INDEX `idx_deal_tags_label` ON `deal_tags` (`label`);