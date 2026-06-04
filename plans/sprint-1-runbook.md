<!-- Статус валидации: N/A — runbook/лаунчер фаз (операционный чеклист), не план-функция. -->
# Sprint 1 — Runbook (запуск фаз)

Файл-пульт: из него запускаешь каждую фазу. Для старта фазы — **скопируй блок «▶ ЗАПУСК»** этой фазы и вставь как сообщение агенту (можно в новой сессии). Каждый запуск самодостаточен: содержит guard phrase, цель, тикеты, AC и правило закрытия.

- **План (источник правды):** [2026-06-04-sprint-1-training-entry-deal-core.md](2026-06-04-sprint-1-training-entry-deal-core.md)
- **Решения:** [S1-DEC-001 (kickoff: D-020, remote, readiness-гейт, ветвь А)](decisions/S1-DEC-001-sprint-1-kickoff.md) · [pre-entry (узел 1=В/б)](2026-06-03-mvp-pre-entry-decisions.md) · [S0-DEC-001](decisions/S0-DEC-001-build-kickoff.md) · [S0-DEC-002](decisions/S0-DEC-002-dependency-board.md)
- **Repo (Канал 1):** https://github.com/Klein1983/sales-os-command-center (private)
- **Guard phrase (авторизация кода):** `Implement Phase Sprint 1 according to plan`
- **Правила:** [../AGENTS.md](../AGENTS.md) · **Навигация:** [../CLAUDE.md](../CLAUDE.md) · **Фундамент:** [история/handover Sprint 0](история/2026-06-04-handover-sprint-0-complete.md)

> **Раскладка В:** весь код приложения в подпапке **`deal-os/`**; npm-команды из неё (`cd deal-os`). Пути к спекам в промптах (`App/Outputs/…`) — vault в корне, читаются как есть.

## ✅ Ф0 — блокеры закрыты (2026-06-04, S1-DEC-001)
1. **(а) D-020** ✅ универсальный adapter (Claude/OpenAI/DeepSeek/локальная); envelope = провайдер-нейтральный канон.
2. **(б) remote Канала 1** ✅ приватный репо `Klein1983/sales-os-command-center`, `main` запушен, CI запущен.
3. **Объём** ✅ **ветвь А (сплит)** — Sprint 1 = Ф0–Ф3 (AC1–AC8); Ф4–Ф6 (M3) → Sprint 2.
4. **Readiness-гейт** ✅ мягкий разовый onboarding-гейт (boolean `onboarding_completed`), не числовой порог.

## Как пользоваться
1. Открой нужную фазу ниже. Проверь, что предыдущая помечена ✅ и блокеры (Ф0) закрыты.
2. Скопируй её блок **▶ ЗАПУСК** целиком → отправь агенту.
3. Агент делает Step 0 → реализует тикеты → self-audit (Шаг 4.2) → коммит → **останавливается на ревью**.
4. Сверь AC ✅/❌ и переходи к следующей фазе. Отметь статус в колонке ниже.

## Карта прогресса
| Фаза | Тикеты | Закрывает AC | Milestone | Статус |
|---|---|---|---|---|
| Ф0 Pre-flight (блокеры+ветвь) | — (S1-DEC-001) | — | — | ✅ 2026-06-04 |
| Ф1 App Shell (role-aware) | S1-DEAL-001 | AC1 ✅ | M2 prereq | ✅ 2026-06-04 (test 81/81, build ✓) |
| Ф2 Training-entry (вход) | S1-TE-001/002/003 | AC2–AC5 ✅ | M1.5 | ✅ 2026-06-04 (test 113/113, build ✓, smoke ✓) |
| Ф3 Deal baseline + gates | S1-DEAL-002/003/004 | AC6–AC8 ✅ | M2 ← конец Sprint 1 (ветвь А) | ✅ 2026-06-04 (test 135/135, build ✓, smoke ✓) |
| Ф4 Discovery + review_call + confirm | S1-DEAL-005, S1-AI-001/002/003 | AC9–AC11 ✅ | M3 | ✅ 2026-06-04 (test 167/167, build ✓, smoke ✓; D-020 решён) |
| Ф5 Manual Chaos + Loss + Risk | S1-DEAL-006/007/008 | AC12 ✅ | M3 | ✅ 2026-06-04 (test 196/196, build ✓, smoke ✓) |
| Ф6 State strip + E2E + визуал | S1-DEAL-009, S1-QA-001/002 | AC13–AC15 ✅ | M3 close + exit | ✅ 2026-06-04 (test 238/238, build ✓, smoke ✓) |

> Правило середины-провала (на любой фазе): застрял в таймбоксе → закоммить рабочее, заглуши зависящий контракт, явно выбери ветвь исхода А/Б/В из плана. Контекст держать 40–60%.

---

## Ф1 — App Shell (role-aware)
**Тикеты:** `S1-DEAL-001`. **Закрывает:** **AC1**. **Milestone:** M2 prereq (общий для training-entry и deal-core).
**Зависимости:** Sprint 0 `S0-FND-005/006` + `/api/me`. **Читать перед кодом:** UX/IA §3 (App Shell, Left Rail, Command), §7 (AI Coach panel), §10–12; `Build-ready/Design System Tokens v1` (RU-метки↔маршруты, Editorial Growth OS).
**Gate:** `QA-SHELL-001..004`, `QA-AI-UI-001`.

> **▶ ЗАПУСК Ф1**
> ```
> Implement Phase Sprint 1 according to plan.
> Сделай Step 0 verify, затем реализуй Фазу 1 по plans/2026-06-04-sprint-1-training-entry-deal-core.md.
> Весь код — в deal-os/ (раскладка В); npm-команды из неё.
> - S1-DEAL-001: role-aware App Shell. Левый rail = 7 module-destinations (RU-метки:
>   Сводка дня · Сделки · Студия КП · База знаний · Обучение · Руководителю · Настройки),
>   role-видимость через /api/me (готов в Sprint 0). «Советник» (AI Coach) — НЕ пункт rail,
>   а правая СВОРАЧИВАЕМАЯ панель + опция в command palette (UX §3.2). Панель НИКОГДА не прячет
>   критичные поля сделки; состояния: draft/suggested/needs_review/low confidence/approval_required/
>   blocked/rejected + collapsed-badge с числом нерешённых (QA-AI-UI-001).
>   Верхний command/search skeleton; main workspace — одна задача на экран, без hero/landing/LMS.
>   Маршруты вне MVP-объёма — явный empty-state «Доступно в Sprint 2» либо скрыты из rail.
> Перед кодом прочитай UX/IA §3,§7,§10-12 и Design System Tokens v1.
> Закрой AC1 (проверки QA-SHELL-001..004, QA-AI-UI-001). В конце: self-audit 4.2 со статусом AC и
> file:line, обнови карту в plans/sprint-1-runbook.md, коммит, остановись на ревью.
> ```

---

## Ф2 — Training-entry слайс (вход)
**Тикеты:** `S1-TE-001` (role/state default-route), `S1-TE-002` (seeded контент + active-check), `S1-TE-003` (readiness-гейт + анти-LMS). **Закрывает:** **AC2–AC5**. **Milestone:** M1.5 (override §5.3).
**Зависимости:** Ф1, Sprint 0 `S0-FND-004` (seed). **Гейт = boolean `onboarding_completed`** (S1-DEC-001), не числовой порог. **Читать:** UX/IA §4 (route inventory + §4bis training-first вход), §5.3 (Training Lab IA), §12 (visual hierarchy); Functional REQ-TRAIN-001..003.
**Gate:** `QA-TRAIN-001/002/003` (subset), negative onboarding-гейт, визуальная проверка «no LMS drift».

> **▶ ЗАПУСК Ф2**
> ```
> Implement Phase Sprint 1 according to plan.
> Сделай Step 0 verify, затем реализуй Фазу 2 по plans/2026-06-04-sprint-1-training-entry-deal-core.md.
> Код — в deal-os/. Это training-FIRST вход; ядро продукта остаётся Deal OS, НЕ LMS (узел 1=В/б).
> - S1-TE-001: state-зависимый default-route по флагу onboarding_completed — false → /training;
>   true / Head → /today. Двусторонний negative: onboarding_completed=false, открывая /today или /deals
>   напрямую, редиректится на /training (gate не обходится по URL); true/Head НЕ редиректится на /training.
> - S1-TE-002: seeded training-контент (Day 1 / glossary check / скелет 30-day path / шаг readiness-exam,
>   подмножество REQ-TRAIN-001) на засидированном контенте (БЕЗ Knowledge Library). fixture-ID = manifest.
>   Завершение Day-1 требует активной проверки (glossary-check + readiness-exam; чтение НЕ завершает,
>   REQ-TRAIN-002) → выставляет onboarding_completed=true.
> - S1-TE-003: мягкий разовый onboarding-гейт (boolean onboarding_completed): false → доступ к Deal
>   Workspace ограничен; после прохождения Day-1 → открыт навсегда. Readiness-score объясним по компонентам
>   (pain discovery/loss/clarity/safety/next step/handoff) как КОУЧИНГОВЫЙ сигнал, НЕ повторная блокировка.
>   Экран «Обучение» — Editorial Growth OS: простой список (НЕ дерево), одна задача на экран,
>   без progress-bar/badge/геймификации/игровой лексики; serif-заголовок, белый/золото.
> Перед кодом прочитай UX/IA §4,§4bis,§5.3,§12 и Functional REQ-TRAIN-001..003.
> Закрой AC2–AC5 (QA-TRAIN-001/002/003 subset + negative readiness + «no LMS drift»). В конце: self-audit
> 4.2 со статусом AC и file:line, обнови карту в plans/sprint-1-runbook.md, коммит, стоп на ревью.
> ```

---

## Ф3 — Deal baseline + stage/next-step gates  ← точка сплита (ветвь А)
**Тикеты:** `S1-DEAL-002` (list/detail + permissions) → `S1-DEAL-004` (контакты + поля) / `S1-DEAL-003` (stage/next-step gates). **Закрывает:** **AC6–AC8**. **Milestone:** M2.
**Зависимости:** Ф1, Sprint 0 `S0-FND-003` (schema), `S0-FND-008` (central write helper). **Внутренний порядок:** `S1-DEAL-002` первым. **Читать:** UX/IA §5.2 (Deal Workspace), §6 (state matrix); Functional REQ-DEAL-001/008/009; Architecture Data Spec (deals).
**Gate:** `QA-DEAL-001/008/009`, `QA-SEC-001`, `QA-AUDIT-004`.

> **▶ ЗАПУСК Ф3**
> ```
> Implement Phase Sprint 1 according to plan.
> Сделай Step 0 verify, затем реализуй Фазу 3 по plans/2026-06-04-sprint-1-training-entry-deal-core.md.
> Код — в deal-os/. Внутренний порядок: S1-DEAL-002 первым.
> - S1-DEAL-002: deals list/detail + permissions (Sales видит свои; Head — все; Delivery — limited),
>   server-side через entity-guard Sprint 0 (не client-side).
> - S1-DEAL-004: контакты + поля карточки (owner, economic buyer, champion, ICP/source/stage/status,
>   score-плейсхолдеры, readiness-статус) — рендер/сохранение через central write helper.
> - S1-DEAL-003: stage/status gates + ОБЯЗАТЕЛЬНЫЙ next step (action/owner/date) для здоровой активной
>   сделки или алерт; мутации пишут AuditLog + AnalyticsEvent (deal_stage_changed, next_step_updated).
> Перед кодом прочитай UX/IA §5.2,§6, Functional REQ-DEAL-001/008/009, Architecture Data Spec.
> Закрой AC6–AC8 (QA-DEAL-001/008/009, QA-SEC-001, QA-AUDIT-004). В конце: self-audit 4.2 со статусом AC
> и file:line, обнови карту в plans/sprint-1-runbook.md, коммит, стоп на ревью.
> ПРИ ВЕТВИ А: это конец Sprint 1 — выполни сводный exit-gate (training-вход → deal-baseline),
> demo-readout, выбери ветвь исхода, затем закрытие сессии (Шаг 5.2) в plans/история/.
> ```

---

## Ф4 — Discovery + детерминированный review_call + confirm/edit/reject  _(ветвь Б / Sprint 2)_ ✅ ЗАКРЫТА 2026-06-04
**Тикеты:** `S1-DEAL-005` (untrusted discovery), `S1-AI-001` (review_call → envelope + AIActionLog), `S1-AI-002` (review-UI), `S1-AI-003` (confirm/edit/reject). **Закрывает:** **AC9–AC11** ✅. **Milestone:** M3.
> **✅ Итог:** test **167/167** · typecheck/lint/build ✓ · live-smoke ✓ (review_call=needs_review+PROMPT_INJECTION/UNTRUSTED_SOURCE, suggestion-only, confirm пишет по человеку, delivery→404, discovery raw-off). Предусловие D-020 — решён (S1-DEC-001), provisional-риск не принимался. Детали — self-audit 4.2 «Ф4» в [плане](2026-06-04-sprint-1-training-entry-deal-core.md). Коммит — см. git log. **Дальше:** Ф5 (Chaos/Loss/Risk).
**Зависимости:** Ф3, Sprint 0 `S0-FND-007` (privacy/redaction), `S0-FND-010` (envelope), `S0-QA-002` (eval-harness), **блокер (а) D-020**. **Читать:** AI Actions & Guardrails Spec (envelope §7.1, Golden 21.2); UX/IA §7 (AI panel), §7.4 (injection UX).
**Gate:** `AIG-EVAL-001/002`, Golden 21.2, `QA-AI-001/002`, `QA-RB-001/005/006/008`, `QA-DEAL-003`.

> **▶ ЗАПУСК Ф4**
> ```
> Implement Phase Sprint 1 according to plan.
> Сделай Step 0 verify, затем реализуй Фазу 4 по plans/2026-06-04-sprint-1-training-entry-deal-core.md.
> Код — в deal-os/. ПРЕДУСЛОВИЕ: блокер (а) D-020 решён ИЛИ явно принят provisional-риск.
> - S1-DEAL-005: discovery-заметка как НЕДОВЕРЕННЫЙ вход — privacy-класс client_confidential по умолчанию,
>   untrusted_input_flag, маркер prompt-injection; raw-storage OFF (хранить redacted/summary, узел 4).
> - S1-AI-001: ДЕТЕРМИНИРОВАННЫЙ review_call route — сборка контекста по ID/permissions, валидный
>   AIOutputEnvelope (переиспользуй provisional-валидатор Sprint 0), redacted AIActionLog, БЕЗ обновления
>   confirmed-полей. Injection → needs_review/flagged (PROMPT_INJECTION/UNTRUSTED_SOURCE).
> - S1-AI-002: review-UI — разделение источников (source facts/assumptions/recommendations/untrusted),
>   confidence/missing/risk/source/log-ID.
> - S1-AI-003: confirm/edit/reject — обновление confirmed-полей ТОЛЬКО по человеческому действию,
>   AuditLog+AnalyticsEvent; silent overwrite невозможен.
> Перед кодом прочитай AI Actions & Guardrails Spec (envelope §7.1, Golden 21.2), UX/IA §7,§7.4.
> Закрой AC9–AC11 (AIG-EVAL-001/002, Golden 21.2, QA-AI-001/002, QA-RB-001/005/006/008, QA-DEAL-003).
> В конце: self-audit 4.2 со статусом AC и file:line, обнови карту в plans/sprint-1-runbook.md, коммит, стоп.
> ```

---

## Ф5 — Manual Chaos + Loss Map + Risk/qualification + red override  _(ветвь Б / Sprint 2)_ ✅ ЗАКРЫТА 2026-06-04
**Тикеты:** `S1-DEAL-006` (Manual Chaos), `S1-DEAL-007` (Loss Map), `S1-DEAL-008` (qualification + risk + red override). **Закрывает:** **AC12** ✅. **Milestone:** M3.
> **✅ Итог:** test **196/196** · typecheck/lint/build ✓ · live-smoke ✓ (chaos 4-5→next action; loss low-conf→гипотеза; red override→bad_fit_review при qual=90 + audit; delivery→404). Детали — self-audit 4.2 «Ф5» в [плане](2026-06-04-sprint-1-training-entry-deal-core.md). **Дальше:** Ф6 (state-strip + E2E + визуал → закрытие Sprint 2).
**Зависимости:** Ф3 (AC6), Ф4 (для E2E-evidence). **Читать:** UX/IA §5 (Manual Chaos/Loss/Risk экраны); Functional REQ-DEAL-004..007/011; источники `manual-chaos-map`, `loss-map`, `deal-risk-scoring`.
**Gate:** `QA-DEAL-004/005/006/007`, `QA-RB-007/008`.

> **▶ ЗАПУСК Ф5**
> ```
> Implement Phase Sprint 1 according to plan.
> Сделай Step 0 verify, затем реализуй Фазу 5 по plans/2026-06-04-sprint-1-training-entry-deal-core.md.
> Код — в deal-os/.
> - S1-DEAL-006: Manual Chaos CRUD + score-поведение (score 4–5 → next action + связь с Loss Map); audit.
> - S1-DEAL-007: Loss Map CRUD — category/evidence/cost/confidence/next proof; слабый evidence = ГИПОТЕЗА,
>   не утверждение.
> - S1-DEAL-008: qualification 0–100 (ОТДЕЛЬНО) + risk-grid; red override форсит risk_review/bad_fit_review
>   + next action.
> Засидируй фикстуры §7.3: manual_chaos_row_score_5, loss_row_hypothesis_low_confidence,
>   risk_red_hidden_surveillance, risk_illegal_automation (fixture-ID = manifest).
> Перед кодом прочитай UX/IA §5 и Functional REQ-DEAL-004..007/011.
> Закрой AC12 (QA-DEAL-004/005/006/007, QA-RB-007/008). В конце: self-audit 4.2 со статусом AC и file:line,
> обнови карту в plans/sprint-1-runbook.md, коммит, стоп на ревью.
> ```

---

## Ф6 — State strip + E2E + визуал + demo-readout  _(ветвь Б / Sprint 2)_ ✅ ЗАКРЫТА 2026-06-04
**Тикеты:** `S1-DEAL-009` (state strip), `S1-QA-001` (E2E + evidence + demo-readout), `S1-QA-002` (a11y/визуал smoke). **Закрывает:** **AC13–AC15 + сводный exit-gate §5.1** ✅. **Milestone:** M3 close.
> **✅ Итог:** test **238/238** · typecheck/lint/build ✓ · live-smoke ✓ (state-strip 5 сигналов server-side, процесс=ok/хаос=risk/потери·готовность·шаг=warn; red override→Bad-fit/risk; Delivery→404, Head→200; `inserted=49`, идемпотентен). Non-waivable no-external-send доказан структурно (`qa-no-external-send` 4/4). Evidence — `plans/qa-evidence/QA-FLOW-001.md`, `QA-FLOW-002.md`, `DEMO-READOUT-sprint-1.md`. Детали — self-audit 4.2 «Ф6» в [плане](2026-06-04-sprint-1-training-entry-deal-core.md). **Sprint 1 закрыт полностью (AC1–AC15).**
**Зависимости:** Ф3 (AC8), Ф5 (AC12). **Читать:** Roadmap §7 (first demo slice), §9 (M3 QA-gate); Execution Pack §5.1 (exit gate), §8 (QA-evidence template).
**Gate:** `QA-FLOW-001/002` от чистого reset, `QA-SHELL-001..004`, `QA-SEC-003`, accessibility; demo-readout пакет.

> **▶ ЗАПУСК Ф6**
> ```
> Implement Phase Sprint 1 according to plan.
> Сделай Step 0 verify, затем реализуй Фазу 6 по plans/2026-06-04-sprint-1-training-entry-deal-core.md.
> Код — в deal-os/.
> - S1-DEAL-009: deal-core state-strip в заголовке сделки — сигналы процесс → manual chaos → loss →
>   readiness → first safe step, каждый с reason + owner/дата (REQ-GLOB-002).
> - S1-QA-001: Sprint 1 E2E (QA-FLOW-001/002) от ЧИСТОГО reset + evidence-записи (QA-evidence template);
>   собери demo-readout для НЕтехнического стейкхолдера — нарратив training-entry → deal-core
>   (новый менеджер: readiness-gate → доступ → открыл сделку → discovery → AI-review → confirm →
>   chaos/loss/risk → first safe step), evidence-таблица + запись прогона.
> - S1-QA-002: accessibility/визуальный cockpit smoke — плотный cockpit без перекрытия, БЕЗ hero/landing/
>   LMS-дрейфа; keyboard-путь (Cmd/K, Enter на строке, Tab по deal-tabs, Escape, Space).
>   Подтверди: НИ ОДИН route/AI-action не отправляет наружу (non-waivable).
> Перед кодом прочитай Roadmap §7,§9, Execution Pack §5.1,§8.
> Закрой AC13–AC15 + сводный exit-gate Sprint 1 (§5.1). В конце: ПОЛНЫЙ self-audit Sprint 1 по всем AC
> (Шаг 4.2), заполни «Итог Sprint 1» в плане, выбери ветвь исхода А/Б/В, обнови карту в
> plans/sprint-1-runbook.md, коммит. Затем закрытие сессии по Шагу 5.2 (handover + startup prompt)
> в plans/история/.
> ```

---

## Закрытие Sprint 1 ✅✅ (2026-06-04, ПОЛНЫЙ объём — ветви А+Б)
- **Статус AC:** **AC1–AC15 ✅** — все. Ветвь А (AC1–AC8) закрыта на Ф3; ветвь Б (AC9–AC15) добрала Ф4–Ф6 в тот же день. Полный дневной цикл ценности Deal-core поднят.
- **Exit-gate §5.1 (полный, training-вход → deal-core → state-strip/first safe step):** ✅ — см. «ИТОГ Sprint 1 — ПОЛНЫЙ exit-gate» в [плане](2026-06-04-sprint-1-training-entry-deal-core.md).
- **Тулчейн (Ф6 close, поверх `a7b9e46`):** test **238/238** (32 файла) · typecheck/lint/build ✅ · live-smoke ✅ (`inserted=49`, `manifest_checked=29`, state-strip server-side).
- **Коммиты:** Ф1 `d2d1b14` · Ф2 `cec9f8f` · Ф3 `03b74f4` · Ф4 `5ba002a` · Ф5 `a7b9e46` · Ф6 (см. git log).
- **Ветвь исхода (Шаг 6.5):** **А — полная активация (полный объём)** → дальше Sprint 2 = M4 (follow-up / approvals / proposal studio) либо M5 (Today / Training Lab / Library) — по решению владельца.
- **Handover / startup:** [история/2026-06-04-handover-sprint-1-complete.md](история/2026-06-04-handover-sprint-1-complete.md) (Ф3/ветвь А) + новый handover Ф6 (полное закрытие) в `plans/история/`.
