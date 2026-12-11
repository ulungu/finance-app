DROP TRIGGER IF EXISTS `sync_settings_ins`;
--> statement-breakpoint
CREATE TRIGGER `sync_settings_ins` AFTER INSERT ON `settings`
WHEN NEW.`key` IN ('mainCurrency', 'theme', 'monthStartDay', 'startScreen', 'numberFormat', 'regularPayments', 'regularHandled', 'accountInterest', 'interestHandled') AND NOT EXISTS (SELECT 1 FROM `sync_state` WHERE `key` = 'applying')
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
WHEN NEW.`key` IN ('mainCurrency', 'theme', 'monthStartDay', 'startScreen', 'numberFormat', 'regularPayments', 'regularHandled', 'accountInterest', 'interestHandled') AND NOT EXISTS (SELECT 1 FROM `sync_state` WHERE `key` = 'applying')
BEGIN
  UPDATE `settings` SET `updated_at` = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE `key` = NEW.`key`;
  UPDATE `sync_outbox` SET `version` = (SELECT coalesce(max(`version`), 0) + 1 FROM `sync_outbox`) WHERE `tbl` = 'settings' AND `row_key` = NEW.`key`;
  INSERT INTO `sync_outbox` (`tbl`, `row_key`, `version`)
    SELECT 'settings', NEW.`key`, (SELECT coalesce(max(`version`), 0) + 1 FROM `sync_outbox`)
    WHERE NOT EXISTS (SELECT 1 FROM `sync_outbox` WHERE `tbl` = 'settings' AND `row_key` = NEW.`key`);
END;
