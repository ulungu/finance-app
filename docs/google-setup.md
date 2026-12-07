# Вход через Google и копия в Google Таблицу: что настроить

Код уже готов. Чтобы вход заработал, нужны две вещи: проект в Google Cloud и своя сборка приложения
(в Expo Go вход через Google не работает, это ограничение Google и Expo).

## 1. Аккаунт Expo и сборка

1. Зарегистрироваться на https://expo.dev (бесплатно).
2. В папке `app` выполнить:
   ```
   npm install -g eas-cli
   eas login
   eas init
   eas build --profile preview --platform android
   ```
   `eas init` привяжет проект к аккаунту. При первой сборке EAS предложит создать ключ подписи: согласиться.
3. Узнать отпечаток ключа подписи: `eas credentials` → Android → `preview` → строка **SHA-1 Fingerprint**.
   Он понадобится в шаге 2.4.
4. Когда сборка закончится, EAS даст ссылку на APK: открыть её на телефоне и установить.

Для разработки с мгновенным обновлением есть профиль `development` (`eas build --profile development --platform android`),
у него тот же ключ подписи.

## 2. Проект в Google Cloud

1. https://console.cloud.google.com → создать проект, например «Финансы».
2. «APIs & Services» → «Library»: включить **Google Sheets API** и **Google Drive API**.
3. «OAuth consent screen» (Google Auth Platform → Branding / Audience):
   - тип **External**, название приложения «Финансы», ваша почта как контактная;
   - в «Data access» добавить scope `.../auth/drive.file` (он «нечувствительный», проверка Google не нужна);
   - в «Audience» нажать **Publish app** (перевести в In production). Пока приложение в режиме Testing,
     Google обрывает вход через 7 дней. Если публиковать не хочется, добавьте свою почту в Test users.
4. «Credentials» → «Create credentials» → «OAuth client ID»:
   - тип **Android**;
   - Package name: `com.julia.financeapp`;
   - SHA-1: отпечаток из шага 1.3.
   Если позже будет ещё одна подпись (например, Google Play App Signing), для неё нужен ещё один Android-клиент.

Ключи и файлы в приложение вставлять не нужно: Google узнаёт приложение по имени пакета и отпечатку.

## 3. Проверка

1. Открыть приложение → меню (значок профиля) → «Данные» → «Войти через Google».
2. Нажать «Сделать копию сейчас». На Google Диске появится таблица «Финансы — резервная копия».
3. Дальше копия обновляется сама: при запуске, если прошло больше суток и были изменения.

Ошибка `DEVELOPER_ERROR` при входе почти всегда значит, что SHA-1 или имя пакета в Google Cloud не совпадают со сборкой.
