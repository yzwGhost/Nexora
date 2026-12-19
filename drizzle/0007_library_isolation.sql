ALTER TABLE `documents` ADD `library` text DEFAULT 'files' NOT NULL;
--> statement-breakpoint
ALTER TABLE `upload_intents` ADD `library` text DEFAULT 'files' NOT NULL;
--> statement-breakpoint
UPDATE `documents` SET `library` = 'images' WHERE `kind` = 'image';
--> statement-breakpoint
UPDATE `upload_intents` SET `library` = 'images' WHERE `kind` = 'image';