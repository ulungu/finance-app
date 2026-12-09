# Финансы — мобильное приложение учёта расходов и доходов

Android, один телефон, данные локально в SQLite. План и решения: `../План приложения учёта финансов.md`,
прототип: `../Дизайн/прототип.html`.

## Стек

- Expo SDK 58, React Native, TypeScript (strict)
- Expo Router — навигация по файлам в `src/app`
- expo-sqlite + Drizzle ORM — база и миграции
- Валюты: PRB (база), USD, EUR, MDL, RUB; курсы ПРБ с cbpmr.net + ручная правка

## Запуск

```
npm install
npm start          # dev-сервер для Expo Go (сканировать QR из самого Expo Go)
npm run start:tunnel  # то же, если телефон в другой сети
npm run start:dev  # для dev-сборки (нужна для входа в Google)
npm run typecheck  # проверка типов
```

## Сборка и обновления

```
npm run build:apk               # новый APK (профиль preview, канал preview)
npm run ota -- -m "что изменилось"  # обновление по воздуху для установленного APK
```

Обновление по воздуху (EAS Update) доставляет только JS-код и картинки. Приложение
проверяет обновление при запуске, скачивает его и применяет при следующем запуске.

Новый APK нужен, если добавлен или обновлён нативный пакет (`npx expo install ...`
с нативной частью), изменены `app.json`/плагины или версия Expo. В этом случае
поднимите `version` в `app.json` (runtimeVersion = версия приложения), соберите
APK и установите его; старые APK перестанут получать новые обновления.

Ключи Supabase для `npm run ota` берутся из `.env.local` (в сборку APK — из `eas.json`).

## Структура

```
src/
  app/            экраны (путь файла = маршрут)
    _layout.tsx     корень: тема, БД (миграции + стартовые данные), фильтры
    index.tsx       стартовый экран → Операции
    (tabs)/         нижнее меню: accounts, categories, transactions, budget, overview
    transaction/new.tsx            ввод операции (модальное окно)
    account|category|debt/[id].tsx создание (id = new) и редактирование
    settings.tsx
  components/     общие UI-элементы (Screen, Card, ListRow, FormField, ChipGroup, IconColorPicker, ...)
  features/       крупные части экранов по разделам (accounts, categories, transactions, debts, finances, overview, settings)
  hooks/          useDbQuery (запрос к БД с автообновлением после изменений), useRates, useMainCurrency
  db/             схема Drizzle, подключение, провайдер миграций, стартовые категории
  domain/         чистая логика без UI и БД: деньги, валюты, курсы, периоды, типы, id
  repositories/   чтение и запись в БД; экраны работают только через них
  services/       курсы ПРБ (rates/), позже резервная копия в Google Таблицу (backup/)
  state/          общий фильтр: выбранный счёт и период
  theme/          палитра из прототипа, светлая и тёмная темы, отступы
  i18n/           все тексты интерфейса (ru.ts)
drizzle/          сгенерированные SQL-миграции
```

Слои зависят только «вниз»: `app → components/state → repositories/services → db → domain`.

## Правила данных

- Деньги — целые копейки (`INTEGER`), никаких дробных сумм.
- id строк — UUID, чтобы бэкап в Google Таблицу можно было восстановить.
- Удаление мягкое: `deleted = 1`, у каждой строки `created_at` / `updated_at` для синхронизации.
- Перевод между счетами хранит обе суммы (`amount`, `to_amount`) и курс `rate`, курс правится руками.
- Курс USD↔EUR и др. считается через PRB.
- Остаток счёта = `initial_balance` + операции. При ручной правке остатка меняется `initial_balance`, история не трогается.
  У долговых счетов остаток отрицательный. Счёт с операциями не удаляется, а уходит в архив.

## Изменение схемы БД

1. Правим `src/db/schema.ts`.
2. `npm run db:generate` — в `drizzle/` появится новая миграция.
3. При запуске приложение применит её само.
