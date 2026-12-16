CREATE VIRTUAL TABLE `markdown_fts` USING fts5(
	`document_id` UNINDEXED,
	`plain_text`,
	tokenize='trigram'
);
--> statement-breakpoint
INSERT INTO `markdown_fts` (`document_id`, `plain_text`) SELECT `document_id`, `plain_text` FROM `markdown_search`;
--> statement-breakpoint
CREATE TRIGGER `markdown_search_fts_insert` AFTER INSERT ON `markdown_search` BEGIN
	INSERT INTO `markdown_fts` (`document_id`, `plain_text`) VALUES (new.`document_id`, new.`plain_text`);
END;
--> statement-breakpoint
CREATE TRIGGER `markdown_search_fts_update` AFTER UPDATE ON `markdown_search` BEGIN
	DELETE FROM `markdown_fts` WHERE `document_id` = old.`document_id`;
	INSERT INTO `markdown_fts` (`document_id`, `plain_text`) VALUES (new.`document_id`, new.`plain_text`);
END;
--> statement-breakpoint
CREATE TRIGGER `markdown_search_fts_delete` AFTER DELETE ON `markdown_search` BEGIN
	DELETE FROM `markdown_fts` WHERE `document_id` = old.`document_id`;
END;
