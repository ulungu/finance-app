-- Outbox triggers without INSERT OR REPLACE. In SQLite the conflict clause of the outer statement
-- (e.g. INSERT ... ON CONFLICT DO UPDATE in a repository) overrides OR REPLACE inside a trigger, so a second
-- change of a queued row failed with "UNIQUE constraint failed: sync_outbox". Now the trigger never conflicts:
-- it bumps the version of a queued row or inserts a new one. Versions only grow (needed by syncRepository.ack).
--> statement-breakpoint
DROP TRIGGER IF EXISTS `sync_accounts_ins`;
--> statement-breakpoint
CREATE TRIGGER `sync_accounts_ins` AFTER INSERT ON `accounts`
WHEN NOT EXISTS (SELECT 1 FROM `sync_state` WHERE `key` = 'applying')
BEGIN
  UPDATE `sync_outbox` SET `version` = (SELECT coalesce(max(`version`), 0) + 1 FROM `sync_outbox`) WHERE `tbl` = 'accounts' AND `row_key` = NEW.`id`;
  INSERT INTO `sync_outbox` (`tbl`, `row_key`, `version`)
    SELECT 'accounts', NEW.`id`, (SELECT coalesce(max(`version`), 0) + 1 FROM `sync_outbox`)
    WHERE NOT EXISTS (SELECT 1 FROM `sync_outbox` WHERE `tbl` = 'accounts' AND `row_key` = NEW.`id`);
END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `sync_accounts_upd`;
--> statement-breakpoint
CREATE TRIGGER `sync_accounts_upd` AFTER UPDATE ON `accounts`
WHEN NOT EXISTS (SELECT 1 FROM `sync_state` WHERE `key` = 'applying')
BEGIN
  UPDATE `sync_outbox` SET `version` = (SELECT coalesce(max(`version`), 0) + 1 FROM `sync_outbox`) WHERE `tbl` = 'accounts' AND `row_key` = NEW.`id`;
  INSERT INTO `sync_outbox` (`tbl`, `row_key`, `version`)
    SELECT 'accounts', NEW.`id`, (SELECT coalesce(max(`version`), 0) + 1 FROM `sync_outbox`)
    WHERE NOT EXISTS (SELECT 1 FROM `sync_outbox` WHERE `tbl` = 'accounts' AND `row_key` = NEW.`id`);
END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `sync_categories_ins`;
--> statement-breakpoint
CREATE TRIGGER `sync_categories_ins` AFTER INSERT ON `categories`
WHEN NOT EXISTS (SELECT 1 FROM `sync_state` WHERE `key` = 'applying')
BEGIN
  UPDATE `sync_outbox` SET `version` = (SELECT coalesce(max(`version`), 0) + 1 FROM `sync_outbox`) WHERE `tbl` = 'categories' AND `row_key` = NEW.`id`;
  INSERT INTO `sync_outbox` (`tbl`, `row_key`, `version`)
    SELECT 'categories', NEW.`id`, (SELECT coalesce(max(`version`), 0) + 1 FROM `sync_outbox`)
    WHERE NOT EXISTS (SELECT 1 FROM `sync_outbox` WHERE `tbl` = 'categories' AND `row_key` = NEW.`id`);
END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `sync_categories_upd`;
--> statement-breakpoint
CREATE TRIGGER `sync_categories_upd` AFTER UPDATE ON `categories`
WHEN NOT EXISTS (SELECT 1 FROM `sync_state` WHERE `key` = 'applying')
BEGIN
  UPDATE `sync_outbox` SET `version` = (SELECT coalesce(max(`version`), 0) + 1 FROM `sync_outbox`) WHERE `tbl` = 'categories' AND `row_key` = NEW.`id`;
  INSERT INTO `sync_outbox` (`tbl`, `row_key`, `version`)
    SELECT 'categories', NEW.`id`, (SELECT coalesce(max(`version`), 0) + 1 FROM `sync_outbox`)
    WHERE NOT EXISTS (SELECT 1 FROM `sync_outbox` WHERE `tbl` = 'categories' AND `row_key` = NEW.`id`);
END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `sync_transactions_ins`;
--> statement-breakpoint
CREATE TRIGGER `sync_transactions_ins` AFTER INSERT ON `transactions`
WHEN NOT EXISTS (SELECT 1 FROM `sync_state` WHERE `key` = 'applying')
BEGIN
  UPDATE `sync_outbox` SET `version` = (SELECT coalesce(max(`version`), 0) + 1 FROM `sync_outbox`) WHERE `tbl` = 'transactions' AND `row_key` = NEW.`id`;
  INSERT INTO `sync_outbox` (`tbl`, `row_key`, `version`)
    SELECT 'transactions', NEW.`id`, (SELECT coalesce(max(`version`), 0) + 1 FROM `sync_outbox`)
    WHERE NOT EXISTS (SELECT 1 FROM `sync_outbox` WHERE `tbl` = 'transactions' AND `row_key` = NEW.`id`);
END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `sync_transactions_upd`;
--> statement-breakpoint
CREATE TRIGGER `sync_transactions_upd` AFTER UPDATE ON `transactions`
WHEN NOT EXISTS (SELECT 1 FROM `sync_state` WHERE `key` = 'applying')
BEGIN
  UPDATE `sync_outbox` SET `version` = (SELECT coalesce(max(`version`), 0) + 1 FROM `sync_outbox`) WHERE `tbl` = 'transactions' AND `row_key` = NEW.`id`;
  INSERT INTO `sync_outbox` (`tbl`, `row_key`, `version`)
    SELECT 'transactions', NEW.`id`, (SELECT coalesce(max(`version`), 0) + 1 FROM `sync_outbox`)
    WHERE NOT EXISTS (SELECT 1 FROM `sync_outbox` WHERE `tbl` = 'transactions' AND `row_key` = NEW.`id`);
END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `sync_debts_ins`;
--> statement-breakpoint
CREATE TRIGGER `sync_debts_ins` AFTER INSERT ON `debts`
WHEN NOT EXISTS (SELECT 1 FROM `sync_state` WHERE `key` = 'applying')
BEGIN
  UPDATE `sync_outbox` SET `version` = (SELECT coalesce(max(`version`), 0) + 1 FROM `sync_outbox`) WHERE `tbl` = 'debts' AND `row_key` = NEW.`id`;
  INSERT INTO `sync_outbox` (`tbl`, `row_key`, `version`)
    SELECT 'debts', NEW.`id`, (SELECT coalesce(max(`version`), 0) + 1 FROM `sync_outbox`)
    WHERE NOT EXISTS (SELECT 1 FROM `sync_outbox` WHERE `tbl` = 'debts' AND `row_key` = NEW.`id`);
END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `sync_debts_upd`;
--> statement-breakpoint
CREATE TRIGGER `sync_debts_upd` AFTER UPDATE ON `debts`
WHEN NOT EXISTS (SELECT 1 FROM `sync_state` WHERE `key` = 'applying')
BEGIN
  UPDATE `sync_outbox` SET `version` = (SELECT coalesce(max(`version`), 0) + 1 FROM `sync_outbox`) WHERE `tbl` = 'debts' AND `row_key` = NEW.`id`;
  INSERT INTO `sync_outbox` (`tbl`, `row_key`, `version`)
    SELECT 'debts', NEW.`id`, (SELECT coalesce(max(`version`), 0) + 1 FROM `sync_outbox`)
    WHERE NOT EXISTS (SELECT 1 FROM `sync_outbox` WHERE `tbl` = 'debts' AND `row_key` = NEW.`id`);
END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `sync_budgets_ins`;
--> statement-breakpoint
CREATE TRIGGER `sync_budgets_ins` AFTER INSERT ON `budgets`
WHEN NOT EXISTS (SELECT 1 FROM `sync_state` WHERE `key` = 'applying')
BEGIN
  UPDATE `sync_outbox` SET `version` = (SELECT coalesce(max(`version`), 0) + 1 FROM `sync_outbox`) WHERE `tbl` = 'budgets' AND `row_key` = NEW.`id`;
  INSERT INTO `sync_outbox` (`tbl`, `row_key`, `version`)
    SELECT 'budgets', NEW.`id`, (SELECT coalesce(max(`version`), 0) + 1 FROM `sync_outbox`)
    WHERE NOT EXISTS (SELECT 1 FROM `sync_outbox` WHERE `tbl` = 'budgets' AND `row_key` = NEW.`id`);
END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `sync_budgets_upd`;
--> statement-breakpoint
CREATE TRIGGER `sync_budgets_upd` AFTER UPDATE ON `budgets`
WHEN NOT EXISTS (SELECT 1 FROM `sync_state` WHERE `key` = 'applying')
BEGIN
  UPDATE `sync_outbox` SET `version` = (SELECT coalesce(max(`version`), 0) + 1 FROM `sync_outbox`) WHERE `tbl` = 'budgets' AND `row_key` = NEW.`id`;
  INSERT INTO `sync_outbox` (`tbl`, `row_key`, `version`)
    SELECT 'budgets', NEW.`id`, (SELECT coalesce(max(`version`), 0) + 1 FROM `sync_outbox`)
    WHERE NOT EXISTS (SELECT 1 FROM `sync_outbox` WHERE `tbl` = 'budgets' AND `row_key` = NEW.`id`);
END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `sync_rates_ins`;
--> statement-breakpoint
CREATE TRIGGER `sync_rates_ins` AFTER INSERT ON `rates`
WHEN NOT EXISTS (SELECT 1 FROM `sync_state` WHERE `key` = 'applying')
BEGIN
  UPDATE `sync_outbox` SET `version` = (SELECT coalesce(max(`version`), 0) + 1 FROM `sync_outbox`) WHERE `tbl` = 'rates' AND `row_key` = NEW.`date` || '|' || NEW.`currency`;
  INSERT INTO `sync_outbox` (`tbl`, `row_key`, `version`)
    SELECT 'rates', NEW.`date` || '|' || NEW.`currency`, (SELECT coalesce(max(`version`), 0) + 1 FROM `sync_outbox`)
    WHERE NOT EXISTS (SELECT 1 FROM `sync_outbox` WHERE `tbl` = 'rates' AND `row_key` = NEW.`date` || '|' || NEW.`currency`);
END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `sync_rates_upd`;
--> statement-breakpoint
CREATE TRIGGER `sync_rates_upd` AFTER UPDATE ON `rates`
WHEN NOT EXISTS (SELECT 1 FROM `sync_state` WHERE `key` = 'applying')
BEGIN
  UPDATE `sync_outbox` SET `version` = (SELECT coalesce(max(`version`), 0) + 1 FROM `sync_outbox`) WHERE `tbl` = 'rates' AND `row_key` = NEW.`date` || '|' || NEW.`currency`;
  INSERT INTO `sync_outbox` (`tbl`, `row_key`, `version`)
    SELECT 'rates', NEW.`date` || '|' || NEW.`currency`, (SELECT coalesce(max(`version`), 0) + 1 FROM `sync_outbox`)
    WHERE NOT EXISTS (SELECT 1 FROM `sync_outbox` WHERE `tbl` = 'rates' AND `row_key` = NEW.`date` || '|' || NEW.`currency`);
END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `sync_settings_ins`;
--> statement-breakpoint
CREATE TRIGGER `sync_settings_ins` AFTER INSERT ON `settings`
WHEN NEW.`key` IN ('mainCurrency', 'theme', 'monthStartDay', 'startScreen', 'numberFormat') AND NOT EXISTS (SELECT 1 FROM `sync_state` WHERE `key` = 'applying')
BEGIN
  UPDATE `settings` SET `updated_at` = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE `key` = NEW.`key`;
  UPDATE `sync_outbox` SET `version` = (SELECT coalesce(max(`version`), 0) + 1 FROM `sync_outbox`) WHERE `tbl` = 'settings' AND `row_key` = NEW.`key`;
  INSERT INTO `sync_outbox` (`tbl`, `row_key`, `version`)
    SELECT 'settings', NEW.`key`, (SELECT coalesce(max(`version`), 0) + 1 FROM `sync_outbox`)
    WHERE NOT EXISTS (SELECT 1 FROM `sync_outbox` WHERE `tbl` = 'settings' AND `row_key` = NEW.`key`);
END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `sync_settings_upd`;
--> statement-breakpoint
CREATE TRIGGER `sync_settings_upd` AFTER UPDATE OF `value` ON `settings`
WHEN NEW.`key` IN ('mainCurrency', 'theme', 'monthStartDay', 'startScreen', 'numberFormat') AND NOT EXISTS (SELECT 1 FROM `sync_state` WHERE `key` = 'applying')
BEGIN
  UPDATE `settings` SET `updated_at` = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE `key` = NEW.`key`;
  UPDATE `sync_outbox` SET `version` = (SELECT coalesce(max(`version`), 0) + 1 FROM `sync_outbox`) WHERE `tbl` = 'settings' AND `row_key` = NEW.`key`;
  INSERT INTO `sync_outbox` (`tbl`, `row_key`, `version`)
    SELECT 'settings', NEW.`key`, (SELECT coalesce(max(`version`), 0) + 1 FROM `sync_outbox`)
    WHERE NOT EXISTS (SELECT 1 FROM `sync_outbox` WHERE `tbl` = 'settings' AND `row_key` = NEW.`key`);
END;
