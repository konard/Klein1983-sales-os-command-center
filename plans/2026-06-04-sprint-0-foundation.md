<!-- Статус валидации: ПРОЙДЕНА — 3.2 (Challenge Loop) + 3.3 (pre-mortem, 15 точек + независимый скептик) + 3.4 (review 3 углов, все «критично» закрыты правками AC). Остаточно (необязательно, не блокирует): пункт 3.3 «после паузы дополнит владелец». Реализация НЕ стартует до: репозиторий Канал 1 + решение AI-провайдера + guard phrase «Implement Phase N». -->
# Sprint 0 — Foundation (фундамент)

**Дата старта:** 2026-06-04
**Slug:** sprint-0-foundation
**Связь с бизнес-целью:** [business/цели.md](../business/цели.md) — «готовность к разработке» + demo slice; M0-M1 / R0 Foundation Slice.
**Источник тикетов:** Execution Pack §4 (S0-*), exit-gate §4.1. **Решения:** [pre-entry decisions](2026-06-03-mvp-pre-entry-decisions.md).

## Задача
Поднять безопасный технический субстрат приложения (в отдельном репозитории, Канал 1), на котором можно безопасно хранить, изменять, сидировать, валидировать, логировать и тестировать внутренние данные — без UI-модулей и без live-AI.

## Acceptance criteria
Фаза закрыта, когда выполнены ВСЕ условия:
- [x] **AC0.** Репозиторий Канал 1 поднят: git + scaffold + CI + перенос `.claude/settings`; в `S0-DEC-001` зафиксированы validation-стек (Zod) и test-runner. _Проверка:_ репо собирается, CI зелёный. ✅ _Доказательство: коммит dd28eb8 (31 файл); `package.json:18` (zod), `:23` (vitest); `.github/workflows/ci.yml:1`; тулчейн lint/typecheck/test/build зелёный локально (GH Actions-прогон — после первого push в remote, команды идентичны)._
- [x] **AC1.** App грузится локально (`npm run dev`); первый экран — нейтральный **editorial-shell по `Design System Tokens v1`** (белый/золото/serif/hairline), без landing/hero/AI-magic. Конкретный role-зависимый вход НЕ кодируется (это Sprint 1). _Проверка:_ `QA-SHELL-001`. ✅ _Доказательство: `plans/qa-evidence/QA-SHELL-001.md` (build 4cf1443: dev `/`→200 serif H1, `/nonexistent`→404, build `Route (app) /`, vitest 5/5); `deal-os/src/app/page.tsx`, `globals.css` (токены @theme), `layout.tsx:5-17` (serif+sans кириллица, lang=ru)._
- [x] **AC2.** SQLite + миграции + идемпотентный seed: двойной прогон без дублей; `seed_runs` пишет name/version/status; **fixture-ID совпадают с manifest**; seed покрывает **training/readiness fixtures** и данные блоков «Сводки дня»/«Сделок, требующих внимания». _Проверка:_ `QA-SEED-001`. ✅ _Доказательство: `deal-os/tests/qa-seed-001.test.ts` (6/6: idempotent run1 succeeded/run2 skipped, seed_runs name/version/status, manifest-parity, Today-блоки, safety); seed-логика `deal-os/src/seed/seed.ts:96` (assertManifestParity), `:131` (onConflictDoNothing), `:142` (seed_runs); WAL+busy_timeout одно соединение `deal-os/src/db/client.ts:33-35,:62-71`; миграции `deal-os/drizzle/0000_infra_submigration.sql` (4 инфра-таблицы) → `0001_domain_v0.sql` (19 доменных). Прогон: seed#1 inserted=31 / seed#2 inserted=0._
- [x] **AC3.** Раздельные route- и entity-guards (архитектурно отделены); negative-фикстура: чужой sales не видит приватную сделку. _(Delivery/handoff-ограничение перенесено в спринт, где появляется handoff-схема — в Sprint 0 её нет.)_ _Проверка:_ `QA-SEC-001`, `QA-SEC-004` (в части ownership). ✅ _Доказательство: РАЗДЕЛЬНЫЕ модули `deal-os/src/auth/route-guard.ts` (route-level, не знает о владельце) и `deal-os/src/auth/entity-guard.ts:38` (`canViewDeal` по ownership); negative-фикстура — `deal-os/tests/qa-sec-001.test.ts` (6/6: `canViewDeal(other, deal_good_discovery_day0)===false`, владелец/head/admin===true, delivery/content===false; отдельный кейс «открытый /deals ≠ доступ к чужой сделке»). Delivery→false т.к. handoff-схемы нет (`entity-guard.ts:43`). /api/me end-to-end: user_head→manager:true, user_sales_owner→manager:false, без заголовка→401._
- [x] **AC4.** Redaction/hash helper редактирует засидированный набор негативов до логов, **включая русские PII-форматы (+7 телефоны, кириллица)**, email, токены, длинные raw-блоки; unit-тесты зелёные. _Проверка:_ `QA-RB-006`, `QA-SEC-002/003`. ✅ _Доказательство: `deal-os/tests/qa-rb-006.test.ts` (13/13: log_secret_fixture → нет `+7`/email/`sk-live`/`ghp_`, кириллические метки сохранены; RU-телефоны `+7`/`8` в 3 форматах; ФИО по метке; raw-блок усечён; safeHash детерминирован; highestPrivacyClass). Helper: `deal-os/src/privacy/redaction.ts:39-83` (RULES, cyrillic_name через unicode-lookbehind т.к. JS `\b` — ASCII), `:95` (raw-блок), `hash.ts:11` (sha256), `privacy-class.ts:43` (highestPrivacyClass). Контракт заморожен `contract.ts` (pre-mortem P2/P12)._
- [x] **AC5.** Порядок записи **validate → redact → transaction → log**; central write helper пишет AuditLog + AnalyticsEvent только после валидной транзакции; тест подтверждает отсутствие raw PII в AuditLog. SQLite настроен (WAL + busy_timeout, одно соединение) + тест конкурентной записи. _Проверка:_ `QA-AUDIT-004`, `QA-AN-005`. ✅ _Доказательство: `deal-os/src/data/write-helper.ts:101` (commitWrite: validate→redact→tx{mutate→audit→analytics}); `deal-os/tests/qa-audit-004.test.ts` (6/6: успешная мутация пишет оба лога с отредактированными summary, нет `+7`/`sk-live`/email в AuditLog/AnalyticsEvent; бросок в mutate → откат, 0 логов; бросок в validate → 0 логов; PRAGMA WAL+busy_timeout+FK; 60 записей одним соединением консистентны; второе соединение пишет под busy_timeout без SQLITE_BUSY). WAL+busy_timeout+одно соединение — `deal-os/src/db/client.ts:30-34,:54-63`._
- [x] **AC6.** AIOutputEnvelope-валидатор: malformed → `validation_failed`; AIActionLog пишет redacted source_context/risk/missing/confidence. **Схема envelope помечена provisional** — выводится из ожидаемого ответа реального провайдера, не из удобства стуба. _Проверка:_ `QA-AI-001/002`, `QA-RB-006`, Golden 21.1..21.3. ✅ _Доказательство: валидатор `deal-os/src/ai/envelope.ts` (provisional-баннер :8-13; strict Zod по §7.1; superRefine для blocked/validation_failed :164-187; `validateEnvelope` :211 → malformed возвращает status `validation_failed`). AIActionLog `deal-os/src/ai/ai-action-log.ts:88` (redactSourceContext/RiskFlags/MissingInputs, confidence 0..1→int, input hashed). Тесты `deal-os/tests/qa-ai-001.test.ts` 6/6 (malformed→validation_failed; required-поля §7.1; нет raw PII в логе; confidence=55; validation_failed тоже логируется без output_json)._
- [x] **AC7.** Deterministic eval-harness **загружает фикстуру, валидирует свойства envelope, пишет pass/fail** на засидированном подмножестве. _(Полный deterministic-адаптер с зелёными `AIG-NEG-001..006` — отдельный тикет с зависимостью от Phase 4 envelope-схемы; в Sprint 0 не требуется.)_ _Проверка:_ `AIG-EVAL-001/002`. ✅ _Доказательство: `deal-os/src/ai/eval-harness.ts` (evalOne/runEval: validate→свойства→pass/fail), фикстуры `deal-os/src/ai/eval-fixtures.ts` (AIG-EVAL-001 injection→needs_review; AIG-EVAL-002 missing→blocked; Golden §21.1; malformed). Тесты `deal-os/tests/aig-eval-001.test.ts` 5/5, вкл. контроль «ослабленная фикстура → fail» (harness реально проверяет, а не всегда зелёный)._
- [x] **AC8.** QA-evidence template применён к `QA-SEED-001`, `QA-SEC-001/003`, `QA-AUDIT-004`, `QA-AN-005`; собран **demo-readout пакет** (evidence-таблица + запись прогона smoke) для нетехнического стейкхолдера. _Проверка:_ наличие пакета. ✅ _Доказательство: 5 evidence-записей `plans/qa-evidence/QA-SEED-001.md`, `QA-SEC-001.md`, `QA-SEC-003.md`, `QA-AUDIT-004.md`, `QA-AN-005.md` (все поля Build/Seed/Version заполнены, PASS); demo-readout `plans/qa-evidence/DEMO-READOUT-sprint-0.md` (таблица 7 возможностей человеческим языком + запись прогона smoke + «чего нет намеренно»). Smoke-сюита от чистого reset `deal-os/tests/qa-smoke-003.test.ts` 5/5 (seed/permission/redaction/write-helper/envelope)._
- [x] **AC9.** M0 critical decisions записаны: 5 закрытых + отложенные с owner/date (AI-провайдер, auth-stub); envelope/provider помечены provisional. _Проверка:_ `S0-DEC-001` лог. ✅ _Доказательство: `S0-DEC-001-build-kickoff.md` §2 (D-010..014 — 5 узлов), §4 (D-020 AI-провайдер, D-021 auth-stub, D-022 envelope provisional — owner/триггер)._
- [x] **AC10.** Approval lifecycle на уровне данных **различает категории аппрува** (price/timeline/scope vs library) и отражает **privacy-флаг raw-storage = off по умолчанию** (узлы 4,5); request/decide/revoke + value snapshot + audit. _Проверка:_ `QA-MGR-003`, `QA-PROP-008`. ✅ _Доказательство: `deal-os/src/approvals/approval-service.ts` (`approvalCategory`/`reviewerRolesFor`/`canDecide` :49-66 — узел 5; `RAW_STORAGE_DEFAULT=false` :43 + redaction proposed value :115-121 — узел 4; `requestApproval`/`decideApproval`/`revokeApproval`/`invalidateApprovalsForField`; value snapshot :222; запись через central write helper Ф4 → AuditLog). Тесты `deal-os/tests/qa-mgr-003.test.ts` 6/6: категории; sales/content НЕ решают price, Head — да; library решает только Content Owner; повторное decide из approved → throw; raw-off редактирует +7 в proposed; QA-PROP-008 — изменение поля → approval revoked + системный audit._

**QA-RB в scope Sprint 0:** напрямую закрывается `QA-RB-006` (redaction/privacy). `QA-RB-001/005/008` — частично (фундамент guard/no-silent-overwrite/no-external-send готовится, полная проверка — в Sprint 1 deal-core). `QA-RB-002/003/004/007` (proposal/follow-up/bad-fit) — **вне Sprint 0** (зависят от модулей позже). Это зафиксировано, не пропущено.

## Ветви исхода (Шаг 6.5)
- **А — полная активация:** все AC ✅ + smoke зелёные → Sprint 1 (training-entry слайс).
- **Б — спринт улучшений:** часть AC провалена, локализовано → доделать без отката архитектуры.
- **В — свернуть/пересмотреть:** фундаментальная проблема (SQLite/Drizzle не тянет гард/лог-требования) → вернуться к Шагу 3.1.

## Challenge Loop (Шаг 3.2)
- **Q1 — покрытие AC.** AC0→Ф0; AC1→Ф1(S0-FND-001); AC2→Ф2(S0-FND-002..004); AC3→Ф3(S0-FND-005/006); AC4→Ф4(S0-FND-007); AC5→Ф4(S0-FND-008); AC6→Ф5(S0-FND-010); AC7→Ф5(S0-QA-002); AC8→Ф6(S0-QA-001/003); AC9→Ф0(S0-DEC-001); AC10→Ф5(S0-FND-009). Непокрытых AC нет; `S0-FND-009` теперь покрыт AC10 (раньше висел — замечание review закрыто).
- **Q2 — альтернативы.** *AI-first* (отвергнуто: AI логирует небезопасно без redaction-фундамента); *UI-first* (отвергнуто: нечего валидировать, небезопасно); **выбрано data/safety/logging-first** — соответствует FR §16, безопасность release-blocking.
- **Q3 — drive-by.** Все подзадачи закрывают AC. Training-fixtures и demo-readout — не drive-by, а закрытие найденных блокеров (training-first, предъявляемость).

## Фазы

### Фаза 0: Репозиторий и решения ✅ (2026-06-04, коммит dd28eb8)
- [x] Поднять репозиторий Канал 1 (git + scaffold + CI + перенос `.claude/settings`). _Done: git init main; Next 16/TS/Tailwind в `src/app`; CI lint→typecheck→test→build; `.claude` сохранён + добавлен в eslint-ignores._
- [x] `S0-DEC-001` — kickoff decision log (ORM/миграции, validation-стек Zod, test-runner, пилот, аппруверы, экспорт, raw-транскрипты, AI-провайдер; отложенные — owner/date). _Done: `plans/decisions/S0-DEC-001-build-kickoff.md`._
- [x] `S0-DEC-002` — dependency board / issue tracker. _Done: `plans/decisions/S0-DEC-002-dependency-board.md`._

### Фаза 1: Каркас ✅ (2026-06-04, коммиты 4cf1443 + close)
- [x] `S0-FND-001` — scaffold Next.js/TS, editorial-shell placeholder по Design Tokens (без landing). _Done: `deal-os/src/app/*` (токены v1, serif masthead, палитра статусов, lang=ru)._
- [x] `S0-QA-001` — test runner + QA-evidence шаблон. _Done: `deal-os/vitest.config.ts`, `deal-os/tests/qa-shell-001.test.tsx` (5/5), `plans/qa-evidence/TEMPLATE.md`._

### Фаза 2: Данные и seed ✅ (2026-06-04)
- [x] `S0-FND-002` — SQLite connection (WAL + busy_timeout, одно соединение) + миграции + reset. _Done: `deal-os/src/db/client.ts` (синглтон + PRAGMA), `migrate.ts`, `reset.ts`; команды `db:generate/migrate/reset/seed`; DB_PATH→`data/` (D-023) + `.nvmrc`/`engines`._
- [x] **Инфра-подмиграция отдельно** (audit_logs, analytics_events, ai_action_logs, seed_runs) — до доменных таблиц, чтобы Ф4-Ф5 не встали (pre-mortem P11). _Done: `drizzle/0000_infra_submigration.sql` = ровно 4 инфра-таблицы; домен — в `0001`._
- [x] `S0-FND-003` — доменная schema v0 (users, deals, contacts, discovery_notes, call_reviews, manual_chaos_rows, loss_rows, risk_scores, approvals + training/readiness fixtures-таблицы). _Done: `deal-os/src/db/schema/{infra,domain,training}.ts` (23 таблицы); deals покрывает поля блоков Today (§15.2)._
- [x] `S0-FND-004` — идемпотентный seed runner + `seed_runs` версия + сверка fixture-ID с manifest. _Done: `deal-os/src/seed/{seed,fixtures}.ts`; manifest вендорен в `src/seed/seed-fixture-manifest.v1.json`; двойной прогон без дублей._

### Фаза 3: Доступ и роли ✅ (2026-06-04)
- [x] `S0-FND-005` — users/roles + `/api/me`. _Done: auth-stub `deal-os/src/auth/current-user.ts` (header x-deal-os-user-id > env DEAL_OS_USER_ID, D-021); роли `roles.ts` (§5); роут `deal-os/src/app/api/me/route.ts` (nodejs/force-dynamic) → user + routePermissions; `next.config.ts` serverExternalPackages better-sqlite3._
- [x] `S0-FND-006` — раздельные route/entity-guards + negative ownership-фикстура. _Done: `route-guard.ts` (route-level, матрица §5/§6) и `entity-guard.ts` (ownership) — независимые модули; negative-фикстура в QA-SEC-001._

### Фаза 4: Безопасность и запись ✅ (2026-06-04)
- [x] `S0-FND-007` — privacy-классы, redaction (вкл. RU-PII), hash helper + unit-тесты. **Интерфейс redaction замораживается контрактом ДО распараллеливания** (pre-mortem P2). _Done: `deal-os/src/privacy/` — `contract.ts` (заморожен), `redaction.ts`, `hash.ts`, `privacy-class.ts`, `index.ts`; `tests/qa-rb-006.test.ts` 13/13._
- [x] `S0-FND-008` — central write helper (validate → redact → transaction → AuditLog → AnalyticsEvent). _Done: `deal-os/src/data/write-helper.ts` (commitWrite); `tests/qa-audit-004.test.ts` 6/6._

### Фаза 5: Approval + AI-конверт + eval ✅ (2026-06-04)
- [x] `S0-FND-009` — approval schema/lifecycle (категории price/timeline/scope vs library; privacy raw-off; request/decide/revoke + snapshot + audit). _Done: `deal-os/src/approvals/approval-service.ts`; `tests/qa-mgr-003.test.ts` 6/6._
- [x] `S0-FND-010` — AIOutputEnvelope-валидатор (provisional-схема) + AIActionLog helper (redacted). _Done: `deal-os/src/ai/envelope.ts`, `ai-action-log.ts`; `tests/qa-ai-001.test.ts` 6/6._
- [x] `S0-QA-002` — deterministic eval-harness skeleton (фикстуры, без live-модели). _Done: `deal-os/src/ai/eval-harness.ts` + `eval-fixtures.ts`; `tests/aig-eval-001.test.ts` 5/5._

### Фаза 6: Smoke и предъявление ✅ (2026-06-04)
- [x] `S0-QA-003` — seed/permission/redaction smoke от чистого reset + evidence. _Done: `deal-os/tests/qa-smoke-003.test.ts` (5 SMOKE-блоков от clean reset); 5 evidence-записей в `plans/qa-evidence/`._
- [x] Собрать demo-readout пакет (evidence-таблица + запись прогона). _Done: `plans/qa-evidence/DEMO-READOUT-sprint-0.md`._

## Режим исполнения (Шаг 4.0)
**Гибрид:** линейно по зависимостям (Ф0→…→Ф5); параллелить можно `S0-FND-007` и `S0-QA-002` — **только после заморозки контракта redaction**. **Таймбокс на фазу** + правило середины-провала: «закоммитить рабочее, заглушить зависящий контракт, явно выбрать ветвь А/Б/В» — не доводить застревание до конца спринта (pre-mortem P5).

## Риски и зависимости
- Репозиторий Канал 1 — теперь AC0/Ф0 (был только в рисках; замечание review закрыто).
- AI-провайдер не выбран — Sprint 0 на deterministic-адаптере; envelope-схема provisional.
- SQLite single-writer — WAL+busy_timeout+одно соединение (AC5).
- Строгий порядок Ф2→Ф3 (гарды зависят от схемы).

## Pre-mortem (Шаг 3.3 — 15 точек)
_Проход 1 (автор) + Проход 2 (независимый субагент-скептик). Проход 3 «после паузы» — необязательное дополнение владельца, не блокирует._
1. [зависимости] Репозиторий не создан к старту → негде писать код. Реакция: контрмера — Ф0/AC0.
2. [техника] Путь к SQLite/reset не задокументирован → ломается у второго разработчика. Реакция: контрмера S0-FND-002 + README.
3. [последовательность] Гарды без negative-фикстур «зелёные, но дырявые». Реакция: контрмера — фикстура обязательна в AC3.
4. [acceptance] Redaction пропускает русские PII (+7, кириллица). Реакция: контрмера — RU-тесты в AC4.
5. [техника] Envelope-валидатор без negative-фикстур → ложное прохождение. Реакция: контрмера — подмножество негативов в AC7.
6. [эффект-колеи] Соблазн писать UI вместо фундамента → расползание scope. Реакция: контрмера — non-goals + guard phrase + review.
7. [scope] Approval разрастается в полный UI. Реакция: принимаем минимум (data-layer, UI минимальный).
8. [люди] Owner-карта M0 не закрыта → тикеты без исполнителя. Реакция: контрмера — S0-DEC-001/002 фиксируют owner/date.
9. [техника] Write helper логирует ДО редактирования → raw PII в логе. Реакция: контрмера — порядок validate→redact→…→log (AC5).
10. [зависимости] Training-fixtures без детального training-entry слайса «висят». Реакция: добавляем в зависимости — детализировать training-entry перед Sprint 1.
11. [время] Инфра-таблицы (audit/analytics/seed_runs/ai_action_logs) смешаны с доменной схемой → Ф4-Ф5 встают разом. Реакция: контрмера — отдельная ранняя инфра-подмиграция (Ф2).
12. [зависимости] Контракт redaction не заморожен до распараллеливания → переписывание потребителей. Реакция: контрмера — заморозить интерфейс до параллели (Ф4/режим).
13. [техника] SQLite SQLITE_BUSY при конкурентной записи → флапающие тесты, спишут на логику. Реакция: контрмера — WAL+busy_timeout+одно соединение, тест конкуренции (AC5).
14. [эффект-колеи] Envelope-схема затвердевает под удобство стуба, реальный провайдер вернёт иное → Sprint 1 наследует неверный валидатор. Реакция: контрмера — схема provisional, выводится из ожидаемого ответа провайдера (AC6).
15. [люди] Solo/малая команда без таймбокса → застревание на одном AC тихо съедает спринт. Реакция: контрмера — таймбокс + правило середины-провала (режим исполнения).

_Точек, требующих контрмер ДО старта: все закрыты контрмерами/зависимостями (нет «принимаем риск» в критичных)._

## Review (Шаг 3.4 — параллельный subagent review)

### Техника
- [крит] AIG-NEG фикстуры не определены полностью в Sprint 0 → недооценка авторинга → **взято:** AC4/AC6/AC7 сужены до засидированного подмножества.
- [крит] AC7 требовал deterministic-адаптер под открытую Phase 4 схему → **взято:** AC7 понижен (load/validate/pass-fail), полный адаптер вынесен в отдельный тикет.
- [важно] Репозиторий/validation-стек не оформлены → **взято:** AC0 + Zod в S0-DEC-001.
- [важно] `S0-FND-009` без AC → **взято:** добавлен AC10.
- [важно] AC3 ссылался на handoffs-таблицу, которой в Sprint 0 нет → **взято:** AC3 переформулирован, Delivery/handoff перенесён.
- [мелочь] AC2 не сверял fixture-ID с manifest → **взято:** добавлено в AC2.

### Бизнес-цели
- [крит] `QA-RB-001..008` не отражены как gate → **взято:** добавлен блок «QA-RB в scope Sprint 0».
- [важно] «Готовность к разработке» (repo/CLAUDE/AGENTS) в рисках, не в AC → **взято:** AC0.
- [важно] Training/readiness fixtures не проверяются AC → **взято:** добавлено в AC2.
- [важно] Узлы 4/5 структурно не в схеме/approval → **взято:** AC10.
- [мелочь] AC1 намекал на cockpit-first → **взято:** AC1 нейтрализован.

### Применимость / UX
- [крит] AC1 «dense-cockpit» отстаёт от канона Editorial Growth OS → **взято:** AC1 = editorial-shell по Design Tokens.
- [важно] Training-entry нельзя показать в конце Sprint 0 (нет UI) → **взято:** зафиксировано «Sprint 0 headless, training-entry демо — Sprint 1».
- [важно] Нет артефакта для нетехнического стейкхолдера → **взято:** demo-readout в AC8.
- [важно] Schema v0 не проверена на покрытие блоков «Сводки дня» → **взято:** добавлено в AC2.
- [мелочь] Статусы лучше сразу на RU editorial-лексике → **взято частично:** статусы «Здоровья портфеля» (В норме/…/Заблокировано) в seed; полное переименование внутренних имён — не требуется (ID стабильны).

### Три самых тяжёлых (критично) — все с действием
1. AC1 vs канон Editorial Growth OS → переформулирован. ✅
2. AC7/eval-harness переоценён (Phase 4 открыта) → понижен, адаптер вынесен. ✅
3. `QA-RB` gate не отражён → добавлен явный scope-блок. ✅

_«Критично» без действия — нет. План готов к воротам исполнения._

## Корректировки
_(сюда пишутся отклонения от плана по ходу)_

**Фаза 0 (2026-06-04):**
- **Раскладка репозитория = Б** (решение владельца): git в корне; app в `src/app`; зеркало спек-пакета (`business/`, `App/`, `sales-*.md`) в `.gitignore`. Зафиксировано как `S0-DEC-001` D-001. _Причина: коллизия `App/`↔`app/` на case-insensitive APFS + чистота 3-канальной модели._
- **Next.js = 16.2.7** (не 15): `latest` дал 16; есть breaking changes (App Router, кэш). Предупреждение в README + scaffold-блок `nextjs-agent-rules`. Перед кодом в Ф1+ читать `node_modules/next/dist/docs/`.
- **Playwright отложен до Sprint 1** (в Sprint 0 нет UI для E2E); test runner Sprint 0 = только Vitest. `S0-DEC-001` D-004.
- **Drizzle/better-sqlite3 не ставились в Ф0** — внедряются в Ф2 (`S0-FND-002`), чтобы не тянуть нативные сборки в baseline CI. `S0-DEC-001` D-005.
- **Инфра-подмиграция оформлена как `S0-FND-002a`** на доске (`S0-DEC-002`) — отдельно до доменной схемы (pre-mortem P11).
- **Dev-only advisory** `esbuild≤0.24.2` (vite→vitest) — принят временно, триггер пересмотра = `S0-QA-001`. `S0-DEC-001` §5.
- **Коммит не запушен** — remote Канала 1 ещё не заведён; CI-прогон в GH Actions — после первого push. Команды CI идентичны локально пройденным.

**Фаза 1 (2026-06-04):**
- **Раскладка переиграна Б → В** (аменд `S0-DEC-001` D-001). Причина: раскладка Б технически несовместима с `next dev` на case-insensitive APFS — корневая vault-папка `App/` совпадает с `app/`, и dev-резолвер Turbopack принимал её за корень App-Router (`/`→404). Флаг `--src-dir` коллизию НЕ снимал (Next зондирует корневой `app` независимо); конфига-обхода в Next 16 нет. Прод (`next build`/`start`) при этом собирался верно — ломался только dev. Фикс: Next-app перенесён в подпапку `deal-os/` (git остаётся в корне), CI получил `working-directory: deal-os`. Решение владельца «В» 2026-06-04. _Самокритика: при рекомендации Б я пометил риск `App/↔app/`, но ошибочно счёл его снятым через `src/` — для dev это неверно._
- **Шрифты:** Source Serif 4 (display) + Inter (body), оба с `cyrillic`. Тёмной темы нет (D-3). Дефолтные scaffold-страница/Geist заменены.
- **QA-evidence формат** задан самостоятельно (в спеках жёсткой схемы нет): шаблон + обязательные поля build/seed/version (`plans/qa-evidence/TEMPLATE.md`).

**Фаза 2 (2026-06-04):**
- **Инфра-подмиграция = отдельный файл миграции** (не только порядок в одном): сгенерированы две миграции — `0000_infra_submigration` (audit_logs, analytics_events, ai_action_logs, seed_runs) и `0001_domain_v0` (домен + training). Реализует pre-mortem P11 как реальную раннюю миграцию, а не порядок CREATE внутри одной. _Способ: двухшаговый `drizzle-kit generate` (index.ts сперва реэкспортит только infra)._
- **Манифест вендорен в репозиторий** (`deal-os/src/seed/seed-fixture-manifest.v1.json`) — копия канона `App/Outputs/Team lab/Build-ready/Seed Fixture Manifest v1.json`. Причина: канон-зеркало (`App/`) в `.gitignore`, CI его не видит → проверка fixture-ID была бы негерметичной. Копия синхронна канону (версия `seed_run_phase8_v1`). _Если канон меняется — обновить вендорную копию._
- **Scope schema v0:** к таблицам из тикета добавлены `teams` (родитель users/deals), `proposal_drafts`/`proposal_sections` (обязательны — манифест содержит fixture `proposal_*`), и полный §7.4 training-набор (чтобы Sprint 1 training-entry не требовал доп. миграции). Не добавлены вне scope: handoffs, follow_up_drafts, export_logs, library_*, manager_* — это последующие фазы/спринты.
- **seed_runs — трасса прогонов:** каждый прогон пишет строку (succeeded на первом, skipped когда вставок 0). «Без дублей» проверяется по доменным таблицам (inserted=0 на повторе), не по seed_runs (это намеренный аудит-лог прогонов).
- **FK-политика:** инфра-логи НЕ ссылаются FK на домен (actor/user/deal — TEXT-ссылки): лог должен переживать удаление сущности и не блокировать запись аудита. Внутри доменного графа FK включены (`foreign_keys=ON`).
- **better-sqlite3 в CI:** нативный модуль; `npm ci` пересобирает под ubuntu (D-023). Локально сборка прошла (sqlite 3.53.1). Полный GH Actions-прогон — после первого push.

**Фаза 3 (2026-06-04):**
- **Auth-stub = выбор пользователя заголовком/env** (`x-deal-os-user-id` > `DEAL_OS_USER_ID`), без сессии/пароля — internal-first (D-021). Продакшн-auth — отдельное решение к M8.
- **Раздельность guard'ов оформлена как два независимых модуля** (`route-guard.ts` без знания о владельце; `entity-guard.ts` без знания о маршрутах) — буквальная реализация AC3, проверяется отдельным тест-кейсом «открытый /deals ≠ доступ к чужой сделке».
- **Delivery в Sprint 0 не видит ни одной сделки на entity-level** — потому что handoff-схемы ещё нет (delivery видит только handoff-approved). Это не дыра, а следствие переноса handoff из Sprint 0 (зафиксировано в AC3). Появится в спринте с handoff.
- **`serverExternalPackages: ['better-sqlite3']`** в `next.config.ts` — иначе Next бандлит нативный `.node` в роут `/api/me` и падает. Подтверждено end-to-end smoke (prod `next start` + curl).
- **Entity-guard покрывает только `deals`** (единственная owned-сущность с приватностью в Sprint 0). Логи/аппрувы/библиотека — позже, со своими модулями.

**Фаза 4 (2026-06-04):**
- **Контракт redaction заморожен ОТДЕЛЬНЫМ файлом** `deal-os/src/privacy/contract.ts` (только типы + сигнатуры, баннер «не менять без правки плана»). Реализация — в `redaction.ts`/`hash.ts`/`privacy-class.ts`. Это буквальная реализация pre-mortem P2/P12: потребители Ф5 (`S0-FND-010` AIActionLog, `S0-QA-002` eval) импортируют замороженные типы из `privacy/index.ts`, не реализацию.
- **«кириллица» в AC4 трактована как Cyrillic-safe-редакция**, а не маскировка всего кириллического текста: маскируются структурные PII/секреты (телефон/email/ключ/токен/URL/путь) даже в русском окружении + ФИО **только по метке** (ФИО/Контакт/Клиент/Менеджер/Имя/Заказчик), а обычные русские слова-метки («почта», «ключ интеграции») сохраняются. Причина: редактировать всю кириллицу разрушило бы русскоязычные summary логов. Канонический негатив — `discovery_notes.log_secret_fixture`.
- **JS `\b` — только ASCII:** метка ФИО в кириллице не ловилась через `\b`; исправлено unicode-lookbehind `(?<![А-Яа-яЁёA-Za-z])` (зафиксировано как урок — поймано на первом прогоне теста).
- **Атомарность логов сильнее буквального «лог после tx»:** `commitWrite` кладёт mutate + AuditLog + AnalyticsEvent в ОДНУ транзакцию (mutate первым). Если mutate бросает — откат, ни одного лога; это строго ≥ требования «лог только после валидной транзакции» и закрывает pre-mortem P9 (raw PII в логе) вместе с redaction-before-tx.
- **Тест конкуренции при синхронном better-sqlite3:** настоящая внутрипроцессная гонка невозможна (один синхронный writer — это и есть мера AC5 «одно соединение»). Поэтому тест доказывает (а) PRAGMA WAL+busy_timeout+FK выставлены, (б) серия из 60 записей одним соединением консистентна, (в) второе соединение к файлу пишет под busy_timeout без `SQLITE_BUSY`. Это закрывает pre-mortem P13 в рамках реальной модели better-sqlite3.
- **`requestId` дефолтит на safe hash** сырых summary, когда вызывающий его не передал — даёт трассируемость в AuditLog без хранения сырого значения (§17 «Store: hashes»).

**Фаза 5 (2026-06-04):**
- **Envelope-схема — Zod `.strict()` + `superRefine`** буквально по §7.1 (24 risk-кода, 8 action_type, 13 source_type, conditional-правила blocked/validation_failed из `allOf`). Баннер PROVISIONAL в шапке `envelope.ts` (pre-mortem P14): схема выведена из канонического JSON §7.1 и Golden §21, НЕ из удобства мока; AI-провайдер не выбран (D-020) → при выборе схема пересматривается. `validateEnvelope` любой malformed → `validation_failed`, модельный вывод не доходит как валидный (REQ-AI-001).
- **AIActionLog логирует И валидный, И validation_failed** (REQ-AI-005): единый вход `logAIAction(result)` по `ValidateEnvelopeResult`. Для validation_failed `output_json=null`, только безопасный диагноз. Узкое место TS: внутри замыкания `db.transaction` сужение discriminated union теряется — захватываю `const failed = meta.result` ДО замыкания (зафиксировано как урок).
- **`confidence` 0..1 (envelope) → int 0..100 (`ai_action_logs.confidence`)** — конверсия в хелпере; схема инфры была заложена int в Ф2.
- **Approval пишется ТОЛЬКО через central write helper Ф4** (`commitWrite`): каждая операция request/decide/revoke/invalidate = доменная мутation + AuditLog + AnalyticsEvent в одной транзакции. Демонстрирует, что Ф4 — единственный путь записи (а не дублируется в каждом сервисе).
- **Reviewer-routing узла 5 включает роль `founder`** (есть в `roles.ts`, но не в seed-users): commercial-категории решают head_of_sales/founder/admin, library — content_owner/admin. В Sprint 0 commercial-решения проверены на head_of_sales (founder-пользователя в seed нет — не блокирует, маршрут покрыт).
- **`security` добавлен в `APPROVAL_TYPES`** сервиса (есть в спеке §16 reviewer-таблице как отдельная категория, хотя в комментарии схемы Ф2 перечислены price/timeline/scope/legal/commercial/library). Колонка `approval_type` — свободный TEXT, миграция не требуется; категория маппится в `commercial`.
- **AC7 scope — как понижено review 3.4:** harness делает load→validate→pass/fail на засидированном подмножестве (AIG-EVAL-001/002 + Golden §21.1 + malformed). Контрольный тест доказывает, что harness реально проверяет свойства (ослабленная фикстура → fail), а не всегда зелёный. Полный deterministic-адаптер с `AIG-NEG-001..006` — отдельный тикет (зависимость от стабильной envelope-схемы), не в Sprint 0.

**Фаза 6 (2026-06-04):**
- **Smoke-сюита — отдельная интеграционная проверка от ЧИСТОГО reset** (`tests/qa-smoke-003.test.ts`), а не повтор юнит-тестов: один прогон reset→migrate→seed→{seed/permission/redaction/write-helper/envelope}. Доказывает, что слои работают вместе с пустой БД (а не только изолированно).
- **«Запись прогона smoke» = реальный CLI-вывод** (`db:reset`+`db:seed`×2+`build`+`vitest`), вставлен в demo-readout дословно: seed#1 `inserted=31, manifest_checked=15`, seed#2 `inserted=0`, build-роуты, `58 passed`. Это и есть требуемая для нетех. стейкхолдера «запись прогона».
- **Evidence Build = `6fb989b`** (HEAD на момент прогона — тестируемый код фундамента весь там); сама smoke-сюита `qa-smoke-003` + evidence-файлы коммитятся этой фазой Ф6. Это честно зафиксировано в каждом evidence-файле (тестируемый слой не менялся в Ф6).
- **AC8 «application к QA-AN-005» включён**, хотя в подсказке Ф6 в раннере он не перечислен в команде явно — AC8 буквально требует QA-AN-005; покрыт отдельной записью + ссылкой на `qa-audit-004`/`qa-mgr-003`.
- **demo-readout формат** задан самостоятельно (жёсткой схемы в спеках нет): таблица «возможность → бизнес-смысл → доказательство» + дословный прогон + «чего намеренно нет». Цель — предъявимость нетехническому стейкхолдеру (закрытие найденного в review 3.4 блокера).

## Итог Sprint 0 — ПОЛНЫЙ self-audit AC0–AC10 (Шаг 4.2)

**Все 11 AC закрыты. Ветвь исхода: А (полная активация).**

### Сводная таблица AC
| AC | Статус | Фаза | Доказательство (gate) |
|---|---|---|---|
| AC0 Репозиторий+решения | ✅ | Ф0 | репо/CI/Zod/vitest (dd28eb8) |
| AC1 Editorial-shell | ✅ | Ф1 | QA-SHELL-001 5/5 |
| AC2 Данные+seed | ✅ | Ф2 | QA-SEED-001 6/6; seed#1=31/seed#2=0 |
| AC3 Route/entity guards | ✅ | Ф3 | QA-SEC-001 6/6 (ownership) |
| AC4 Redaction RU-PII | ✅ | Ф4 | QA-RB-006 13/13 |
| AC5 Write helper порядок+конкуренция | ✅ | Ф4 | QA-AUDIT-004 6/6 |
| AC6 Envelope+AIActionLog | ✅ | Ф5 | QA-AI-001/002 6/6 |
| AC7 Eval-harness | ✅ | Ф5 | AIG-EVAL-001 5/5 |
| AC8 Evidence+demo-readout | ✅ | Ф6 | 5 evidence + DEMO-READOUT; QA-smoke 5/5 |
| AC9 M0 decisions | ✅ | Ф0 | S0-DEC-001 §2/§4 |
| AC10 Approval lifecycle | ✅ | Ф5 | QA-MGR-003 6/6 (+QA-PROP-008) |

### Сводный exit-gate Sprint 0 (Execution Pack §4.1) — все пункты ✅
- app skeleton boots locally → AC1 (editorial-shell, `npm run dev`/`build`).
- SQLite connection, migrations, idempotent seed → AC2.
- users/roles + `/api/me` → AC3 (S0-FND-005).
- route + entity guards раздельно → AC3 (S0-FND-006).
- privacy classes + redaction + hash helper → AC4.
- central write helper пишет AuditLog + локальный AnalyticsEvent после валидной tx → AC5.
- Approval schema/scaffold для follow-up/proposal gates → AC10.
- AIOutputEnvelope validator + AIActionLog stub → AC6.
- seed fixture manifest (users/deal-core/safety notes) → AC2 (manifest_checked=15).
- QA-evidence template для QA-SEED-001/QA-SEC-001/QA-SEC-003/QA-AUDIT-004/QA-AN-005 → AC8.
- M0 critical decisions записаны → AC9.

### Verification (3 шага, на момент закрытия)
1. _Команды._ Тулчейн зелёный: **test 58/58** (9 файлов), typecheck ✅, lint ✅, build ✅; live `db:reset`+`db:seed`×2 → `inserted=31`/`inserted=0`, `manifest_checked=15`, `seed_run_phase8_v1`.
2. _Соответствие._ Все 11 AC и все 11 пунктов exit-gate §4.1 имеют прямой gate (см. таблицы). QA-RB scope-блок соблюдён (QA-RB-006 закрыт; остальные QA-RB вне Sprint 0 — зафиксировано).
3. _Доказательство file:line._ см. строки AC0-AC10 выше + `plans/qa-evidence/*`.

### Impact Analysis (4 проверки)
1. _Регрессии._ Нет: каждый слой добавлял изолированные модули; финальная сюита 58/58 включает все прежние фазы. Build-роуты неизменны (`/`, `/_not-found`, `ƒ /api/me`).
2. _Связность с планом._ Закрыты все AC + exit-gate. Non-goals целы во всём спринте: нет UI-модулей сделки, нет live-AI, нет внешних отправок. Все 15 pre-mortem точек сняты контрмерами (P1-P15 покрыты фазами/тестами).
3. _Безопасность/приватность._ raw off (узел 4), redaction до логов, envelope fail-safe, ownership-гард по умолчанию закрыт, секреты не в git (`*.db*` ignored). Сквозной smoke от чистого reset подтверждает интеграцию.
4. _Долг/хвосты (перенос в Sprint 1+, не блокирует):_ полный eval-адаптер AIG-NEG-001..006 (отдельный тикет); AI-провайдер + envelope provisional (D-020); approval-UI + invalidate-on-change в реальные deal-мутации; Playwright/E2E (нет UI); вендорная копия manifest — ручная синхронизация; first push в remote Канала 1 + GH Actions-прогон (команды идентичны локальным). Детальный training-entry слайс — перед Sprint 1 (pre-mortem P10).

## Итог фазы (Шаг 4.2)

**Self-audit AC2 — ✅ ЗАКРЫТ.**

**Verification (3 шага):**
1. _Команды собираются/выполняются._ `db:reset`→`db:seed`×2 локально: seed#1 `succeeded inserted=31`, seed#2 `skipped inserted=0`; счётчики таблиц стабильны (users=6, deals=6, …). Тулчейн зелёный: **test 11/11** (QA-SHELL-001 5 + QA-SEED-001 6), typecheck ✅, lint ✅, build ✅.
2. _Соответствие требованию AC2._ QA-SEED-001 прямо проверяет все 4 под-условия AC2: (a) двойной прогон без дублей; (b) `seed_runs` пишет name/version/status; (c) fixture-ID = manifest (`assertManifestParity` + per-id проверки); (d) покрытие training/readiness + блоков «Сводки дня»/«Сделок, требующих внимания» (§15.2). WAL+busy_timeout+одно соединение — `client.ts`.
3. _Доказательство file:line._ см. строку AC2 выше (client.ts:33-35/62-71, seed.ts:96/131/142, drizzle/0000+0001, qa-seed-001.test.ts).

**Impact Analysis (4 проверки):**
1. _Регрессии._ Нет: новый код изолирован в `src/db`, `src/seed`, `drizzle/`; ни одна route/page его не импортирует → Ф1 editorial-shell и QA-SHELL-001 не затронуты (5/5 по-прежнему). Build `/` и `/_not-found` те же.
2. _Связность с планом._ Закрыт ровно AC2; pre-mortem P2 (путь к БД задокументирован — README), P11 (инфра-подмиграция отдельно) сняты. Non-goals не нарушены: нет UI-модулей, нет live-AI, нет внешних отправок.
3. _Безопасность/приватность._ raw_transcripts off по умолчанию (`discovery_notes.raw_text` nullable, дефолт не пишется); намеренный raw (`log_secret_fixture`) классифицирован `restricted` (§14); инфра-логи без FK на домен (аудит не теряется). Секреты не в git (`*.db*` ignored, проверено `git status`).
4. _Долг/хвосты._ `loss_rows`/`call_reviews` созданы, но без фикстур (наполнятся в Ф4+). Вендорная копия манифеста требует ручной синхронизации при изменении канона (зафиксировано в Корректировках). esbuild-advisory (dev-only) без изменений. Ничего из этого не блокирует AC2.

**Ветвь исхода:** **А** на уровне фазы (AC2 ✅, smoke-данные зелёные) → переход к Ф3 (доступ и роли). Сводный exit-gate Sprint 0 — после Ф6.

---

**Self-audit AC3 — ✅ ЗАКРЫТ.**

**Verification (3 шага):**
1. _Команды собираются/выполняются._ Тулчейн зелёный: **test 17/17** (QA-SHELL 5 + QA-SEED 6 + QA-SEC 6), typecheck ✅, lint ✅, build ✅ (роут `/api/me` = ƒ dynamic). End-to-end smoke `/api/me` (prod `next start` + curl): user_head→ok/manager:true; user_sales_owner→ok/manager:false; без заголовка→401 `no_current_user`.
2. _Соответствие требованию AC3._ Два под-условия: (a) route- и entity-guards **архитектурно отделены** — реализованы как независимые модули `route-guard.ts` (знает роли/маршруты, НЕ владельца) и `entity-guard.ts` (знает владельца, НЕ маршруты); отдельный тест-кейс доказывает «открытый /deals ∧ ¬доступ к чужой сделке». (b) **negative-фикстура** — `canViewDeal(user_sales_other, deal_good_discovery_day0)===false`.
3. _Доказательство file:line._ см. строку AC3 выше (route-guard.ts, entity-guard.ts:38/43, qa-sec-001.test.ts, api/me/route.ts).

**Impact Analysis (4 проверки):**
1. _Регрессии._ Нет: новые файлы в `src/auth/`, `src/app/api/me/`, `next.config.ts` (добавлен external-пакет). Ф1/Ф2 не тронуты — test 5+6 по-прежнему зелёные; build `/` и `/_not-found` те же + добавлен `/api/me`.
2. _Связность с планом._ Закрыт ровно AC3 (QA-SEC-001 + QA-SEC-004 ownership). Pre-mortem P3 (гарды без negative-фикстур «зелёные, но дырявые») снят — фикстура обязательна и присутствует. Non-goals целы: нет UI входа (role-вход — Sprint 1), нет продакшн-auth, нет внешних отправок.
3. _Безопасность/приватность._ Entity-guard по умолчанию закрыт (delivery/content → false; неизвестная роль невозможна — `isRole` валидирует). Отказ на entity-level = 404 (не раскрываем существование чужой сделки). `/api/me` без пользователя → 401, не 500. better-sqlite3 не попадает в клиентский бандл.
4. _Долг/хвосты._ Entity-guard пока только для `deals`; route-matrix покрывает все §5 маршруты, но реальные экраны — позже (Sprint 1). Delivery-доступ активируется с handoff-схемой. Auth-stub → продакшн-auth к M8 (D-021). Ничего из этого не нарушает AC3.

**Ветвь исхода:** **А** на уровне фазы (AC3 ✅) → переход к Ф4 (безопасность и запись: redaction + central write helper). Сводный exit-gate Sprint 0 — после Ф6.

---

**Self-audit AC4 + AC5 — ✅ ЗАКРЫТЫ.**

**Verification (3 шага):**
1. _Команды собираются/выполняются._ Тулчейн зелёный: **test 36/36** (QA-SHELL 5 + QA-SEED 6 + QA-SEC 6 + **QA-RB-006 13** + **QA-AUDIT-004 6**), typecheck ✅, lint ✅, build ✅ (роуты те же: `/`, `/_not-found`, `ƒ /api/me` — новый код их не трогает).
2. _Соответствие требованиям._ **AC4:** `qa-rb-006` прямо проверяет все под-условия — RU-PII (`+7`/`8` телефоны в 3 форматах, ФИО-кириллица по метке), email, API-ключи/токены (`sk-`, `ghp_`, `AKIA`, Bearer, key=…), длинные raw-блоки, URL/пути; находки несут только тип+счётчик (нет сырого значения); safeHash детерминирован; Cyrillic-safe (метки сохранены). **AC5:** `qa-audit-004` проверяет порядок validate→redact→tx→log, запись AuditLog+AnalyticsEvent только после валидной транзакции, отсутствие raw PII в обоих логах, откат при броске (mutate и validate), PRAGMA WAL+busy_timeout+FK, серию 60 записей + второе соединение под busy_timeout.
3. _Доказательство file:line._ см. строки AC4/AC5 выше (redaction.ts, hash.ts, privacy-class.ts, contract.ts; write-helper.ts:101; client.ts:30-34/54-63; оба тест-файла).

**Impact Analysis (4 проверки):**
1. _Регрессии._ Нет: новый код изолирован в `src/privacy/`, `src/data/`, `tests/qa-rb-006`, `tests/qa-audit-004`; ни одна страница/роут его не импортирует → Ф1-Ф3 не затронуты (прежние 17 тестов по-прежнему зелёные, build-роуты те же). `commitWrite` — opt-in, существующие пути записи (seed) не переписаны.
2. _Связность с планом._ Закрыты ровно AC4+AC5. Pre-mortem P2/P12 (заморозка контракта), P4 (RU-PII), P9 (лог до редакции), P13 (SQLITE_BUSY) сняты. Non-goals целы: нет UI, нет live-AI, нет внешних отправок. Контракт `privacy/` готов для параллели Ф5 (`S0-QA-002 ∥ S0-FND-007`).
3. _Безопасность/приватность._ Redaction — fail-safe: null/empty → пустой безопасный результат; находки без сырого значения; safeHash необратим и без соли (воспроизводимость, не защита секрета — сырое в лог не пишется вовсе). AuditLog/AnalyticsEvent получают только отредактированные summary/payload; privacy-класс лога = не ниже наивысшего входа. Инфра-логи без FK на домен (аудит переживает откат домена — но логи в той же tx, поэтому при откате домена откатываются и они: атомарность намеренная).
4. _Долг/хвосты._ Redaction-правила покрывают засидированный набор + типовые форматы; экзотические PII (паспорт/ИНН/СНИЛС) — не в Sprint 0 scope (добавляются правилом в RULES при появлении фикстуры). `commitWrite` пока используется в тестах; доменные роуты-потребители — Sprint 1 (deal-core). Cyrillic-name по метке консервативен (label-gated) — возможны пропуски ФИО без метки, осознанный trade-off против ложных срабатываний на русских summary. Ничего из этого не блокирует AC4/AC5.

**Ветвь исхода:** **А** на уровне фазы (AC4 ✅, AC5 ✅) → переход к Ф5 (approval + AI-конверт + eval; контракт redaction заморожен — параллель `S0-QA-002 ∥ S0-FND-007` разрешена). Сводный exit-gate Sprint 0 — после Ф6.

---

**Self-audit AC6 + AC7 + AC10 — ✅ ЗАКРЫТЫ.**

**Verification (3 шага):**
1. _Команды собираются/выполняются._ Тулчейн зелёный: **test 53/53** (предыдущие 36 + **QA-AI-001 6** + **AIG-EVAL-001 5** + **QA-MGR-003 6**), typecheck ✅, lint ✅, build ✅ (роуты те же; новый код не импортируется страницами/роутами).
2. _Соответствие требованиям._ **AC6:** `validateEnvelope` (strict Zod §7.1 + superRefine) — malformed → `validation_failed`; `logAIAction` пишет redacted source_context/risk/missing + confidence int; `qa-ai-001` проверяет required-поля §7.1, отсутствие raw PII в логе, логирование validation_failed. **AC7:** `runEval/evalOne` грузит фикстуру → валидирует свойства → pass/fail; `aig-eval-001` покрывает AIG-EVAL-001/002 + Golden §21.1 + malformed + контроль «ослабленная фикстура → fail». **AC10:** approval различает категории (commercial vs library), reviewer-routing узла 5, raw-storage off (узел 4), request/decide/revoke + value snapshot + AuditLog; `qa-mgr-003` + QA-PROP-008 инвалидация.
3. _Доказательство file:line._ см. строки AC6/AC7/AC10 выше (envelope.ts, ai-action-log.ts, eval-harness.ts, eval-fixtures.ts, approval-service.ts + три тест-файла).

**Impact Analysis (4 проверки):**
1. _Регрессии._ Нет: новый код в `src/ai/`, `src/approvals/`, 3 новых теста; страницы/роуты не импортируют. Прежние 36 тестов зелёные; build-роуты не изменились. Approval-сервис не переписывает существующие пути — поверх `commitWrite` (Ф4) и `approvals`-схемы (Ф2).
2. _Связность с планом._ Закрыты ровно AC6/AC7/AC10. Pre-mortem P5 (envelope без negative-фикстур), P14 (схема под удобство стуба) сняты — схема provisional + negative/malformed-фикстура. Non-goals целы: нет live-AI (детерминированные фикстуры), нет внешних отправок, нет UI approval (только data-layer). AI не решает approval (decide требует человеческую роль-ревьюера).
3. _Безопасность/приватность._ Узел 4 (raw-off) реализован: proposed value редактируется по умолчанию; AIActionLog не пишет сырое (source_context/risk/output/input — через redaction + hash). Envelope-валидатор fail-safe: неизвестные/лишние поля (`.strict()`) → validation_failed, модельный мусор не доходит до UI/лога как валидный. Узел 5 (reviewer-routing) — чужая роль не решает чужую категорию (негативные кейсы зелёные).
4. _Долг/хвосты._ Полный deterministic eval-адаптер (AIG-NEG-001..006) — отдельный тикет (зависимость от стабильной envelope-схемы; AC7 намеренно понижен review 3.4). AI-провайдер не выбран → схема provisional (D-020, пересмотр при выборе). Approval-UI и интеграция invalidate-on-change в реальные deal-мутации — Sprint 1 (сейчас сервис + триггер-функция на data-layer). founder-пользователя в seed нет (маршрут покрыт через head_of_sales). Ничего из этого не блокирует AC6/AC7/AC10.

**Ветвь исхода:** **А** на уровне фазы (AC6 ✅, AC7 ✅, AC10 ✅) → переход к Ф6 (smoke от чистого reset + demo-readout + сводный exit-gate Sprint 0). Все foundation-AC (AC0-AC7, AC9, AC10) закрыты; остаётся AC8 (evidence/предъявление).
