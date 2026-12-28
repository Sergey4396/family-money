# Семейный бюджет

Веб-приложение для совместного учёта расходов семьи. Работает на российском
хостинге **Timeweb Cloud** и не зависит от Supabase и VPN.

Стек:

- **Фронтенд:** Next.js 16 (статический экспорт) + React 19 + TypeScript +
  Tailwind CSS 4.
- **Бэкенд:** Node.js 22 + Express 5 + TypeScript (`server/`), собственная
  авторизация по email и паролю (bcrypt + серверные сессии).
- **База данных:** PostgreSQL 16 на том же облачном сервере Timeweb Cloud.

## Что умеет

- **Аккаунты и семья.** Регистрация по email и паролю, вход, сохранение сессии,
  смена имени. Аккаунт можно удалить в приложении или на сайте («Настройки» →
  «Удалить аккаунт»): email, имя и сессии удаляются; организатор передаёт права
  следующему участнику, последний участник удаляет семью целиком, а расходы в
  семье с другими участниками остаются обезличенными. Один аккаунт — одна семья.
  Семью создаёт организатор, остальные присоединяются по коду приглашения из 8
  символов. Организатор может переименовать семью, обновить код и исключить
  участника; выйти может любой. При выходе организатора права переходят
  следующему участнику, выход последнего удаляет семью и все её данные.
- **Расходы.** Только расходы (без балансов и остатков): сумма, дата, категория
  (обязательно), комментарий, кто потратил, несколько тегов. Список по месяцам,
  поиск по описанию, фильтры по категории, тегу и участнику.
- **Категории и теги.** Категории — «на что» (одна на расход, с цветом), теги —
  сквозные метки («отпуск», «дети», «ремонт»), их может быть несколько. Всё
  настраивается в «Настройках»; новые теги можно добавлять прямо из формы
  расхода.
- **Аналитика.** Итоги за месяц, сравнение с прошлым месяцем, расходы по дням,
  разбивка по категориям, тегам и участникам.
- **Импорт выписок.** CSV и Excel (`.xlsx`, `.xls`): автоопределение разделителя,
  кодировки (UTF-8 / Windows-1251), строки заголовков и столбцов; предпросмотр;
  выбор категории и участника; защита от повторной загрузки тех же операций.
  Примеры — в `samples/statement-example.csv` и `samples/statement-example.xlsx`.
- **Лимит бесплатного облака.** В облачной семье без Премиума можно хранить
  до **200 расходов** (проверяется на сервере при добавлении и импорте;
  редактирование и удаление существующих записей не блокируются). Локальный
  офлайн-режим без ограничений. Премиум снимает лимит для всей семьи;
  `GET /api/family` возвращает `isPremium`, `expenseCount`, `expenseLimit`.
  В настройках показывается счётчик «Расходов в облаке: N из 200» с прогрессом
  и экраном «Премиум для семьи»; при превышении лимита тот же экран открывается
  из формы расхода и импорта.
- **VIP / Премиум.** Статус хранится на нашем сервере. Ручной VIP ведётся по
  **email** в общей таблице `vip_emails` (действует для всех продуктов,
  подключённых к этому списку) и виден в `user_effective_premium`; локальный
  `premium_users` остаётся для будущих IAP/промо. Аккаунт `s.s.r@mail.ru` —
  администратор и VIP. Админка: `/admin/vip/` — выдать/снять VIP на срок или
  бессрочно, поиск пользователей, аудит в `admin_audit_log`;
  `/admin/analytics/` — дашборд аналитики. Другие продукты могут проверять VIP
  через `GET /api/internal/vip?email=...` с заголовком `X-Internal-Key`
  (переменная `INTERNAL_API_KEY`). В интерфейсе VIP-пользователь видит бейдж
  «VIP · Премиум». Распознавание чеков доступно всем; VIP снимает лимит 200
  расходов в облаке.
- **Тёмная тема** — системная, светлая или тёмная: переключается вручную
  (иконка в шапке и карточка «Оформление» в настройках), выбор сохраняется в
  браузере; также поддерживается автоматическое следование теме системы.
  Мобильная вёрстка с нижней навигацией.

### Ограничения текущей версии

- Нет подтверждения email, восстановления и смены пароля, ограничения частоты
  попыток входа (для семейного приложения; при публичном запуске стоит добавить).
- Валюта одна — ₽; категории плоские; бюджетов/лимитов и повторяющихся операций
  нет.
- Импорт выписок — CSV и Excel; PDF не поддерживается.
- Банковские API не подключены: импорт выписок закрывает задачу без хранения
  банковских логинов.
- Правовые документы для «Семейного бюджета»: `/privacy/` и `/terms/`
  (русская и английская версии; старые страницы `terms-of-use` на сайте
  riabinin.net относятся к другим приложениям и для этого сервиса не подходят).

## Структура

```
src/                         фронтенд (Next.js, статический экспорт)
  app/                       маршруты: /, /analytics/, /import/, /settings/,
                             /privacy/, /terms/ (правовые документы)
  components/                AuthProvider, FamilyProvider, ThemeProvider, AppShell, экраны и диалоги
  lib/
    apiClient.ts             fetch к API, токен в localStorage, ошибки, 401 → выход
    api.ts                   все методы API
    statement.ts             разбор CSV/Excel, определение столбцов, дедупликация
    analytics.ts, dates.ts, format.ts, constants.ts, errors.ts, styles.ts, types.ts
server/                      бэкенд (Express + PostgreSQL)
  src/
    index.ts                 Express, CORS, /health, запуск
    config.ts, db.ts         env и пул pg
    schema.ts                идемпотентная схема БД (создаётся при старте)
    auth.ts                  bcrypt, сессии, middleware, профиль
    http.ts                  HttpError и обработчик ошибок
    helpers.ts               валидация, доступ к семье, коды приглашений
    routes/auth.ts           /api/auth/*
    routes/family.ts         /api/family/*
    routes/categories.ts     /api/categories/*
    routes/tags.ts           /api/tags/*
    routes/expenses.ts       /api/expenses/*, импорт
  scripts/
    import-supabase-export.mjs  перенос выгрузки из старой базы Supabase
supabase/migrations/         архив прежней версии на Supabase (не используется)
samples/                     примеры выписок для проверки импорта
tools/test-statement.mts     тесты разбора выписок
```

## API

Все ответы — JSON; ошибки — `{ "code": "...", "message": "..." }` (сообщения
на русском, пригодны для показа пользователю). Защищённые методы принимают
`Authorization: Bearer <token>`.

| Метод | Путь | Назначение |
| --- | --- | --- |
| `POST` | `/api/auth/register` | регистрация `{ email, password, displayName }` → `{ token, user }` |
| `POST` | `/api/auth/login` | вход `{ email, password }` → `{ token, user }` |
| `POST` | `/api/auth/logout` | удалить текущую сессию |
| `POST` | `/api/premium/ios/verify` | проверка транзакции StoreKit 2 (авторизация) |
| `POST` | `/api/premium/ios/notifications` | вебхук App Store Server Notifications V2 |
| `GET` | `/api/auth/me` | текущий пользователь |
| `PATCH` | `/api/auth/profile` | сменить имя `{ displayName }` |
| `DELETE` | `/api/auth/account` | удалить аккаунт и связанные данные |
| `GET` | `/api/family` | семья и роль или `null` |
| `GET` | `/api/family/members` | участники семьи |
| `POST` | `/api/family` | создать семью `{ name }` (стартовые категории создаются сразу) |
| `POST` | `/api/family/join` | присоединиться `{ code }` |
| `PATCH` | `/api/family` | переименовать семью (владелец) |
| `POST` | `/api/family/regenerate-code` | новый код приглашения (владелец) |
| `DELETE` | `/api/family/members/:userId` | исключить участника (владелец) |
| `POST` | `/api/family/leave` | выйти из семьи |
| `GET/POST` | `/api/categories` | список / создать категорию `{ name, color }` |
| `PATCH/DELETE` | `/api/categories/:id` | изменить / удалить категорию |
| `GET/POST` | `/api/tags` | список / создать тег `{ name }` |
| `PATCH/DELETE` | `/api/tags/:id` | изменить / удалить тег |
| `GET` | `/api/expenses?from=&to=` | расходы семьи за период (с тегами и именами) |
| `POST` | `/api/expenses` | создать расход |
| `PATCH/DELETE` | `/api/expenses/:id` | изменить / удалить расход |
| `POST` | `/api/expenses/import` | пакетный импорт строк выписки с дедупликацией |
| `POST` | `/api/analytics/events` | приём пачки событий продуктовой аналитики (до 100) |
| `GET` | `/api/admin/analytics/summary?days=` | сводка аналитики (только администратору) |
| `GET` | `/api/admin/vip?query=` | глобальный VIP-список по email (админ) |
| `POST` | `/api/admin/vip` | выдать/обновить VIP `{ email, active, expiresAt, note }` |
| `DELETE` | `/api/admin/vip/:email` | снять VIP |
| `GET` | `/api/admin/users?query=` | поиск пользователей для админки |
| `GET` | `/api/admin/audit` | журнал действий администраторов |
| `GET` | `/api/internal/vip?email=` | проверка VIP для других продуктов (`X-Internal-Key`) |

Доступ проверяется в API: все данные видны только участникам семьи, чужие
категории/теги/расходы изменить нельзя.

## База данных

Схема создаётся автоматически при старте API (`ensureSchema` в
`server/src/schema.ts`) и идемпотентна.

- `users` — email (уникальный без учёта регистра), `password_hash` (bcrypt),
  `display_name`.
- `sessions` — SHA-256 хэш токена, пользователь, срок действия (90 дней).
- `families` — название, владелец, уникальный `invite_code`.
- `members` — состав семьи и роль (`owner`/`member`), один пользователь — одна
  семья.
- `categories` — категории семьи (название 1–40, цвет `#RRGGBB`), уникальны в
  пределах семьи без учёта регистра.
- `tags` — теги семьи (название 1–30), уникальны в пределах семьи.
- `expenses` — расходы: сумма `numeric(12,2) > 0`, дата, заметка ≤ 500, автор
  (`created_by`), кто потратил (`user_id`), источник `manual`/`import`,
  `import_key` для дедупликации.
- `expense_tags` — связь расходов и тегов.
- `premium_users` — локальный VIP/Премиум (будущие IAP/промо).
- `vip_emails` — глобальный VIP по email для всех продуктов (ручное управление
  из `/admin/vip/`), `admin_audit_log` — журнал действий админов.
- `apple_subscriptions` — подписки App Store (original transaction id, user,
  product, environment, status, expires_at); `premium_users` обновляется при
  проверке чека/вебхука (`source='ios'`).
- `analytics_events` — события продуктовой аналитики (приложение, `user_id` или
  `install_id`, сессия, имя события, экран, платформа/версии, свойства);
  события шлют iOS-приложение и веб-версия. Дашборд — `/admin/analytics/`
  (доступ по `users.is_admin`, администратор `s.s.r@mail.ru`).

## Запуск локально

Нужны Node.js 22+ и PostgreSQL (локальный или удалённый).

```bash
npm install
npm install --prefix server
```

Фронтенд — `.env.local` (см. `.env.example`):

```env
NEXT_PUBLIC_API_URL=http://localhost:4200
```

Бэкенд — `server/.env.local` (см. `server/.env.example`):

```env
DATABASE_URL=postgresql://fm_admin:password@127.0.0.1:5432/family_money
DATABASE_SSL=disable
PORT=4200
CORS_ORIGINS=http://localhost:3000,http://127.0.0.1:3000
SESSION_TTL_DAYS=90
```

Запуск в двух терминалах:

```bash
npm run dev:api     # API на http://localhost:4200, схема создастся сама
npm run dev         # фронтенд на http://localhost:3000
```

Проверка API: `curl http://localhost:4200/health` → `{"ok":true}`.

## Сборка и деплой на Timeweb Cloud

Фронтенд — App Platform, приложение `family-money`, ID `315583`:
- сайт: https://sergey4396-family-money-c82b.twc1.net
  (репозиторий `https://github.com/Sergey4396/family-money`, ветка `main`);
- статический экспорт (`/out`), команда сборки
  `npm ci --include=dev && npm run build`;
- переменная `NEXT_PUBLIC_API_URL=https://fm.109.73.194.197.sslip.io` задана в
  настройках приложения до сборки;
- автодеплой выключен: после пуша нужно запустить деплой в панели или через API
  Timeweb (`POST /api/v1/apps/315583/deploy`).

API и PostgreSQL — существующий облачный сервер Timeweb `Honest Linnet`
(`109.73.194.197`, Ubuntu 24.04, 1 CPU / 1 ГБ RAM / 15 ГБ):
- PostgreSQL 16 слушает только `127.0.0.1:5432`, база `family_money`,
  пользователь `fm_admin`; пароль хранится вне репозитория (в окружении сервиса
  и локальном `~/.config/timeweb/family-money-db.json`).
- API: `/opt/family-money-api` (собранный `server/dist`, production
  `node_modules`), systemd-юнит `family-money-api`, порт `127.0.0.1:4200`,
  ограничение памяти `MemoryMax=256M`, переменные в
  `/etc/family-money-api.env`.
- HTTPS: Caddy (`/etc/caddy/Caddyfile`) проксирует
  `https://fm.109.73.194.197.sslip.io` на `127.0.0.1:4200`, сертификат
  Let's Encrypt выпускается и продлевается автоматически.
- Бэкап: `/usr/local/sbin/fm-db-backup.sh` по cron в 03:27, сжатые дампы
  `pg_dump` лежат в `/var/backups/family-money` 14 дней.
- Обновление API вручную: `npm run build:api`, затем скопировать `server/dist`,
  `server/package*.json` в `/opt/family-money-api`, выполнить
  `npm ci --omit=dev` и `systemctl restart family-money-api`.

## Перенос данных из старой версии Supabase

Старая база Supabase осталась нетронутой как архив. Для переноса использовалась
выгрузка таблиц `fm_*` и скрипт `server/scripts/import-supabase-export.mjs`:

```bash
cd server
DATABASE_URL=postgresql://fm_admin:password@127.0.0.1:5432/family_money \
DATABASE_SSL=disable \
node scripts/import-supabase-export.mjs /path/to/export.json "новый-пароль-владельца"
```

Скрипт сохраняет UUID пользователей, семьи, категории, теги, расходы и связи
тегов; владельцу задаётся новый пароль, для остальных участников создаются
технические записи без входа.

## Проверки

```bash
npm run lint
npx tsc --noEmit
npm run typecheck:api
npx tsx tools/test-statement.mts   # тесты разбора CSV/Excel
npm run build:api
npm run build
```
