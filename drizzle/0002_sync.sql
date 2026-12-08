CREATE TABLE `sync_outbox` (
	`tbl` text NOT NULL,
	`row_key` text NOT NULL,
	`version` integer NOT NULL,
	PRIMARY KEY(`tbl`, `row_key`)
);
--> statement-breakpoint
CREATE TABLE `sync_state` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
--> statement-breakpoint
ALTER TABLE `settings` ADD `updated_at` text DEFAULT '1970-01-01T00:00:00.000Z' NOT NULL;
--> statement-breakpoint
-- Outbox triggers (hand-written, drizzle-kit does not generate triggers): every local change queues the row for Supabase.
-- Synced settings must match SYNCED_SETTINGS in src/services/sync/tables.ts.
CREATE TRIGGER `sync_accounts_ins` AFTER INSERT ON `accounts`
WHEN NOT EXISTS (SELECT 1 FROM `sync_state` WHERE `key` = 'applying')
BEGIN
  INSERT OR REPLACE INTO `sync_outbox` (`tbl`, `row_key`, `version`) VALUES ('accounts', NEW.`id`, (SELECT coalesce(max(`version`), 0) + 1 FROM `sync_outbox`));
END;
--> statement-breakpoint
CREATE TRIGGER `sync_accounts_upd` AFTER UPDATE ON `accounts`
WHEN NOT EXISTS (SELECT 1 FROM `sync_state` WHERE `key` = 'applying')
BEGIN
  INSERT OR REPLACE INTO `sync_outbox` (`tbl`, `row_key`, `version`) VALUES ('accounts', NEW.`id`, (SELECT coalesce(max(`version`), 0) + 1 FROM `sync_outbox`));
END;
--> statement-breakpoint
CREATE TRIGGER `sync_categories_ins` AFTER INSERT ON `categories`
WHEN NOT EXISTS (SELECT 1 FROM `sync_state` WHERE `key` = 'applying')
BEGIN
  INSERT OR REPLACE INTO `sync_outbox` (`tbl`, `row_key`, `version`) VALUES ('categories', NEW.`id`, (SELECT coalesce(max(`version`), 0) + 1 FROM `sync_outbox`));
END;
--> statement-breakpoint
CREATE TRIGGER `sync_categories_upd` AFTER UPDATE ON `categories`
WHEN NOT EXISTS (SELECT 1 FROM `sync_state` WHERE `key` = 'applying')
BEGIN
  INSERT OR REPLACE INTO `sync_outbox` (`tbl`, `row_key`, `version`) VALUES ('categories', NEW.`id`, (SELECT coalesce(max(`version`), 0) + 1 FROM `sync_outbox`));
END;
--> statement-breakpoint
CREATE TRIGGER `sync_transactions_ins` AFTER INSERT ON `transactions`
WHEN NOT EXISTS (SELECT 1 FROM `sync_state` WHERE `key` = 'applying')
BEGIN
  INSERT OR REPLACE INTO `sync_outbox` (`tbl`, `row_key`, `version`) VALUES ('transactions', NEW.`id`, (SELECT coalesce(max(`version`), 0) + 1 FROM `sync_outbox`));
END;
--> statement-breakpoint
CREATE TRIGGER `sync_transactions_upd` AFTER UPDATE ON `transactions`
WHEN NOT EXISTS (SELECT 1 FROM `sync_state` WHERE `key` = 'applying')
BEGIN
  INSERT OR REPLACE INTO `sync_outbox` (`tbl`, `row_key`, `version`) VALUES ('transactions', NEW.`id`, (SELECT coalesce(max(`version`), 0) + 1 FROM `sync_outbox`));
END;
--> statement-breakpoint
CREATE TRIGGER `sync_debts_ins` AFTER INSERT ON `debts`
WHEN NOT EXISTS (SELECT 1 FROM `sync_state` WHERE `key` = 'applying')
BEGIN
  INSERT OR REPLACE INTO `sync_outbox` (`tbl`, `row_key`, `version`) VALUES ('debts', NEW.`id`, (SELECT coalesce(max(`version`), 0) + 1 FROM `sync_outbox`));
END;
--> statement-breakpoint
CREATE TRIGGER `sync_debts_upd` AFTER UPDATE ON `debts`
WHEN NOT EXISTS (SELECT 1 FROM `sync_state` WHERE `key` = 'applying')
BEGIN
  INSERT OR REPLACE INTO `sync_outbox` (`tbl`, `row_key`, `version`) VALUES ('debts', NEW.`id`, (SELECT coalesce(max(`version`), 0) + 1 FROM `sync_outbox`));
END;
--> statement-breakpoint
CREATE TRIGGER `sync_budgets_ins` AFTER INSERT ON `budgets`
WHEN NOT EXISTS (SELECT 1 FROM `sync_state` WHERE `key` = 'applying')
BEGIN
  INSERT OR REPLACE INTO `sync_outbox` (`tbl`, `row_key`, `version`) VALUES ('budgets', NEW.`id`, (SELECT coalesce(max(`version`), 0) + 1 FROM `sync_outbox`));
END;
--> statement-breakpoint
CREATE TRIGGER `sync_budgets_upd` AFTER UPDATE ON `budgets`
WHEN NOT EXISTS (SELECT 1 FROM `sync_state` WHERE `key` = 'applying')
BEGIN
  INSERT OR REPLACE INTO `sync_outbox` (`tbl`, `row_key`, `version`) VALUES ('budgets', NEW.`id`, (SELECT coalesce(max(`version`), 0) + 1 FROM `sync_outbox`));
END;
--> statement-breakpoint
CREATE TRIGGER `sync_rates_ins` AFTER INSERT ON `rates`
WHEN NOT EXISTS (SELECT 1 FROM `sync_state` WHERE `key` = 'applying')
BEGIN
  INSERT OR REPLACE INTO `sync_outbox` (`tbl`, `row_key`, `version`) VALUES ('rates', NEW.`date` || '|' || NEW.`currency`, (SELECT coalesce(max(`version`), 0) + 1 FROM `sync_outbox`));
END;
--> statement-breakpoint
CREATE TRIGGER `sync_rates_upd` AFTER UPDATE ON `rates`
WHEN NOT EXISTS (SELECT 1 FROM `sync_state` WHERE `key` = 'applying')
BEGIN
  INSERT OR REPLACE INTO `sync_outbox` (`tbl`, `row_key`, `version`) VALUES ('rates', NEW.`date` || '|' || NEW.`currency`, (SELECT coalesce(max(`version`), 0) + 1 FROM `sync_outbox`));
END;
--> statement-breakpoint
CREATE TRIGGER `sync_settings_ins` AFTER INSERT ON `settings`
WHEN NEW.`key` IN ('mainCurrency', 'theme', 'monthStartDay', 'startScreen', 'numberFormat') AND NOT EXISTS (SELECT 1 FROM `sync_state` WHERE `key` = 'applying')
BEGIN
  UPDATE `settings` SET `updated_at` = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE `key` = NEW.`key`;
  INSERT OR REPLACE INTO `sync_outbox` (`tbl`, `row_key`, `version`) VALUES ('settings', NEW.`key`, (SELECT coalesce(max(`version`), 0) + 1 FROM `sync_outbox`));
END;
--> statement-breakpoint
CREATE TRIGGER `sync_settings_upd` AFTER UPDATE OF `value` ON `settings`
WHEN NEW.`key` IN ('mainCurrency', 'theme', 'monthStartDay', 'startScreen', 'numberFormat') AND NOT EXISTS (SELECT 1 FROM `sync_state` WHERE `key` = 'applying')
BEGIN
  UPDATE `settings` SET `updated_at` = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE `key` = NEW.`key`;
  INSERT OR REPLACE INTO `sync_outbox` (`tbl`, `row_key`, `version`) VALUES ('settings', NEW.`key`, (SELECT coalesce(max(`version`), 0) + 1 FROM `sync_outbox`));
END;
