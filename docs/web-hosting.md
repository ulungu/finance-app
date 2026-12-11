# Сайт «Финансы» в интернете (Cloudflare, бесплатно)

Сайт собирается сам из GitHub: после каждого изменения в ветке `main` Cloudflare за пару минут выкладывает новую версию. Всё ниже делается один раз, примерно за 20 минут.

## 1. Включить вход через Google в Supabase

Сейчас Supabase отвечает «provider is not enabled»: вход через Google там ещё не включён. Сделайте шаг 5 из [supabase-setup.md](supabase-setup.md):

1. Google Cloud → **APIs & Services → Credentials → Create credentials → OAuth client ID**, тип **Web application**.
2. **Authorized redirect URIs**: `https://othmdzhtejszfysvjwgk.supabase.co/auth/v1/callback`. **Create**, скопируйте Client ID и Client secret.
3. Supabase → **Authentication → Sign In / Providers → Google** → включить, вставить оба значения → **Save**.

Если экран согласия Google в режиме «Testing», ваша почта должна быть в списке **Test users**.

## 2. Создать сайт в Cloudflare

1. Зарегистрируйтесь на <https://dash.cloudflare.com/sign-up> (бесплатный тариф, карта не нужна).
2. Слева **Compute (Workers) → Workers & Pages** → **Create application** → **Import a repository** (или **Continue with GitHub**).
3. Разрешите Cloudflare доступ к GitHub, выберите репозиторий **ulungu/finance-app**.
4. Настройки:
   - Project name: `finance-app`
   - Build command: `npm run build:web`
   - Deploy command: `npx wrangler deploy`
   - Root directory / путь: оставить пустым
5. **Create and deploy** (или **Deploy**). Через 3–5 минут появится адрес вида `https://finance-app.ВАШЕ-ИМЯ.workers.dev`. Скопируйте его.

Если Cloudflare предлагает вместо этого **Pages**, тоже подойдёт: Build command `npm run build:web`, Build output directory `dist`, остальное по умолчанию. Адрес будет `https://finance-app.pages.dev`.

Ключи Supabase вводить не нужно: они уже лежат в проекте (`.env.production`).

## 3. Сообщить Supabase адрес сайта

Supabase → **Authentication → URL Configuration → Redirect URLs → Add URL**:

- `https://finance-app.ВАШЕ-ИМЯ.workers.dev/**` (ваш адрес из шага 2 и `/**` в конце)

Site URL не меняйте. В Google Cloud адрес сайта добавлять не нужно: Google возвращает человека на Supabase, а уже Supabase на сайт.

## 4. Проверить

Откройте адрес сайта → **Войти через Google** → выберите тот же аккаунт, что на телефоне. Операции подтянутся из облака.

Если сайт открылся, но вместо данных висит ошибка, пришлите снимок экрана.

## Для разработки

- `npm run build:web` собирает сайт в `dist/`; `npm run serve:web` показывает его на <http://localhost:8090>, как на хостинге.
- Чтобы входить через Google с локального сайта, добавьте в Redirect URLs ещё `http://localhost:8081/**` и `http://localhost:8090/**` (после проверки лучше убрать).
- Заголовки сайта задаёт файл `public/_headers`: COOP/COEP (без них SQLite в браузере не работает) и защитные
  (Content-Security-Policy, запрет показа в чужих фреймах и др.). В CSP прописан адрес Supabase: если проект
  Supabase сменится, поменяйте адрес и там, иначе сайт не сможет до него достучаться.
