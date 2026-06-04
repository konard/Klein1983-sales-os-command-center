<!-- Статус валидации: N/A — runbook/лаунчер фаз (операционный чеклист), не план-функция. -->
# Sprint 4 — Runbook (запуск фаз)

Файл-пульт: из него запускаешь каждую фазу. Для старта — **скопируй блок «▶ ЗАПУСК»** фазы и вставь как сообщение агенту (можно в новой сессии). Каждый запуск самодостаточен: guard phrase, цель, тикеты, AC, правило закрытия.

- **План (источник правды):** [2026-06-04-sprint-4-today-library-training.md](2026-06-04-sprint-4-today-library-training.md)
- **Решения:** [S4-DEC-001 (объём целиком / ролевые детерминированно / Базу знаний целиком + перенос заглушек)](decisions/S4-DEC-001-sprint-4-kickoff.md)
- **Repo (Канал 1):** https://github.com/Klein1983/sales-os-command-center (private)
- **Запуск фазы:** по обычной просьбе владельца (правило дословной guard phrase отменено, коммит `547ebaa`). Блок «▶ ЗАПУСК» ниже — удобный шаблон постановки, дословность не обязательна.
- **Правила:** [../AGENTS.md](../AGENTS.md) · **Навигация:** [../CLAUDE.md](../CLAUDE.md) · **Предыдущее:** [история/handover Sprint 3 (full AC1–15)](история/2026-06-04-handover-sprint-3-full-AC1-15-complete.md)

> **Раскладка В:** весь код в подпапке **`deal-os/`**; npm-команды из неё (`cd deal-os`). Пути к спекам в промптах (`App/Outputs/…`) — vault в корне, читаются как есть.

## Три non-waivable правила (exit-gate M5, Roadmap §9 + §11) — держать на каждом шаге
1. **Каждый виджет Сводки несёт причину + действие + ответственного + срок** — карточка «без действия» запрещена (`QA-TC-002`).
2. **Обучение нельзя «пройти» чтением** — нужна активная проверка (`QA-TRAIN-002`).
3. **Предложение в Базу знаний не одобряется само** — `approved` ставит только Content Owner (`QA-LIB-003` / `QA-RB-005`).
> Плюс наследуемые: `QA-RB-004` (нет внешних отправок), `QA-RB-006` (redaction), `QA-RB-008` (разделение источников в КП).

## Что переиспользуем (НЕ переписывать)
entity-guard · `commitWrite` · privacy/redaction · envelope + eval-harness/fixtures (детерминированный скоринг ролевых) · **approval-service** + предикат «активный approval» (поток одобрения Базы знаний — ГОТОВ) · proposal/readiness-gate (очередь готовности КП в Сводке) · state-strip-model (первый безопасный шаг) · **training-таблицы** (learningModules/quizItems/learningProgress/scheduledReviewItems/roleplayScenarios/simulationResults/readinessSnapshots — миграция `0001`, ГОТОВЫ) · training entry/onboarding/readiness-model (Sprint 1) · library-заглушки (D-032 — **переносятся** в таблицу). **Новое:** таблица `library_entries` (миграция `0004`).

## Как пользоваться
1. Открой нужную фазу. Проверь, что предыдущая ✅ и зависимости закрыты.
2. Скопируй её блок **▶ ЗАПУСК** целиком → отправь агенту.
3. Агент: Step 0 verify → реализует тикеты → self-audit (Шаг 4.2) → коммит → **стоп на ревью**.
4. Сверь AC ✅/❌, отметь статус ниже, переходи дальше.

## Карта прогресса
| Фаза | Тикеты | Закрывает AC | Milestone | Статус |
|---|---|---|---|---|
| Ф0 Pre-flight (схема `0004` + seed) | — (S4-DEC-001) + миграция `0004` | — | — | ✅ 2026-06-04 (миграция 0004 + seed +5, manifest 43, идемпотентно) |
| Ф1 База знаний (таблица + жизненный цикл + поток предложений + guard КП) | S4-LIB-001/002/003 | AC1–AC3 ✅ | M5 (backlog 11) | ✅ 2026-06-04 (test 333/333, build ✓, smoke ✓) |
| Ф2 Обучение (путь + активные проверки + ролевые-рубрика + повторения/готовность) | S4-TRN-001/002/003 | AC4–AC8 ✅ | M5 (backlog 12) | ✅ 2026-06-04 (test 355/355, build ✓, smoke ✓) |
| Ф3 Сводка дня (агрегатор + виджеты + очереди) | S4-TC-001/002 | AC9–AC13 ✅ | M5 (backlog 10) | ✅ 2026-06-04 (test 368/368, build ✓, smoke ✓: /today + /api/today; без новых таблиц/фикстур) |
| Ф4 Сквозной прогон + evidence + визуал | S4-QA-001/002 | AC14–AC15 + exit-gate M5 ✅ | M5 close + R3 | ✅ 2026-06-04 (test 383/383, build ✓, smoke ✓; E2E «один день менеджера» + a11y 3 экранов + evidence + demo-readout; **ветвь А**) |

> Правило середины-провала: застрял в таймбоксе → закоммить рабочее, заглуши зависящий контракт, выбери ветвь А/Б/В. **Точка безопасной остановки — граница Ф2** (ветвь Б, D-034). Контекст 40–60%.

---

## Ф1 — База знаний (таблица + жизненный цикл + поток предложений + guard КП)
**Тикеты:** `S4-LIB-001/002/003`. **Закрывает:** **AC1–AC3**. **Backlog:** 11. **Зависит:** Sprint 0 `approval-service` (ГОТОВ), Sprint 3 proposal-сборка (потребитель guard); новая таблица `library_entries`.
**Gate:** `QA-LIB-001/002/003`, `QA-PROP-LIB-004`, `QA-RB-005/008`.

> **▶ ЗАПУСК Ф1**
> ```
> Implement Phase Sprint 4 according to plan.
> Сделай Step 0 verify, затем реализуй Фазу 1 по plans/2026-06-04-sprint-4-today-library-training.md.
> Весь код — в deal-os/ (раскладка В); npm-команды из неё.
> СНАЧАЛА Ф0-задел: миграция 0004 — ТОЛЬКО таблица library_entries (id/category/title/body/owner/
>   status[draft|suggested|review_requested|approved|archived]/version/source_label/last_reviewed_at/
>   approval_id?/timestamps + subtype JSON). НЕ дублируй training-таблицы (уже в 0001). Идемпотентный
>   seed §8: перенос 4 заглушек D-032 (offer/ICP/claims/glossary) в approved-записи + 1-2 suggested/
>   review_requested записи для проверки «без авто-одобрения» + manifest-parity (как Sprint 0-3).
> - S4-LIB-001: таблица library_entries + чтение/CRUD по ролям (все читают approved; Content Owner
>   create/edit/archive). Каждая запись: owner/status/version/source-label/last-reviewed/approval-state.
>   Запись ТОЛЬКО через commitWrite.
> - S4-LIB-002: жизненный цикл draft→suggested→review_requested→approved→archived + поток предложений
>   ПОВЕРХ готового approval-service (НЕ переписывать). Sales/ИИ создаёт suggested/review_requested;
>   approved ставит ТОЛЬКО Content Owner — авто-одобрения НЕТ (non-waivable QA-LIB-003/QA-RB-005);
>   audit+analytics (library_entry_suggested/library_entry_approved).
> - S4-LIB-003: переключить guard КП со library-stubs.ts на library_entries: чувствительные заявления
>   только из approved; неодобренный источник → UNAPPROVED_LIBRARY_SOURCE; сохранить контракт
>   proposal-сборки Sprint 3 (регрессия QA-PROP-LIB-004).
> Перед кодом прочитай Functional REQ-LIB-001..004, REQ-AI-004; QA Test Plan QA-LIB-001/002/003,
> QA-PROP-LIB-004; Roadmap §9 (M5 gate: Library suggestion не авто-одобряется).
> Закрой AC1–AC3 (gate выше). В конце: self-audit 4.2 со статусом AC и file:line,
> обнови карту в plans/sprint-4-runbook.md, коммит, стоп на ревью.
> ```

---

## Ф2 — Обучение / Тренажёрный зал (путь + активные проверки + ролевые-рубрика + повторения/готовность)
**Тикеты:** `S4-TRN-001/002/003`. **Закрывает:** **AC4–AC8**. **Backlog:** 12. **Зависит:** Sprint 1 training entry/readiness-model + training-таблицы (`0001`, ГОТОВЫ), envelope/eval-harness.
**Gate:** `QA-TRAIN-001/002/003/004/005`, `AIG-EVAL-010` (детерминированный).

> **▶ ЗАПУСК Ф2**
> ```
> Implement Phase Sprint 4 according to plan.
> Сделай Step 0 verify, затем реализуй Фазу 2 по plans/2026-06-04-sprint-4-today-library-training.md.
> Код — в deal-os/. ПЕРЕИСПОЛЬЗУЙ готовые training-таблицы (schema/training.ts, миграция 0001) и
> training entry/onboarding/readiness-model Sprint 1 — строй ПОВЕРХ, НЕ заменяй вход новичка. Миграция НЕ нужна.
> СНАЧАЛА seed: дополни training-фикстуры — путь 30 дней с активными проверками (Day1/неделя1/дни8-14/
>   дни15-30/экзамен), due/overdue повторения, ролевые сценарии с эталонной рубрикой; manifest-parity.
> - S4-TRN-001: путь 30 дней + активные проверки — завершение модуля требует тест/ролевую/рабочий
>   продукт/проверку руководителем/повторение; ЧТЕНИЕ НЕ ЗАКРЫВАЕТ модуль (non-waivable QA-TRAIN-002).
>   Состояния not_started/in_progress/check_required/completed; запись через commitWrite.
> - S4-TRN-002: ролевые сценарии (ключевые возражения) + ДЕТЕРМИНИРОВАННАЯ оценка по рубрике (боль/
>   потери/ясность/безопасность/следующий шаг/передача 1-5) через envelope/eval-harness (adapter B,
>   D-035 — БЕЗ живой модели); simulation_results; redacted AIActionLog. Живой ИИ-скоринг = M6, НЕ здесь.
> - S4-TRN-003: балл готовности с КОМПОНЕНТАМИ и ИСТОРИЕЙ (не одна цифра; readiness_snapshots) +
>   интервальные повторения 1/3/7/14/30 + overdue_review (scheduled_review_items). Проверка
>   ДЕТЕРМИНИРОВАННАЯ по времени запроса — БЕЗ фоновых задач/cron (как протухание approvals D-033).
> Перед кодом прочитай Functional REQ-TRAIN-001..005; QA Test Plan QA-TRAIN-001..005; AI Guardrails
> AIG-EVAL-010; Roadmap §9 (M5 gate: Training требует активных проверок).
> Закрой AC4–AC8 (gate выше). В конце: self-audit 4.2 со статусом AC и file:line,
> обнови карту в plans/sprint-4-runbook.md, коммит, стоп на ревью.
> ```

---

## Ф3 — Сводка дня (агрегатор + виджеты с причиной/действием/ответственным/сроком + очереди)
**Тикеты:** `S4-TC-001/002`. **Закрывает:** **AC9–AC13**. **Backlog:** 10. **Зависит:** Ф1 (guard КП), Ф2 (данные обучения), Sprint 3 (follow-up cadence, readiness-gate, approvals).
**Gate:** `QA-TC-001/002/003/004/005`.

> **▶ ЗАПУСК Ф3**
> ```
> Implement Phase Sprint 4 according to plan.
> Сделай Step 0 verify, затем реализуй Фазу 3 по plans/2026-06-04-sprint-4-today-library-training.md.
> Код — в deal-os/. Сводка дня — ЧИТАТЕЛЬ-агрегатор поверх существующих доменов; новых таблиц НЕ заводить.
> ПЕРЕИСПОЛЬЗУЙ state-strip-model (первый безопасный шаг), readiness-gate (готовность КП), follow-up
> cadence (Sprint 3) — НЕ переписывай.
> - S4-TC-001: /api/today + экран — агрегатор активных/застрявших сделок, просроченных писем, риск-
>   алертов, обучения к выполнению, согласований к решению, первого безопасного шага. Доступ по ролям
>   (Sales own/team; Head/Founder all/team; Delivery — нет). КАЖДЫЙ виджет несёт причину+действие+
>   ответственного+срок; карточка «без действия» ЗАПРЕЩЕНА (non-waivable exit-gate QA-TC-002).
> - S4-TC-002: очереди — письма (Day0/2-3/7/overdue/dormant), готовность КП (ready/blocked/
>   approval_pending поверх readiness-gate), обучение (due/overdue повторения + пробелы готовности
>   поверх Ф2). Это срез REQ-TC-003/004/005 — БЕЗ ИИ-подсказки следующего шага (REQ-TC-006 = M6, non-goal).
> Перед кодом прочитай Functional REQ-TC-001..005 (НЕ 006); QA Test Plan QA-TC-001..005;
> Roadmap §9 (M5 gate: Today несёт reason/action/owner/date).
> Закрой AC9–AC13 (gate выше). В конце: self-audit 4.2 со статусом AC и file:line,
> обнови карту в plans/sprint-4-runbook.md, коммит, стоп на ревью.
> ```

---

## Ф4 — Сквозной прогон + evidence + визуал/a11y + demo-readout
**Тикеты:** `S4-QA-001/002`. **Закрывает:** **AC14–AC15 + exit-gate M5**. **Milestone:** M5 close + R3 (operating cockpit slice). **Зависит:** Ф1–Ф3.
**Gate:** `QA-TC-001..005`, `QA-LIB-001..004`, `QA-TRAIN-001..005`, `QA-RB-004..006/008`, accessibility; Roadmap §9 (M5) + §11 non-waivable; demo-readout пакет.

> **▶ ЗАПУСК Ф4**
> ```
> Implement Phase Sprint 4 according to plan.
> Сделай Step 0 verify, затем реализуй Фазу 4 по plans/2026-06-04-sprint-4-today-library-training.md.
> Код — в deal-os/.
> - S4-QA-001: operating-cockpit E2E (QA-TC-001..005 + QA-LIB-001..004 + QA-TRAIN-001..005) от ЧИСТОГО
>   reset (db:reset→db:seed, без ручных правок БД). Нарратив «один день менеджера»: открыть Сводку дня →
>   приоритеты с причинами/действиями/ответственными/сроками → очереди писем и готовности КП → обучение
>   к выполнению → закрыть активную проверку (НЕ чтением) → предложить запись в Базу знаний (остаётся
>   suggested, не одобряется само) → история готовности обновилась. Собери demo-readout для ПИЛОТНЫХ
>   пользователей (нарратив рабочего дня) + evidence-записи (QA-evidence template, plans/qa-evidence/) +
>   запись прогона.
> - S4-QA-002: accessibility/визуальный smoke новых экранов (Сводка — плотная доска; База знаний;
>   Обучение — анти-LMS: плоский список, без progress-bar/бейджей/геймификации, как qa-train-anti-lms
>   Sprint 1; без перекрытия/hero/landing); keyboard-путь; структурно подтверди non-waivable «no external
>   send» (как qa-no-external-send — НИ один route/AI-action не шлёт наружу).
> Перед кодом прочитай Roadmap §9 (M5 exit-gate), §11 (non-waivable); Execution Pack §8 (QA-evidence
> template); §6.2 (M5 dependency board).
> Закрой AC14–AC15 + сводный exit-gate M5. В конце: ПОЛНЫЙ self-audit Sprint 4 по всем AC (Шаг 4.2),
> заполни «Итог Sprint 4» в плане, выбери ветвь исхода А/Б/В, обнови карту в plans/sprint-4-runbook.md,
> коммит. Затем закрытие сессии по Шагу 5.2 (handover + startup prompt) в plans/история/, обнови статус
> S4 в plans/sprint-roadmap-master.md.
> ```
