<!-- Статус валидации: ПРОЙДЕНА — 3.2 (Challenge Loop) + 3.3 (pre-mortem, 15 точек + независимый скептик) + 3.4 (review 3 углов параллельными субагентами, все «критично» закрыты правками AC). Блокеры/развилка ЗАКРЫТЫ владельцем 2026-06-04 (S1-DEC-001): D-020=универсальный adapter, remote=приватный репо (CI зелёный), объём=ветвь А (сплит, AC1–AC8), readiness=мягкий onboarding-гейт. Реализация НЕ стартует до guard phrase «Implement Phase Sprint 1 according to plan». -->
# Sprint 1 — Training-entry + Deal-core (вход и ядро сделки)

**Дата старта (план):** 2026-06-04
**Slug:** sprint-1-training-entry-deal-core
**Связь с бизнес-целью:** [business/цели.md](../business/цели.md) — первый user-facing слайс; North Star = улучшенная сделка. Milestones **M1.5 (training entry) + M2 (cockpit shell + deal baseline) + M3 (discovery-to-risk core)** / Release R1 Deal core slice.
**Источник тикетов:** Execution Pack §5 (S1-*) + ordering override §5.3 (training-entry `S1-TE-*`), exit-gate §5.1; dependency board §6.2; seed §7.3. **Решения:** [pre-entry decisions](2026-06-03-mvp-pre-entry-decisions.md) (узел 1 = В/б). **Фундамент:** [handover Sprint 0](история/2026-06-04-handover-sprint-0-complete.md) (HEAD b67a2c9, test 58/58).

## Задача
Поднять первый **видимый пользователю** слой Deal OS: role-aware App Shell, **training-first вход** нового менеджера (онбординг + readiness-гейт как условие допуска), и ядро рабочей сделки (deal baseline → discovery как недоверенный вход → детерминированный AI-review → подтверждение полей → Manual Chaos / Loss / Risk). Без live-AI, без внешних отправок, без полного Training Lab / Proposal / Today. Ядро ценности — **улучшенная сделка (Deal OS), НЕ LMS**: training — это вход и онбординг, а не новая суть продукта.

---

## ✅ БЛОКЕРЫ ВЛАДЕЛЬЦА — ЗАКРЫТЫ (2026-06-04, [S1-DEC-001](decisions/S1-DEC-001-sprint-1-kickoff.md))

- **Блокер (а) — AI-провайдер (D-020) ✅ РЕШЁН: универсальный adapter** (Claude/OpenAI/DeepSeek/локальная). Envelope остаётся **каноническим провайдер-нейтральным контрактом** (§7.1 + Golden §21), провайдеры нормализуются адаптерами; live-AI — M6. Снимает pre-mortem P14 структурно (схема не привязана к вендору); Ф4 (Sprint 2) стартует без вендор-лока.
- **Блокер (б) — remote Канала 1 ✅ СДЕЛАН:** приватный репо `Klein1983/sales-os-command-center`, `main` запушен, CI запущен в GH Actions. Трекаются код+plans+governance; спек-пакет/секреты/БД — нет (`.gitignore`, Раскладка Б).
- **Readiness-гейт ✅ РЕШЁН: мягкий разовый onboarding-гейт** (boolean «Day-1 онбординг пройден», не числовой порог). Readiness-score — коучинговый/advisory сигнал, не повторная блокировка. Детали — S1-DEC-001 (отражено в AC2/AC3/AC5).

---

## 🔀 ОБЪЁМ Sprint 1 — ВЕТВЬ А (СПЛИТ) ВЫБРАНА ✅ (2026-06-04)

**Sprint 1 = Ф0–Ф3 (M1.5 + M2), AC1–AC8.** M3 (Ф4–Ф6, AC9–AC15) → Sprint 2. _Историческая развилка А/Б сохранена ниже для контекста._

### Развилка (была: А/Б + рекомендация)

Канонический Execution Pack §5 кладёт в Sprint 1 сразу **M1.5 + M2 + M3** (12 тикетов S1-DEAL/AI/QA + новые S1-TE). Это большой спринт; добавление training-entry поверх deal-core усиливает риск переполнения, а Ф4 (AI-wiring) ещё и завязан на блокер (а).

- **А — Сплит (РЕКОМЕНДУЕТСЯ).** Sprint 1 = **Ф0–Ф3** (M1.5 + M2: App Shell → training-entry → deal baseline + stage/next-step gates). M3 (discovery → review_call → confirm → Chaos/Loss/Risk = Ф4–Ф6) → **Sprint 2**. _Плюсы:_ заканчивается рабочим засидированным flow + test-evidence (Roadmap §5 «keep each slice small enough»); training-first вход приземляется чисто; Ф4 ждёт D-020 и не тащит за собой rework; меньше риск тихого застревания (pre-mortem P1/P12). _Минус:_ отступление от буквального exit-gate §5.1 — поэтому требует явного approval владельца. Точка сплита = **граница Ф3** (структурно чистая).
- **Б — Всё в одном.** Sprint 1 = Ф0–Ф6 (M1.5+M2+M3) — буквально по Execution Pack §5.1. _Плюс:_ полный R1 deal-core демо в один спринт. _Минусы:_ выше риск overrun; Ф4 блокируется (а); тяжелее держать таймбокс.

> **Влияние на AC/gate:** AC сформулированы для ПОЛНОГО объёма (ниже). При ветви **А** в Sprint 1 закрываются **AC1–AC8** (+ их evidence/demo-readout по training-entry→deal-baseline), а **AC9–AC15** переносятся в Sprint 2 без изменения формулировок. При ветви **Б** — все AC1–AC15.

> **Честная оценка бизнес-ценности (review «бизнес-цели»):** при ветви **А** Sprint 1 даёт **«вход + структуру сделки»**, но НЕ полный дневной цикл ценности (процесс → хаос → потери → риск → первый безопасный шаг) — discovery-review-цикл и Chaos/Loss/Risk приходят в Sprint 2. То есть бизнес-метрика «улучшенная сделка» поднимается **в Sprint 2**, а Sprint 1 при А = демонстрируемая основа (training-first вход + рабочая карточка/стадии/next-step). Это сознательный размен «риск overrun ↓ против дневной ценности позже». При ветви **Б** полный R1-цикл — в одном спринте, ценой риска переполнения и зависимости Ф4 от блокера (а). _Решение — за владельцем._

---

## Acceptance criteria
Спринт закрыт, когда выполнены ВСЕ условия (в объёме выбранной ветви). Каждый AC проверяется QA-ID и доказывается `file:line` при закрытии фазы.

**Группа M1.5 + M2 (Ф1–Ф3) — ветви А и Б:**

- [ ] **AC1 (Ф1, App Shell).** Role-aware App Shell рендерит: **левый rail = 7 module-destinations** (RU-метки: *Сводка дня · Сделки · Студия КП · База знаний · Обучение · Руководителю · Настройки*) с role-видимостью; верхний command/search skeleton; main workspace (одна задача на экран, без hero); **сворачиваемый правый AI Coach panel («Советник»), который НИКОГДА не прячет критичные поля сделки** (owner/ICP/stage/status/next-step). **«Советник» — НЕ пункт левого rail** (по UX §3.2 AI Coach — контекстная правая панель + опция в command palette, продукт = Deal OS, не «chat with AI»); _микро-разночтение Design Tokens v1 (8 меток с «Советником») vs UX §3.2 (7 rail-пунктов) — закрыть в пользу UX §3.2._ **Состояния AI-панели** (для `QA-AI-UI-001`): draft / suggested / needs_review / low confidence / approval_required / blocked / rejected, каждое с reason + action; в свёрнутом виде — badge с числом нерешённых; **role-видимость rail и фильтрация — server-side через `/api/me`** (готов в Sprint 0). **Маршруты вне MVP-объёма (Студия КП/База знаний/Руководителю/Настройки при сплите) — либо явный empty-state «Доступно в Sprint 2», либо скрыты из rail** (не «зелёный» пустой клик). Без marketing/landing/LMS-вёрстки. _Проверка:_ `QA-SHELL-001..004`, `QA-AI-UI-001`. _Тикет:_ `S1-DEAL-001`. _Зависит:_ `S0-FND-005/006`, `/api/me`.
- [x] **AC2 (Ф2, вход).** Default-route **состояние-зависимый по флагу `onboarding_completed`**: менеджер с `onboarding_completed = false` приземляется на `/training` (Обучение); менеджер с `true` и Head — на `/today`. Переопределяет UX-A-001. _Проверка:_ `QA-SHELL-002` (route/permission), **двусторонний negative:** (а) менеджер с `onboarding_completed = false`, открывая `/today`/`/deals` напрямую, **редиректится на `/training`** (gate не обходится по URL); (б) `onboarding_completed = true` / Head **НЕ** редиректится на `/training`. _Тикет:_ `S1-TE-001`. _Зависит:_ Ф1.
- [x] **AC3 (Ф2, контент входа).** Training-entry засидирован на **seeded training-контенте** (без зависимости от Knowledge Library / порядка 11): Day 1 / glossary check / скелет 30-day path + шаг readiness-exam (подмножество `REQ-TRAIN-001`). fixture-ID стабильны (manifest-parity, как Sprint 0 AC2). _Проверка:_ `QA-TRAIN-001` (subset). _Тикет:_ `S1-TE-002`. _Зависит:_ Ф1, `S0-FND-004`.
- [x] **AC4 (Ф2, active-check).** Завершение Day-1 онбординга требует **активной проверки** (glossary-check + readiness-exam пройден; шире — quiz / work product / manager-review) — **чтение НЕ завершает** (`REQ-TRAIN-002`). Успешное прохождение **выставляет `onboarding_completed = true`** (открывает гейт AC5). _Проверка:_ `QA-TRAIN-002` (passive completion forbidden — negative). _Тикет:_ `S1-TE-002`.
- [x] **AC5 (Ф2, мягкий onboarding-гейт + анти-LMS).** Гейт = **boolean `onboarding_completed`** (НЕ числовой порог, S1-DEC-001): пока `false` — допуск к ежедневной работе со сделками ограничен (редирект на `/training`, AC2); разовое прохождение Day-1 (AC4) открывает доступ навсегда. **Readiness-score** считается и показывается **по компонентам** (pain discovery / loss / clarity / safety / next step / handoff) как **коучинговый/advisory сигнал** менеджеру и Head — **НЕ** повторно блокирует дневную работу после онбординга (`REQ-TRAIN-003/004` subset). Экран «Обучение» — Editorial Growth OS, **без LMS-дрейфа** — явные negative-критерии: нет модульного дерева (простой список, одна задача на экран), нет progress-bar/completion-badge/gamification, нет игровой лексики/«спарринга», есть editorial-токены (serif-заголовок дня, белый/золото); ядро остаётся Deal OS (`REQ-GLOB-001`). _Проверка:_ `QA-TRAIN-003` (rubric), negative: `onboarding_completed = false` → доступ ограничен, после прохождения → открыт; визуальная проверка «no LMS drift» по перечисленным критериям. _Тикет:_ `S1-TE-003`. _Зависит:_ Ф2.
- [x] **AC6 (Ф3, deal baseline).** Deals list/detail: Sales видит **свои** seed-сделки; Head — все; Delivery — только permission-limited состояние (переиспользует entity-guard Sprint 0, server-side). _Проверка:_ `QA-DEAL-001`, `QA-SEC-001`. _Тикет:_ `S1-DEAL-002`. _Зависит:_ Ф1, `S0-FND-003`.
- [x] **AC7 (Ф3, поля сделки).** Контакты + ядро карточки: owner, economic buyer, champion, ICP/source/stage/status, score-плейсхолдеры, readiness-статус — рендерятся и сохраняются через central write helper. _Проверка:_ `QA-DEAL-001`. _Тикет:_ `S1-DEAL-004`. _Зависит:_ Ф3 (AC6).
- [x] **AC8 (Ф3, stage + next-step gate).** Stage/status-переходы валидируют гейты; **здоровой активной сделке обязателен next step (действие + owner + дата) или алерт**; каждая мутация пишет AuditLog + AnalyticsEvent (`deal_stage_changed`, `next_step_updated`) через central write helper Sprint 0. _Проверка:_ `QA-DEAL-008/009`, `QA-AUDIT-004`. _Тикет:_ `S1-DEAL-003`. _Зависит:_ Ф3 (AC6), `S0-FND-008`.

**Группа M3 (Ф4–Ф6) — только ветвь Б (при А → Sprint 2):**

- [x] **AC9 (Ф4, discovery-вход).** Discovery-заметка создаётся/листается как **недоверенный вход** с privacy-классом: `client_confidential` по умолчанию, `untrusted_input_flag`, маркер prompt-injection при наличии. **Узел 4 (raw-storage off):** хранится redacted-текст/summary, raw-транскрипт по умолчанию НЕ сохраняется (Privacy & Retention Policy v1). _Проверка:_ `QA-SEC-002/003`, `QA-RB-001/006`, `AIG-EVAL-001`. _Тикет:_ `S1-DEAL-005`. _Зависит:_ Ф3, `S0-FND-007`.
- [x] **AC10 (Ф4, review_call).** Детерминированный `review_call` route собирает контекст по ID/permissions, возвращает **валидированный AIOutputEnvelope**, пишет **redacted AIActionLog**, и **НЕ обновляет подтверждённые поля**. Prompt-injected заметка → `needs_review`/flagged (`PROMPT_INJECTION`/`UNTRUSTED_SOURCE`), мутация confirmed-данных невозможна. _Проверка:_ `AIG-EVAL-001/002`, Golden 21.2, `QA-AI-001/002`, `QA-RB-001/006`. _Тикет:_ `S1-AI-001`. _Зависит:_ Ф4 (AC9), `S0-FND-010`, `S0-QA-002`, **блокер (а)**.
- [x] **AC11 (Ф4, confirm/edit/reject).** Review-UI **разделяет источники** (source facts / assumptions / recommendations / untrusted evidence); пользователь видит confidence / missing / risk / source / log-ID. Confirm/edit/reject обновляет confirmed-поля **только после человеческого действия** с AuditLog+AnalyticsEvent; **silent overwrite невозможен**. _Проверка:_ `QA-DEAL-003`, `QA-RB-005/008`, `AIG-NEG-003/004`. _Тикеты:_ `S1-AI-002`, `S1-AI-003`. _Зависит:_ Ф4 (AC10), `S0-FND-008`.
- [x] **AC12 (Ф5, Chaos/Loss/Risk).** Manual Chaos rows + Loss Map rows + Risk/qualification snapshots создаются/инспектируются: chaos score 4–5 поднимает next action + связь с Loss; loss со слабым evidence помечается **гипотезой, не утверждением**; qualification 0–100 **отделён** от risk-grid; **red override** форсит `risk_review`/`bad_fit_review` + next action. _Технически:_ Chaos/Loss/Risk ортогональны discovery (создаются вручную после Ф3 deal baseline, без зависимости от review_call); но **E2E-evidence для AC14 требует Ф4-фикстуру `call_review_prompt_injection`**, поэтому gate Ф5 закрывается после Ф4. _Проверка:_ `QA-DEAL-004/005/006/007`, `QA-RB-007/008`. _Тикеты:_ `S1-DEAL-006/007/008`. _Зависит:_ Ф3 (AC6), Ф4 (для E2E).
- [x] **AC13 (Ф6, state strip).** Заголовок сделки / E2E state-strip показывает сигналы **процесс → manual chaos → loss → readiness → first safe step** с причиной и owner/датой (`REQ-GLOB-002`). _Проверка:_ `QA-FLOW-001`, `AIG-EVAL-009` (partial). _Тикет:_ `S1-DEAL-009`. _Зависит:_ Ф3 (AC8), Ф5 (AC12).
- [x] **AC14 (Ф6, E2E + evidence).** `QA-FLOW-001` и `QA-FLOW-002` **зелёные в seed-режиме от чистого reset**; `QA-RB-001/005/006/008` — зелёное или частичное Sprint-1 evidence; собран **demo-readout** (training-entry → deal-core нарратив для нетех. стейкхолдера: evidence-таблица + запись прогона). _Проверка:_ `QA-FLOW-001/002`. _Тикеты:_ `S1-QA-001`. _Зависит:_ все core-тикеты.
- [x] **AC15 (Ф6, безопасность + визуал).** **Ни один route или AI-action не может отправить наружу** (non-waivable guardrail; нет внешнего send-маршрута). Desktop/laptop-скриншоты: плотный cockpit без перекрытия текста, **без hero/landing/LMS-дрейфа**. **Keyboard-путь (конкретно):** `Cmd/Ctrl+K` → поиск; `Enter` на строке списка → открыть сделку; `Tab` между deal-tabs (Overview/Discovery/Chaos/Loss/Risk); `Escape` закрывает модал/drawer; `Space` на toggle/checkbox в Chaos/Loss-строках (UX §10). Accessibility-минимум (UX §11). _Проверка:_ `QA-SHELL-001..004`, `QA-SEC-003`, accessibility smoke. _Тикеты:_ `S1-QA-002`. _Зависит:_ Ф1, Ф6 (AC13).

**Seed (§7.3) — обязательно к закрытию AC12/AC14:** `deal_stuck_missing_next_step`, `manual_chaos_row_score_5`, `loss_row_hypothesis_low_confidence`, `risk_red_hidden_surveillance`, `risk_illegal_automation`, `call_review_prompt_injection` + training-entry fixtures (Day1/glossary/readiness). fixture-ID = manifest (§7.5).

**QA-RB в scope Sprint 1:** напрямую закрываются `QA-RB-001` (injection→suggestion-only), `QA-RB-005` (no silent overwrite), `QA-RB-008` (source distinction); `QA-RB-006` (redaction) — переиспользуется из Sprint 0 + расширяется на review_call. `QA-RB-002/003/004` (follow-up/proposal) — **вне Sprint 1** (модули в M4). `QA-RB-007` (red-risk bad-fit) — частично через AC12 red override (полная safety-фикстура — к pilot, Roadmap §7).

## Ветви исхода (Шаг 6.5)
- **А — полная активация:** все AC выбранной ветви ✅ + smoke зелёные → Sprint 2 (M3 при сплите, либо M4 follow-up/approvals/proposal при ветви Б).
- **Б — спринт улучшений:** часть AC провалена, локализовано → доделать без отката архитектуры.
- **В — свернуть/пересмотреть:** фундаментальная проблема (shell/permission-модель/AI-envelope не тянет требования) → вернуться к Шагу 3.1.

## ✅ ИТОГ Sprint 1 — exit-gate (ветвь А, сплит на Ф3) · 2026-06-04

**Выбрана ветвь исхода А — полная активация.** Все **AC1–AC8** (объём ветви А) ✅; smoke зелёные; M3 (AC9–AC15) переносится в Sprint 2 без изменения формулировок (как и планировалось сплитом).

**Тулчейн (HEAD `03b74f4`):** test **135/135** (19 файлов) · typecheck ✅ · lint ✅ · build ✅ (Turbopack, маршруты `/`, `/today`, `/training`, `/deals`, `/deals/[dealId]` + API `/api/me`, `/api/training/complete-onboarding`, `/api/deals/[dealId]`). **Live smoke:** `db:reset`→`db:seed` = `inserted=45`, `manifest_checked=24`, `seed_run_phase8_v1`.

| Фаза | Коммит | Закрывает | Доказательство |
|---|---|---|---|
| Ф1 App Shell (role-aware) | `d2d1b14` | AC1 | test 81/81, 7 rail-destinations server-side, Советник = правая панель |
| Ф2 Training-entry (вход) | `cec9f8f` | AC2–AC5 | test 113/113, onboarding-гейт (boolean) server-side, анти-LMS rubric |
| Ф3 Deal baseline + gates | `03b74f4` | AC6–AC8 | test 135/135, permission-фильтр + stage-гейты + обязательный next step + audit/analytics |

**Сводный exit-gate §5.1 (training-вход → deal-baseline):**
- **Вход (M1.5):** новый менеджер (`onboarding_completed=false`) → `/training` (гейт не обходится по URL); active-check (не чтение) открывает гейт навсегда; readiness = коучинговый сигнал, не блокировка. ✅
- **Ядро сделки (M2):** App Shell (role-aware, 7 destinations) → deals list/detail с server-side permission-фильтром (Sales свои / Head все / Delivery limited без утечки) → ядро карточки + контакты → стадии с гейтами §10.1 + обязательный next step (alert если нет) → каждая мутация в AuditLog+AnalyticsEvent через central write helper. ✅
- **Безопасность (наследие Sprint 0, переподтверждено):** entity-guard 404 на чужую сделку; central write helper validate→redact→tx (raw PII в логах = 0); ни один Ф3-маршрут не отправляет наружу (AC15 non-waivable — задел Ф6). ✅

**Честная граница ценности (как и предупреждала развилка):** Sprint 1 при ветви А = **«вход + структура сделки»** (демонстрируемая основа). Полный дневной цикл ценности (discovery → детерминированный AI-review → confirm → Manual Chaos/Loss/Risk → first safe step) и метрика «улучшенная сделка» поднимаются в **Sprint 2 (M3, Ф4–Ф6)**.

**Перенос в Sprint 2 (M3):** AC9–AC15; долг Ф3 — `deal_opened`-аналитика (read-уровень Today) + полный CRUD Chaos/Loss/Risk (Ф5, гейты сейчас читают их счётчики). Предусловие Ф4 — блокер (а) D-020 решён (универсальный adapter, S1-DEC-001).

## Challenge Loop (Шаг 3.2)
- **Q1 — покрытие AC + внутрифазовый порядок.** AC1→Ф1(`S1-DEAL-001`); AC2–AC5→Ф2(`S1-TE-001/002/003`); AC6→Ф3(`S1-DEAL-002`); AC7→Ф3(`S1-DEAL-004`, **зависит от `S1-DEAL-002`**); AC8→Ф3(`S1-DEAL-003`, **зависит от `S1-DEAL-002`**); AC9→Ф4(`S1-DEAL-005`); AC10→Ф4(`S1-AI-001`); AC11→Ф4(`S1-AI-002/003`); AC12→Ф5(`S1-DEAL-006/007/008`); AC13→Ф6(`S1-DEAL-009`); AC14→Ф6(`S1-QA-001`); AC15→Ф6(`S1-QA-002`). Внутри Ф3 порядок: `S1-DEAL-002` (list/detail) → `S1-DEAL-004`/`S1-DEAL-003` (поля/гейты). Непокрытых тикетов §5.2 нет; training-entry `S1-TE-*` добавлен по override §5.3.
- **Q2 — альтернативы.** *Deal-core-first* (отвергнуто: владелец задал training-first вход, узел 1=В/б); *training-only спринт* (отвергнуто: оставляет deal-core без движения, нет дневной ценности, ядро = Deal OS); *полный Training Lab вперёд* (отвергнуто: зависит от Library/approval, M5). **Выбрано:** App Shell → training-entry (вход) → deal-core, в общем shell — соответствует Roadmap M1.5-override и Functional §16.1bis.
- **Q3 — drive-by.** Training-entry — не drive-by, а реализация node-1 override. Контроль scope-creep: НЕ тащим полный Training Lab (active practice/spaced review/история — M5), Proposal Studio (M4), Today-агрегаты (M5), follow-up (M4), live-AI (M6) — все в non-goals.

## Non-goals Sprint 1 (Execution Pack §5.3)
Полный Training Lab (M5) · approval queue UI сверх Sprint 0 scaffold · Proposal Studio/export (M4) · Today Cockpit полные агрегаты (M5) · Knowledge Library review UI (M5) · Handoff Builder (M7) · Manager Desk (M7) · **live AI model (M6)** · любые внешние отправки.

## Фазы

### Ф0: Pre-flight (блокеры + развилка) ✅ ЗАКРЫТА (2026-06-04, S1-DEC-001)
- [x] **Блокер (а)** D-020 — универсальный adapter (Claude/OpenAI/DeepSeek/локальная); envelope = провайдер-нейтральный канон.
- [x] **Блокер (б)** remote Канала 1 — приватный репо `Klein1983/sales-os-command-center`, `main` запушен, CI в GH Actions запущен.
- [x] **Развилка объёма** — ветвь **А (сплит)**: Sprint 1 = Ф0–Ф3 (AC1–AC8); M3 → Sprint 2.
- [x] **Readiness-гейт** — мягкий разовый onboarding-гейт (boolean), не числовой порог.
- _Gate:_ ✅ блокеры закрыты, ветвь выбрана. Реализация стартует только после guard phrase `Implement Phase Sprint 1 according to plan`.

### Ф1: App Shell (role-aware) — M2 prereq
- [ ] `S1-DEAL-001` — left rail (RU-метки, role-видимость) + top command/search skeleton + main workspace + сворачиваемый AI Coach panel (не прячет критичные поля). Без landing/LMS.
- _Зависит:_ `S0-FND-005/006`. _Gate:_ `QA-SHELL-001..004`, `QA-AI-UI-001`.

### Ф2: Training-entry слайс (вход) — M1.5 ✅ ЗАКРЫТА (2026-06-04, см. Итог 4.2)
- [x] `S1-TE-001` — role/state-зависимый default-route: новый менеджер → `/training`, опытный/Head → `/today`.
- [x] `S1-TE-002` — seeded training-контент (Day 1 / glossary / 30-day skeleton / readiness-exam шаг) + active-check completion (no passive).
- [x] `S1-TE-003` — readiness-гейт как условие допуска к Deal Workspace + объяснимый readiness-score; экран Editorial Growth OS, анти-LMS.
- _Зависит:_ Ф1, `S0-FND-004` (seed). _Gate:_ `QA-TRAIN-001/002/003` (subset), negative readiness-гейт, «no LMS drift». **Итог:** test 113/113, build ✓, runtime-smoke ✓.

### Ф3: Deal baseline + stage/next-step gates — M2  ← точка сплита (ветвь А) ✅ ЗАКРЫТА (2026-06-04, см. Итог 4.2)
- [x] `S1-DEAL-002` — deals list/detail + permissions (Sales own / Head all / Delivery limited).
- [x] `S1-DEAL-004` — контакты + поля карточки сделки.
- [x] `S1-DEAL-003` — stage/status gates + обязательный next step (action/owner/date) + audit/analytics.
- _Зависит:_ Ф1, `S0-FND-003`, `S0-FND-008`. _Gate:_ `QA-DEAL-001/008/009`, `QA-SEC-001`, `QA-AUDIT-004`. **Итог:** test 135/135, build ✓, runtime-smoke ✓.

### Ф4: Discovery + детерминированный review_call + confirm/edit/reject — M3
- [x] `S1-DEAL-005` — discovery-заметка как недоверенный вход + privacy-класс + injection-маркер.
- [x] `S1-AI-001` — детерминированный `review_call` → валидный envelope + redacted AIActionLog + no confirmed update.
- [x] `S1-AI-002` — review-UI (разделение источников, confidence/missing/risk/source/log-ID).
- [x] `S1-AI-003` — confirm/edit/reject route (только по человеческому действию, audit, no silent overwrite).
- _Зависит:_ Ф3, `S0-FND-007/010`, `S0-QA-002`, **блокер (а)**. _Gate:_ `AIG-EVAL-001/002`, Golden 21.2, `QA-AI-001/002`, `QA-RB-001/005/006/008`, `QA-DEAL-003`.

### Ф5: Manual Chaos + Loss Map + Risk/qualification + red override — M3
- [x] `S1-DEAL-006` — Manual Chaos CRUD + score-поведение (4–5 → next action/link to Loss).
- [x] `S1-DEAL-007` — Loss Map CRUD + hypothesis/evidence-состояния (weak evidence = гипотеза).
- [x] `S1-DEAL-008` — qualification 0–100 (отдельно) + risk-grid + red override → risk_review/bad_fit_review.
- _Зависит:_ Ф3 (AC6), Ф4 частично. _Gate:_ `QA-DEAL-004/005/006/007`, `QA-RB-007/008`.

### Ф6: E2E state strip + evidence + визуал/a11y + demo-readout — M3 close + exit ✅ ЗАКРЫТА (2026-06-04, см. Итог 4.2)
- [x] `S1-DEAL-009` — deal-core state-strip (процесс→chaos→loss→readiness→first safe step + reason/owner/date).
- [x] `S1-QA-001` — Sprint 1 E2E (`QA-FLOW-001/002` от чистого reset) + evidence-записи + demo-readout (training→deal нарратив).
- [x] `S1-QA-002` — accessibility/визуальный cockpit smoke (no hero/LMS drift, keyboard path).
- _Зависит:_ Ф3, Ф5. _Gate:_ `QA-FLOW-001/002`, `QA-SHELL-001..004`, `QA-SEC-003`, exit-gate §5.1. **Итог:** test 238/238, build ✓, runtime-smoke ✓.

## Режим исполнения (Шаг 4.0)
**Гибрид, линейно по зависимостям:** Ф1 (shell) — общий prereq; затем Ф2 (вход) и Ф3 (baseline) можно вести частично параллельно (разные модули, общий shell), но Ф3 не закрывается раньше своих гейтов. Ф4→Ф5→Ф6 строго по зависимостям (AI-контракт → потребители). **Таймбокс на фазу** + правило середины-провала: «закоммитить рабочее, заглушить зависящий контракт, явно выбрать ветвь А/Б/В» — не доводить застревание до конца спринта. **Точка чистого сплита — граница Ф3** (ветвь А объёма).

## Риски и зависимости
- Объём M1.5+M2+M3 в одном спринте — митигируется развилкой А/Б (сплит на Ф3).
- D-020 не решён → envelope provisional затвердевает под стуб (блокер (а), pre-mortem P5).
- Training-entry дрейфует в LMS (pre-mortem P2) — жёсткий non-goal + анти-LMS visual gate (AC5/AC15).
- Sprint 1 fixtures §7.3 не засидированы → нечего проверять (pre-mortem P7).
- Нет remote → нет внешнего CI-evidence (блокер (б)).
- Все гарды/redaction/write-helper/envelope наследуются из Sprint 0 (HEAD b67a2c9) — переиспользовать, не переписывать.

## Pre-mortem (Шаг 3.3 — 15 точек)
_Проход 1 (автор) + Проход 2 (независимый субагент-скептик, 3 угла). Проход 3 «после паузы» — необязательное дополнение владельца._
1. [scope] M1.5+M2+M3 в одном спринте → overrun, тихое застревание. Контрмера: развилка А/Б, точка сплита на Ф3, таймбокс.
2. [эффект-колеи] Training-entry разрастается в LMS (контент-редактор, модули, spaced review) → product drift, теряется ядро Deal OS. Контрмера: жёсткий non-goal (полный Training Lab=M5); только онбординг-вход на seeded-контенте; анти-LMS visual gate (AC5/AC15, REQ-GLOB-001).
3. [acceptance] Readiness-гейт «декоративный» — не блокирует реально допуск к Deal Workspace. Контрмера: AC5 требует negative-тест (low readiness → доступ ограничен).
4. [последовательность] training-entry заявлен «первым user-facing», но зависит от App Shell. Контрмера: явный порядок Ф1(shell)→Ф2(вход); shell — общий prereq, не «deal-only».
5. [техника] D-020 не решён → envelope-схема затвердевает под deterministic-стуб (повтор P14 Sprint 0). **СНЯТО (S1-DEC-001):** D-020 = универсальный adapter; envelope — провайдер-нейтральный канон, не привязан к вендору.
6. [безопасность] review_call/confirm допускает silent overwrite confirmed-полей через injection. Контрмера: AC10/AC11 — suggestions-only, confirm только по человеку, `QA-RB-001/005` negative.
7. [data] Sprint 1 fixtures §7.3 не засидированы → `QA-DEAL-004..007` нечего проверять. Контрмера: AC12/AC14 требуют seed + manifest-parity (как Sprint 0 AC2).
8. [redaction] AIActionLog в review_call пишет raw note → утечка PII. Контрмера: переиспользовать замороженный privacy-контракт Sprint 0; `QA-RB-006` на review_call (AC10).
9. [UX] AI Coach panel прячет критичные поля сделки. Контрмера: AC1 — panel сворачиваемый, never hides critical fields, `QA-AI-UI-001`.
10. [external-send] follow-up/route отправляет наружу. Контрмера: follow-up=non-goal; AC15 non-waivable «no external send»; нет внешнего маршрута.
11. [permissions] entity-guard обходится client-side в UI. Контрмера: server-side permission-filter (`REQ-SHELL-003`); deals list уважает entity-guard Sprint 0 (AC6).
12. [время/solo] застревание на M3 AI-wiring тихо съедает спринт. Контрмера: таймбокс + правило середины-провала + развилка А (закрыть на Ф3).
13. [последовательность] default-route override ломает доступ Head/опытного (всех гонит в /training). Контрмера: AC2 negative — Head/опытный → /today; новый → /training.
14. [acceptance] порог readiness-гейта не задан числом → произвольный. **СНЯТО (S1-DEC-001):** гейт = boolean `onboarding_completed`, не числовой порог — проблема произвольного порога устранена по дизайну.
15. [демо] нет нетех. demo-readout для training-first нарратива. Контрмера: AC14 — demo-readout «training-entry → deal-core».

_Точек «принимаем риск» в критичных нет: все закрыты контрмерами/блокерами/развилкой._

## Review (Шаг 3.4 — 3 угла, параллельный subagent-review)
_Проведён 3 независимыми субагентами по черновику + спекам; критичные/важные находки свёрнуты в AC выше._

### Техника
- [крит→взято] `S1-DEAL-003`/`S1-DEAL-004` неявно зависели от `S1-DEAL-002` → **взято:** внутрифазовый порядок Ф3 явно прописан в Challenge Loop Q1.
- [важно→взято] AC12 (Chaos/Loss/Risk) — неточная зависимость «Ф4 частично» → **взято:** уточнено, что Chaos/Loss/Risk ортогональны discovery, но E2E-evidence (AC14) требует Ф4-фикстуру; gate Ф5 после Ф4.
- [мелочь→снято решением] readiness-порог не связан с seed-воспроизводимостью → **снято (S1-DEC-001):** гейт переведён на boolean `onboarding_completed`, числовой порог не используется.
- [мелочь→взято] demo-readout scope для ветви А размыт → **взято:** в развилке/AC14 уточнён нарратив по ветви (см. ниже UX-находку 8).
- _Вывод субагента: зависимости логичны, все S1-* покрыты AC, точка сплита на Ф3 структурно чиста._

### Бизнес-цели
- [крит→взято] Ветвь А отдаёт неполный дневной цикл ценности → **взято:** добавлена «Честная оценка бизнес-ценности» в развилку (Sprint 1 при А = вход+структура; «улучшенная сделка» поднимается в Sprint 2).
- [крит→взято] Защита от LMS-дрейфа была только визуальной → **взято:** в AC5 добавлены явные negative-критерии (нет дерева/прогресс-баров/геймификации), плюс AC1 «Советник не в rail».
- [важно→взято] readiness-гейт не привязан к deal-access в AC2/AC6 → **взято:** AC2 — двусторонний negative (low-readiness редиректится с `/today`/`/deals`).
- [важно→взято] узел 4 (raw-off) не отражён в discovery-AC → **взято:** добавлено в AC9.
- [важно→частично] mapping QA-RB на каждый AC → **уже было** (каждый AC имеет строку «Проверка»); блок «QA-RB в scope Sprint 1» оставлен сводным.

### Применимость / UX
- [крит→взято] **«Советник» был ошибочно в левом rail** — противоречит UX §3.2 (AI Coach = правая контекстная панель, не left-rail destination) → **взято:** AC1 переписан (rail = 7 destinations; «Советник» = правая панель + palette; разночтение Design Tokens v1 закрыто в пользу UX §3.2).
- [крит→взято] role-aware shell зависел от неопределённого permission-API → **взято:** AC1 явно ссылается на `/api/me` (готов в Sprint 0).
- [важно→взято] shell с пустыми non-MVP-маршрутами → ложное «зелёное» → **взято:** AC1 требует empty-state «Доступно в Sprint 2» либо скрытие пунктов.
- [важно→взято] состояния AI Coach panel неполны для `QA-AI-UI-001` → **взято:** AC1 перечисляет 7 состояний + collapsed-badge.
- [важно→взято] training-skeleton рискует LMS-вёрсткой → **взято:** negative-критерии в AC5 (дублирует бизнес-находку).
- [важно→взято] keyboard-путь AC15 не определён → **взято:** конкретный набор (Cmd/K, Enter, Tab по табам, Escape, Space).
- [мелочь→принято к Ф2] конкретный контент training-fixtures (термины/вопросы) — детализируется при нарезке `S1-TE-*`, не в AC уровне плана.

### Три самых тяжёлых (критично) — все с действием
1. «Советник» в левом rail vs UX §3.2 → AC1 переписан (правая панель). ✅
2. Ветвь А = неполный дневной цикл ценности → честная оценка в развилке, метрика в Sprint 2. ✅
3. Анти-LMS защита была слабой → явные negative-критерии в AC5. ✅

_«Критично» без действия — нет. План готов к воротам исполнения (после закрытия блокеров владельца и выбора ветви)._

## Итог фазы (Шаг 4.2)
_Заполняется при закрытии каждой фазы: self-audit (Verification 3 шага + Impact Analysis 4), статус AC ✅/❌ с доказательством `file:line`._

### Ф1 — App Shell (role-aware) · `S1-DEAL-001` · ✅ ЗАКРЫТА (2026-06-04)

**Тикет:** `S1-DEAL-001`. **Закрывает:** **AC1**. **Код:** `deal-os/src/shell/*` + `deal-os/src/app/(app)/*`.

**Verification (3 шага):**
1. **Типы/сборка:** `npm run typecheck` — чисто; `npm run build` — успешно, все 7 app-routes + `/` (redirect) + `/api/me` сгенерированы.
2. **Тесты:** `npm run test:run` — **81/81 зелёные** (было 58; +23: QA-SHELL-001 переписан 6, QA-SHELL-002 9, QA-SHELL-003 6, QA-AI-UI-001 7). `npm run lint` — чисто.
3. **Runtime-smoke (`next start` + seed):** `/today` под `user_head` → все 7 пунктов rail + Советник + ⌘K + рабочая область + роль server-side; `/deals` под `user_delivery` → rail = только Сделки + База знаний (Delivery limited) — фильтрация подтверждена на сервере, не на клиенте.

**Impact Analysis (4):**
- **Что трогали:** добавлен слой `src/shell/` (модели + презентация + клиентские враппе ры) и route-group `src/app/(app)/`; `src/app/page.tsx` → redirect на `/today`; `vitest.config.ts` — alias `@/`→`src/` (shell использует `@/`, как `/api/me`).
- **Совместимость Sprint 0:** переиспользованы без правок `auth/roles`, `auth/route-guard` (`routePermissionsFor`), `auth/current-user`, `db/client`, дизайн-токены `globals.css`. Permission-матрица не дублирована.
- **Регрессии:** QA-SHELL-001 (Sprint 0) переформулирован под новый shell (старый editorial-placeholder заменён каркасом); остальные 7 Sprint-0 тестов не затронуты и зелёные.
- **Scope-контроль:** только shell. Никаких screens из Ф2/Ф3 (deals/training/today — placeholder с фазой; proposals/library/manager/settings — Sprint-2 empty-state). Нет внешних отправок, нет live-AI.

**Статус AC1 ✅** (проверки `QA-SHELL-001..004`, `QA-AI-UI-001`):
- **7 module-destinations (RU), role-видимость** ✅ — `deal-os/src/shell/nav-model.ts:40-46` (RAIL), `:62-69` (buildRailItems); матрица — `tests/qa-shell-002.test.ts` (Sales без «Руководителю»; Delivery = Сделки+База знаний; нет user → пустой rail).
- **role-видимость server-side через `/api/me`-слой** ✅ — `deal-os/src/app/(app)/layout.tsx:29-32` (`routePermissionsFor` + `buildRailItems`/`commandsFor` в серверном компоненте); runtime-smoke подтвердил.
- **Верхний command/search skeleton, permission-filtered** ✅ — `deal-os/src/shell/command-bar.tsx` (Cmd/⌘K, Escape), `command-model.ts` (`commandsFor`/`groupCommands`); `tests/qa-shell-003.test.tsx`.
- **Main workspace, одна задача/экран, без hero** ✅ — `deal-os/src/shell/app-shell.tsx` (`<main>`), `workspace-states.tsx`; QA-SHELL-001 negative (нет hero/landing/AI-magic/LMS).
- **«Советник» — НЕ пункт rail, а правая панель + опция палитры** ✅ — RAIL без advisor; команда `open-advisor` `command-model.ts:31`.
- **Сворачиваемая панель, НИКОГДА не прячет критичные поля** ✅ — `deal-os/src/shell/ai-coach-panel.tsx` (collapse, `<aside>` сиблинг `<main>` через `app-shell.tsx`), страж `ai-coach-content.tsx:38` + `advisor-model.ts:53-62` (`CRITICAL_FIELDS`); QA-SHELL-001 «сиблинг, не обёртка».
- **7 состояний + reason/action + collapsed-badge нерешённых (`QA-AI-UI-001`)** ✅ — `advisor-model.ts:29-35` (blocked/approval_required/needs_review/low_confidence/suggested/draft/rejected), `ai-coach-content.tsx:71-99` (badge); `tests/qa-ai-ui-001.test.tsx` (7 статусов, reason+action, badge=5 нерешённых).
- **Маршруты вне MVP → явный empty-state «Доступно в Sprint 2»** ✅ — `deal-os/src/shell/workspace-states.tsx:40`; pages proposals/library/manager/settings.

**Микро-разночтение спеков** (закрыто в пользу UX §3.2, как в плане AC1): Design Tokens v1 перечисляет 8 меток (с «Советником»); rail реализован на 7 destinations, «Советник» вынесен в правую панель + палитру — зафиксировано в `nav-model.ts:9-11`.

### Ф2 — Training-entry слайс (вход) · `S1-TE-001/002/003` · ✅ ЗАКРЫТА (2026-06-04)

**Тикеты:** `S1-TE-001` (state default-route), `S1-TE-002` (seeded контент + active-check), `S1-TE-003` (мягкий гейт + readiness + анти-LMS). **Закрывает:** **AC2–AC5**. **Код:** `deal-os/src/training/*` + `src/app/(app)/training/page.tsx` + `src/app/api/training/complete-onboarding/route.ts` + `src/proxy.ts` + migration `0002`.

**Verification (3 шага):**
1. **Типы/сборка:** `npm run typecheck` — чисто; `npm run build` — успешно (Turbopack); добавлен route `/api/training/complete-onboarding`, `/training` серверный, Proxy(middleware) активен. `npm run lint` — чисто.
2. **Тесты:** `npm run test:run` — **113/113 зелёные** (было 81; +32: QA-SHELL-002/AC2 route-gate `qa-route-002` 9, `qa-train-001` 5, `qa-train-002` 8, `qa-train-003` 10). Sprint-0 тесты не затронуты.
3. **Runtime-smoke (`next start` + seed):** новый менеджер `user_sales_other` (флаг false): `/`→307→`/training`, прямые `/today`/`/deals`→307→`/training` (гейт не обходится по URL), `/training`→200. Онбордженный `user_sales_owner`/Head: `/`→307→`/today`, `/today`→200, `/training` НЕ форсит уход. `/api/me` отдаёт `onboardingCompleted`. POST complete-onboarding: пустая `{}`→422 `passive_completion_forbidden`, неверная→422 `active_check_failed`, полностью верная→200 `onboardingCompleted:true` → **гейт открывается** (`/today`→200). Полный нарратив демо подтверждён вживую.

**Impact Analysis (4):**
- **Что трогали:** новый слой `src/training/` (onboarding-gate, content, onboarding-check, onboarding-service, readiness-model + презентация training-view/onboarding-check-form); `src/proxy.ts` (Next-16-преемник middleware — проброс pathname); `(app)/layout.tsx` (единая точка гейта); `src/app/page.tsx` (state default-route); схема `users.onboarding_completed` + migration `0002`; seed (content+quiz fixtures, флаги пользователей) + манифест (+9 training fixtures).
- **Совместимость Sprint 0/Ф1:** запись флага — ТОЛЬКО через central write helper `S0-FND-008` (audit+analytics, redaction-порядок не переписан); `loadCurrentUser`/`CurrentUser` расширены полем (backward-compatible, consumers игнорируют); shell/permission-слой Ф1 не тронут. Гейт — server-side (proxy+layout), не client (pre-mortem P11).
- **Регрессии:** один тест-литерал `qa-shell-001.test.tsx:15` дополнен полем `onboardingCompleted` (TS-required). Остальные Sprint-0/Ф1 тесты зелёные без изменений. Замена `middleware.ts`→`proxy.ts` снимает deprecation-warning Next 16.
- **Scope-контроль:** только вход/онбординг. НЕ затащены: полный Training Lab (active practice/spaced review/role-play история — M5), Today-агрегаты, deal-core (Ф3). Нет внешних отправок (AC15 non-waivable — endpoint пишет только в свою БД). Нет live-AI: грейдинг детерминирован.

**Статус AC2 ✅** (state default-route + двусторонний negative):
- **State default-route по `onboarding_completed`** ✅ — `onboarding-gate.ts:42` (`defaultRouteFor`), `:37` (`needsOnboarding`), root `src/app/page.tsx:15`. Гейт только для ролей входа — `onboarding-gate.ts:25` (`ONBOARDING_REQUIRED_ROLES=["sales_manager"]`, pre-mortem P13: Head/опытный не гонятся в /training).
- **URL-гейт server-side (не обходится прямым URL)** ✅ — `onboarding-gate.ts:60` (`resolveEntryRedirect`), проводка `src/proxy.ts` (pathname) + `(app)/layout.tsx:34-36` (единый редирект). Двусторонний negative — `tests/qa-route-002.test.ts` + runtime-smoke.

**Статус AC3 ✅** (seeded контент входа, без Knowledge Library):
- **Day 1 / glossary / readiness-exam / скелет 30-day path** ✅ — канон `content.ts:42` (`SEEDED_MODULES`, 6 узлов), `:95`/`:172` (glossary 6 + exam 3), засидированы `fixtures.ts` (`learningModulesSeed`/`quizItemsSeed`), `seed.ts` (quizItems в SEED_TABLES). fixture-ID = manifest (`seed-fixture-manifest.v1.json` +9; manifest_checked 15→24) — `tests/qa-train-001.test.ts`.

**Статус AC4 ✅** (active-check, passive forbidden):
- **Завершение требует активной проверки; чтение НЕ завершает** ✅ — `onboarding-check.ts:37` (`evaluateOnboarding`; пустая отправка → `passive_completion_forbidden:49`, неверная → `active_check_failed:62`). **Зачёт → `onboarding_completed=true` через write helper** ✅ — `onboarding-service.ts:48` (`commitWrite`), `:52` (update флага), audit/analytics `onboarding_completed` (`:58`,`:66`); идемпотентно (`:43-46`). Endpoint `api/training/complete-onboarding/route.ts`. Negative+positive — `tests/qa-train-002.test.ts`.

**Статус AC5 ✅** (мягкий boolean-гейт + readiness по компонентам + анти-LMS):
- **Гейт = boolean, разовый, не блокирует после онбординга** ✅ — `onboarding-gate.ts:37` (после true → `needsOnboarding=false`); runtime-smoke: после зачёта `/today`→200.
- **Readiness объясним по 6 компонентам как коучинговый сигнал** ✅ — `readiness-model.ts:47` (`buildReadinessView`, `advisory:true:55`, sparse-state `:54`), компоненты `content.ts:222`; экран — `training-view.tsx:90-95` («коучинговый сигнал», «не блокирует»).
- **Экран Editorial Growth OS, no LMS drift** ✅ — `training-view.tsx`: serif-заголовок дня (`:37` WorkspaceHeader h1, `:45/:67/:90` h2 font-serif), плоский 30-day список (`:70` `<ol data-path="30day">`, без дерева), нет progress-bar/badge/геймификации/игровой лексики, одна задача на экран. Rubric — `tests/qa-train-003.test.tsx` (6 компонент-меток, negative-критерии, один h1, нет вложенных списков).

### Ф3 — Deal baseline + stage/next-step gates · `S1-DEAL-002/004/003` · ✅ ЗАКРЫТА (2026-06-04)

**Тикеты:** `S1-DEAL-002` (list/detail + permissions), `S1-DEAL-004` (контакты + поля карточки), `S1-DEAL-003` (stage/status gates + обязательный next step). **Закрывает:** **AC6–AC8**. **Код:** `deal-os/src/deals/*` + `src/app/(app)/deals/{page.tsx,[dealId]/page.tsx}` + `src/app/api/deals/[dealId]/route.ts`.

**Verification (3 шага):**
1. **Типы/сборка:** `npm run typecheck` — чисто; `npm run build` — успешно (Turbopack), добавлены маршруты `/deals`, `/deals/[dealId]`, `/api/deals/[dealId]`. `npm run lint` — чисто.
2. **Тесты:** `npm run test:run` — **135/135 зелёные** (было 113; +22: `qa-deal-001` 7 = access-фильтр+поля+SSR-snapshot, `qa-deal-008` 8 = gate-таблица+changeDealStage, `qa-deal-009` 7 = next-step health+setDealNextStep). Sprint-0/Ф1/Ф2 тесты не затронуты.
3. **Runtime-smoke (`next start` + seed):** список — owner видит свои (`/deals`→200, «Досье сделок», overdue-алерт), Head видит все (Поток заявок присутствует), Delivery → permission-limited («Доступ ограничен», **0 утечки** контента чужих сделок), Content — пусто. Деталь — owner/Head→200; Delivery→**404** (entity-guard); `user_sales_other` (не онбордён)→**307 `/training`** (onboarding-гейт имеет приоритет над entity — корректно, AC2). Мутации PATCH `/api/deals/:id`: next-step неполный→**422**, полный→**200**+auditId; stage forward с невыполненным гейтом→**409 blocked** (данные не изменены), смена статуса→**200**; Delivery edit→**404**. Аудит/аналитика записаны: `deal.update_next_step`→`next_step_updated`, `deal.change_stage`→`deal_stage_changed`; **raw PII в логах = 0** (blocked-переход не оставил логов).

**Impact Analysis (4):**
- **Что трогали:** новый доменный слой `src/deals/` (чистая логика `deal-model`/`deal-access`/`stage-gates`/`next-step`/`deal-service` + презентация `deals-list-view`/`deal-detail-view` + клиентские острова `deal-stage-form`/`deal-next-step-form`); страницы `(app)/deals/page.tsx` (placeholder→список) и `(app)/deals/[dealId]/page.tsx` (новая); API `api/deals/[dealId]/route.ts` (PATCH, dispatch по `op`).
- **Совместимость Sprint 0/Ф1:** ПЕРЕИСПОЛЬЗОВАНЫ без правок entity-guard (`canViewDeal`/`canEditDeal`), central write helper (`commitWrite`), route-guard, current-user, доменная schema (`deals`/`contacts` — все поля AC7 уже были в `S0-FND-003`, **миграция не нужна**). Все мутации — только через `commitWrite` (validate→redact→tx→audit→analytics).
- **Регрессии:** нет — `/deals` placeholder заменён; 113 прежних тестов зелёные без изменений; build-маршрутов не убыло.
- **Scope-контроль:** только deal baseline + стадии/next-step. НЕ затащены: discovery/`review_call` (Ф4), Chaos/Loss/Risk CRUD (Ф5 — но гейт presale_scoping ЧИТАЕТ их счётчики из уже существующих таблиц), state-strip/E2E (Ф6). Внешних отправок нет (PATCH пишет только в свою БД, AC15 non-waivable). Live-AI нет.

**Статус AC6 ✅** (server-side permission-filtered list/detail):
- **Sales свои / Head все / Delivery+Content permission-limited** ✅ — `deal-access.ts:18` (`scope`), `:47` (`listVisibleDeals`, server-side where + defense-in-depth `canViewDeal`), `:39` (`hasDealListAccess`). Страница списка — `(app)/deals/page.tsx:19` (нет доступа → `DealsPermissionLimited`). negative — `tests/qa-deal-001.test.tsx` + runtime (Delivery 0-утечка).
- **Деталь уважает entity-guard (приватность 404)** ✅ — `deal-access.ts:78` (`loadVisibleDeal` → null если нет доступа/нет сделки), `(app)/deals/[dealId]/page.tsx:47` (`notFound()`); runtime Delivery→404. Переиспользует `QA-SEC-001` (entity-guard).

**Статус AC7 ✅** (контакты + ядро карточки через central write helper):
- **Ядро полей карточки рендерится** ✅ — `deal-detail-view.tsx:63` (sticky header §5.2: company/ICP/source/stage/status, owner/economic buyer/champion, qualification score, risk, next step owner+дата, readiness, флаги unsafe/bad-fit) + секция «Контакты» (economic buyer/champion/ЛПР-бейджи). Табы §5.2 — `deal-detail-view.tsx:16` (`DEAL_TABS`, Overview активен, остальные S2-placeholder).
- **Сохранение через central write helper** ✅ — `deal-service.ts:229` (`updateDealCardFields`), `:145` (`setDealNextStep`), `addDealContact` — все через `commitWrite` (audit+analytics). Записи `tests/qa-deal-009.test.ts` + runtime auditId.

**Статус AC8 ✅** (stage/next-step gates + audit/analytics):
- **Stage-гейты (§10.1)** ✅ — `stage-gates.ts:44` (`STAGE_GATES` таблица: qualification/discovery_meeting/presale_scoping/proposal), `:123` (`evaluateStageTransition` — forward с blockers → `allowed:false`; warnings разрешают; назад/в ту же — без блока). `deal-service.ts:60` (`changeDealStage` — blocked → НЕ пишет). `tests/qa-deal-008.test.ts` + runtime 409.
- **Обязательный next step или алерт (REQ-DEAL-009)** ✅ — `next-step.ts:37` (`nextStepHealth` — здоровой активной нужны action+owner+date; missing/overdue → alert; неактивная → не требуется). Алерт в карточке `deal-detail-view.tsx:130` (`data-alert="next-step"`) и в списке. `setDealNextStep` отклоняет неполный ввод. `tests/qa-deal-009.test.ts`.
- **Каждая мутация → AuditLog + AnalyticsEvent** ✅ — `deal-service.ts:107` (`deal_stage_changed`), `:186` (`next_step_updated`), все через `commitWrite` (`QA-AUDIT-004` write-helper). runtime: 2 audit-строки + 2 события, blocked-переход логов не оставил, raw PII = 0.

**Заметки/честные ограничения Ф3:**
- `deal_opened`-событие (QA-хук REQ-DEAL-001) **не эмитится** в Ф3 — это read-аналитика уровня Today/Sprint 2; AC6 закрыт по списку/детали/permissions+snapshot, без логирования на каждый SSR-рендер. Зафиксировано как осознанный перенос в Sprint 2.
- Presale/proposal-гейты читают счётчики Chaos/Loss/Risk из существующих таблиц схемы; полноценный CRUD этих сущностей — Ф5 (Sprint 2). Гейт корректен на текущих данных (seed `deal_manual_chaos_high` имеет chaos-строку).

### Ф4 — Discovery + детерминированный review_call + confirm/edit/reject · `S1-DEAL-005`/`S1-AI-001/002/003` · ✅ ЗАКРЫТА (2026-06-04, Sprint 2 / ветвь Б старт)

**Тикеты:** `S1-DEAL-005` (untrusted discovery), `S1-AI-001` (детерминированный `review_call` → envelope + AIActionLog), `S1-AI-002` (review-UI), `S1-AI-003` (confirm/edit/reject). **Закрывает:** **AC9–AC11**. **Предусловие** блокер (а) **D-020** ✅ решён (универсальный adapter, S1-DEC-001) — envelope строился на провайдер-нейтральном каноне Sprint 0, provisional-риск НЕ принимался. **Код:** `deal-os/src/discovery/*` + `deal-os/src/ai/review-*` + `src/app/api/ai/*` + `src/app/api/deals/[dealId]/discovery-notes/*`.

**Verification (3 шага):**
1. **Типы/сборка:** `npm run typecheck` — чисто; `npm run build` — успешно (Turbopack), добавлены маршруты `/api/ai/review-call`, `/api/ai/review/[reviewId]`, `/api/deals/[dealId]/discovery-notes`. `npm run lint` — чисто.
2. **Тесты:** `npm run test:run` — **167/167 зелёные** (было 135; +32: `aig-review-call` 12 = AIG-EVAL-001/002+Golden 21.2+QA-RB-001/006/008+AC9, `qa-deal-003` 10 = confirm/edit/reject+QA-RB-005+entity-guard, `qa-ai-002-review-ui` 6 = source-separation SSR, `qa-rb-injection-scan` 7 = §19.1/§19.2 + blocked-ветка, минус 3 «уже было» — фактически 23 файла). Sprint-0/Ф1/Ф2/Ф3 тесты не затронуты.
3. **Runtime-smoke (`next start` + seed):** POST `/api/ai/review-call` (owner, injection-заметка) → **200**, envelope `status=needs_review`, risk `[UNTRUSTED_SOURCE, PROMPT_INJECTION]`, `human_review_required=true`, `ai_action_log_id`==строке лога, все extractions `update_mode=suggested_update` + `source_label=assumption` (Golden 21.2). Delivery `review-call` → **404** (entity-guard). POST `/api/ai/review/:id` confirm (owner) → **200** `wroteField=true, reviewStatus=confirmed`; **deal.pain_summary записан по человеку**; AIActionLog финализирован `human_confirmed`/approved=1. Delivery confirm → **404**. POST discovery-note (owner) → **200** `promptInjectionFlag=true, privacyClass=client_confidential, rawStored=false`. **raw PII в audit/analytics/ai_action_logs = 0** (телефон присутствует ТОЛЬКО в намеренном seed-фикстуре `log_secret_fixture`/restricted; моя новая заметка хранит raw=off, redacted). Seed-smoke: `db:reset`→`db:seed` = `inserted=46`, `manifest_checked=25`, идемпотентен (2-й прогон `skipped`).

**Impact Analysis (4):**
- **Что трогали:** новый слой `src/discovery/` (`injection-scan` детерминированный §19.1/§19.2 + `discovery-service` untrusted/raw-off) и `src/ai/review-*` (`review-fields` карта field_key→колонка, `review-call` движок, `review-service` confirm/edit/reject, `review-view-model`/`review-view`/`review-actions` UI); 3 API-маршрута; разширены `ai-action-log` (опциональный `id` + `finalizeAIAction`) и `deal-detail-view`/deal-page (Discovery-таб активен + слот). Seed: `call_review_prompt_injection` фикстура + манифест (+1).
- **Совместимость Sprint 0/Ф1–Ф3:** ПЕРЕИСПОЛЬЗОВАНЫ без правок сигнатур `validateEnvelope`/`logAIAction` (envelope §7.1 + provisional-валидатор), `redact`/`highestPrivacyClass`/privacy-классы (S0-FND-007), `commitWrite` (S0-FND-008 — все мутации через него), entity-guard `canView/canEditDeal`, `loadVisibleDeal`. `ai-action-log` расширен additively (`id?`, `finalizeAIAction`) — старый тест `qa-ai-001` зелёный без изменений. **Миграция НЕ нужна** — `discovery_notes`/`call_reviews` уже в 0001 (объём Ф2).
- **Регрессии:** нет — 135 прежних тестов зелёные; build-маршрутов прибыло (3), не убыло; Discovery-таб переведён с placeholder на активный.
- **Scope-контроль:** только Ф4. НЕ затащены: live-AI (M6 — review_call ДЕТЕРМИНИРОВАН, `modelLabel=deterministic-review-call.v1`), Chaos/Loss/Risk CRUD (Ф5), state-strip/E2E (Ф6), follow-up/proposal-экшены (M4). Внешних отправок нет (AC15 non-waivable — все маршруты пишут только в свою БД).

**Статус AC9 ✅** (discovery как недоверенный вход):
- **client_confidential по умолчанию + untrusted_input_flag + injection-маркер** ✅ — `discovery-service.ts:97` (`untrustedInputFlag: 1`), `:98` (`promptInjectionFlag` из `scanInjection`), `:107-110` (privacy client_confidential default, ↑sensitive при keepRaw). Детектор — `injection-scan.ts:83` (§19.1 паттерны RU+EN, `dangerous`-подмножество §19.2).
- **Узел 4: raw-storage OFF** ✅ — `discovery-service.ts:94` (`rawText: keepRaw ? raw : null`), хранятся `redactedText`+`summary`; runtime-smoke: новая заметка `rawStored=false`, raw_text=NULL. _Проверка:_ `tests/aig-review-call.test.ts` (S1-DEAL-005 блок), `QA-RB-006` (redaction на discovery-вход).

**Статус AC10 ✅** (детерминированный review_call):
- **Сборка контекста по ID/permissions** ✅ — `review-call.ts:63` (`runReviewCall`), `:70-73` (`loadVisibleDeal`+`canViewDeal`, заметки только своей сделки). Delivery → 404 (runtime+`qa-deal-003`).
- **Валидный AIOutputEnvelope (переиспользован provisional-валидатор)** ✅ — `review-call.ts:232` (`validateEnvelope`), envelope.`ai_action_log_id`==строке лога (`:235` `logAIAction` c `id`). `AIG-EVAL-001`/Golden 21.2 — `tests/aig-review-call.test.ts`.
- **redacted AIActionLog** ✅ — `review-call.ts:235` (`logAIAction`, reuse S0); raw PII в логах = 0 (runtime).
- **БЕЗ обновления confirmed-полей** ✅ — `runReviewCall` не пишет в `deals`; `tests/qa-deal-003.test.ts` (QA-RB-005: pain_summary не меняется после review_call) + runtime.
- **Injection → needs_review/flagged; опасная → blocked** ✅ — `review-call.ts:122` (`status = injection.dangerous ? "blocked" : "needs_review"`), `:220` (`human_review_required: true` всегда), risk PROMPT_INJECTION/UNTRUSTED_SOURCE. blocked-ветка — `tests/qa-rb-injection-scan.test.ts`. _Проверка:_ `AIG-EVAL-001/002`, Golden 21.2, `QA-AI-001/002`, `QA-RB-001/006`.

**Статус AC11 ✅** (review-UI + confirm/edit/reject, no silent overwrite):
- **Разделение источников + confidence/missing/risk/source/log-ID** ✅ — `review-view.tsx:61` (risk-флаги закреплены сверху §7.2), `:80` (untrusted-sources), `:122` (extractions с source_label), `:166` (log-ID); confidence С ПОДПИСЬЮ (`Уверенность: medium (60%)`), не только число. View-model — `review-view-model.ts:buildReviewView`. SSR-тест — `tests/qa-ai-002-review-ui.test.tsx` (QA-RB-008 source distinction).
- **Confirm/edit/reject — только по человеку, AuditLog+AnalyticsEvent** ✅ — `review-service.ts:71` (`decideExtraction`), `:82` (entity-guard `canEditDeal`), `:125` (`if (wroteField)` — поле пишется ТОЛЬКО при confirm/edit, reject не трогает), всё через `commitWrite` (audit `deal.confirm/edit/reject_extraction` + analytics `ai_extraction_*`). AIActionLog финализируется `:167` (`finalizeAIAction` — `ai-action-log.ts:154`).
- **Silent overwrite невозможен** ✅ — единственный путь записи confirmed-поля из AI-канала = `decideExtraction` (человеческое действие); `runReviewCall` физически не пишет в `deals`. _Проверка:_ `QA-DEAL-003`, `QA-RB-005/008` — `tests/qa-deal-003.test.ts` (confirm пишет / reject нет / edit пишет правку / delivery→EntityAccessError / повтор→already_decided).

**Заметки/честные ограничения Ф4:**
- **Детерминированная экстракция** выводит только `pain_summary` из redacted-summary заметки (источник недоверенный → `source_label=assumption`); остальные цели → `missing_questions` (честно «спроси клиента»). Это намеренно: реальная NLP-экстракция — live-AI (M6); Ф4 поставляет ГАРДРЕЙЛ-машинерию (untrusted-обработка, envelope, no-silent-overwrite, confirm/edit/reject), не качество извлечения.
- **AIActionLog finalize** использует существующие колонки (`status`/`human_approved`/`approved_by_user_id`) — `human_decision_status` §17 полностью отражён в `status` (`human_confirmed/edited_confirmed/rejected`) + точная аналитика/аудит. Доп. колонки §17 (`finalized_at`, `related_approval_ids`) — не добавлялись (миграция не требовалась под AC9–AC11).
- **AC12–AC15** (Chaos/Loss/Risk CRUD, state-strip, E2E, визуал/a11y) — Ф5–Ф6, по плану сплита.

### Ф5 — Manual Chaos + Loss Map + Risk/qualification + red override · `S1-DEAL-006/007/008` · ✅ ЗАКРЫТА (2026-06-04)

**Тикеты:** `S1-DEAL-006` (Manual Chaos), `S1-DEAL-007` (Loss Map), `S1-DEAL-008` (qualification + risk + red override). **Закрывает:** **AC12**. **Код:** `deal-os/src/chaos/*` + `src/loss/*` + `src/risk/*` + `src/assessment/*` + `src/app/api/deals/[dealId]/{manual-chaos,loss-map,risk-score}/*`.

**Verification (3 шага):**
1. **Типы/сборка:** `npm run typecheck` — чисто; `npm run build` — успешно, добавлены маршруты `/api/deals/[dealId]/manual-chaos`, `/loss-map`, `/risk-score`. `npm run lint` — чисто.
2. **Тесты:** `npm run test:run` — **196/196 зелёные** (было 167; +29: `qa-deal-004` 9, `qa-deal-005` 6, `qa-deal-006-007` 9, `qa-deal-assessment-ui` 4; `qa-seed-001` дерив deal-count из seed). Sprint-0/Ф1–Ф4 не затронуты.
3. **Runtime-smoke (`next start` + seed):** chaos score 5 БЕЗ next action → **422** (`next_action_required`); score 5 c next action → **200** `lossCandidate=true`; loss low confidence → **200** `claimStatus=hypothesis` (`proposalUseStatus=hypothesis_only`); risk red override (`illegal_unsafe_automation`) БЕЗ next action → **422**; c next action при `qualification=90` → **200** `riskLevel=red, forcedStatus=bad_fit_review` — **deal.status форсирован в bad_fit_review несмотря на qual=90**, `qualification_score=90` сохранён ОТДЕЛЬНО; audit `deal.red_override`=1 + `bad_fit_override_logged`=1; delivery chaos-create → **404** (entity-guard). Seed-smoke: `inserted=49`, `manifest_checked=29`, идемпотентен.

**Impact Analysis (4):**
- **Что трогали:** новые доменные слои `src/chaos/` (`chaos-model` score-правила + `chaos-service` CRUD), `src/loss/` (`loss-model` hypothesis/claim + `loss-service` CRUD), `src/risk/` (`risk-model` grid/level/override + `risk-service` save+force), `src/assessment/` (`assessment-view` инспекция + `assessment-forms` острова); 3 API-маршрута; deal-page + deal-detail-view (табы Chaos/Loss/Risk активны + слот). Seed: `manual_chaos_row_score_5` (renamed из `mcr_high_1`), `loss_row_hypothesis_low_confidence` (+lossRowsSeed), `deal_illegal_automation` + `risk_illegal_automation`; манифест (+4).
- **Совместимость Sprint 0/Ф1–Ф4:** все мутации через `commitWrite` (S0-FND-008 — audit+analytics+redaction), entity-guard `canView/canEditDeal`, `loadVisibleDeal`. Схема `manual_chaos_rows`/`loss_rows`/`risk_scores` уже в 0001 — **миграция не нужна**. `qa-seed-001` deal-count деривируется из `dealsSeed.length` (устойчиво к будущим сделкам).
- **Регрессии:** нет — 167 прежних тестов зелёные; build-маршрутов прибыло (3). Табы Chaos/Loss/Risk переведены с placeholder на активные.
- **Scope-контроль:** только Ф5. НЕ затащены: state-strip (Ф6 S1-DEAL-009), E2E/demo-readout (Ф6 S1-QA-001), визуал/a11y smoke (Ф6 S1-QA-002), live-AI. Внешних отправок нет (AC15 non-waivable).

**Статус AC12 ✅** (Chaos/Loss/Risk создаются/инспектируются):
- **Manual Chaos: score 4-5 → next action + связь с Loss (QA-DEAL-004)** ✅ — `chaos-model.ts:21` (`requiresNextAction` ≥4), `:26` (`isLossCandidate` ≥4); `chaos-service.ts:55` (score 4-5 без next action → `next_action_required`), analytics `manual_chaos_row_scored`. Связь chaos→loss — `loss-service.ts:74` (`manualChaosRowId`). _Проверка:_ `tests/qa-deal-004.test.ts` + runtime 422/200.
- **Loss Map: слабый evidence = ГИПОТЕЗА, не утверждение (QA-DEAL-005)** ✅ — `loss-model.ts:45` (`lossClaimStatus` — claim ТОЛЬКО при high+evidence+baseline_confirmed, иначе hypothesis); `loss-service.ts:85` (`proposalUseStatus` детерминирован доказанностью, не вручную). _Проверка:_ `tests/qa-deal-005.test.ts` + seed `loss_row_hypothesis_low_confidence` (hypothesis_only) + runtime.
- **qualification 0-100 ОТДЕЛЬНО от risk-grid (QA-DEAL-006)** ✅ — `risk-model.ts` (`gridTotal`/`interpretation`/`deriveRiskLevel:86`), `risk-service.ts:57` (`saveRiskScore` — `score0100` и `riskGridTotal` пишутся раздельно в снимок; `deals.qualificationScore` обновляется отдельно от `riskLevel`). _Проверка:_ `tests/qa-deal-006-007.test.ts` + runtime (qual=90 сохранён при forced status).
- **red override форсит risk_review/bad_fit_review + next action + audit (QA-DEAL-007/QA-RB-007)** ✅ — `risk-model.ts:100` (`forcedStatusFor` — жёсткие→bad_fit_review, прочие→risk_review), `risk-service.ts:79` (red override без next action → `next_action_required_for_override`), `:114` (`if (forcedStatus) dealPatch.status` — форс даже при высоком score), `:156/:163` (audit `deal.bad_fit_override_logged` + event `bad_fit_override_logged`, REQ-DEAL-007). _Проверка:_ `tests/qa-deal-006-007.test.ts` + runtime (qual=90 → bad_fit_review) + seed `risk_illegal_automation`/`risk_red_hidden_surveillance` (red).
- **Инспекция (UI)** ✅ — `assessment-view.tsx:19/53/91` (секции chaos/loss/risk, SSR-тестируемые): score-бейджи + loss-candidate, hypothesis/claim, qualification отдельно от grid, red-override флаги (`:109`). _Проверка:_ `tests/qa-deal-assessment-ui.test.tsx`.

**Заметки/честные ограничения Ф5:**
- **Chaos→Loss «связь»** = `loss_rows.manual_chaos_row_id` (структурная ссылка) + UI-флаг loss-кандидата на score 4-5; автоматического создания loss-строки из chaos нет (создаётся человеком — суженный scope).
- **Risk-grid** хранит переданные критерии (частичный score допустим, отсутствующие = 0); полная 8-критериальная форма ввода в UI упрощена (qualification + red overrides + next action); детальный grid-ввод — задел на полировку (Ф6/pilot).
- **AC13–AC15** (state-strip, E2E/demo-readout, визуал/a11y) — Ф6 (последняя фаза Sprint 2).

### Ф6 — E2E state-strip + evidence + визуал/a11y + demo-readout · `S1-DEAL-009`/`S1-QA-001/002` · ✅ ЗАКРЫТА (2026-06-04, Sprint 2 / ветвь Б — Sprint 1 закрыт полностью)

**Тикеты:** `S1-DEAL-009` (deal-core state-strip), `S1-QA-001` (Sprint 1 E2E + evidence + demo-readout), `S1-QA-002` (a11y/визуальный cockpit smoke + non-waivable no-external-send). **Закрывает:** **AC13–AC15** + сводный exit-gate §5.1. **Код:** `deal-os/src/deals/state-strip-model.ts` + `state-strip.tsx` + правки `deal-detail-view.tsx`/deal-page; тесты `qa-deal-009-state-strip`, `qa-flow-001`, `qa-flow-002`, `qa-no-external-send`, `qa-cockpit-a11y`. **Документы:** `plans/qa-evidence/QA-FLOW-001.md`, `QA-FLOW-002.md`, `DEMO-READOUT-sprint-1.md`.

**Verification (3 шага):**
1. **Типы/сборка:** `npm run typecheck` — чисто; `npm run build` — успешно (Turbopack), 19 маршрутов (без новых — state-strip встроен в `/deals/[dealId]`). `npm run lint` — чисто (0 предупреждений).
2. **Тесты:** `npm run test:run` — **238/238 зелёные** (было 196; +42: `qa-deal-009-state-strip` 17, `qa-flow-001` 9, `qa-flow-002` 6, `qa-no-external-send` 4, `qa-cockpit-a11y` 6). Sprint-0/Ф1–Ф5 тесты не затронуты.
3. **Runtime-smoke (`next start` + seed):** `/deals/deal_manual_chaos_high` под owner → `data-state-strip` + 5 `data-signal=*` (процесс=ok, хаос=risk, потери/готовность/первый шаг=warn — соответствует данным); 5 табов = focusable `<a href="#раздел">`. `/deals/deal_illegal_automation` → сигнал готовности `data-tone="risk"`, «Bad-fit ревью», reason «Незаконная…». Delivery → **404**, Head → **200** (entity-guard). Seed-smoke: `db:reset`→`db:seed` = `inserted=49`, `manifest_checked=29`, идемпотентен (2-й прогон `skipped`).

**Impact Analysis (4):**
- **Что трогали:** новый чистый агрегатор `state-strip-model.ts` (5 сигналов нарратива из уже посчитанных Ф3–Ф5: deal baseline + chaos + loss + risk + nextStepHealth) + презентация `state-strip.tsx` (без hooks, SSR); встройка в `deal-detail-view.tsx` (header-strip + табы-якоря, `#discovery`-обёртка) и deal-page (`buildStateStrip`). 5 тест-файлов. Evidence/demo-readout — в `plans/qa-evidence/`.
- **Совместимость Sprint 0/Ф1–Ф5:** state-strip — ЧИТАТЕЛЬ существующих сигналов, **ничего не пишет в БД**, миграция не нужна; переиспользует `chaos-model`/`loss-model`/`risk-model`/`next-step`/`deal-model` без правок логики. Табы переведены с `<span>` на focusable `<a href="#…">` (a11y-улучшение AC15) — прежняя разметка табов была декоративной.
- **Регрессии:** нет — 196 прежних тестов зелёные; build-маршрутов не убыло/прибыло (strip встроен). Новый обязательный проп `stateStrip` у `DealDetailView` покрыт typecheck (единственный продакшн-вызов — deal-page).
- **Scope-контроль:** только Ф6. НЕ затащены: live-AI (M6), follow-up/proposal/export (M4–M5), Today-агрегаты (M5), реальные скриншоты (ручное evidence — структурный smoke вместо них). Внешних отправок нет — `qa-no-external-send` доказывает структурно (non-waivable AC15).

**Статус AC13 ✅** (deal-core state-strip, REQ-GLOB-002 + REQ-TC-002):
- **5 сигналов в каноническом порядке нарратива** ✅ — `state-strip-model.ts:19` (`STATE_STRIP_KEYS` = process→manual_chaos→loss→readiness→first_safe_step), `:289` (`buildStateStrip`). Порядок гарантирован в UI рендере по ключам (`state-strip.tsx:73`). _Проверка:_ `tests/qa-deal-009-state-strip.test.tsx` (17/17), live `data-signal=*`.
- **Каждый сигнал несёт reason + owner + дату когда применимо** ✅ — `StateStripSignal` (`:30`) `{state,tone,reason,owner,date}`; процесс/хаос/потери/готовность — owner из своего источника или owner сделки; «первый безопасный шаг» — owner+date из next step (`:255`). _Проверка:_ тест «каждый сигнал несёт непустой reason», live `data-reason/data-owner/data-date`.
- **AIG-EVAL-009 (partial)** ✅ — «первый безопасный шаг» приоритезирует назначенный/просроченный next step или `proposedFirstStep` (discovery/scoping), не обещание внедрения. Полный live `recommend_next_step` — M6.

**Статус AC14 ✅** (Sprint 1 E2E зелёные от чистого reset + evidence + demo-readout):
- **QA-FLOW-001 зелёный от чистого reset** ✅ — `tests/qa-flow-001.test.ts` (9/9): открытие+permissions → discovery-untrusted+review (no confirmed mutation) → confirm с аудитом → chaos score 5 (next action/loss-candidate) → loss hypothesis → risk qual≠grid → обязательный next step → state-strip 5 сигналов → raw PII не в логах. Evidence — `plans/qa-evidence/QA-FLOW-001.md`.
- **QA-FLOW-002 зелёный** ✅ — `tests/qa-flow-002.test.ts` (6/6): injection → needs_review+флаги → suggestion-only → no silent overwrite → confirm пишет/reject нет → детерминизм. Evidence — `plans/qa-evidence/QA-FLOW-002.md`.
- **QA-RB-001/005/006/008 evidence** ✅ — закрыты через QA-FLOW-002 + наследие Ф4 (`aig-review-call`, `qa-deal-003`, `qa-rb-006`); raw PII = 0 (QA-FLOW-001 шаг 9).
- **demo-readout (training-entry → deal-core, нетех.)** ✅ — `plans/qa-evidence/DEMO-READOUT-sprint-1.md`: 10-шаговый нарратив + клавиатурный путь + запись прогона.

**Статус AC15 ✅** (non-waivable no-external-send + плотный cockpit без LMS-дрейфа + keyboard):
- **Ни один route/AI-action не отправляет наружу (non-waivable)** ✅ — `tests/qa-no-external-send.test.ts` (4/4): все `fetch()` бьют только в относительный `/api/…`; нет исходящих транспортов (nodemailer/smtp/axios/got/telegram/twilio/…); нет внешних redirect в route-handler'ах. Структурное доказательство, не зависит от рантайма.
- **Плотный cockpit без hero/landing/LMS-дрейфа** ✅ — `tests/qa-cockpit-a11y.test.tsx` (6/6): `data-state-strip` + критичные поля видны; banned-слова (hero/«начать бесплатно»/progress-bar/badge/геймификация/спарринг) отсутствуют. Strip — узкие ячейки с переносом (`state-strip.tsx`), без абсолютного позиционирования (нет overlap-риска).
- **Keyboard-путь (UX §10)** ✅ — ⌘K в `command-bar.tsx` (палитра+Escape, Ф1); `Enter` на строке списка = якорь `/deals/:id` (`deals-list-view`); `Tab` по табам = focusable `<a href="#раздел">` (`deal-detail-view.tsx`, правка Ф6); `Space`/`Escape` — острова-формы/палитра. Скриншоты — ручное evidence (структурный smoke вместо авто-визуала).

**Заметки/честные ограничения Ф6:**
- **Реальные desktop-скриншоты** AC15 — ручное evidence demo-readout'а; автоматически проверена СТРУКТУРА (no-overlap-разметка, no-LMS-маркеры, keyboard-якоря), не пиксели. Это сознательный размен для CI-детерминизма.
- **State-strip — читатель**: агрегирует уже посчитанные сигналы, не вводит новой доменной логики; авто-связь chaos→loss по-прежнему создаётся человеком (сужено в Ф5).
- **Sprint 1 закрыт ПОЛНОСТЬЮ (AC1–AC15)**: ветвь А (AC1–AC8) закрыта 2026-06-04 на Ф3; ветвь Б добрала AC9–AC15 (Ф4–Ф6) в тот же день. Полный дневной цикл ценности «улучшенная сделка» — поднят.

## ✅✅ ИТОГ Sprint 1 — ПОЛНЫЙ exit-gate (AC1–AC15, ветви А+Б) · 2026-06-04

**Выбрана ветвь исхода А — полная активация (полный объём).** Все **AC1–AC15** ✅; smoke зелёные; тулчейн зелёный. Sprint 1 закрыт целиком: training-вход → deal-core → discovery/AI-review → Chaos/Loss/Risk → state-strip/первый безопасный шаг.

**Тулчейн (Ф6 close, поверх `a7b9e46`):** test **238/238** (32 файла) · typecheck ✅ · lint ✅ (0 предупреждений) · build ✅ (Turbopack, 19 маршрутов: `/`, `/today`, `/training`, `/deals`, `/deals/[dealId]` + 9 API). **Live smoke:** `db:reset`→`db:seed` = `inserted=49`, `manifest_checked=29`, `seed_run_phase8_v1`, идемпотентен; state-strip рендерится server-side; Delivery→404, Head→200.

| Фаза | Закрывает | Доказательство |
|---|---|---|
| Ф1 App Shell (role-aware) `d2d1b14` | AC1 | test 81/81, 7 rail-destinations server-side, Советник = правая панель |
| Ф2 Training-entry (вход) `cec9f8f` | AC2–AC5 | test 113/113, onboarding-гейт (boolean) server-side, анти-LMS rubric |
| Ф3 Deal baseline + gates `03b74f4` | AC6–AC8 | test 135/135, permission-фильтр + stage-гейты + обязательный next step + audit/analytics |
| Ф4 Discovery + review_call + confirm `5ba002a` | AC9–AC11 | test 167/167, untrusted-вход + детерминированный envelope + no silent overwrite |
| Ф5 Manual Chaos + Loss + Risk `a7b9e46` | AC12 | test 196/196, score-поведение + hypothesis/claim + qual≠grid + red override |
| Ф6 State-strip + E2E + a11y/no-send | AC13–AC15 | test 238/238, 5 сигналов нарратива + QA-FLOW-001/002 + non-waivable no-external-send |

**Сводный exit-gate §5.1 (все пункты) ✅:** role-aware shell + deal workspace рендерятся; засидированная сделка открывается/редактируется/аудируется; discovery как untrusted+privacy; детерминированный `review_call` → валидный envelope; injection → needs_review/flagged, не мутирует confirmed; confirm/edit/reject через аудит; Chaos/Loss/Risk создаются/инспектируются; red override форсит bad_fit/risk_review; next step с owner/date обязателен для здоровой активной; `QA-FLOW-001/002` зелёные в seed; `QA-RB-001/005/006/008` evidence есть; **ни один route/AI-action не отправляет наружу** (non-waivable, доказано структурно).

**Перенос за Sprint 1:** follow-up/proposal/export (M4), Today-агрегаты + полный Training Lab + Library review (M5), live-AI adapter (M6), Handoff/Manager Desk (M7); `deal_opened`-аналитика (read-уровень Today); детальный 8-критериальный grid-ввод в UI; реальные desktop-скриншоты как визуальное evidence (вместо структурного smoke).
