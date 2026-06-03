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
