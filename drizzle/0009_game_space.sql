CREATE TABLE `mining_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`active_key` text,
	`duration_seconds` integer NOT NULL,
	`started_at` integer NOT NULL,
	`ends_at` integer NOT NULL,
	`status` text DEFAULT 'mining' NOT NULL,
	`rewards` text,
	`completed_at` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `mining_sessions_active_key_unique` ON `mining_sessions` (`active_key`);
--> statement-breakpoint
CREATE INDEX `mining_sessions_user_status_ends_index` ON `mining_sessions` (`user_id`,`status`,`ends_at`);
--> statement-breakpoint
CREATE INDEX `mining_sessions_user_completed_index` ON `mining_sessions` (`user_id`,`completed_at`);
--> statement-breakpoint
CREATE TABLE `ore_inventory` (
	`user_id` text NOT NULL,
	`ore_id` text NOT NULL,
	`quantity` integer DEFAULT 0 NOT NULL,
	`updated_at` integer NOT NULL,
	PRIMARY KEY(`user_id`, `ore_id`),
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
UPDATE `documents` SET `current_version_id` = NULL;
--> statement-breakpoint
DELETE FROM `image_activities`;
--> statement-breakpoint
DELETE FROM `upload_intents`;
--> statement-breakpoint
DELETE FROM `document_versions`;
--> statement-breakpoint
DELETE FROM `markdown_search`;
--> statement-breakpoint
DELETE FROM `documents`;
--> statement-breakpoint
DELETE FROM `folders`;
--> statement-breakpoint
DELETE FROM `image_categories`;
--> statement-breakpoint
DELETE FROM `storage_cleanup_queue`;
--> statement-breakpoint
DROP TABLE IF EXISTS `image_activities`;
--> statement-breakpoint
DROP TABLE IF EXISTS `upload_intents`;
--> statement-breakpoint
DROP TABLE IF EXISTS `document_versions`;
--> statement-breakpoint
DROP TABLE IF EXISTS `markdown_search`;
--> statement-breakpoint
DROP TABLE IF EXISTS `documents`;
--> statement-breakpoint
DROP TABLE IF EXISTS `folders`;
--> statement-breakpoint
DROP TABLE IF EXISTS `image_categories`;
--> statement-breakpoint
DROP TABLE IF EXISTS `storage_cleanup_queue`;
--> statement-breakpoint
DROP TABLE IF EXISTS `markdown_fts`;
