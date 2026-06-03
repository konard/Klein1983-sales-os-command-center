<!-- Статус валидации: N/A — issue tracker / dependency board (журнал-накопитель), не план-функция. -->
# S0-DEC-002 — Dependency Board & Issue Tracker (Sprint 0)

**Тикет:** `S0-DEC-002` (Execution Pack §4.2) · **Req:** REQ-GLOB-003
**Дата:** 2026-06-04 · **Owner:** владелец проекта (роль PM + QA Lead)
**Покрывает:** M0 gate — «tickets cut with dependency, req IDs, QA IDs, fixtures, evidence; blockers visible».

## Решение по инструменту
Issue tracker на этой стадии — **markdown-доска в репозитории** (`plans/decisions/`), не внешний сервис: GitHub remote ещё не заведён, команда малая, источник правды по тикетам — Execution Pack §4. Когда появится remote — мигрируем колонки в GitHub Projects 1:1 (см. ниже). Это **живой документ**: статус тикета обновляется по ходу спринта.

## Колонки доски (Execution Pack §6.1)
```
Backlog → Ready → In Progress → QA Evidence → Blocked/Decision → Accepted → Deferred
```
Правило: карта в `Ready` обязана иметь заполненными req IDs, QA IDs, dependency, fixtures, evidence.

## Доска Sprint 0 (статус на 2026-06-04, старт Фазы 0)

| Тикет | Фаза | Req IDs | QA / AIG refs | Depends on | Fixtures | Evidence req. | Статус |
|---|---|---|---|---|---|---|---|
| `S0-DEC-001` | Ф0 | REQ-GLOB-001/005 | M0 gate | — | — | decision log | **Accepted** (pending self-audit) |
| `S0-DEC-002` | Ф0 | REQ-GLOB-003 | M0 gate | DEC-001 | — | эта доска | **Accepted** (pending self-audit) |
| `S0-FND-001` | Ф0/Ф1 | REQ-GLOB-001, REQ-SHELL-001 | QA-SHELL-001 | DEC-001 | — | boot + editorial-shell скрин | **In Progress** (scaffold готов; editorial-shell → Ф1) |
| `S0-QA-001` | Ф1 | REQ-GLOB-003/005 | Phase 6 traceability | FND-001 | — | QA-evidence шаблон + test cmd | Ready |
| `S0-FND-002` | Ф2 | REQ-GLOB-005, REQ-ADM-002 | QA-SEED-001 | DEC-001 | — | DB path + reset работает | Ready |
| `S0-FND-002a` (инфра-подмиграция) | Ф2 | REQ-GLOB-005 | QA-AUDIT-004 | FND-002 | — | audit/analytics/ai_action/seed_runs до доменных | Ready _(pre-mortem P11)_ |
| `S0-FND-003` | Ф2 | REQ-GLOB-005, REQ-SEC-004, REQ-ADM-002 | QA-SEED-001, QA-AUDIT-004 | FND-002 | core tables | таблицы существуют | Ready |
| `S0-FND-004` | Ф2 | REQ-ADM-002, REQ-GLOB-005 | QA-SEED-001 | FND-003 | manifest IDs | двойной seed без дублей; `seed_runs` | Ready |
| `S0-FND-005` | Ф3 | REQ-ADM-001, REQ-SEC-001 | QA-ADM-001, QA-SEC-001 | FND-004 | users/roles | `/api/me` отдаёт permissions | Backlog |
| `S0-FND-006` | Ф3 | REQ-SEC-001 | QA-SEC-001, QA-SEC-004 | FND-005 | negative ownership | чужой sales не видит сделку | Backlog |
| `S0-FND-007` | Ф4 | REQ-SEC-002/003, REQ-AI-005 | QA-RB-006, QA-SEC-002/003 | FND-003 | RU-PII негативы | unit-тесты redaction зелёные | Backlog _(контракт замораживается до распараллеливания, P12)_ |
| `S0-FND-008` | Ф4 | REQ-GLOB-003, REQ-SEC-004/005 | QA-AUDIT-004, QA-AN-005 | FND-006, FND-007 | — | validate→redact→tx→log; нет raw PII в логе | Backlog |
| `S0-FND-009` | Ф5 | REQ-PROP-003/008, REQ-MGR-003 | QA-MGR-003, QA-PROP-008 | FND-003, FND-008 | approval categories | request/decide/revoke + snapshot + audit | Backlog |
| `S0-FND-010` | Ф5 | REQ-AI-001/002/005 | QA-AI-001/002, QA-RB-006, Golden 21.1..21.3 | FND-007, FND-008 | envelope (provisional) | malformed→validation_failed; redacted AIActionLog | Backlog |
| `S0-QA-002` | Ф5 | REQ-AI-001..005/008 | AIG-EVAL-001/002 | FND-010 | seeded subset | load/validate/pass-fail без live-модели | Backlog _(параллелится с FND-007 ТОЛЬКО после заморозки контракта redaction)_ |
| `S0-QA-003` | Ф6 | REQ-ADM-002, REQ-SEC-001/003 | QA-SEED-001, QA-SEC-001/003, QA-RB-006 | FND-004, FND-006, FND-007 | clean reset | seed/permission/redaction smoke + evidence | Backlog |
| _demo-readout пакет_ | Ф6 | — | AC8 | QA-003 | evidence-таблица | пакет для нетех. стейкхолдера | Backlog |

## Блокирующие зависимости — отслеживать ежедневно (Execution Pack §6.3)

| Зависимость | Что блокирует | Первый тикет | Сигнал тревоги |
|---|---|---|---|
| ORM/migration (Drizzle) | schema, seed, test reset | `S0-FND-002` | data owner не может писать миграции |
| SQLite seed versioning | весь QA/demo | `S0-FND-004` | тесты на ad-hoc данных |
| Route/entity guard helpers | все user-роуты | `S0-FND-006` | проверка прав только на клиенте |
| Redaction/hash helper | AI/logging/routes | `S0-FND-007` | логи хранят raw-заметки/секреты |
| Audit/event helper | все write-роуты | `S0-FND-008` | мутации без evidence |
| AIOutputEnvelope validator | AI panel/review routes | `S0-FND-010` | model/free-text доходит до UI |
| Deterministic eval harness | guardrail CI | `S0-QA-002` | AIG-тесты ручные/неповторяемые |
| Approval scaffold | follow-up/proposal/library | `S0-FND-009` | неаппрувнутые price/timeline/scope не представимы |

## Правило середины-провала (режим исполнения, pre-mortem P5/P15)
Таймбокс на фазу. При застревании: закоммитить рабочее → заглушить зависящий контракт → явно выбрать ветвь А/Б/В (см. план §«Ветви исхода»). Не доводить застревание до конца спринта молча.

## Миграция в GitHub Projects (когда появится remote)
Колонки 1:1 (§6.1). Каждый тикет → Issue с лейблами `req:*`, `qa:*`, `phase:*`; зависимости — через task-list/linked issues; блокеры — лейбл `blocked` + ссылка на решение.

## Связи
- Тикеты-источник: `App/Outputs/Team lab/Implementation Execution Pack ...` §4.2, §6.
- Решения: `S0-DEC-001`. План/фазы: `plans/2026-06-04-sprint-0-foundation.md`.
