# Готовим вместе

Сервис записи на кулинарные мастер-классы. Участники выбирают встречу и бронируют место, организаторы публикуют занятия и ведут список записей.

## Стек

- Node.js, Express и Zod для API и проверки данных.
- PostgreSQL и Prisma: пользователи, мастер-классы, записи.
- Redis: refresh-сессии с ротацией и отзывом токенов.
- Jest и Supertest для интеграционных тестов.
- Docker Compose для локального запуска приложения, PostgreSQL и Redis.

## Запуск через Docker Compose

1. Создай локальный env-файл из примера:

   ```sh
   cp .env.example .env
   ```

   В Windows PowerShell: `Copy-Item .env.example .env`.

2. При необходимости замени секреты в `.env`, затем выполни:

   ```sh
   docker compose up --build
   ```

3. Открой сайт на `http://localhost:3000`, документацию API — на `http://localhost:3000/api/docs`.

Compose запускает PostgreSQL и Redis с healthcheck, затем приложение применяет миграции, добавляет демонстрационные встречи и запускает API. Данные БД и Redis хранятся в именованных томах.

Демо-организатор создаётся из `SEED_ORGANIZER_EMAIL` и `SEED_ORGANIZER_PASSWORD`, заданных в `.env`. Укажи собственные значения перед локальным запуском или деплоем.

## Локальная разработка и тесты

Нужны Node.js 20+ и запущенные PostgreSQL/Redis. Установи зависимости, скопируй `.env.example` в `.env`, запусти инфраструктуру (`docker compose up -d db redis`), затем:

```sh
npm install
npx prisma generate
npm run db:deploy
npm run db:seed
npm run dev
```

Тесты используют отдельную `TEST_DATABASE_URL` и in-memory адаптер Redis, чтобы очистка тестовых данных не затрагивала расписание приложения. `docker compose up -d db` создаёт тестовую базу при первом запуске пустого тома, а локальный порт PostgreSQL пробрасывается только на `127.0.0.1`:

```sh
npm test
```

Набор включает 11 интеграционных тестов регистрации, валидации, логина, обновления токенов, CRUD мастер-классов, фильтров, бронирования, отмены и проверки прав владельца. Тестовое подключение задано в `.env.example`; если меняешь настройки БД, задай `TEST_DATABASE_URL` отдельно. Для уже созданного Postgres-тома тестовую БД можно добавить командой `docker compose exec db createdb -U postgres gotovim_vmeste_test` (подставь `POSTGRES_USER`, если менял его). Само приложение при обычном запуске подключается к настоящему Redis из Compose.

## Роли и правила

- `PARTICIPANT`: просмотр расписания, создание и управление своими записями.
- `ORGANIZER`: создание, редактирование и удаление собственных мастер-классов; просмотр записей на свои встречи.
- Регистрация всегда создаёт роль участника. Роль организатора выдаётся через seed или администратором базы.
- На встречу нельзя записаться дважды, если запись активна, или если свободных мест нет. Отменённую запись можно создать повторно.
- Access-токен живёт 15 минут; refresh-токен — 7 дней, его идентификатор хранится в Redis и ротируется при обновлении.

## Маршруты

Все ответы имеют вид `{ "success": true, "data": ... }`; ошибки — `{ "success": false, "error": { "code", "message", "details?" } }`.

| Метод | Путь | Назначение | Доступ |
| --- | --- | --- | --- |
| `POST` | `/api/auth/register` | Регистрация участника, выдача пары токенов | Публичный |
| `POST` | `/api/auth/login` | Вход | Публичный |
| `POST` | `/api/auth/refresh` | Ротация пары токенов | Refresh-токен |
| `POST` | `/api/auth/logout` | Отзыв refresh-сессии | Refresh-токен |
| `GET` | `/api/auth/me` | Текущий пользователь | Access-токен |
| `GET` | `/api/workshops` | Список, фильтры, сортировка, пагинация | Публичный |
| `GET` | `/api/workshops/:id` | Детали мастер-класса | Публичный |
| `POST` | `/api/workshops` | Создать мастер-класс | Организатор |
| `PATCH` | `/api/workshops/:id` | Изменить свой мастер-класс | Организатор-владелец |
| `DELETE` | `/api/workshops/:id` | Удалить свой мастер-класс | Организатор-владелец |
| `GET` | `/api/bookings` | Свои записи; организатору — записи на его встречи | Access-токен |
| `POST` | `/api/bookings` | Записаться (`workshopId`) | Access-токен |
| `GET` | `/api/bookings/:id` | Детали записи | Владелец или организатор встречи |
| `PATCH` | `/api/bookings/:id` | Отменить запись (`status: CANCELLED`) | Участник-владелец |
| `DELETE` | `/api/bookings/:id` | Удалить запись | Владелец или организатор встречи |
| `GET` | `/api/health` | Проверить API, PostgreSQL и Redis | Публичный |
| `GET` | `/api/docs` | Swagger UI | Публичный |

Фильтры расписания: `page`, `limit` (до 50), `cuisine`, `city`, `dateFrom`, `dateTo`, `search`, `sort` (`soonest`, `price-asc`, `price-desc`). OpenAPI JSON доступен на `/api/openapi.json`.

## Деплой на Railway

В Railway добавь сервис приложения из репозитория (сборка по `Dockerfile`), PostgreSQL и Redis. Для приложения задай `DATABASE_URL`, `REDIS_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `ACCESS_TOKEN_TTL`, `REFRESH_TOKEN_TTL`, `CLIENT_ORIGIN`, `SEED_ORGANIZER_EMAIL` и `SEED_ORGANIZER_PASSWORD`. Используй `DATABASE_URL` от Railway PostgreSQL и URL Redis из Railway. Команда контейнера применяет миграции перед стартом, healthcheck задан на `/api/health`. После деплоя сгенерируй домен приложения и проверь `/api/health` и `/api/docs`.
