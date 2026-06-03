<!-- Статус валидации: N/A — runbook/лаунчер фаз (операционный чеклист), не план-функция. -->
# Sprint 0 — Runbook (запуск фаз)

Файл-пульт: из него запускаешь каждую фазу. Для старта фазы — **скопируй блок «▶ ЗАПУСК»** этой фазы и вставь как сообщение агенту (можно в новой сессии). Каждый запуск самодостаточен: содержит guard phrase, цель, тикеты, AC и правило закрытия.

- **План (источник правды):** [2026-06-04-sprint-0-foundation.md](2026-06-04-sprint-0-foundation.md)
- **Решения:** [decisions/S0-DEC-001-build-kickoff.md](decisions/S0-DEC-001-build-kickoff.md) · [decisions/S0-DEC-002-dependency-board.md](decisions/S0-DEC-002-dependency-board.md)
- **Guard phrase (авторизация кода):** `Implement Phase Sprint 0 according to plan`
- **Правила:** [../AGENTS.md](../AGENTS.md) · **Навигация:** [../CLAUDE.md](../CLAUDE.md)

> **Раскладка В (с Ф1):** весь код приложения в подпапке **`deal-os/`**; npm-команды выполняются из неё (`cd deal-os`). Причина — коллизия корневой vault-папки `App/` с Next-`app/` на case-insensitive ФС (см. план §Корректировки Ф1). Пути к спекам в промптах ниже (`App/Outputs/…`) — это vault в корне, читаются как есть.

## Как пользоваться
1. Открой нужную фазу ниже. Проверь, что предыдущая помечена ✅.
2. Скопируй её блок **▶ ЗАПУСК** целиком → отправь агенту.
3. Агент делает Step 0 → реализует тикеты → self-audit (Шаг 4.2) → коммит → **останавливается на ревью**.
4. Сверь AC ✅/❌ и переходи к следующей фазе. Отметь статус в колонке ниже.

## Карта прогресса
| Фаза | Тикеты | Закрывает AC | Статус |
|---|---|---|---|
| Ф0 Репозиторий и решения | S0-DEC-001, S0-DEC-002, (S0-FND-001 scaffold) | AC0, AC9 | ✅ 2026-06-04 (dd28eb8, 33041f3) |
| Ф1 Каркас | S0-FND-001, S0-QA-001 | AC1 | ✅ 2026-06-04 (4cf1443; раскладка Б→В, app в `deal-os/`) |
| Ф2 Данные и seed | S0-FND-002 (+infra-submigration), S0-FND-003, S0-FND-004 | AC2 | ✅ 2026-06-04 (Drizzle+SQLite; миграции 0000 инфра→0001 домен; seed идемпотентен, QA-SEED-001 6/6) |
| Ф3 Доступ и роли | S0-FND-005, S0-FND-006 | AC3 | ✅ 2026-06-04 (auth-stub + /api/me; раздельные route/entity-guards; negative ownership; QA-SEC-001 6/6) |
| Ф4 Безопасность и запись | S0-FND-007, S0-FND-008 | AC4, AC5 | ✅ 2026-06-04 (redaction-контракт заморожен + RU-PII; central write helper validate→redact→tx→log; QA-RB-006 13/13, QA-AUDIT-004 6/6; test 36/36) |
| Ф5 Approval + AI-конверт + eval | S0-FND-009, S0-FND-010, S0-QA-002 | AC6, AC7, AC10 | ✅ 2026-06-04 (approval-lifecycle категории+reviewer-routing+raw-off+snapshot; envelope-валидатор provisional→validation_failed; AIActionLog redacted; eval-harness load→validate→pass/fail; QA-AI-001 6/6, AIG-EVAL-001 5/5, QA-MGR-003 6/6; test 53/53) |
| Ф6 Smoke и предъявление | S0-QA-003, demo-readout | AC8 + сводный gate | ✅ 2026-06-04 (smoke от чистого reset 5/5; 5 QA-evidence + demo-readout; exit-gate §4.1 ✅; ветвь А) |

> Правило середины-провала (на любой фазе): застрял в таймбоксе → закоммить рабочее, заглуши зависящий контракт, явно выбери ветвь А/Б/В из плана §«Ветви исхода». Контекст держать 40-60%.

---

## Ф0 — Репозиторий и решения ✅ ЗАВЕРШЕНО
Закрыто 2026-06-04 (коммиты dd28eb8 + 33041f3). AC0 ✅, AC9 ✅. Подробности — в плане §«Корректировки» и Итог фазы.

---

## Ф1 — Каркас (editorial-shell + test runner)
**Тикеты:** `S0-FND-001` (scaffold готов — остаётся editorial-shell placeholder по Design Tokens), `S0-QA-001` (test runner + QA-evidence шаблон).
**Закрывает:** **AC1** (app грузится; первый экран — нейтральный editorial-shell по `Design System Tokens v1`: белый/золото/serif/hairline; без landing/hero/AI-magic; role-вход НЕ кодируется).
**Зависимости:** Ф0. **Читать перед кодом:** `App/Outputs/Team lab/Build-ready/Design System Tokens v1 - Sales OS Command Center.md`; `node_modules/next/dist/docs/` (Next 16 breaking changes).
**Gate:** `QA-SHELL-001` smoke; `npm run dev` показывает editorial-shell; тулчейн зелёный.

> **▶ ЗАПУСК Ф1**
> ```
> Implement Phase Sprint 0 according to plan.
> Сделай Step 0 verify, затем реализуй Фазу 1 по plans/2026-06-04-sprint-0-foundation.md:
> - S0-FND-001: замени дефолтную страницу на нейтральный editorial-shell placeholder
>   строго по "App/Outputs/Team lab/Build-ready/Design System Tokens v1". Белый фон, золото,
>   serif, hairline-разделители, взрослый editorial. БЕЗ landing/hero/AI-magic. Role-зависимый
>   вход НЕ кодировать (это Sprint 1). Перед кодом прочитай Design Tokens v1 и Next 16 docs.
> - S0-QA-001: настрой test runner (Vitest config, scope src/tests) + добавь QA-evidence шаблон
>   (build/seed/version поля обязательны) в репозиторий.
> Закрой AC1. В конце: self-audit (Шаг 4.2 — Verification 3 шага + Impact Analysis 4) со статусом
> AC ✅/❌ и доказательством file:line, обнови карту в plans/sprint-0-runbook.md, коммит, остановись на ревью.
> ```

---

## Ф2 — Данные и seed
**Тикеты:** `S0-FND-002` (SQLite WAL+busy_timeout, одно соединение + миграции + reset), **infra-submigration** (`audit_logs`, `analytics_events`, `ai_action_logs`, `seed_runs` — ДО доменных таблиц), `S0-FND-003` (доменная schema v0), `S0-FND-004` (идемпотентный seed + `seed_runs` + сверка fixture-ID с manifest).
**Закрывает:** **AC2** (двойной seed без дублей; `seed_runs` пишет name/version/status; fixture-ID = manifest; покрыты training/readiness fixtures + блоки «Сводки дня»/«Сделок, требующих внимания»).
**Зависимости:** Ф0 (стек Drizzle/SQLite внедряется здесь — D-005). **Читать:** `App/Outputs/Team lab/Architecture Data Spec ...`; `App/Outputs/Team lab/Build-ready/Seed Fixture Manifest v1.json`.
**Gate:** `QA-SEED-001`.
**Провизии Docker-deferred (D-023):** путь к SQLite через env `DB_PATH` → каталог `data/` (в `.gitignore` уже игнорится `*.db*`); pin Node — `deal-os/.nvmrc` + `engines` в `package.json`. Делают будущую контейнеризацию дешёвой; полный Docker — к M7–M8.
**Раскладка В:** весь код в `deal-os/`, команды из неё.

> **▶ ЗАПУСК Ф2**
> ```
> Implement Phase Sprint 0 according to plan.
> Сделай Step 0 verify, затем реализуй Фазу 2 по plans/2026-06-04-sprint-0-foundation.md.
> Весь код приложения — в подпапке deal-os/ (раскладка В); npm-команды из неё.
> - Установи и настрой Drizzle ORM + better-sqlite3 (D-005): SQLite в WAL + busy_timeout,
>   ОДНО соединение; команды миграций и reset; путь к БД — через env DB_PATH в каталог
>   deal-os/data/ (провизия Docker-deferred D-023), задокументировать в README.
> - Провизии D-023: добавь deal-os/.nvmrc (node 22) и "engines" в package.json.
> - СНАЧАЛА инфра-подмиграция (audit_logs, analytics_events, ai_action_logs, seed_runs) —
>   до доменных таблиц (pre-mortem P11).
> - S0-FND-003: доменная schema v0 (users, deals, contacts, discovery_notes, call_reviews,
>   manual_chaos_rows, loss_rows, risk_scores, approvals + training/readiness fixtures-таблицы).
>   Сверь покрытие блоков "Сводки дня" и "Сделок, требующих внимания".
> - S0-FND-004: идемпотентный seed runner + запись в seed_runs (name/version/status);
>   fixture-ID ДОЛЖНЫ совпадать с Seed Fixture Manifest v1.json; двойной прогон без дублей.
> Перед кодом прочитай Architecture Data Spec и Seed Fixture Manifest v1.json,
> а также plans/decisions/S0-DEC-001 (D-005 стек, D-023 Docker-провизии).
> Закрой AC2 (проверка QA-SEED-001). В конце: self-audit 4.2 со статусом AC и file:line,
> обнови карту в plans/sprint-0-runbook.md, коммит, остановись на ревью.
> ```

---

## Ф3 — Доступ и роли
**Тикеты:** `S0-FND-005` (users/roles + `/api/me`), `S0-FND-006` (раздельные route/entity-guards + negative ownership-фикстура).
**Закрывает:** **AC3** (route- и entity-guards архитектурно отделены; чужой sales НЕ видит приватную сделку). _Handoff-ограничение — вне Sprint 0 (нет handoff-схемы)._
**Зависимости:** Ф2 (гарды зависят от схемы). **Auth-stub:** D-021 — выбор роли Sales/Head/Delivery/Content Owner/Admin.
**Gate:** `QA-SEC-001`, `QA-SEC-004` (в части ownership).

> **▶ ЗАПУСК Ф3**
> ```
> Implement Phase Sprint 0 according to plan.
> Сделай Step 0 verify, затем реализуй Фазу 3 по plans/2026-06-04-sprint-0-foundation.md:
> - S0-FND-005: auth-stub (D-021) — выбор текущего пользователя/роли (Sales, Head, Delivery,
>   Content Owner, Admin); /api/me возвращает роль + route-permissions.
> - S0-FND-006: РАЗДЕЛЬНЫЕ helpers route-guard и entity-guard (архитектурно отделены);
>   negative ownership-фикстура: чужой sales НЕ видит приватную сделку другого менеджера.
> Закрой AC3 (проверка QA-SEC-001, QA-SEC-004 в части ownership). В конце: self-audit 4.2
> со статусом AC и file:line, обнови карту в plans/sprint-0-runbook.md, коммит, остановись на ревью.
> ```

---

## Ф4 — Безопасность и запись
**Тикеты:** `S0-FND-007` (privacy-классы, redaction вкл. RU-PII, hash helper + unit-тесты — **интерфейс замораживается контрактом ДО распараллеливания**), `S0-FND-008` (central write helper: validate → redact → transaction → AuditLog → AnalyticsEvent).
**Закрывает:** **AC4** (redaction редактирует +7-телефоны/кириллицу/email/токены/raw-блоки до логов; unit зелёные) + **AC5** (порядок validate→redact→tx→log; нет raw PII в AuditLog; WAL+busy_timeout+одно соединение + тест конкуренции).
**Зависимости:** Ф2 (FND-007←FND-003), Ф3 (FND-008←FND-006). **Читать:** `App/Outputs/Team lab/AI Actions & Guardrails Spec ...` (privacy/redaction).
**Gate:** `QA-RB-006`, `QA-SEC-002/003`, `QA-AUDIT-004`, `QA-AN-005`.

> **▶ ЗАПУСК Ф4**
> ```
> Implement Phase Sprint 0 according to plan.
> Сделай Step 0 verify, затем реализуй Фазу 4 по plans/2026-06-04-sprint-0-foundation.md:
> - S0-FND-007: privacy-классы + redaction helper (ОБЯЗАТЕЛЬНО RU-PII: +7 телефоны, кириллица,
>   email, API-key-подобные токены, длинные raw-блоки) + safe hash helper + unit-тесты.
>   СНАЧАЛА заморозь интерфейс redaction контрактом (pre-mortem P2), потом потребители.
> - S0-FND-008: central write helper со строгим порядком validate → redact → transaction →
>   AuditLog → AnalyticsEvent (лог ТОЛЬКО после валидной транзакции). Тест: нет raw PII в AuditLog.
>   Тест конкурентной записи (WAL + busy_timeout + одно соединение).
> Закрой AC4 и AC5 (проверки QA-RB-006, QA-SEC-002/003, QA-AUDIT-004, QA-AN-005). В конце:
> self-audit 4.2 со статусом AC и file:line, обнови карту в plans/sprint-0-runbook.md, коммит, стоп на ревью.
> ```

---

## Ф5 — Approval + AI-конверт + eval
**Тикеты:** `S0-FND-009` (approval schema/lifecycle: категории price/timeline/scope vs library; privacy raw-off; request/decide/revoke + value snapshot + audit), `S0-FND-010` (AIOutputEnvelope-валидатор **provisional** + AIActionLog helper redacted), `S0-QA-002` (deterministic eval-harness skeleton: load fixture → validate envelope → pass/fail).
**Закрывает:** **AC10** (approval различает категории + privacy raw-storage=off), **AC6** (malformed→`validation_failed`; AIActionLog пишет redacted source_context/risk/missing/confidence), **AC7** (eval-harness грузит фикстуру, валидирует, пишет pass/fail на засидированном подмножестве).
**Зависимости:** Ф2, Ф4. **Параллель:** `S0-QA-002` ∥ `S0-FND-007` — ТОЛЬКО после заморозки контракта redaction. **Читать:** `AI Actions & Guardrails Spec` (envelope, Golden 21.1..21.3).
**Gate:** `QA-MGR-003`, `QA-PROP-008`, `QA-AI-001/002`, `QA-RB-006`, `AIG-EVAL-001/002`.

> **▶ ЗАПУСК Ф5**
> ```
> Implement Phase Sprint 0 according to plan.
> Сделай Step 0 verify, затем реализуй Фазу 5 по plans/2026-06-04-sprint-0-foundation.md:
> - S0-FND-009: approval schema/lifecycle на уровне данных — РАЗЛИЧАЙ категории (price/timeline/scope
>   vs library-обновления); privacy-флаг raw-storage = OFF по умолчанию (узлы 4,5);
>   request/decide/revoke + value snapshot + AuditLog.
> - S0-FND-010: AIOutputEnvelope-валидатор. Схема PROVISIONAL — выводи из ожидаемого ответа реального
>   провайдера, НЕ из удобства стуба (pre-mortem P14). Malformed → validation_failed.
>   AIActionLog helper пишет redacted source_context/risk/missing/confidence.
> - S0-QA-002: deterministic eval-harness skeleton — грузит фикстуру, валидирует свойства envelope,
>   пишет pass/fail на засидированном подмножестве (без live-модели).
> Перед кодом прочитай AI Actions & Guardrails Spec (envelope, Golden 21.1..21.3).
> Закрой AC10, AC6, AC7 (проверки QA-MGR-003, QA-PROP-008, QA-AI-001/002, QA-RB-006, AIG-EVAL-001/002).
> В конце: self-audit 4.2 со статусом AC и file:line, обнови карту в plans/sprint-0-runbook.md, коммит, стоп на ревью.
> ```

---

## Ф6 — Smoke и предъявление
**Тикеты:** `S0-QA-003` (seed/permission/redaction smoke от чистого reset + evidence), demo-readout пакет.
**Закрывает:** **AC8** (QA-evidence template применён к QA-SEED-001/QA-SEC-001/003/QA-AUDIT-004/QA-AN-005; собран demo-readout: evidence-таблица + запись прогона smoke для нетех. стейкхолдера) + **сводный exit-gate Sprint 0**.
**Зависимости:** Ф2 (FND-004), Ф3 (FND-006), Ф4 (FND-007).
**Gate:** наличие demo-readout пакета; все smoke зелёные.

> **▶ ЗАПУСК Ф6**
> ```
> Implement Phase Sprint 0 according to plan.
> Сделай Step 0 verify, затем реализуй Фазу 6 по plans/2026-06-04-sprint-0-foundation.md:
> - S0-QA-003: smoke-сюита от ЧИСТОГО reset — seed + permission (ownership) + redaction;
>   при провале — запись evidence. Применить QA-evidence template к QA-SEED-001, QA-SEC-001/003,
>   QA-AUDIT-004, QA-AN-005.
> - Собери demo-readout пакет для НЕтехнического стейкхолдера: evidence-таблица + запись прогона smoke.
> Закрой AC8 + проверь сводный exit-gate Sprint 0 (Execution Pack §4.1).
> В конце: ПОЛНЫЙ self-audit Sprint 0 по всем AC0-AC10 (Шаг 4.2), заполни «Итог фазы» в плане,
> выбери ветвь исхода А/Б/В (план §«Ветви исхода»), обнови карту в plans/sprint-0-runbook.md,
> коммит. Затем закрытие сессии по Шагу 5.2 (handover + startup prompt) в plans/история/.
> ```

---

## Закрытие Sprint 0 ✅ ЗАВЕРШЁН 2026-06-04 — ветвь А
Все 11 AC (AC0-AC10) ✅, exit-gate §4.1 ✅, smoke от чистого reset зелёный (test 58/58). **Ветвь А (полная активация)** → Sprint 1 (training-entry слайс, см. Execution Pack §5.3 ordering override). Полный self-audit AC0-AC10 — в плане §«Итог Sprint 0». Handover/startup — `plans/история/`.

_Справочно: ветвь Б (часть AC локально провалена) → спринт доделок без отката; ветвь В (фундаментальная проблема SQLite/гарды/логи) → возврат к Шагу 3.1. Не задействованы._
