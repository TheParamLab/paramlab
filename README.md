# ParamLab

Сервис 3D-печати готовых моделей и изделий с доставкой по России. Пользователь
может загрузить STL/STEP/3MF-модель или выбрать проверенное изделие из витрины,
оценить стоимость печати, оформить заказ, оплатить его и отслеживать производство
в личном кабинете.

Репозиторий — production-монорепозиторий на Bun и Turborepo. Веб-приложение,
типизированный API, база данных, фоновые задачи, email, файловое хранилище, платежи и
инфраструктура развертывания находятся в одном workspace.

## Основные возможности

- маркетинговый лендинг `paramlab.ru` с конфигуратором изделий и расчетом цены;
- личный кабинет `/cabinet`: библиотека деталей, checkout, заказы, настройки;
- вход и регистрация через `/auth` на Better Auth;
- end-to-end типизированный API на oRPC без кодогенерации клиентов;
- PostgreSQL через Drizzle ORM с версионируемыми SQL-миграциями;
- загрузка файлов в S3-compatible Yandex Object Storage через presigned URL;
- транзакционные письма через Yandex Cloud Postbox с fallback в Resend;
- локальная почтовая песочница на inbucket;
- оплата через YooKassa и webhook `/api/payments/yookassa`;
- интеграция с Ozon Delivery API;
- фоновые задачи и durable workflows через Hatchet;
- структурированное логирование и OpenTelemetry tracing;
- Docker-образ Next.js standalone и deployment в single-node k3s.

## Технологический стек

| Слой               | Технологии                                                            |
| ------------------ | --------------------------------------------------------------------- |
| Runtime и monorepo | Bun, Turborepo, TypeScript                                            |
| Web                | Next.js 16 App Router, React 19, Cache Components/PPR, React Compiler |
| UI                 | Tailwind CSS v4, shadcn/ui/Base UI                                    |
| API                | oRPC 2 beta, TanStack Query, Zod                                      |
| Database           | PostgreSQL, Drizzle ORM, PGlite для unit-тестов                       |
| Auth               | Better Auth, admin plugin, bootstrap-список `ADMIN_EMAILS`            |
| Background jobs    | Hatchet; без токена задачи выполняются inline                         |
| Email              | React Email, Yandex Cloud Postbox, Resend, inbucket локально          |
| Storage            | Yandex Object Storage по S3 API                                       |
| Платежи и доставка | YooKassa, Ozon Delivery API                                           |
| Observability      | OpenTelemetry, structured logger с `trace_id`/`span_id`               |
| Качество           | Biome, sherif, knip, Bun tests, Playwright                            |
| Production         | Docker, GHCR, k3s, Traefik, PostgreSQL StatefulSet                    |

## Требования

- Bun `1.4.x` — версия зафиксирована в `packageManager` корневого `package.json`;
- Node.js `>=24.11.1 <25` — используется в production runtime и Docker-образе;
- Docker или Docker Desktop для локальных PostgreSQL и inbucket;
- Git Bash/WSL на Windows удобны для shell-команд, но основные package-скрипты
  кроссплатформенные.

## Быстрый старт

```bash
cp .env.example .env
docker compose up -d
bun install
bun db:migrate
bun dev
```

После запуска:

- приложение: <http://localhost:3000>;
- личный кабинет: <http://localhost:3000/cabinet>;
- вход: <http://localhost:3000/auth>;
- inbucket web UI для локальных писем: <http://localhost:9000>.

`.env` содержит секреты и не коммитится. Актуальный список переменных и
комментарии по ним находятся в `.env.example`.

Для проверки webhook-уведомлений, платежей, хранилища файлов и внешней
почты в условиях, близких к production, потребуются реальные ключи
соответствующих сервисов. Без `HATCHET_CLIENT_TOKEN` фоновая работа
выполняется inline в процессе приложения; с токеном worker запускается
отдельно:

```bash
bun jobs:dev
```

## Команды

Запускайте команды из корня репозитория. Для `build` и `test` используйте форму
`bun run <script>`: короткие `bun build` и `bun test` могут вызвать встроенные
команды Bun вместо скриптов из `package.json`.

| Команда             | Назначение                                                          |
| ------------------- | ------------------------------------------------------------------- |
| `bun dev`           | запустить Next.js app и зависимые workspace packages в watch-режиме |
| `bun dev:web`       | то же для web-приложения                                            |
| `bun dev:all`       | запустить все dev-скрипты в monorepo                                |
| `bun jobs:dev`      | запустить Hatchet worker в watch-режиме                             |
| `bun run build`     | собрать все apps/packages через Turborepo                           |
| `bun typecheck`     | TypeScript typecheck всех workspaces                                |
| `bun check`         | проверить lint и formatting через Biome                             |
| `bun check:fix`     | автоматически исправить lint/formatting                             |
| `bun run test`      | запустить unit-тесты                                                |
| `bun lint:ws`       | проверить consistency workspace package.json через sherif           |
| `bun lint:deps`     | найти unused files/exports/dependencies через knip                  |
| `bun e2e`           | запустить Playwright E2E; нужны Postgres и миграции                 |
| `bun db:generate`   | создать SQL migration по diff схемы Drizzle                         |
| `bun db:migrate`    | применить pending migrations                                        |
| `bun db:check`      | offline-проверка consistency migrations                             |
| `bun db:baseline`   | одноразовый baseline для базы, созданной через `db:push`            |
| `bun db:push`       | push схемы без migration; только для временных БД                   |
| `bun db:studio`     | открыть Drizzle Studio                                              |
| `bun storage:cors`  | одноразово применить CORS rules для bucket                          |
| `bun auth:generate` | регенерировать Better Auth schema                                   |
| `bun ui-add`        | добавить компонент shadcn/ui                                        |
| `bun clean`         | удалить node_modules/build artifacts через root script              |

Проверка перед завершением задачи:

```bash
bun check:fix
bun lint:deps
bun typecheck
bun run test
```

Для изменений схемы БД дополнительно нужны `bun db:generate`, review созданного
SQL и `bun db:migrate`.

## Структура репозитория

```text
apps/
  web/                  Next.js приложение: лендинг, /auth и /cabinet
    src/app/            App Router routes
    src/app/api/orpc/   встроенный oRPC HTTP handler
    src/app/api/auth/   Better Auth handler
    src/orpc/           server caller и browser client
    e2e/                Playwright tests
packages/
  api/                  oRPC procedures и appRouter
  auth/                 Better Auth configuration и role helpers
  config/               typed env, structured logger, paths
  db/                   Drizzle schema, migrations и DB client
  emails/               React Email templates и отправка писем
  jobs/                 Hatchet tasks и worker
  storage/              S3 helpers для Yandex Object Storage
  ui/                   shared UI components
  validators/           shared Zod schemas
tooling/
  github/               shared GitHub Action setup
  tailwind/             shared Tailwind theme
  typescript/           shared tsconfig
infra/                  отдельный git-репозиторий с k3s platform и runbooks
```

`apps/app-server` и `apps/docs` в этом репозитории отсутствуют: API обслуживается
встроенным route handler внутри `apps/web`.

## Переменные окружения

Минимальный локальный набор уже есть в `.env.example`:

- `POSTGRES_URL` — строка подключения к PostgreSQL;
- `APP_URL`, `NEXT_PUBLIC_APP_URL` — публичный URL приложения;
- `NEXT_PUBLIC_APP_NAME`, `NEXT_PUBLIC_APP_SHORT_NAME` — имя приложения;
- `EMAIL_SANDBOX_ENABLED=true`, `EMAIL_SANDBOX_HOST=localhost` — локальный
  inbucket.

Для production дополнительно настраиваются:

- `AUTH_SECRET` — обязательный сильный secret Better Auth;
- `ADMIN_EMAILS` — comma-separated bootstrap-список администраторов;
- `YANDEX_POSTBOX_*`, `EMAIL_FROM` и/или `RESEND_API_KEY` — отправка email;
- `YANDEX_STORAGE_*` — доступ к Object Storage;
- `YOOKASSA_SHOP_ID`, `YOOKASSA_SECRET_KEY` — платежи;
- `OZON_DELIVERY_CLIENT_ID`, `OZON_DELIVERY_CLIENT_SECRET` — доставка;
- `HATCHET_CLIENT_TOKEN` — отдельный worker для фоновых задач;
- `OTEL_EXPORTER_OTLP_ENDPOINT` — экспорт traces;
- `NEXT_PUBLIC_API_URL` — только если API вынесен на отдельный origin.

Новые переменные добавляются в Zod schema env, `runtimeEnv`, `.env.example` и,
если влияют на build, в `globalEnv` в `turbo.json`. В новом коде не нужно читать
`process.env` напрямую.

## База данных и миграции

Схема находится в `packages/db/src/schema/`. Для изменения таблицы или колонки:

1. измените schema в TypeScript;
2. выполните `bun db:generate`;
3. проверьте созданный SQL в `packages/db/migrations/`;
4. выполните `bun db:migrate`;
5. закоммитьте schema и migration вместе.

Уже примененные к общим окружениям миграции нельзя редактировать или
переупорядочивать. `db:push` подходит только для временных локальных баз, потому
что не оставляет версионируемую migration history.

Unit-тесты API используют in-memory PGlite и прогоняют те же миграции. E2E в CI
поднимает чистый PostgreSQL service, применяет миграции, собирает приложение и
запускает Playwright.

## API и архитектурные соглашения

- один файл на procedure в `packages/api/src/routers/<domain>/`;
- procedures строятся из `publicProcedure`, `protectedProcedure` или
  `adminProcedure`;
- ожидаемые ошибки объявляются через `.errors(...)` и выбрасываются как typed
  errors, а не как untyped `ORPCError`;
- в RSC API вызывается через `api` из `apps/web/src/orpc/server.ts`;
- в client components — через TanStack Query helpers из
  `apps/web/src/orpc/react.tsx`;
- серверные компоненты используются по умолчанию; `"use client"` добавляется
  только при необходимости;
- request-time данные в Next.js читаются в async component внутри `<Suspense>`,
  а не на верхнем уровне layout/page;
- route segment configs (`dynamic`, `runtime`, `revalidate`) не используются;
  кеширование выполняется через `"use cache"` и `cacheLife`;
- логирование — через `logger` из `@paramlab/config`, а не `console.log`.

Подробные правила для агента и контрибьюторов находятся в `CLAUDE.md`.

## Тестирование и CI

CI выполняет те же проверки качества, которые стоит запускать локально:

1. Biome lint/format;
2. sherif workspace consistency;
3. knip unused dependency/file analysis;
4. offline-проверку migrations;
5. build, typecheck и unit tests affected packages;
6. отдельный E2E job с PostgreSQL и Playwright.

GitHub Actions workflow находится в `.github/workflows/ci.yml`.

## Production deployment

Production-образ собирается из `apps/web/Dockerfile` как Next.js standalone:

```bash
docker build -f apps/web/Dockerfile -t ghcr.io/theparamlab/web:latest .
```

Контекст сборки — корень репозитория. `NEXT_PUBLIC_*` переменные вшиваются в
client bundle во время build; серверные секреты должны передаваться только в
переменные окружения контейнера во время выполнения.

Deployment в k3s автоматизирован в `.github/workflows/deploy-web.yml`:

1. workflow собирает Docker image и публикует его в GHCR;
2. затем обновляет image у Deployment `web` в namespace `paramlab`;
3. rollout считается успешным только после `kubectl rollout status`.

Каталог `infra/` является отдельным вложенным git-репозиторием. В нем находятся:

- bootstrap scripts для Ubuntu/Debian VPS и k3s;
- Traefik + Let's Encrypt configuration;
- shared PostgreSQL StatefulSet и backup CronJob;
- helper scripts для новых приложений, database/role и GHCR secrets;
- runbooks по установке, эксплуатации, backup/restore и обновлениям.

Начните с `infra/README.md`. Реальные `secrets.yaml`, kubeconfig, `.env` и
dockerconfigjson не должны коммититься ни в основной, ни в infra-репозиторий.

## Лицензия

MIT. См. `LICENSE`.
