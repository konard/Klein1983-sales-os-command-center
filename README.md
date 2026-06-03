# Sales OS Command Center / Deal OS — Канал 1 (код)

Внутренний **Deal OS / Sales OS Command Center** для sales-команды агентства: ежедневный
cockpit сделки. Это **репозиторий кода (Канал 1)**. Канон продукта и спек-пакет —
в Obsidian-vault на Я.Диске (**Канал 2**); здесь его локальное read-only зеркало
(`business/`, `App/`, `sales-*.md`) **не версионируется** (см. `.gitignore`, раскладка Б).

> Стадия: **Sprint 0 — Foundation**. Поднимаем безопасный технический субстрат
> (хранение, миграции, seed, валидация, логирование, тесты) **без UI-модулей и без live-AI**.
> План и acceptance criteria — [plans/2026-06-04-sprint-0-foundation.md](plans/2026-06-04-sprint-0-foundation.md).
> Решения — [plans/decisions/](plans/decisions/).

## ⚠️ Next.js 16 — внимание
Версия Next.js здесь — **16.2.7**, в ней есть breaking changes относительно прежних
конвенций (API, файловая структура, кэширование). **Перед написанием кода читать
актуальный гайд в `node_modules/next/dist/docs/`** (см. сгенерированный `AGENTS.md`-блок
`nextjs-agent-rules`). Не опираться на устаревшие паттерны по памяти.

## Стек
Next.js 16 (App Router, `src/app`) · TypeScript · Tailwind v4 · Zod (validation) ·
Vitest (test runner). В Фазе 2 добавляется SQLite + Drizzle ORM. AI — supervised
server routes; в Sprint 0 deterministic, без live-провайдера.

> Примечание по структуре: приложение живёт в `src/app/` (флаг `--src-dir`). Это
> сознательно — корневая папка `App/` (зеркало спек-пакета Канала 2) на
> case-insensitive файловой системе macOS иначе коллидировала бы с Next-`app/`.

## Команды
```bash
npm install       # установка зависимостей
npm run dev       # дев-сервер (http://localhost:3000)
npm run build     # продакшн-сборка
npm run lint      # ESLint (next core-web-vitals + typescript)
npm run typecheck # tsc --noEmit
npm run test      # Vitest (watch)
npm run test:run  # Vitest (single run, для CI)
```

## CI
`.github/workflows/ci.yml` — на каждый push/PR в `main`: `lint → typecheck → test → build`.
Гейт соответствует AC0 (Sprint 0) и тикету `S0-QA-001`.

## Каналы хранения (модель КвантЛаб, шаг 0.2)
- **Канал 1 (этот репозиторий):** код приложения + рабочие артефакты (`plans/`, `.claude/`).
- **Канал 2 (Я.Диск Obsidian-vault):** канон бизнес-документов и спек-пакета. Здесь — зеркало, не трекается.
- **Канал 3 (локально):** секреты (`.env`, `*.key`, `secrets/`) — в `.gitignore` и `.claude/settings.json` deny-list.

## Правила работы агента
См. [CLAUDE.md](CLAUDE.md) и [AGENTS.md](AGENTS.md). Guard phrase для реализации:
«Implement Phase N according to plan».
