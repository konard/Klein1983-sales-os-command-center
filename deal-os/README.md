# Deal OS — приложение (Канал 1)

Внутренний **Sales OS Command Center / Deal OS** — фундамент (Sprint 0). Next.js 16 (App
Router, TypeScript) + локальная SQLite. Раскладка **В**: всё приложение в `deal-os/`,
npm-команды выполняются из этой папки.

> ⚠️ Next.js **16** (не 15) — есть breaking changes (App Router, кэш). Перед кодом в новых
> фазах сверяйся с `node_modules/next/dist/docs/`. Причина подпапки `deal-os/` — коллизия
> корневой vault-папки `App/` с Next-`app/` на case-insensitive APFS (S0-DEC-001 D-001).

## Требования
- **Node 22** (`.nvmrc` + `engines` в `package.json`). `nvm use` подхватит версию.

## Команды
```bash
npm install        # из deal-os/ (better-sqlite3 — нативный, собирается под платформу)
npm run dev        # editorial-shell, http://localhost:3000
npm run build      # прод-сборка Next
npm run lint
npm run typecheck
npm run test:run   # Vitest (QA-SHELL-001, QA-SEED-001)
```

## База данных (Sprint 0, Ф2)
Стек: **Drizzle ORM + drizzle-kit + better-sqlite3**, SQLite (D-005).

- **Одно соединение на процесс** (рантайм-синглтон в `src/db/client.ts`), режим **WAL +
  `busy_timeout=5000`**, `foreign_keys=ON` — безопасный single-writer и предсказуемый порядок
  записи `validate → redact → tx → log` (AC5).
- **Путь к БД — через env `DB_PATH`** (провизия Docker-deferred D-023). По умолчанию
  `data/deal-os.db` (каталог `data/` под том в будущем контейнере). Файлы `*.db*` —
  в `.gitignore`.

### Команды БД
```bash
npm run db:generate   # сгенерировать SQL-миграции из схемы (drizzle-kit)
npm run db:migrate    # применить миграции к БД ($DB_PATH или data/deal-os.db)
npm run db:reset      # удалить файл БД (+WAL/SHM) и заново применить миграции
npm run db:seed       # идемпотентный seed (мигрирует при необходимости)
```
Пример с явным путём: `DB_PATH=/tmp/dev.db npm run db:seed`.

### Миграции
- `drizzle/0000_infra_submigration.sql` — **инфра-подмиграция** (audit_logs, analytics_events,
  ai_action_logs, seed_runs). Создаётся **раньше** доменных таблиц (pre-mortem P11), чтобы
  потребители логов Ф4-Ф5 не встали.
- `drizzle/0001_domain_v0.sql` — доменная схема v0 (teams, users, deals, contacts,
  discovery_notes, call_reviews, manual_chaos_rows, loss_rows, risk_scores, proposal_drafts,
  proposal_sections, approvals) + training/readiness таблицы.

Схема — в `src/db/schema/` (`infra.ts`, `domain.ts`, `training.ts`). Источник полей —
`App/Outputs/Team lab/Architecture Data Spec` §7.

### Seed
`src/seed/` — идемпотентный runner (`seed.ts`) + фикстуры (`fixtures.ts`).
- Двойной прогон **без дублей** (`onConflictDoNothing` по `id`); первый прогон — `succeeded`,
  повторный — `skipped`. Каждый прогон пишет трассу в `seed_runs` (name/version/status).
- **Fixture-ID совпадают с** `Seed Fixture Manifest v1` — закреплено вендорной копией
  `src/seed/seed-fixture-manifest.v1.json` и проверкой `assertManifestParity` (падает при
  расхождении). Версия seed = `seed_run_phase8_v1`.
- Покрывает training/readiness fixtures и блоки «Сводки дня»/«Сделок, требующих внимания»
  (§15.2 `/api/today`) + safety-фикстуры (инъекция, секреты для редакции, guaranteed ROI,
  red-override, changes_requested). Проверка — `tests/qa-seed-001.test.ts` (QA-SEED-001).

## Локальный запуск для пилота / QA (Sprint 6, M7)

> Аудитория — пилот и QA. Это **режим локального запуска** (Roadmap §16.4, решение D-043):
> поднять приложение на одной машине, засидировать демо-данные, сделать бэкап. Реальный прогон
> деплоя и backup-restore drill на машине пилота — Sprint 7 (это уже задокументированный план, не drill).

### Поднять с нуля
```bash
nvm use                      # Node 22 (.nvmrc)
npm install                  # из deal-os/ (better-sqlite3 соберётся под платформу)
npm run db:reset             # создать чистую БД + применить миграции
npm run db:seed              # идемпотентно засидировать демо-данные (won deal, handoff-ready, coaching)
npm run build && npm run start   # прод-режим, http://localhost:3000
# либо для разработки:  npm run dev
```
- **Путь к БД** — env `DB_PATH` (по умолчанию `data/deal-os.db`). Все `*.db*` — в `.gitignore`.
- **Кто я (роль)** — auth-стаб (`x-deal-os-user-id` или env `DEAL_OS_USER_ID`); пароля/сессии нет
  (внутренний пилот, продакшн-auth — M8). ID seeded-пользователей см. `src/seed/fixtures.ts`.
- **Живой ИИ — OFF по умолчанию** (`src/ai/ai-flags.ts`, non-waivable M6). Включать не требуется.

### Проверка перед демо
```bash
npm run typecheck && npm run lint && npm run test:run   # зелёные
npm run eval                                            # eval-гейт при флаге OFF
```

## Бэкап и восстановление SQLite (Sprint 6, M7)

Простая файловая политика (D-043) — без внешней инфраструктуры. БД — один файл (`$DB_PATH`,
по умолчанию `data/deal-os.db`); рядом могут лежать `-wal`/`-shm` (журнал WAL).

### Сделать бэкап
1. **Остановить приложение** (Ctrl-C), чтобы WAL свернулся в основной файл и копия была целостной.
2. Скопировать файл БД (и журналы, если есть) со штампом времени:
   ```bash
   cp data/deal-os.db "backups/deal-os-$(date +%Y%m%d-%H%M%S).db"
   # если приложение нельзя останавливать — целостный снимок «на горячую»:
   sqlite3 data/deal-os.db ".backup 'backups/deal-os-hot.db'"
   ```
3. Хранить копии **локально** (как и ключи/секреты) — БД содержит клиентские данные, наружу не уходит.

### Восстановить из бэкапа
1. Остановить приложение.
2. Заменить рабочий файл копией (удалив устаревшие журналы):
   ```bash
   rm -f data/deal-os.db data/deal-os.db-wal data/deal-os.db-shm
   cp "backups/deal-os-YYYYMMDD-HHMMSS.db" data/deal-os.db
   ```
3. Запустить приложение и проверить, что данные на месте (`npm run dev` → открыть `/today`, `/manager`).

> Реальный прогон восстановления на машине пилота (backup-restore drill) — Sprint 7 launch checklist.
