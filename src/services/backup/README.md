# Резервная копия в Google Таблицу (этап 4)

Здесь появится слой синхронизации:

- `googleAuth.ts` — вход через Google (`@react-native-google-signin/google-signin`, доступ `drive.file`);
- `sheetsBackup.ts` — выгрузка таблиц `accounts`, `categories`, `transactions`, `debts`, `budgets` по листам;
- `restore.ts` — восстановление на новом телефоне.

Выгружаются строки, у которых `updated_at` новее времени прошлой выгрузки (`settings.lastBackupAt`).
Удалённые строки помечены `deleted = 1`, поэтому их тоже можно передать.
