CREATE TABLE `image_categories` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`name` text NOT NULL,
	`color` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `image_categories_user_name_unique` ON `image_categories` (`user_id`,`name`);
--> statement-breakpoint
CREATE INDEX `image_categories_user_order_index` ON `image_categories` (`user_id`,`sort_order`);
--> statement-breakpoint
ALTER TABLE `documents` ADD `image_category_id` text REFERENCES image_categories(id) ON DELETE set null;
--> statement-breakpoint
ALTER TABLE `documents` ADD `image_favorite` integer DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE `documents` ADD `image_note` text DEFAULT '' NOT NULL;
--> statement-breakpoint
CREATE INDEX `documents_user_image_index` ON `documents` (`user_id`,`kind`,`deleted_at`,`updated_at`);