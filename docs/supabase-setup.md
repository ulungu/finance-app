# Supabase: как подключить облако (пошагово)

Всё делается один раз, примерно за 20 минут. Нужны: браузер на компьютере и проект в Google Cloud, который вы уже создавали для бэкапа (docs/google-setup.md). Пока шаги не сделаны, приложение просто работает на телефоне, как раньше.

## 1. Создать проект Supabase

1. Откройте https://supabase.com и нажмите **Start your project**. Войдите через GitHub или почту.
2. **New project**:
   - Name: `finance` (любое).
   - Database Password: нажмите **Generate a password** и сохраните пароль в надёжном месте (в приложении он не нужен, но понадобится, если когда-нибудь подключаться к базе напрямую).
   - Region: **Central EU (Frankfurt)**, ближе всего к вам.
   - Plan: **Free**.
3. Подождите пару минут, пока проект создаётся.

## 2. Создать таблицы

1. Слева **SQL Editor** → **New query**.
2. Откройте на компьютере файл `app/supabase/migrations/20261208000000_init.sql`, скопируйте всё и вставьте в окно.
3. Нажмите **Run**. Должно появиться «Success. No rows returned».
4. Проверка: слева **Table Editor** — там таблицы accounts, categories, transactions, debts, budgets, rates, settings (пустые).

## 3. Ключи для приложения

1. Нажмите кнопку **Connect** вверху (или **Project Settings → API Keys**).
2. Скопируйте два значения:
   - **Project URL** — вида `https://abcdefgh.supabase.co`;
   - **Publishable key** — начинается с `sb_publishable_…` (в старых проектах называется `anon public`).
   - **Secret key / service_role никуда не копируйте**: он открывает всю базу.
3. В папке `app` создайте файл `.env.local` (он не попадает в git) с двумя строками:

   ```
   EXPO_PUBLIC_SUPABASE_URL=https://abcdefgh.supabase.co
   EXPO_PUBLIC_SUPABASE_KEY=sb_publishable_xxxxxxxx
   ```

Publishable key можно держать в приложении: без входа он не даёт увидеть ни одной строки (это обеспечивают правила RLS из шага 2).

## 4. Адреса возврата после входа

**Authentication → URL Configuration**:

- Site URL: `financeapp://`
- Redirect URLs → **Add URL**, добавьте две строки:
  - `financeapp://**` (собранное приложение)
  - `exp://**` (Expo Go) — **только на время разработки в Expo Go, потом удалите**: по такому адресу код входа
    может уйти в чужой проект Expo Go, открытый на телефоне по ссылке злоумышленника.

## 5. Вход через Google

В Google Cloud (тот же проект, что для бэкапа):

1. **APIs & Services → Credentials → Create credentials → OAuth client ID**.
2. Application type: **Web application** (именно Web: окно входа открывается в браузере, а проверяет его сервер Supabase). Name: `Supabase`.
3. **Authorized redirect URIs → Add URI**: `https://abcdefgh.supabase.co/auth/v1/callback` (ваш Project URL + `/auth/v1/callback`; точный адрес Supabase показывает на шаге 5 ниже как «Callback URL»).
4. **Create**, скопируйте **Client ID** и **Client secret**.

В Supabase:

5. **Authentication → Sign In / Providers → Google** → включить, вставить Client ID и Client secret → **Save**.

Экран согласия Google (OAuth consent screen) уже настроен для бэкапа; вход через Supabase просит только имя и почту, дополнительная проверка Google не нужна.

## 6. Вход по почте (запасной)

**Authentication → Sign In / Providers → Email** включён по умолчанию. Чтобы не ждать письма с подтверждением при регистрации, можно выключить **Confirm email** (аккаунт всё равно ваш личный).

## 7. Запуск

Перезапустите сервер разработки, чтобы приложение увидело `.env.local`:

```
npx.cmd expo start --go --clear
```

## Что важно знать

- **Бесплатный проект засыпает**, если неделю никто не заходил. Данные не теряются: на supabase.com откройте проект и нажмите **Restore**. Перед этим придёт письмо.
- **Резервных копий на бесплатном тарифе нет** — бэкап в Google Таблицу остаётся включённым.
- Схема базы меняется только новыми файлами в `app/supabase/migrations` (их так же выполняют в SQL Editor по порядку).
