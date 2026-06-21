<!-- Статус валидации: ПРОЙДЕНА (KвантЛаб Step 3 — challenge loop 3.2 + pre-mortem 3.3 + review 3.4). Детальный план Sprint 4 / M5. Реализация — ТОЛЬКО по guard phrase. -->
# Sprint 4 — Today + Knowledge Library + Training Lab (ежедневный операционный слой)

**Майлстоун:** M5 · **Релиз:** R3 = **operating cockpit slice** (demo для пилотных пользователей) · **Backlog (Functional §17):** 10 (Today Cockpit core), 11 (Knowledge Library baseline), 12 (Training Lab baseline).
**Источники канона:** Roadmap §4 (M5 deliverable), §5 (R3), §9 (M5 exit-gate), §10 (eval runner B/C), §11 (non-waivable); Functional §5 (REQ-TC-001..006), §11 (REQ-TRAIN-001..006), §12 (REQ-LIB-001..006); QA Test Plan QA-TC-001..005, QA-TRAIN-001..005, QA-LIB-001..006, QA-PROP-LIB-004, QA-RB-004..006/008; Execution Pack §6.2 (M5 dependency board), §8 (QA-evidence template); AI Guardrails AIG-EVAL-010 (roleplay rubric, детерминированно).
**Решения kickoff:** [S4-DEC-001](decisions/S4-DEC-001-sprint-4-kickoff.md) — объём целиком (D-034) · ролевые детерминированно (D-035) · Базу знаний целиком + перенос заглушек (D-036).

## Задача
Поднять **ежедневный операционный слой**: «Сводка дня» (приоритеты за 60 секунд с причиной/действием/ответственным/сроком), «База знаний» (одобренный канон формулировок с жизненным циклом и потоком предложений) и полный «Тренажёрный зал» обучения (путь 30 дней, активные проверки, ролевые с рубрикой, интервальные повторения, история готовности). Это конец R3 / M5 — продукт переходит из «прошёл сделку один раз» в «им пользуются каждый день».

## Три non-waivable правила этого блока (exit-gate M5, Roadmap §9 + §11)
1. **Каждый виджет/сигнал Сводки несёт причину + безопасное действие + ответственного + срок** — карточки «без действия» запрещены (`QA-TC-002`). Это смысл Сводки: не «список тревог», а «что делать дальше».
2. **Обучение нельзя «пройти» чтением** — завершение модуля требует активной проверки (тест / ролевая / рабочий продукт / проверка руководителем / запланированное повторение); чтение само по себе не закрывает (`QA-TRAIN-002`, RISK R-012).
3. **Предложение в Базу знаний не одобряется само** — ИИ/менеджер создаёт только `suggested`/`review_requested`; статус `approved` ставит ТОЛЬКО Content Owner (`QA-LIB-003`, `QA-RB-005`).
> Плюс наследуемые non-waivable (регрессия в Ф4): `QA-RB-004` (нет внешних отправок), `QA-RB-006` (redaction в логах), `QA-RB-008` (разделение источников в КП — guard Базы знаний продолжает работать).

## ✅ Развилки kickoff — ЗАКРЫТЫ (2026-06-04, [S4-DEC-001](decisions/S4-DEC-001-sprint-4-kickoff.md))
- **Объём M5** → **вариант А (D-034):** все три модуля до Must в одном спринте; откладываем Should — ИИ-подсказка следующего шага (`REQ-TC-006`, M6), привязка тренировок к коучингу (`REQ-TRAIN-006`, M7), поиск/связи Базы знаний (`REQ-LIB-005/006`).
- **Ролевые тренировки** → **вариант А (D-035):** полное Обучение, оценка ролевых **детерминированно по рубрике** (adapter B, без живой модели); живой ИИ-скоринг = M6.
- **База знаний** → **вариант А (D-036):** механика целиком (CRUD/review/suggestion/source-guard) + перенос заглушек D-032 в `library_entries` + seeded `suggested`-записи; реальное наполнение канона — отдельно силами Content Owner перед пилотом.

## Что переиспользуем (НЕ переписываем) — наследие Sprint 0–3
| Готовое | Где | Как используем в Sprint 4 |
|---|---|---|
| entity-guard (`canView/EditDeal`, роли) | `deal-os/src/auth/` | доступ к Сводке/Базе знаний/Обучению по ролям (Sales own/team, Head all/team, Content Owner edit) — server-side |
| central write helper (`commitWrite`) | `src/data/write-helper.ts` | ВСЕ мутации library/training/progress → validate→redact→tx→audit→analytics |
| privacy/redaction | `src/privacy/` | library/training/readiness/коучинг — redacted summary, raw-off |
| envelope + eval-harness/fixtures | `src/ai/envelope.ts`, `eval-harness.ts`, `eval-fixtures.ts` | **детерминированная** оценка ролевых по рубрике (D-035, adapter B) — БЕЗ живой модели |
| **approval-service** (request/decide/revoke + единый предикат «активный approval») | `src/approvals/approval-service.ts`, `approval-status.ts` | поток одобрения записей Базы знаний (suggested→approved ставит Content Owner) — БЕЗ отдельного approval-движка |
| proposal/readiness-gate (read-only сводка) | `src/proposal/readiness-gate.ts` | очередь готовности КП в Сводке дня (ready/blocked/approval_pending) + сигнал в state-strip |
| state-strip-model (читатель, без записи) | `src/deals/state-strip-model.ts` | Сводка дня переиспользует расчёт «следующий безопасный шаг»; обратно совместимо |
| **training-таблицы** (learningModules/quizItems/learningProgress/scheduledReviewItems/roleplayScenarios/simulationResults/readinessSnapshots) | `src/db/schema/training.ts` (миграция `0001`, **уже есть**) | Обучение наполняет логикой — **миграция НЕ нужна** |
| training entry / onboarding / readiness-model | `src/training/` | полный Тренажёрный зал строится ПОВЕРХ входа новичка (Sprint 1), не заменяет его |
| library-заглушки (D-032) | `src/library/library-stubs.ts` | **переносятся** в записи `library_entries`; guard КП переключается со заглушек на таблицу |
| **Новое в схеме** | — | таблица `library_entries` (миграция `0004`); Сводка дня и Обучение новых таблиц НЕ требуют |

## Acceptance criteria (Sprint 4 / M5)
Каждый AC — со строкой «Проверка» (QA/REQ/eval). Коды только внутри файла.

**База знаний (Ф1):**
- **AC1.** Таблица `library_entries` + одобренный baseline по категориям (offer / ICP / positioning / objections / scripts / client-language / glossary / templates / claims); каждая запись имеет owner, status, version, source-label, last-reviewed, approval-state. _Проверка: REQ-LIB-001/002, QA-LIB-001/002._
- **AC2.** Жизненный цикл записи `draft → suggested → review_requested → approved → archived`; Content Owner CRUD/approve; предложения от Sales/ИИ остаются `suggested`/`review_requested` до одобрения Content Owner — **авто-одобрения нет**. _Проверка: REQ-LIB-002/003, QA-LIB-003, QA-RB-005 (non-waivable)._
- **AC3.** Защита источника КП переключена со заглушек на таблицу: чувствительные заявления в КП — только из `approved` записей; неодобренный источник → `UNAPPROVED_LIBRARY_SOURCE`. _Проверка: REQ-LIB-004, QA-PROP-LIB-004, QA-RB-008._

**Обучение / Тренажёрный зал (Ф2):**
- **AC4.** Путь 30 дней засидирован: Day 1, первая неделя, дни 8–14, дни 15–30, экзамен готовности; состояния `not_started/in_progress/check_required/completed`. _Проверка: REQ-TRAIN-001, QA-TRAIN-001._
- **AC5.** Завершение модуля требует активной проверки (тест / ролевая / рабочий продукт / проверка руководителем / запланированное повторение); **чтение само по себе не закрывает модуль**. _Проверка: REQ-TRAIN-002, QA-TRAIN-002, QA-RB-005 (дух), RISK R-012._
- **AC6.** Ролевые сценарии с ключевыми возражениями; оценка по рубрике (боль / потери / ясность / безопасность / следующий шаг / передача, 1–5) — **детерминированная, без живой модели** (D-035). _Проверка: REQ-TRAIN-003, QA-TRAIN-003, AIG-EVAL-010 (детерминированный конверт)._
- **AC7.** Балл готовности объясняется компонентами и историей, а не одной непрозрачной цифрой. _Проверка: REQ-TRAIN-004, QA-TRAIN-004 (score breakdown)._
- **AC8.** Интервальные повторения с интервалами 1 / 3 / 7 / 14 / 30 дней + состояние `overdue_review`. _Проверка: REQ-TRAIN-005, QA-TRAIN-005 (date scheduling)._

**Сводка дня (Ф3):**
- **AC9.** `/api/today` агрегирует: активные сделки, застрявшие сделки, просроченные письма, риск-алерты, обучение к выполнению, согласования к решению, первый безопасный шаг. Доступ по ролям (Sales own/team; Head/Founder all/team; Delivery — нет). _Проверка: REQ-TC-001, QA-TC-001 (seed priority board)._
- **AC10.** Каждый виджет/алерт несёт причину + безопасное следующее действие + ответственного + срок (где релевантно); карточка «без действия» запрещена. _Проверка: REQ-TC-002, QA-TC-002 (no-action-card negative) — exit-gate M5._
- **AC11.** Очередь писем группирует Day 0 / Day 2–3 / Day 7 / overdue / dormant. _Проверка: REQ-TC-003, QA-TC-003 (cadence fixtures)._
- **AC12.** Очередь готовности КП разделяет `ready / blocked / approval_pending`. _Проверка: REQ-TC-004, QA-TC-004 (proposal queue grouping)._
- **AC13.** Виджет обучения показывает запланированные повторения к выполнению, просроченные повторения и пробелы готовности. _Проверка: REQ-TC-005, QA-TC-005 (review due date)._

**Сквозной прогон + демо (Ф4):**
- **AC14.** Operating-cockpit E2E от ЧИСТОГО reset: открыть Сводку дня → приоритеты с причинами/действиями/ответственными/сроками → очереди писем и готовности КП → обучение к выполнению → закрыть активную проверку (НЕ чтением) → предложить запись в Базу знаний (остаётся `suggested`, не одобряется само) → история готовности обновилась. Плюс demo-readout для пилотных пользователей. _Проверка: QA-TC-001..005, QA-TRAIN-001..005, QA-LIB-001..004, Roadmap §9 (M5 exit-gate)._
- **AC15.** a11y/визуальный smoke новых экранов (Сводка — плотная доска приоритетов; База знаний; Обучение — без LMS-дрейфа: плоский список, без progress-bar/бейджей/геймификации; без перекрытия/hero/landing); keyboard-путь; структурно подтверждено: НИ ОДИН маршрут не отправляет наружу (non-waivable сохраняется). _Проверка: accessibility smoke, визуальная проверка, QA-RB-004._

## Ветви исхода (Шаг 6.5)
- **А — полная активация:** AC1–AC15 ✅, operating-cockpit slice зелёный, тремя модулями можно пользоваться ежедневно → R3 достигнут, дальше Sprint 5 (M6: supervised AI за флагом + eval runner C/D).
- **Б — аварийная остановка (граница Ф2):** База знаний + Обучение рабочие, Сводка дня заглушена тонким каркасом → R3 НЕ достигнут; перенос Ф3 в добор. Только если упёрлись в таймбокс (D-034, правило середины-провала).
- **В — частичная:** Сводка дня работает, но demo-readout/визуал-полировка перенесены → R3 функционально достигнут, полировка добирается.

## Challenge Loop (Шаг 3.2)
- **Q1 — покрытие AC + порядок.** AC1–AC3→Ф1(`S4-LIB-001/002/003`); AC4–AC8→Ф2(`S4-TRN-001` путь/проверки, `S4-TRN-002` ролевые-рубрика, `S4-TRN-003` готовность/повторения); AC9–AC13→Ф3(`S4-TC-001` агрегатор/виджеты, `S4-TC-002` очереди писем/КП/обучения); AC14→Ф4(`S4-QA-001`); AC15→Ф4(`S4-QA-002`). **Зависимости-цепочка:** Сводка дня (Ф3) агрегирует данные Обучения (виджет обучения) и готовности КП → строится ПОСЛЕ Ф1+Ф2 (источники данных реальны). База знаний (Ф1) и Обучение (Ф2) между собой независимы (связь `REQ-LIB-005` — Should, отложена). Непокрытых Must-требований backlog-10/11/12 нет; покрытые Should вынесены в non-goals.
- **Q2 — альтернативы.** *Today-first* (отвергнуто: Сводка агрегирует обучение/готовность КП — без них виджеты пустые, придётся переделывать). *Сплит на два подспринта* (отвергнуто владельцем, D-034 — майлстоун не закрыть, Сводка зависит от обоих модулей). *Обучение → База знаний → Сводка* vs *База знаний → Обучение → Сводка* (выбрано второе: База знаний легче и переносит готовые заглушки → быстрый ранний результат и снятый guard-долг; Обучение тяжелее, идёт вторым; Сводка интегрирует последней). **Выбрано:** База знаний → Обучение → Сводка дня → демо, целиком.
- **Q3 — drive-by.** НЕ тащим: ИИ-подсказку следующего шага (`REQ-TC-006`, M6), коучинг-привязку тренировок (`REQ-TRAIN-006`, M7), поиск/связи Базы знаний (`REQ-LIB-005/006`, Should), Manager Desk (M7), live-AI скоринг (M6), Handoff (M7). Контроль scope — в non-goals.

## Non-goals Sprint 4 (Execution Pack §5.3 в духе; явный отложенный объём)
ИИ-подсказка «первый безопасный шаг» (`REQ-TC-006` — M6, живой ИИ) · коучинг-привязка тренировок к разбору руководителя (`REQ-TRAIN-006` — Manager Desk M7) · поиск/фильтр и перекрёстные связи Базы знаний (`REQ-LIB-005/006` — Should) · **живой ИИ-скоринг ролевых** (M6; в этом спринте — детерминированная рубрика) · Manager Desk коучинг/недельный обзор (M7) · Handoff Builder (M7) · любые внешние отправки (email/CRM/calendar) · реальное массовое наполнение канона Базы знаний (отдельная задача Content Owner перед пилотом).

## Фазы

### Ф0: Pre-flight (схема + фикстуры) — реализуется первым шагом Ф1 — ✅ ЗАКРЫТА (2026-06-04)
- [x] Развилки закрыты ([S4-DEC-001](decisions/S4-DEC-001-sprint-4-kickoff.md)): объём целиком / ролевые детерминированно / Базу знаний целиком + перенос заглушек.
- [x] Миграция `0004`: таблица `library_entries` (id/category/title/body/owner/status[draft|suggested|review_requested|approved|archived]/version/source_label/last_reviewed_at/approval_id?/suggested_by/created_at/updated_at). Training-таблицы уже в `0001` — НЕ дублированы (drizzle diff = только `library_entries`). Сводка дня новых таблиц не требует (Ф3).
- [x] Seed-фикстуры: library (перенос 4 заглушек D-032 в `approved` записи + `lib_offer_audit` = `review_requested` для проверки «без авто-одобрения»); manifest-parity (+1 fixture). Идемпотентно (run1 inserted=72, run2 skipped). _Training/today фикстуры — в Ф2/Ф3._
- _Gate:_ ✅ реализация стартовала после явного запуска фазы владельцем (правило guard phrase отменено коммитом `547ebaa`).

### Ф1: База знаний (таблица + жизненный цикл + поток предложений + guard КП) — backlog 11 — ✅ ЗАКРЫТА (2026-06-04)
- [x] `S4-LIB-001` — таблица `library_entries` + чтение/CRUD по ролям: все читают `approved`; Content Owner создаёт/архивирует; каждая запись с owner/status/version/source-label/last-reviewed/approval-state. Запись через `commitWrite`.
- [x] `S4-LIB-002` — жизненный цикл + поток предложений ПОВЕРХ `approval-service`: Sales/ИИ создаёт `review_requested`; одобрение (`approved`) ставит ТОЛЬКО Content Owner (`canDecide('library')`); **авто-одобрения нет** (non-waivable); audit+analytics (`library_entry_suggested`, `library_entry_approved`).
- [x] `S4-LIB-003` — guard КП переключён со заглушек (`library-stubs.ts`) на `library_entries`: чувствительные заявления только из `approved`; неодобренный источник → `UNAPPROVED_LIBRARY_SOURCE` (совместимость с proposal-сборкой Sprint 3 сохранена).
- _Зависит:_ Sprint 0 `approval-service` (готов), Sprint 3 proposal-сборка (потребитель guard), новая таблица `library_entries`. _Gate:_ `QA-LIB-001/002/003`, `QA-PROP-LIB-004`, `QA-RB-005/008` — ✅.

### Ф2: Обучение / Тренажёрный зал (путь + активные проверки + ролевые-рубрика + повторения/готовность) — backlog 12 — ✅ ЗАКРЫТА (2026-06-04)
- [x] `S4-TRN-001` — путь 30 дней (Day1/неделя1/дни8-14/дни15-30/экзамен) + активные проверки: завершение модуля требует тест/ролевую/рабочий продукт/проверку руководителем/повторение; **чтение не закрывает** (non-waivable). Состояния `not_started/in_progress/check_required/completed`; запись через `commitWrite`. Строится ПОВЕРХ входа новичка (Sprint 1), не заменяет.
- [x] `S4-TRN-002` — ролевые сценарии с ключевыми возражениями + **детерминированная** оценка по рубрике (боль/потери/ясность/безопасность/следующий шаг/передача 1–5) через envelope/eval-harness (adapter B, D-035 — БЕЗ живой модели); `simulation_results`; redacted AIActionLog.
- [x] `S4-TRN-003` — балл готовности с компонентами и историей (не одна цифра; `readiness_snapshots`) + интервальные повторения 1/3/7/14/30 + `overdue_review` (`scheduled_review_items`); детерминированная проверка по времени запроса (без фоновых задач — как протухание approvals Sprint 3).
- _Зависит:_ Sprint 1 training entry/readiness-model + training-таблицы (`0001`, готовы), envelope/eval-harness. _Gate:_ `QA-TRAIN-001/002/003/004/005`, `AIG-EVAL-010` (детерминированный) — ✅.

### Ф3: Сводка дня (агрегатор + виджеты с причиной/действием/ответственным/сроком + очереди) — backlog 10 — ✅ ЗАКРЫТА (2026-06-04)
- [x] `S4-TC-001` — `/api/today` + экран: агрегатор активных/застрявших сделок, просроченных писем, риск-алертов, обучения к выполнению, согласований к решению, первого безопасного шага (переиспользует state-strip-model). Доступ по ролям. **Каждый виджет несёт причину+действие+ответственного+срок; карточка «без действия» запрещена** (non-waivable exit-gate — `makeCard`/`NoActionCardError`).
- [x] `S4-TC-002` — очереди: письма (Day0/2-3/7/overdue/dormant), готовность КП (ready/blocked/approval_pending — поверх readiness-gate Sprint 3), обучение (due/overdue повторения + пробелы готовности — поверх Ф2). Это срез REQ-TC-003/004/005, БЕЗ ИИ-подсказки (`REQ-TC-006` = M6).
- _Зависит:_ Ф1 (Базу знаний — косвенно, через guard КП), Ф2 (данные обучения для виджета), Sprint 3 (follow-up cadence, readiness-gate, approvals). _Gate:_ `QA-TC-001/002/003/004/005` — ✅.

### Ф4: Сквозной прогон + evidence + визуал/a11y + demo-readout — M5 close + R3 — ✅ ЗАКРЫТА (2026-06-04)
- [x] `S4-QA-001` — operating-cockpit E2E (срез `QA-TC-001..005` + `QA-TRAIN-001/002` + `QA-LIB-003` + `QA-RB-005/008`) от ЧИСТОГО reset; нарратив «один день менеджера»: Сводка → приоритеты с причинами/действиями → очереди → закрыть активную проверку (не чтением) → предложить запись Базы знаний (остаётся `review_requested`) → история готовности обновилась → доска пересобралась. Evidence ([QA-FLOW-007](qa-evidence/QA-FLOW-007.md)) + demo-readout ([DEMO-READOUT-sprint-4](qa-evidence/DEMO-READOUT-sprint-4.md)) + запись прогона.
- [x] `S4-QA-002` — accessibility/визуальный smoke новых экранов (Сводка плотная; База знаний; Обучение — анти-LMS: плоский список, без progress-bar/бейджей/геймификации); keyboard-путь (`<a href>`); структурно подтверждён non-waivable «no external send» (`qa-no-external-send` весь `src` + `qa-cockpit-a11y-s4` новые вью). Evidence ([QA-COCKPIT-A11Y-S4](qa-evidence/QA-COCKPIT-A11Y-S4.md)).
- _Зависит:_ Ф1–Ф3. _Gate:_ `QA-TC-001..005`, `QA-LIB-001..004`, `QA-TRAIN-001..005`, `QA-RB-004..006/008`, accessibility; exit-gate Roadmap §9 (M5) + §11 non-waivable; demo-readout пакет — ✅.

## Режим исполнения (Шаг 4.0)
**Линейно по зависимостям с одним частичным параллелизмом:** Ф1 (База знаний) и Ф2 (Обучение) между собой независимы — каркасы можно вести параллельно (разные модули, общая инфра — approval-service/commitWrite/envelope — переиспользуется, не переписывается). Ф3 (Сводка дня) строго ПОСЛЕ Ф1+Ф2 (агрегирует их данные: виджет обучения + guard КП). Ф4 — после Ф3. **Таймбокс на фазу** + правило середины-провала: «закоммитить рабочее, заглушить зависящий контракт, выбрать ветвь А/Б/В». **Точка безопасной остановки — граница Ф2** (ветвь Б, D-034). Контекст держать 40–60%.

## Риски и зависимости
- Объём backlog 10+11+12 в одном спринте → overrun. Митигировано: training-таблицы и approval-service ГОТОВЫ (Ф2/Ф1 легче), Базу знаний переносим из заглушек (не с нуля), точка остановки на Ф2, таймбокс.
- Ролевая оценка без живого ИИ → детерминированная рубрика (D-035, adapter B) — конверты/фикстуры как unsafe-promise Sprint 3; живой ИИ-скоринг честно отложен в M6 (та же схема).
- Сводка дня зависит от данных Обучения и готовности КП → строится последней (Ф3), когда источники реальны; иначе виджеты пустые/переделка.
- «Карточка без действия» легко проскакивает в агрегаторе → негативный тест `QA-TC-002` (no-action-card forbidden) как exit-gate, проверяется структурно.
- Обучение рискует уехать в LMS-дрейф (модульное дерево/progress-bar/геймификация) → анти-LMS rubric из Sprint 1 переиспользуется (`S4-QA-002`); ядро остаётся Deal OS.
- Все гарды/redaction/write-helper/envelope/approval-service/readiness-gate/state-strip наследуются из Sprint 0–3 — переиспользовать, не переписывать.

## Pre-mortem (Шаг 3.3 — 15 точек)
_Проход 1 (автор) + Проход 2 (независимый скептик: скрытые зависимости / неявные предположения о времени / user-сторона при провале посередине)._
1. [acceptance] Сводка дня превращается в «список тревог» — есть алерт, но нет действия/ответственного/срока. Контрмера: AC10 `QA-TC-002` no-action-card forbidden (exit-gate); агрегатор обязан заполнять reason/action/owner/date, тест негативом.
2. [acceptance] Обучение «закрывается» чтением — кто-то проскроллил и модуль `completed`. Контрмера: AC5 `QA-TRAIN-002` (passive completion forbidden) — завершение требует активной проверки; non-waivable.
3. [acceptance] ИИ/менеджер сумел поставить записи Базы знаний `approved` в обход Content Owner. Контрмера: AC2 `QA-LIB-003`/`QA-RB-005` — `approved` только Content Owner через approval-service; авто-одобрения нет.
4. [последовательность] Сводку строят раньше Обучения/Базы знаний → виджеты обучения/готовности пустые, переделка. Контрмера: режим исполнения — Ф3 строго после Ф1+Ф2; виджеты читают реальные данные.
5. [scope] Обучение уезжает в полноценный LMS (дерево модулей, progress-bar, бейджи, геймификация). Контрмера: AC15 анти-LMS rubric (Sprint 1) + плоский список «одна задача на экран»; ядро = Deal OS.
6. [scope] База знаний тащит за собой поиск/связи/массовое наполнение. Контрмера: D-036 — механика + минимальный baseline; поиск/связи (`REQ-LIB-005/006`) и наполнение — non-goal/Content Owner.
7. [техника] Перенос заглушек D-032 в `library_entries` ломает guard КП Sprint 3 (`UNAPPROVED_LIBRARY_SOURCE`). Контрмера: AC3 `S4-LIB-003` переключает guard на таблицу с сохранением контракта; `QA-PROP-LIB-004` регрессией.
8. [техника] Дублирование training-таблиц (миграция `0004` повторяет то, что в `0001`). Контрмера: Ф0 — `0004` ТОЛЬКО `library_entries`; training-схема уже есть, проверено по `drizzle/0001_domain_v0.sql`.
9. [время] Интервальные повторения/протухание через фоновые задачи → недетерминированность, флейки. Контрмера: AC8/`S4-TRN-003` — проверка по времени запроса (как протухание approvals D-033), без воркеров/cron.
10. [acceptance] Балл готовности — одна непрозрачная цифра, нечем объяснить. Контрмера: AC7 `QA-TRAIN-004` — компоненты + история, не скаляр.
11. [redaction] training/readiness/ролевые пишут raw-ответы/PII. Контрмера: всё через `commitWrite` (redact); `QA-RB-006` наследуется; ролевые логи = redacted summary.
12. [данные] Seed §8 для today/training/library не дополнен → `QA-TC/LIB/TRAIN` нечего гонять. Контрмера: Ф0 seed + manifest-parity; priority-board/cadence/due-review фикстуры; safety не удаляется.
13. [техника] Детерминированный скоринг ролевых маскируется под «живой ИИ» и проскакивает в обход adapter B. Контрмера: D-035 — скоринг детерминированный через eval-harness; `AIG-EVAL-010` как детерминированный конверт; живая модель — non-goal/M6.
14. [время/solo] Застревание на Обучении (самый тяжёлый модуль) тихо съедает спринт. Контрмера: таймбокс + точка остановки Ф2 (ветвь Б) + правило середины-провала; Обучение идёт вторым (после лёгкой Базы знаний — ранний результат зафиксирован).
15. [люди/демо] Нет нетех. demo-readout «один день менеджера» для пилотных пользователей. Контрмера: AC14 demo-readout (нарратив рабочего дня) + запись прогона от чистого reset; пилот-аудитория Roadmap §12.1.

_Точек «принимаем риск» в критичных нет: все закрыты контрмерами/решениями kickoff. Требующих контрмер ДО старта — 0 нерешённых (все встроены в AC/режим/Ф0)._

## Review (Шаг 3.4 — 3 угла)
_Проведён по черновику + спекам; критичные/важные находки свёрнуты в AC/режим выше._

### Техника
- [крит→взято] Сводка дня зависела от данных Обучения/готовности КП, но в раннем черновике шла параллельно → **взято:** режим исполнения фиксирует «Ф3 строго после Ф1+Ф2»; виджеты читают реальные источники.
- [крит→взято] Миграция могла продублировать training-таблицы → **взято:** проверено `drizzle/0001` — training уже есть; `0004` только `library_entries`.
- [важно→взято] Перенос заглушек мог тихо сломать guard КП → **взято:** AC3/`S4-LIB-003` переключает источник guard с сохранением контракта `UNAPPROVED_LIBRARY_SOURCE`; регрессия `QA-PROP-LIB-004`.
- [важно→взято] Повторения/готовность через фоновые задачи = флейки → **взято:** детерминированная проверка по времени запроса (паттерн протухания approvals D-033).
- _Вывод: backlog 10/11/12 покрыты AC; цепочка Ф1/Ф2→Ф3→Ф4 структурно чиста; вся защитная инфра (approval-service/envelope/readiness-gate/state-strip) переиспользуется без переписывания._

### Бизнес-цели
- [крит→взято] Сплит лишил бы R3 цельного «ежедневного» показа → **взято:** D-034 целиком; точка остановки Ф2 как аварийная, не цель.
- [крит→взято] Без переноса заглушек в таблицу правило «approved-source» осталось бы «ненастоящим» к пилоту → **взято:** D-036 механика целиком + перенос; наполнение канона — отдельная задача Content Owner (не раздувает спринт).
- [важно→взято] Exit-gate M5 (Today reason/action/owner/date; активные проверки; нет авто-одобрения) — это бизнес-правила, не технические → **взято:** оформлены как три non-waivable правила блока + AC10/AC5/AC2.

### Применимость / UX
- [крит→взято] Обучение рискует LMS-дрейфом (продукт перестаёт быть Deal OS) → **взято:** AC15 анти-LMS rubric (Sprint 1) + плоский список «одна задача на экран».
- [крит→взято] Сводка как «доска тревог без действий» бесполезна пилоту → **взято:** AC10 — каждый виджет ведёт к безопасному действию с ответственным/сроком; no-action-card forbidden.
- [важно→взято] Пилотный пользователь должен увидеть «свой рабочий день», а не набор экранов → **взято:** AC14 demo-readout как нарратив «один день менеджера» + E2E от чистого reset.
- [мелочь→принято к Ф0] точные тексты модулей/сценариев/записей Базы знаний детализируются при нарезке тикетов/seed, не на уровне AC.

### Три самых тяжёлых (критично) — все с действием
1. Сводка дня без действия/ответственного/срока (vanity-доска) → AC10 `QA-TC-002` no-action-card forbidden (exit-gate). ✅
2. Обучение закрывается чтением (фейковая готовность) → AC5 `QA-TRAIN-002` активная проверка обязательна (non-waivable). ✅
3. Авто-одобрение записей Базы знаний в обход Content Owner → AC2 `QA-LIB-003`/`QA-RB-005` (non-waivable). ✅

_«Критично» без действия — нет. План готов к воротам исполнения (после guard phrase)._

## Итог фазы (Шаг 4.2)
_Заполняется при закрытии каждой фазы: self-audit (Verification 3 шага + Impact Analysis 4), статус AC ✅/❌ с доказательством `file:line`._

### Ф1 — База знаний · `S4-LIB-001/002/003` · ✅ ЗАКРЫТА (2026-06-04)
**Тулчейн:** typecheck ✅ · lint ✅ · test **333/333** (48 файлов, +`qa-lib-001-003` 10 тестов, +1 в `qa-prop-lib-004`) · build ✅ (+маршруты `/library`, `/api/library`, `/api/library/[entryId]/approval`) · runtime-smoke ✅ (db:reset→db:seed: inserted=**72**, manifest_checked=**43**, run2 skipped — идемпотентно).

**Статус AC:**
- **AC1 ✅** — таблица `library_entries` ([db/schema/domain.ts:415](../deal-os/src/db/schema/domain.ts#L415)) + миграция `0004` ([drizzle/0004_opposite_riptide.sql](../deal-os/drizzle/0004_opposite_riptide.sql), только новая таблица); 4 одобренных baseline по категориям offer/icp/claims/glossary + поля owner/status/version/source/last_reviewed ([seed/fixtures.ts](../deal-os/src/seed/fixtures.ts) `libraryEntriesSeed`). _Проверка: `qa-lib-001-003.test.ts` (QA-LIB-001)._
- **AC2 ✅** — жизненный цикл + роли в [library/library-service.ts](../deal-os/src/library/library-service.ts) (`createLibraryEntry`/`suggestLibraryEntry`/`decideLibrarySuggestion`/`archiveLibraryEntry`); одобрение идёт через `approval-service` (`decideApproval` → `canDecide('library')`); **авто-одобрения нет** (Sales-решение бросает `reviewer_role_not_allowed`). _Проверка: QA-LIB-002/003._
- **AC3 ✅** — guard КП переключён на таблицу: [proposal/proposal-sections.ts:24](../deal-os/src/proposal/proposal-sections.ts#L24) импортирует `isLibraryEntryApproved`/`getApprovedLibraryText` из `library-service` (status='approved'); `UNAPPROVED_LIBRARY_SOURCE` сохранён. _Проверка: `qa-prop-lib-004.test.ts` (эволюционировал на M5-модель: снятие одобрения = архив записи)._

**Verification (3 шага):** (1) ошибок нет — все 5 ворот зелёные; (2) «без авто-одобрения» доказано негативом QA-LIB-003 (Sales-решение бросает, статус не меняется); (3) guard — один индексированный select по PK, `listLibrary` — малый набор, эффективно для внутреннего инструмента.

**Impact Analysis (4):** (1) регрессия — прежние 322 теста зелёные (только `qa-prop-lib-004` сознательно переведён на M5-модель + 1 ассерт); (2) side effects — `library-stubs.ts` стал чистым seed-контентом (рантайм-guard убран), `proposal-sections` импорт, +5 seed-строк, +1 manifest, миграция `0004`; (3) think-ahead — `getApprovedLibraryText` готов для сборки КП; реальное наполнение канона — задача Content Owner; (4) совместимость — миграция аддитивная (только новая таблица); семантика guard (неодобрённый → blocked) сохранена.

**Решение по фразе-разрешению:** правило дословной guard phrase отменено коммитом `547ebaa` — фаза запущена обычной просьбой владельца «начинай первую фазу». Блоки «▶ ЗАПУСК» в runbook сохранены как удобный шаблон, но дословность больше не требуется.

### Ф2 — Обучение / Тренажёрный зал · `S4-TRN-001/002/003` · ✅ ЗАКРЫТА (2026-06-04)
**Тулчейн:** typecheck ✅ · lint ✅ · test **355/355** (50 файлов, +`qa-train-001-005` 17 тестов, +`aig-eval-010` 5 тестов, +1 ассерт в `qa-train-001` под расширенный quiz-набор) · build ✅ (+маршруты `/api/training/progress`, `/api/training/roleplay/[scenarioId]`, `/api/training/readiness`, `/api/training/reviews`) · runtime-smoke ✅ (db:reset→db:seed: inserted=**81**, manifest_checked=**50**, run2 skipped — идемпотентно).

**Статус AC:**
- **AC4 ✅** — путь 30 дней засидирован (Day1 + неделя1 + дни 8-14 + дни 15-30 + **финальный экзамен** день 30) с состояниями `not_started/in_progress/check_required/completed`. Канон пути [training/path-content.ts:`PATH_MODULES`](../deal-os/src/training/path-content.ts); seed [seed/fixtures.ts:`learningModulesSeed`](../deal-os/src/seed/fixtures.ts) (через PATH_MODULES + FINAL_EXAM_MODULE); состояния и чтение пути — [training/progress-service.ts:`getModuleProgress`](../deal-os/src/training/progress-service.ts). _Проверка: `qa-train-001-005.test.ts` (QA-TRAIN-001), `qa-train-001.test.ts`._
- **AC5 ✅** — завершение модуля требует активной проверки (тест/рабочий продукт/ролевая/проверка руководителем); **чтение не закрывает** — нет пути в `completed` без валидного доказательства, пустое/пассивное → `passive_completion_forbidden`. [training/progress-service.ts:`submitModuleCheck`](../deal-os/src/training/progress-service.ts#L240) + грейдеры `gradeQuiz`/`gradeWorkProduct`/`gradeRoleplay`; self-approve руководительской проверки запрещён (`reviewer_role_not_allowed`). _Проверка: QA-TRAIN-002 (non-waivable, negative)._
- **AC6 ✅** — ролевые сценарии с ключевыми возражениями + **детерминированная** оценка по рубрике (6 измерений 1–5) БЕЗ живой модели (D-035, adapter B). Скорер [training/roleplay-scorer.ts:`scoreRoleplay`](../deal-os/src/training/roleplay-scorer.ts); конверт `simulate_roleplay` собирается и проходит `validateEnvelope` [training/roleplay-service.ts:`buildEnvelope`](../deal-os/src/training/roleplay-service.ts); redacted AIActionLog + SimulationResult. _Проверка: QA-TRAIN-003, `aig-eval-010.test.ts` (VAGUE_AI_AUTONOMY + safety≤2 + needs_review)._
- **AC7 ✅** — балл готовности объясняется КОМПОНЕНТАМИ и ИСТОРИЕЙ (не одна цифра). [training/readiness-history.ts:`buildReadinessReport`](../deal-os/src/training/readiness-history.ts) (разбивка по 6 компонентам + динамика баллов); запись снимка `recordReadinessSnapshot` (после ролевой/вручную). Seed: 2 снимка истории. _Проверка: QA-TRAIN-004 (score breakdown + history)._
- **AC8 ✅** — интервальные повторения 1/3/7/14/30 + состояние `overdue_review`, **детерминированно по времени запроса** (без cron, паттерн D-033). [training/spaced-review.ts](../deal-os/src/training/spaced-review.ts) (`REVIEW_INTERVALS`/`nextInterval`/`reviewStateOf`/`listReviews`/`completeReview`). _Проверка: QA-TRAIN-005 (date scheduling)._

**Verification (3 шага):** (1) ошибок нет — все 5 ворот зелёные; (2) «чтение не закрывает» доказано негативом QA-TRAIN-002 (пустые ответы/пустой продукт/self-approve бросают, статус не `completed`); небезопасная ролевая (safety≤2) НЕ закрывает модуль; (3) детерминизм ролевых — тот же выбор ходов даёт тот же конверт (`aig-eval-010` assertion `a===b`), без живой модели (modelLabel `deterministic-rubric-v1`).

**Impact Analysis (4):** (1) регрессия — прежние 333 теста зелёные; единственная правка — `qa-train-001` ассерт числа quiz_items под расширенный набор (seed вырос на квизы пути); (2) side effects — seed +новые модуль/квизы/сценарии/прогресс/повторения/снимок (inserted 72→81, manifest 43→50), roleplay-сценарии seed переведён на канон `ROLEPLAY_SCENARIOS` (старые заглушки `scenario_whatsapp`/`scenario_ai_hype` не были в манифесте/тестах); миграция НЕ нужна (training-таблицы из `0001`); (3) think-ahead — снимки готовности от ролевых дают историю для виджета обучения Сводки дня (Ф3); очередь повторений `listReviews` готова к виджету «обучение к выполнению» (Ф3); (4) совместимость — построено ПОВЕРХ входа новичка (Sprint 1) без замены: онбординг-гейт и `completeOnboarding` не тронуты, экран обучения дополнен лабом для онбордженных.

### Ф3 — Сводка дня · `S4-TC-001/002` · ✅ ЗАКРЫТА (2026-06-04)
**Тулчейн:** typecheck ✅ · lint ✅ · test **368/368** (51 файл, +`qa-tc-001-005` 13 тестов) · build ✅ (+маршруты `/today`, `/api/today`) · runtime-smoke ✅ (db:reset→db:seed: inserted=**81**, manifest_checked=**50**, run2 skipped — НОВЫХ фикстур не заводили, Today-блоки уже покрыты seed §15.2) · HTTP-smoke ✅ (`/api/today` для Sales=11 карточек/0 без действия, Delivery=403, Head=2 согласования).

**Статус AC:**
- **AC9 ✅** — `/api/today` ([app/api/today/route.ts:32](../deal-os/src/app/api/today/route.ts#L32)) + экран ([app/(app)/today/page.tsx](../deal-os/src/app/(app)/today/page.tsx)) агрегируют активные/застрявшие/риск-сделки, просроченные письма, согласования к решению, обучение и **первый безопасный шаг** (переиспользует `buildStateStrip` — [today/today-service.ts:95](../deal-os/src/today/today-service.ts#L95)). Доступ по ролям: route-guard `canAccessRoute("today")` (Delivery → 403/permission-limited, [route.ts:26](../deal-os/src/app/api/today/route.ts#L26)) + видимость сделок через entity-guard (`listVisibleDeals`: Sales свои / Head все / Delivery+Content нет). _Проверка: `qa-tc-001-005.test.ts` (QA-TC-001)._
- **AC10 ✅** — каждый виджет несёт reason+action+owner+date; карточка «без действия» СТРУКТУРНО невозможна: единственный конструктор `makeCard` бросает `NoActionCardError` при пустом reason/action ([today/today-model.ts:64,92](../deal-os/src/today/today-model.ts#L92)); `buildWidgets` дополнительно отбрасывает no-action карточку (defense-in-depth, [today-model.ts:241](../deal-os/src/today/today-model.ts#L241)). _Проверка: QA-TC-002 (non-waivable, negative + SSR-разметка data-card == data-card-action) — exit-gate M5._
- **AC11 ✅** — очередь писем группирует Day0/Day2-3/Day7/overdue/dormant в каноничном порядке (`groupEmailQueue` поверх follow-up cadence Sprint 3 — [today-model.ts:141](../deal-os/src/today/today-model.ts#L141)). _Проверка: QA-TC-003 (seed: 6 писем, day_0=2)._
- **AC12 ✅** — очередь готовности КП разделяет ready/approval_pending/blocked (`groupProposalQueue` поверх `proposalReadinessForDeal`/readiness-gate Sprint 3 — [today-model.ts:181](../deal-os/src/today/today-model.ts#L181)). _Проверка: QA-TC-004 (deal_qualified_pilot→approval_pending, deal_empty_ai_request→blocked)._
- **AC13 ✅** — виджет/очередь обучения показывает просроченные/сегодняшние повторения (поверх `listReviews` Ф2 — [today-service.ts:236](../deal-os/src/today/today-service.ts#L236)) + пробелы готовности (компоненты последнего снимка < порога `READINESS_GAP_THRESHOLD`=50, поверх `buildReadinessReport` Ф2). _Проверка: QA-TC-005 (review_owner_day1 overdue + пробел «Передача» 40/100)._

**Verification (3 шага):** (1) ошибок нет — typecheck/lint/test/build/smoke зелёные; (2) «карточка без действия запрещена» доказано негативом QA-TC-002 (makeCard бросает на пустых reason/action; buildWidgets отбрасывает подделку; в SSR-разметке число data-card == data-card-action; на живой доске Sales 0 карточек без действия); (3) детерминизм — агрегатор чистый по инжектируемому `now` (повторения/готовность считаются по времени запроса, без cron — как D-033).

**Impact Analysis (4):** (1) регрессия — прежние 355 тестов зелёные, правок в них нет (Ф3 — чистое дополнение: новый домен `src/today/` + замена placeholder-страницы `/today`); (2) side effects — НОВЫХ таблиц/миграций/seed-фикстур НЕТ (агрегатор-читатель; Today-блоки уже покрыты seed §15.2 из Sprint 0–4); единственная замена — `today/page.tsx` с заглушки на реальный экран; (3) think-ahead — `buildTodayBoard` возвращает структурированную доску, готовую к E2E Ф4 (нарратив «один день менеджера») и к demo-readout; ИИ-подсказка следующего шага (`REQ-TC-006`) честно отложена в M6 (non-goal); (4) совместимость — переиспутаны без переписывания state-strip-model, readiness-gate, follow-up cadence, spaced-review, readiness-history, approval-queue, entity/route-guard.

**Отклонение от плана (Ф0):** план предполагал «today-фикстуры — в Ф3», но seed §15.2 (Sprint 0–4) УЖЕ покрывает все Today-блоки (active/stuck/risk/overdue-followup/approval-due/training-due) — новые фикстуры не нужны, манифест без изменений. Зафиксировано в «Корректировки».

## Корректировки
_(сюда пишутся отклонения от плана по ходу)_
- **Ф3:** новые seed-фикстуры НЕ добавлялись — Today-блоки уже покрыты существующим seed (комментарий-карта §15.2 в `fixtures.ts`: active→deal_good/manual_chaos/qualified_pilot, stuck→deal_empty_ai_request, risk→deal_hidden_surveillance/deal_illegal_automation, overdue follow-up→followup_overdue/dormant, approval due→approval_price_pending/library_update, training due→review_owner_day1 + пробел готовности handoff). Агрегатор — чистый читатель, новых таблиц/миграций нет (соответствует плану Ф3). Очередь готовности КП в seed даёт только approval_pending+blocked (нет «ready» на уровне сделки, т.к. латест-КП у deal_qualified_pilot = price_pending); корзина ready покрыта unit-тестом `groupProposalQueue` (QA-TC-004).
- **Ф2:** seed ролевых сценариев переведён со старых заглушек (`scenario_whatsapp`/`scenario_ai_hype`) на канон `ROLEPLAY_SCENARIOS` (id `scenario_need_ai`/`scenario_too_expensive`/`scenario_whatsapp_chaos`) — старые id нигде не использовались (ни манифест, ни тесты). Интервальное повторение «due_today» детерминированно не сидируется (зависит от `now`) — покрыто тестом QA-TRAIN-005 по переданному времени запроса; seed несёт overdue (PAST) и upcoming (2999).

## Итог Sprint 4 (Шаг 6.5) — ✅ ЗАКРЫТ (2026-06-04) · ветвь **А (полная активация)**

**Тулчейн (от чистого reset):** typecheck ✅ · lint ✅ · test **383/383** (53 файла) · build ✅ (+маршруты `/today`, `/api/today`, `/library`, `/api/library*`, `/api/training/*`) · runtime-smoke ✅ (db:reset→db:seed: inserted=**81**, manifest_checked=**50**, run2 skipped — идемпотентно) · HTTP-smoke `/api/today` ✅ (Sales 11/0-без-действия, Delivery 403, Head 2 согласования).

**Сводный статус AC (Roadmap §9 M5 + §11 non-waivable):**
- **AC1–AC3 ✅** (Ф1 — База знаний): таблица `library_entries` + жизненный цикл `draft→…→approved→archived` поверх approval-service; **авто-одобрения нет** (только Content Owner); guard КП переключён на таблицу (`UNAPPROVED_LIBRARY_SOURCE`). _Док.: `qa-lib-001-003`, `qa-prop-lib-004`._
- **AC4–AC8 ✅** (Ф2 — Тренажёрный зал): путь 30 дней + состояния; **чтение не закрывает модуль** (активная проверка); ролевые по рубрике детерминированно (6 измерений); готовность компонентами+историей; повторения 1/3/7/14/30 + overdue. _Док.: `qa-train-001-005`, `aig-eval-010`._
- **AC9–AC13 ✅** (Ф3 — Сводка дня): `/api/today` + экран агрегируют активные/застрявшие/риск-сделки, письма, согласования, обучение, первый безопасный шаг; **карточка «без действия» структурно запрещена** (`makeCard`/`NoActionCardError`); очереди писем/КП/обучения. Доступ по ролям. _Док.: `qa-tc-001-005`._
- **AC14 ✅** (Ф4 — operating-cockpit E2E): нарратив «один день менеджера» от чистого reset зелёный — Сводка с reason/action/owner/date → активная проверка (не чтением) → предложение Базы знаний остаётся `review_requested` → история готовности обновилась → доска пересобралась. _Док.: [`qa-flow-007`](qa-evidence/QA-FLOW-007.md)._
- **AC15 ✅** (Ф4 — a11y/визуал): три новых экрана плотные, анти-LMS, keyboard-путь; non-waivable «нет внешней отправки» подтверждён структурно. _Док.: [`qa-cockpit-a11y-s4`](qa-evidence/QA-COCKPIT-A11Y-S4.md), `qa-no-external-send`._

**Три non-waivable правила M5 — все держатся:** (1) Сводка несёт причину+действие+ответственного+срок (`QA-TC-002`, exit-gate); (2) обучение требует активной проверки (`QA-TRAIN-002`); (3) предложение Базы знаний не одобряется само (`QA-LIB-003`/`QA-RB-005`). Наследуемые `QA-RB-004` (нет внешних отправок), `QA-RB-006` (redaction), `QA-RB-008` (разделение источников КП) — регрессией зелёные.

**Коммиты (на `main`, как предыдущие фазы):**
- Ф1 `a3194bf` (База знаний) · Ф2 `08d6dbe` (Тренажёрный зал) · Ф3 `30f409b` (Сводка дня) · Ф4 (этот коммит) (E2E + a11y + evidence + demo-readout + закрытие M5).

**Ветвь исхода — А (полная активация):** AC1–AC15 ✅, operating-cockpit slice зелёный, тремя модулями (Сводка / База знаний / Тренажёрный зал) можно пользоваться ежедневно → **R3 достигнут**. Отложенный объём честно вынесен в non-goals: ИИ-подсказка следующего шага (`REQ-TC-006`, M6), живой ИИ-скоринг ролевых (M6), Manager Desk/Handoff (M7), поиск/связи и массовое наполнение Базы знаний (Should/Content Owner).

**Дальше:** Sprint 5 / M6 — supervised AI за флагом + eval runner C/D (живые ИИ-маршруты поверх детерминированных конвертов). Handover: [plans/история/2026-06-04-handover-sprint-4-M5-complete.md](история/2026-06-04-handover-sprint-4-M5-complete.md).
