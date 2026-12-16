CREATE TABLE `upload_intents` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`document_id` text NOT NULL,
	`folder_id` text,
	`name` text NOT NULL,
	`kind` text NOT NULL,
	`mime_type` text NOT NULL,
	`size_bytes` integer NOT NULL,
	`expected_object_key` text NOT NULL,
	`expires_at` integer NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`folder_id`) REFERENCES `folders`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `upload_intents_document_unique` ON `upload_intents` (`document_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `upload_intents_object_key_unique` ON `upload_intents` (`expected_object_key`);--> statement-breakpoint
CREATE INDEX `upload_intents_user_expires_index` ON `upload_intents` (`user_id`,`expires_at`);