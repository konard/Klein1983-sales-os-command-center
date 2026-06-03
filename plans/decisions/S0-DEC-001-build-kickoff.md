<!-- Статус валидации: N/A — decision log (журнал решений, шаг 4.1 kickoff), не план-функция. -->
# S0-DEC-001 — Build Kickoff Decision Log

**Тикет:** `S0-DEC-001` (Execution Pack §4.2) · **Req:** REQ-GLOB-001, REQ-GLOB-005
**Дата:** 2026-06-04 · **Owner:** владелец проекта (Founder / Head of Sales) в роли PM+Tech Lead
**Покрывает AC:** AC0 (validation-стек + test-runner зафиксированы), AC9 (M0 critical decisions: закрытые + отложенные с owner/date).
**Статус:** принято. Закрытые решения — ратификация pre-entry decisions (`plans/2026-06-03-mvp-pre-entry-decisions.md`) + технический стек.

> Формат: D-### | решение | обоснование | альтернатива (почему нет). Provisional-пункты помечены явно.

## 1. Технический фундамент (Канал 1)

| # | Решение | Обоснование | Альтернатива отвергнута |
|---|---|---|---|
| D-001 | **Раскладка репозитория — вариант В** (аменд 2026-06-04, см. ниже; изначально был Б). git в корне; Next-приложение в подпапке **`deal-os/`**; локальное зеркало спек-пакета (`business/`, `App/`, `sales-*.md`) в `.gitignore` (канон — Канал 2 на Я.Диске). | Канал 1 = чистый код-репозиторий без двойного источника правды; запуск Next из `deal-os/` (где нет `App/`) снимает коллизию `App/`↔`app/`. | А (docs в git) — размывает 3-канальную модель; Г (переименовать vault `App/`) — ломает ссылки в CLAUDE.md/плане и расходится с каноном Канала 2. Выбор владельца 2026-06-04. |

> **Аменд D-001 (2026-06-04, Ф1).** Изначально выбран **Б** (app в корне через `src/app`). На реализации Ф1 выяснилось: на case-insensitive APFS корневая vault-папка `App/` совпадает с `app/`, и `next dev` (Turbopack) принимал её за корень App-Router → `/` отдавал 404. Флаг `--src-dir` коллизию **не снимает** (Next зондирует корневой `app` независимо); конфига-обхода в Next 16 нет; прод (`next build`/`start`) собирался верно — ломался только dev. Решение владельца — перейти на **В**: Next-app перенесён в `deal-os/`, git остаётся в корне, CI получил `working-directory: deal-os`. dev и прод после переноса работают одинаково.
| D-002 | **Фреймворк — Next.js 16.2.7** (App Router, TypeScript, `src/`). | Канонический стек спека (FR §16); App Router — целевая архитектура supervised server routes. ⚠️ Next 16 имеет breaking changes — гайд в `node_modules/next/dist/docs/` обязателен перед кодом. | Pages Router — устаревает; иной фреймворк — вне спека. |
| D-003 | **Validation-стек — Zod** (`^3.24`). | Спек требует validate→redact→…→log; Zod — единый слой схем для входов, AIOutputEnvelope, write helper. Совпадает с FR §16. | io-ts/yup — меньше экосистема в спеке; ручная валидация — небезопасно. |
| D-004 | **Test runner — Vitest** (`^2.1`); команда `test:run` в CI. Playwright — **отложен до Sprint 1** (в Sprint 0 нет UI для E2E). | Sprint 0 тесты — node-уровня (redaction, write helper, envelope, seed) → Vitest достаточно и быстр. | Jest — медленнее с ESM/TS; Playwright сейчас — нечего гонять (non-goal: UI). |
| D-005 | **ORM / миграции — Drizzle ORM + drizzle-kit, драйвер better-sqlite3, БД SQLite.** Внедряется в Фазе 2 (`S0-FND-002`); SQLite в режиме **WAL + busy_timeout, одно соединение** (AC5). | Типобезопасные миграции + reset; better-sqlite3 — синхронный single-writer, предсказуем для аудит-порядка записи. | Prisma — тяжелее для embedded SQLite; raw SQL — нет типобезопасности схемы. |
| D-006 | **Runtime — Node 22** (CI `node-version: 22`, локально v22.22). | LTS-линия, совпадает с локальной средой и хуками `.claude`. | Node 20 — допустимо, но фиксируем верх. |
| D-007 | **CI-гейт — GitHub Actions:** `lint → typecheck → test → build` на push/PR в `main`. | Соответствует AC0 («CI зелёный») и `S0-QA-001`. | Без CI — нет gate на регрессии фундамента. |

## 2. Ратификация продуктовых узлов (pre-entry decisions → M0)

| # | Узел | Решение | Источник |
|---|---|---|---|
| D-010 | Якорный flow / вход | **Training-first (узел 1 = В/б):** новый менеджер → «Обучение»; **ядро остаётся Deal OS** (не LMS). | узел 1 |
| D-011 | Пилотный пользователь | **Малая команда:** Founder/Head + 1 sales manager + Content Owner + Delivery reviewer + QA observer. | узел 2 / DEC-P8-002 |
| D-012 | Форматы экспорта R1 | **Markdown + HTML;** PDF — post-MVP. | узел 3 / DEC-P8-004 |
| D-013 | Privacy / что хранить | **Redacted заметки/summary + proposal drafts + структурированные AI-outputs; raw-транскрипты OFF по умолчанию.** | узел 4 / DEC-P8-005 + Privacy & Retention Policy v1 |
| D-014 | Аппруверы | **Head/Founder** — price/timeline/scope/sensitive claims; **Content Owner** — обновления библиотеки. | узел 5 / DEC-P8-003 |

## 3. Owner-карта M0 (роли пилота → исполнитель)

Команда малая/solo: фактический владелец всех ролей на старте — **владелец проекта (Founder / Head of Sales)**. Закреплено для трассируемости тикетов (закрывает pre-mortem P8 «тикеты без исполнителя»):

| Роль в тикетах | Носитель (M0) |
|---|---|
| PM + Tech Lead | владелец проекта |
| Data Owner | владелец проекта |
| Security + AI Engineer | владелец проекта |
| QA Lead | владелец проекта |
| Head of Sales (аппрувер) | владелец проекта |
| Content Owner (библиотека) | владелец проекта |

## 4. Отложенные решения (owner + date/условие) — AC9

| # | Решение | Почему откладываем | Owner | Когда / триггер |
|---|---|---|---|---|
| D-020 | **AI-провайдер и ключи** | Sprint 0 на deterministic-адаптере; envelope-схема **provisional** (AC6). | владелец проекта | К старту тикета `S1-AI-001` (Sprint 1, deterministic `review_call`) — выбрать провайдера до live-AI за feature-flag. Чек-поинт: при входе в Sprint 1. |
| D-021 | **Auth-stub для MVP** | Internal-first, basic roles; не блокирует фундамент. Стаб реализуется в `S0-FND-005` (Фаза 3): выбор роли Sales/Head/Delivery/Content Owner/Admin + `/api/me`. | владелец проекта | Реализация — Фаза 3 этого спринта; продакшн-auth — отдельное решение перед пилотом (M8). |
| D-022 | **AIOutputEnvelope-схема — provisional** | Финальная форма выводится из ответа реального провайдера, не из удобства стуба (pre-mortem P14). | владелец проекта + AI Engineer | Пересмотр вместе с D-020 (старт `S1-AI-001`). |
| D-023 | **Контейнеризация (Docker) — отложена** | Sprint 0/1 без деплой-таргета; `better-sqlite3` (нативный) уже валидируется CI на `ubuntu-latest` (`npm ci` пересобирает под Linux), т.е. отсрочка ничего не прячет; полный Docker = scope-creep фундамент-спринта. | владелец проекта | Полный Docker (Next `output: standalone` + Dockerfile + compose + том под `data/`) — к hardening/пилоту (**≈M7–M8**), ИЛИ раньше при появлении деплой-хоста / второго разработчика (`compose up`-онбординг). **Дешёвые провизии — в Фазе 2:** путь к SQLite через env `DB_PATH` → каталог `data/`; pin Node (`.nvmrc` + `engines` в package.json). Тогда контейнеризация позже = ~30–60 мин. |

## 5. Известные риски на момент kickoff (для трассировки)

- **Dev-only supply-chain advisory:** `esbuild ≤0.24.2` (через `vite`→`vitest`) — затрагивает **только dev-сервер vite**, не продакшн-сборку Next и не рантайм. Фикс = мажорный bump Vitest→4 (breaking). **Принято временно**, не блокирует фундамент. Owner: владелец проекта. Пересмотр: при настройке полного test-config в `S0-QA-001` (Фаза 1) — оценить bump Vitest. _(Это не отписка: уязвимость не достижима в продакшн-пути и в CI без dev-сервера; зафиксирована с явным триггером пересмотра.)_

## Связи
- План: `plans/2026-06-04-sprint-0-foundation.md` (AC0, AC9; Фаза 0).
- Узлы: `plans/2026-06-03-mvp-pre-entry-decisions.md`.
- Зависимости/трекер: `S0-DEC-002` (`plans/decisions/S0-DEC-002-dependency-board.md`).
