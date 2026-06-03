<!-- Статус валидации: N/A — handover/закрытие сессии (Шаг 5.2), не план-функция. -->
# Handover — Sprint 0 «Фундамент» завершён (2026-06-04)

## Итог сессии
**Sprint 0 закрыт по ветви А (полная активация).** Все 11 AC (AC0–AC10) ✅, сводный exit-gate
Execution Pack §4.1 ✅. Фундамент готов к разработке Sprint 1.

**Тулчейн (HEAD `7d92aee`):** test **58/58** (9 файлов) · typecheck ✅ · lint ✅ · build ✅.
**Live smoke:** `db:reset`→`db:seed`×2 = `inserted=31` / `inserted=0`, `manifest_checked=15`, `seed_run_phase8_v1`.

## Что сделано по фазам (коммиты)
| Фаза | Коммит | Содержимое |
|---|---|---|
| Ф0 | dd28eb8, 33041f3 | репо/CI/scaffold + S0-DEC-001/002 (AC0, AC9) |
| Ф1 | 4cf1443, 9ec56b6 | editorial-shell + vitest + QA-template (AC1); раскладка → `deal-os/` |
| Ф2 | 3a95222 | Drizzle/SQLite WAL, миграции 0000 инфра→0001 домен, идемпотентный seed (AC2) |
| Ф3 | 278f60e | auth-stub + `/api/me`, раздельные route/entity guards (AC3) |
| Ф4 | 9f9f937 | privacy/redaction (RU-PII, замороженный контракт) + central write helper (AC4, AC5) |
| Ф5 | 6fb989b | approval lifecycle + AIOutputEnvelope validator + AIActionLog + eval-harness (AC6, AC7, AC10) |
| Ф6 | 7d92aee | smoke от чистого reset + 5 QA-evidence + demo-readout (AC8); закрытие Sprint 0 |

## Состояние кода (`deal-os/`)
- `src/db/` — client (WAL+busy_timeout, одно соединение), миграции, reset; schema {infra, domain, training}.
- `src/seed/` — идемпотентный seed + вендорный manifest.
- `src/auth/` — roles, current-user (header>env), route-guard, entity-guard.
- `src/privacy/` — **замороженный контракт** `contract.ts` + redaction/hash/privacy-class.
- `src/data/write-helper.ts` — `commitWrite` (validate→redact→tx→AuditLog→AnalyticsEvent) — единственный путь записи.
- `src/ai/` — envelope (provisional Zod §7.1), ai-action-log (redacted), eval-harness + fixtures.
- `src/approvals/approval-service.ts` — категории/reviewer-routing/raw-off/snapshot.
- `tests/` — 9 файлов (qa-shell/seed/sec/rb-006/audit-004/ai-001/mgr-003/aig-eval-001/smoke-003).

## Долг/хвосты (перенос в Sprint 1+, ничто не блокирует Sprint 0)
1. **First push в remote Канала 1** + GH Actions-прогон CI (команды идентичны локально пройденным; remote ещё не заведён).
2. **AI-провайдер не выбран (D-020)** → envelope-схема **provisional**; пересмотр при выборе (не подгонять под стуб).
3. **Полный deterministic eval-адаптер** `AIG-NEG-001..006` — отдельный тикет (зависимость от стабильной envelope-схемы).
4. **Approval-UI + invalidate-on-change** в реальные deal-мутации — Sprint 1 (сейчас сервис + триггер на data-layer).
5. **Детальный training-entry слайс** — детализировать ПЕРЕД Sprint 1 (pre-mortem P10; узел 1 = training-first вход, ядро = Deal OS).
6. **Вендорная копия manifest** — ручная синхронизация при изменении канона.
7. **Playwright/E2E** — отложен (в Sprint 0 нет UI).
8. **founder-пользователь** отсутствует в seed (reviewer-routing покрыт через head_of_sales).

## Следующий фокус — Sprint 1
Training-entry слайс (Execution Pack §5.3 ordering override): онбординг-вход нового менеджера через
Training Lab; ядро ценности остаётся улучшенная сделка (Deal Workspace). Перед нарезкой Sprint 1 —
детализировать training-entry (долг #5) и проверить ordering override.

---

## Startup prompt для следующей сессии (копировать целиком)
```
Step 0 verify: прочитай CLAUDE.md, AGENTS.md, plans/sprint-0-runbook.md (Sprint 0 закрыт, ветвь А)
и plans/история/2026-06-04-handover-sprint-0-complete.md.

Контекст: Sprint 0 «Фундамент» завершён (HEAD 7d92aee, test 58/58). Код — в deal-os/ (раскладка В),
npm-команды из неё. Guard phrase для кода: «Implement Phase N according to plan».

Задача сессии — подготовка Sprint 1 (НЕ писать код приложения до guard phrase):
1. Детализировать training-entry слайс (долг #5 из handover; узел 1 = training-first вход, ядро = Deal OS).
2. Проверить Execution Pack §5.3 ordering override (training-slice раньше/параллельно deal-core).
3. Составить план Sprint 1 по методике (Шаг 3.x): AC, фазы, pre-mortem, runbook-лаунчер по образцу Sprint 0.
Перед планом прочитай: Implementation Execution Pack §5 (Sprint 1), UX/IA Spec (Training Lab вход),
Implementation Roadmap (first demo slice). Развилки — текстом «А/Б + рекомендация».

Открытые решения для владельца перед Sprint 1: (а) выбор AI-провайдера (D-020, разблокирует envelope);
(б) завести remote Канала 1 + первый push (CI-прогон в GH Actions).
```
