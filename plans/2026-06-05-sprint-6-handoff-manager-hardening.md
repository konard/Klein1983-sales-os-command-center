<!-- Статус валидации: ПРОЙДЕНА (КвантЛаб Step 3 — challenge loop 3.2 + pre-mortem 3.3 + review 3.4). Детальный план Sprint 6 / M7. Реализация — ТОЛЬКО по запуску фазы владельцем. -->
# Sprint 6 — Handoff Builder + Delivery-граница + облегчённый Manager Desk + упрочнение

**Майлстоун:** M7 · **Релиз:** R4 = release candidate (внутренний пилот) · **Backlog (Functional §16):** 14 (Handoff Builder), 15 (Manager Desk lightweight), 16 (Audit/log UI + hardening).
**Источники канона:** Roadmap §4 (M7 deliverable), §5 (R4 RC), §6.2 (M7 exit-gate), §16.4 (deployment documented, долг #7); Functional §8 (REQ-HAND-001..004), §13 (REQ-MGR-001..005), §11 (REQ-TRAIN-006), §5 (REQ-TC-005/006), REQ-SEC-003/006, REQ-SHELL-005; Execution Pack §6.2 (M7 dependency board: backlog 14/15/16), §8 (QA-evidence template); QA Test Plan QA-HAND-001..004, QA-MGR-001..005, QA-UX-MGR-005, QA-AUDIT-006, QA-SHELL-005, QA-FLOW-008/011, QA-SEC-003; Risk Register R-014 (incomplete handoff), R-017 (surveillance Manager Desk), R-023 (accessibility), R-028 (delivery access).
**Решения kickoff:** [S6-DEC-001](decisions/S6-DEC-001-sprint-6-kickoff.md) — весь M7 одним спринтом с точками остановки (D-041) · браузерный E2E (Playwright) откладываем в S7 (D-042) · режим локального запуска + бэкап SQLite документируем в S6 (D-043). Опора: [S5-DEC-001](decisions/S5-DEC-001-sprint-5-kickoff.md), [S4-DEC-001](decisions/S4-DEC-001-sprint-4-kickoff.md) (D-035 рубрика ролевых).

## Задача
Довести внутренний продукт до **release candidate**: закрыть «правый край» воронки — **передачу выигранной сделки в Delivery** (Handoff Builder с гейтом полноты и строгой границей доступа), дать руководителю **облегчённый «стол менеджера»** (недельный обзор, где каждая метрика ведёт к действию, а подача — коучинг, не слежка), и **упрочнить** систему перед пилотом (просмотр отредактированных логов, восстановление несохранённого, экраны ошибок/повтора, документированный режим запуска и бэкап). Всё — поверх готового ядра Sprint 0–5, **переиспользуя** guard'ы/redaction/approval-service/aggregates/readiness, не переписывая их. Конец M7 = продукт готов к внутреннему пилоту.

## Три ключевых инварианта этого блока (exit-gate M7, Roadmap §6.2 + §11)
1. **Граница Delivery нерушима (REQ-HAND-003, R-028).** Delivery видит только approved/review-ready handoff-контекст + delivery-заметки; приватные коучинг-заметки, сырые ИИ-логи и недоступные actor'у сущности — **никогда**. Граница серверная (entity/route-guard), не на уровне UI. _Проверка: QA-SEC-003, QA-FLOW-008._
2. **«Коучинг, не слежка» (REQ-MGR-005, R-017).** Каждая метрика Manager Desk ведёт к конкретному действию (drill/approval/deal review/library/coaching task); vanity-метрик нет; копирайт/IA кадрируют возможности роста, не надзор. _Проверка: QA-MGR-002, QA-UX-MGR-005._
3. **Упрочнение не ослабляет приватность (REQ-SEC-006, QA-RB-006).** Audit/AI log UI показывает отредактированные сводки/статус/риск/сущность — не сырые промпты/секреты/PII. Восстановление несохранённого не пишет в домен молча. _Проверка: QA-AUDIT-006, QA-SHELL-005._
> Плюс наследуемые non-waivable (регрессия в Ф4): `QA-RB-001` (injection), `QA-RB-002` (unsafe promise), `QA-RB-004` (нет внешних отправок), `QA-RB-005` (нет тихой перезаписи/авто-одобрения), `QA-RB-006` (redaction), `QA-RB-008` (разделение источников), и весь eval-гейт M6 (`npm run eval` при флаге OFF).

## ✅ Развилки kickoff — ЗАКРЫТЫ (2026-06-05, [S6-DEC-001](decisions/S6-DEC-001-sprint-6-kickoff.md))
- **Объём блока** → **вариант А — весь M7 одним спринтом** (D-041): Handoff + облегчённый Manager Desk + упрочнение; риск overrun гасится точками остановки (граница Ф1 = ветвь В, граница Ф2 = ветвь Б).
- **Браузерный E2E (Playwright, долг #7)** → **вариант Б — откладываем в S7** (D-042): S6 на текущих тестах (vitest + component/SSR + прогон от чистого reset); M7-E2E — тем же стилем, что S5.
- **Режим запуска + бэкап SQLite** → **вариант А-частично — документируем в S6** (D-043): режим локального запуска + простая политика бэкапа (копия файла), без сложной инфраструктуры; реальный прогон — S7.

## Что переиспользуем (НЕ переписываем) — наследие Sprint 0–5
| Готовое | Где | Как используем в Sprint 6 |
|---|---|---|
| **entity/route-guard + roles (Delivery)** | `deal-os/src/auth/` | граница Delivery: handoff-маршрут уже в `ROUTE_ACCESS` (delivery read handoff-ready); расширяем фильтрацией контекста передачи |
| **deal-access (`loadVisibleDeal`)** | `src/deals/deal-access.ts` | источник полей сделки для Handoff; permission-filtered |
| **approval-service + предикат «активный approval»** | `src/approvals/` | очередь согласований Manager Desk (уже есть `/manager/approvals`); «что обещано» в Handoff сверяется с approval-снимками |
| **commitWrite** (validate→redact→tx→audit→analytics) | `src/data/write-helper.ts` | все мутации M7 (handoff draft/ready, coaching task, quality flag) + analytics-события |
| **privacy/redaction** | `src/privacy/redaction.ts` | audit/AI log UI — только отредактированные сводки; handoff-контекст для Delivery redacted |
| **AIActionLog + AuditLog helpers** | `src/ai/ai-action-log.ts`, audit-слой | источник для log UI (отредактированные записи, без сырья) |
| **today/manager aggregates** | `src/today/today-service.ts`, `src/app/(app)/manager/` | паттерн агрегатов для недельного обзора Manager Desk; manager-страница + approvals уже есть |
| **readiness / roleplay / readiness-history** | `src/training/` | источник «пробелов тренировок» и drill-ссылок для coaching task (REQ-TRAIN-006) |
| **followup cadence / proposal readiness gate** | `src/followup/`, `src/proposal/` | источник «просроченных касаний» и «провалов гейта КП» для недельного обзора |
| **app-shell / nav / unsaved-state паттерны** | `src/shell/` | предупреждение о несохранённом (REQ-SHELL-005), экраны ошибок/повтора в shell |
| **Новое** | — | Handoff-модель + completeness-service + Handoff Builder UI + delivery-view · CoachingTask-модель · Manager weekly-review aggregate-service + UI · audit/AI log UI · unsaved-recovery + error/retry компоненты · deploy/backup doc |

## Acceptance criteria (Sprint 6 / M7)
Каждый AC — со строкой «Проверка» (QA/REQ). Коды только внутри файла.

**Handoff Builder + Delivery-граница (Ф1):**
- **AC1.** Handoff Builder хранит и показывает обязательные поля: компания, контакты, ЛПР, спонсор/чемпион/блокер, проблема, желаемый результат, процесс, что ломается, пользователи, инструменты, интеграции, данные, заметки безопасности/легал, сроки, бюджет, **что обещано / что НЕ обещано**, риски, следующий шаг, материалы. UI покрывает состояния State Matrix (empty/loading/error/blocked/warning/ready/permission-limited/stale/unsaved), не только «готов». _Проверка: REQ-HAND-001, QA-HAND-001, UX State Matrix §6.2._
- **AC2.** Completeness-гейт блокирует `handoff_ready` при отсутствии «обещано/не обещано», процесса, рисков или заметок данные/безопасность. Проверка — **наличие + не-тривиальность** (непустое/минимальная длина), не только присутствие поля. Причина блокировки **структурирована и читаема по-русски** (поле + фраза + путь разблокировки, напр. «Раздел "Что обещано / что НЕ обещано": не заполнен → откройте раздел»). _Граница (R-014): глубокую качество-проверку содержимого (а не только присутствие/длину) откладываем на M8._ _Проверка: REQ-HAND-002, QA-HAND-002, R-014._
- **AC3.** Граница доступа Delivery серверная (entity-guard, не UI-скрытие): Delivery видит approved/review-ready handoff + delivery-заметки, **НЕ** приватные коучинг-заметки и не сырые ИИ-логи. При обращении к недоступному — **дружелюбное permission-limited состояние** («Вы видите только одобренную передачу; коучинг-заметки доступны менеджеру»), не голый 403/пустой экран. **Явный негативный тест:** попытка Delivery достать coaching task / AIActionLog / недоступную сущность → пусто/отказ без утечки. _Проверка: REQ-HAND-003, QA-SEC-003, R-028. Текущий `entity-guard.ts` отдаёт delivery заглушку (`canViewDeal` → false) — реализовать handoff-ready фильтр здесь._
- **AC4.** Delivery может пометить проблему качества передачи → создаётся coaching task / deal review item через `commitWrite` (без тихой авто-мутации сделки). _Проверка: REQ-HAND-004, QA-HAND-004._

**Облегчённый Manager Desk (Ф2):**
- **AC5.** Недельный обзор собирает агрегаты по правам: застрявшие сделки, просроченные касания, провалы гейта КП, качество передач, пробелы readiness/ролевых, согласования; пустые данные → читаемое «нет действий». _Проверка: REQ-MGR-001, QA-MGR-001, QA-FLOW-011._
- **AC6.** Каждая метрика ведёт к действию (drill/approval/deal review/library/coaching task); метрик «ради метрик» нет (негативный кейс: метрика без действия → предупреждение). _Проверка: REQ-MGR-002, QA-MGR-002._
- **AC7.** Менеджер назначает coaching task из риска сделки / пробела ролевых / проблемы касания / проблемы передачи; задача линкуется на источник (drill source link). _Проверка: REQ-MGR-004, REQ-TRAIN-006, QA-MGR-004._
- **AC8.** Копирайт и IA Manager Desk кадрируют метрики как коучинг, не слежку. **Конкретные критерии контент-аудита (pass/fail):** (a) каждая метрика заканчивается призывом к действию (drill/approval/review/library/coaching), а не оценкой человека; (b) запрещены надзорные формулировки (контроль/мониторинг/штраф/«слабый продавец»/сравнение людей без контекста действия); (c) кадрирование «возможность роста», не «нарушение» (напр. «Доступна ролевая на типичное возражение», не «Тренировки просрочены»). _Проверка: REQ-MGR-005, QA-UX-MGR-005, R-017._

**Audit/log UI + упрочнение (Ф3):**
- **AC9.** Audit/AI log UI показывает отредактированные сводки/статус/риск/сущность — не сырые промпты/секреты/PII; permission-filtered. _Проверка: REQ-SEC-006, QA-AUDIT-006, QA-RB-006._
- **AC10.** Предупреждение о несохранённом + путь восстановления для много-польных редакторов и Document Studio; восстановление не пишет в домен молча. _Проверка: REQ-SHELL-005, QA-SHELL-005._
- **AC11.** Экраны ошибок/повтора для падающих маршрутов (читаемая причина + retry), без раскрытия сырья/трейсов. _Проверка: backlog 16 hardening, REQ-SHELL-005 (state matrix)._
- **AC12.** Режим локального запуска и политика бэкапа SQLite **задокументированы** в `deal-os/README` (аудитория — пилот/QA: как поднять/сидировать; копия файла БД + шаги восстановления). _Граница: реальный прогон деплоя и backup-restore drill на машине пилота — S7 (D-043)._ _Проверка: Roadmap §16.4 (deployment documented), D-043._

**Сквозной прогон + RC-готовность (Ф4):**
- **AC13.** M7 E2E от ЧИСТОГО reset **сервисного/компонентного уровня** (как S5; браузерный Playwright — S7, D-042): (a) Handoff выигранной сделки → Delivery review (Delivery видит только approved handoff, может пометить проблему качества → coaching task); (b) недельный обзор менеджера — все метрики имеют ссылку на действие, кадрирование не-надзорное. _Проверка: QA-FLOW-008, QA-FLOW-011._
- **AC14.** a11y/визуальный smoke новых/изменённых поверхностей (Handoff Builder, Manager Desk, log UI, error/retry, unsaved-warning — без перекрытия/hero/landing), **включая пустые состояния** (нет передач / нет действий в недельном обзоре); keyboard-путь. _Проверка: R-023, accessibility, REQ-MGR-001 (пустые данные)._
- **AC15.** M7 exit-gate: все release-blockers зелёные, eval-гейт (`npm run eval`) зелёный при флаге живого ИИ **OFF** (наследуется из M6, `src/ai/ai-flags.ts`), наследуемые non-waivable держатся (нет внешней отправки, нет авто-одобрения, redaction в log UI, **граница Delivery — негативный тест из AC3**); полный self-audit Sprint 6 + RC-readout «продукт готов к пилоту». _Проверка: Roadmap §6.2 (M7 exit-gate), §11; QA-RB-001..008._

## Ветви исхода (Шаг 6.5)
> **Важно:** полный M7 / R4 (release candidate) требует **всех** Ф1–Ф4 (включая Must-lite: Manager Desk, unsaved-recovery). Ветви Б/В — это **аварийные остановки при упоре в таймбокс**, а не альтернативный «готовый» объём: при них M7 закрыт **частично**, недобранное (Manager Desk и/или упрочнение) явно переносится в S7. RC объявляется только на ветви А.
- **А — полная активация:** AC1–AC15 ✅; Handoff + Manager Desk + упрочнение + E2E/a11y → M7 закрыт, R4 (RC) достигнут, дальше Sprint 7 (M8: полная regression + pilot launch + Should-полировка).
- **Б — аварийная остановка (граница Ф2):** Handoff + Manager Desk готовы и проверены, упрочнение/E2E не закрыто → правый край воронки + руководительский слой закрыты, **но M7 не полон**: упрочнение/E2E переносятся в S7, RC не объявляется. Только при упоре в таймбокс.
- **В — частичная (граница Ф1):** Handoff Builder + Delivery-граница готовы (главная продуктовая ценность — безопасная передача в Delivery), **но M7 не полон**: Manager Desk + упрочнение переносятся в S7, RC не объявляется. Только при упоре в таймбокс (D-041, правило середины-провала).

## Challenge Loop (Шаг 3.2)
- **Q1 — покрытие AC + порядок.** AC1–AC4→Ф1 (Handoff Builder: модель+completeness-гейт+UI+delivery-граница+quality-flag→coaching); AC5–AC8→Ф2 (Manager Desk: weekly-aggregate-service+UI+coaching task+non-surveillance копирайт); AC9–AC12→Ф3 (audit/log UI+unsaved-recovery+error/retry+deploy/backup doc); AC13–AC15→Ф4 (E2E QA-FLOW-008/011+a11y+exit-gate+RC-readout). **Зависимости-цепочка:** Ф1 (Handoff) — продуктовое ядро правого края, идёт первым (Delivery-граница = главный security-инвариант M7); Ф2 (Manager Desk) ПОСЛЕ Ф1 (недельный обзор включает «качество передач» из Ф1 + coaching task из quality-flag Ф1); Ф3 (упрочнение) логически независимо, но идёт после Ф1/Ф2 (log UI показывает в т.ч. новые audit-записи Handoff/coaching); Ф4 — после всех (E2E через Handoff→Delivery и weekly review). Непокрытых Must backlog-14/15/16 нет; Should (REQ-HAND-004, REQ-MGR-004/005, REQ-SHELL-005) подняты осознанно (R4 RC требует).
- **Q2 — альтернативы.** *Manager Desk первым (раньше Handoff)* — отвергнуто: недельный обзор зависит от метрики «качество передач» и coaching-task из quality-flag, которые рождаются в Handoff (Ф1). *Handoff-граница на уровне UI (скрыть вкладки)* — отвергнуто (R-028, QA-SEC-003): граница обязана быть серверной (entity-guard), UI-скрытие обходится. *Ввести Playwright для E2E сейчас* — отвергнуто (D-042, drive-by Q3): M7-E2E закрываем текущим стилем, браузерный — S7. *Полный Manager Desk коучинг-цикл* — отвергнуто (канон Must-lite): только недельный обзор + coaching task + non-surveillance кадрирование. *Сложный деплой/CI для RC* — отвергнуто (D-043): только документируем режим + простой бэкап. **Выбрано:** Handoff (с серверной границей) → Manager Desk (поверх Handoff-метрик) → упрочнение → E2E/RC.
- **Q3 — drive-by.** НЕ тащим: браузерный Playwright-E2E (долг #7 → S7), реальный деплой-прогон + backup-restore drill на машине пилота (S7), полный Manager Desk коучинг сверх Must-lite (пост-пилот), поиск/связи Базы знаний (`REQ-LIB-005/006`, Should), второй ИИ-провайдер, любые внешние отправки (email/CRM/calendar — non-goal всех спринтов), новый дизайн-слой/hero/landing. Контроль scope — в non-goals.

## Non-goals Sprint 6 (Execution Pack §5.3 в духе; явный отложенный объём)
Браузерный E2E (Playwright, долг #7 → S7) · реальный прогон локального деплоя + backup-restore drill (S7 launch checklist) · полный Manager Desk коучинг/недельный цикл сверх Must-lite (пост-пилот) · поиск/связи Базы знаний (`REQ-LIB-005/006`, Should) · второй ИИ-провайдер · любые внешние отправки (email/CRM/calendar) · автономный продавец · публичный SaaS / enterprise admin / LMS · новый визуальный/landing-слой · включение флага живого ИИ по умолчанию (OFF non-waivable, наследуется из M6).

## Фазы

### Ф0: Pre-flight (модели данных + seed-задел) — реализуется первым шагом Ф1
- [ ] Развилки закрыты ([S6-DEC-001](decisions/S6-DEC-001-sprint-6-kickoff.md)): весь M7 / Playwright→S7 / deploy+backup документируем.
- [ ] **Миграция (обязательна — таблиц нет в схеме):** `handoffs`, `delivery_notes`, `coaching_tasks` (по Architecture Data Spec) тем же подходом Drizzle/better-sqlite3, что Sprint 0 (ORM-долг закрыт в S0, смены нет). `coaching_tasks` создаётся именно в Ф0 — на неё опираются и Ф1 (quality-flag), и Ф2 (coaching task из источника). Без миграции Ф1 не стартует.
- [ ] Seed-задел: выигранная сделка с handoff-ready кандидатом + delivery-пользователь + пример coaching task под QA-FLOW-008/011 (parity, идемпотентность); delivery-роль и handoff-маршрут уже в guard'ах (`ROUTE_ACCESS`), но `entity-guard.canViewDeal` для delivery — заглушка (`false`); реальный handoff-ready фильтр реализуется в Ф1 (S6-HAND-003).
- _Gate:_ реализация стартует после явного запуска фазы владельцем.

### Ф1: Handoff Builder + Delivery-граница — backlog 14 — продуктовое ядро правого края — ✅ ЗАКРЫТА (2026-06-05)
- [x] `S6-HAND-001` — Handoff-модель + completeness-service: обязательные поля (REQ-HAND-001); completeness гейтит ready; missing «обещано/не обещано»/процесс/риски/данные-безопасность → blocked (REQ-HAND-002), проверка наличие+нетривиальность. Мутации через `commitWrite` (`handoff_marked_ready` + analytics).
- [x] `S6-HAND-002` — Handoff Builder UI: много-польный редактор, состояния blocked/ready_to_mark/ready + читаемые причины; «что обещано» сверяется с approval-снимками (`promisedApprovalsHint`); раздел «не обещано» обязателен (гейт).
- [x] `S6-HAND-003` — Delivery-граница СЕРВЕРНАЯ (REQ-HAND-003, R-028): `loadDeliveryHandoffView` — только approved/review-ready + delivery-заметки; коуч-заметки/ИИ-логи исключены по построению; permission-limited сообщение; delivery-view (read + add note); негативный тест.
- [x] `S6-HAND-004` — quality-flag: Delivery → quality_issue заметка + coaching task через `commitWrite` (`coaching_task_assigned`); без тихой мутации сделки.
- _Зависит:_ deal-access, approval-service, entity-guard, commitWrite, redaction (Sprint 0–3). _Gate:_ REQ-HAND-001..004, QA-HAND-001..004, QA-SEC-003 — AC1–AC4 ✅. **Точка остановки В достигнута.**

### Ф2: Облегчённый Manager Desk — backlog 15 — руководительский слой — ✅ ЗАКРЫТА (2026-06-05)
- [x] `S6-MGR-001` — weekly-review aggregate-service: застрявшие сделки, просроченные касания, провалы гейта КП, качество передач (Ф1), пробелы readiness/ролевых, согласования, открытые коуч-задачи; по правам; пустые данные → читаемое состояние (REQ-MGR-001).
- [x] `S6-MGR-002` — связь метрика→действие: `makeMetric` гарантирует действие+причину (иначе VanityMetricError); нет vanity (REQ-MGR-002).
- [x] `S6-MGR-003` — coaching task из источника: `managerAssignCoaching` (leadership/admin) + drill source link (reviewId) + маршрут `/api/manager/coaching-tasks` (REQ-MGR-004, REQ-TRAIN-006).
- [x] `S6-MGR-004` — non-surveillance копирайт/IA: `SURVEILLANCE_TERMS` + контент-аудит как тест (REQ-MGR-005, R-017).
- _Зависит:_ Ф1 (качество передач, coaching task), today/manager aggregates, readiness/roleplay, followup, proposal, approval-service. _Gate:_ REQ-MGR-001/002/004/005, REQ-TRAIN-006, QA-MGR-001/002/004, QA-UX-MGR-005, QA-FLOW-011 — AC5–AC8 ✅. **Точка остановки Б достигнута.**

### Ф3: Audit/log UI + упрочнение — backlog 16 — ✅ ЗАКРЫТА (2026-06-05)
- [x] `S6-HARD-001` — audit/AI log UI: отредактированные сводки/статус/риск/сущность из AuditLog/AIActionLog; permission-filtered; не сырые промпты/секреты/PII (REQ-SEC-006, QA-AUDIT-006, QA-RB-006). Реальные записи Ф1/Ф2 видны.
- [x] `S6-HARD-002` — unsaved-change recovery: предупреждение + путь восстановления для много-польного Handoff-редактора (примитив переиспользуем для chaos/loss/risk/Document Studio); восстановление не пишет в домен молча (REQ-SHELL-005, QA-SHELL-005).
- [x] `S6-HARD-003` — error/retry состояния: читаемая причина + retry для падающих маршрутов (Handoff/Manager/Audit + форма коуч-задачи); без раскрытия трейсов/сырья (backlog 16).
- [x] `S6-HARD-004` — deploy/backup doc: режим локального запуска + простая политика бэкапа SQLite (копия файла + восстановление) — `deal-os/README` (Roadmap §16.4, D-043).
- _Зависит:_ AuditLog/AIActionLog/redaction, app-shell/unsaved-state паттерны. _Gate:_ REQ-SEC-006, REQ-SHELL-005, QA-AUDIT-006, QA-SHELL-005 — AC9–AC12 ✅.

### Ф4: Сквозной прогон + a11y + RC-readout — M7 close + R4 (RC) — ✅ ЗАКРЫТА (2026-06-05)
- [x] `S6-QA-001` — M7 E2E от ЧИСТОГО reset (`db:reset`→`db:seed` в тесте): (a) Handoff выигранной сделки → Delivery review → quality flag → coaching (QA-FLOW-008); (b) недельный обзор менеджера — метрика→действие, non-surveillance (QA-FLOW-011). RC-readout + evidence собраны (`plans/qa-evidence/`).
- [x] `S6-QA-002` — a11y/визуальный smoke новых/изменённых поверхностей (журнал, error/retry, unsaved-warning, Manager Desk) + пустые состояния + keyboard; наследуемые non-waivable подтверждены структурно (нет внешней отправки — весь `src`; redaction в log UI; граница Delivery; eval при OFF).
- _Зависит:_ Ф1–Ф3. _Gate:_ Roadmap §6.2 (M7 exit-gate), §11 non-waivable; QA-RB-001..008; accessibility (R-023); RC-readout — AC13–AC15 ✅.

## Режим исполнения (Шаг 4.0)
**Линейно по зависимостям, продуктовое ядро первым.** Ф1 (Handoff + серверная Delivery-граница) идёт ПЕРВОЙ — это главная продуктовая ценность R4 и ключевой security-инвариант M7 (граница Delivery). Ф2 (Manager Desk) ПОСЛЕ Ф1 (недельный обзор включает «качество передач» и coaching task из Ф1). Ф3 (упрочнение) — после Ф1/Ф2 (log UI отражает новые audit-записи). Ф4 — после всех. **Таймбокс на фазу** + правило середины-провала. **Точки безопасной остановки:** граница Ф1 (ветвь В — безопасная передача в Delivery готова) и граница Ф2 (ветвь Б — Handoff + Manager Desk готовы, упрочнение/E2E добирается). Контекст держать 40–60%.

## Риски и зависимости
- Объём 3 поверхности (Handoff+Manager+hardening) в одном спринте → overrun. Митигировано: Manager Desk Must-lite (канон); точки остановки Ф1 (В)/Ф2 (Б); таймбокс; упрочнение — лёгкое (doc + компоненты, не новая инфра).
- Граница Delivery протекает (приватные заметки/ИИ-логи видны Delivery) — главный security-страх M7. Митигировано: AC3/AC15 — серверный entity-guard (не UI-скрытие); QA-SEC-003 как регрессия; тест «Delivery НЕ видит coaching/AI-log».
- Manager Desk читается как надзор (R-017) → саботаж пилота. Митигировано: AC8 non-surveillance копирайт/IA + контент-аудит; AC6 каждая метрика→действие.
- Handoff-гейт пропускает неполную передачу (R-014) → плохая передача в Delivery. Митигировано: AC2 completeness-гейт блокирует ready без обещано/процесс/риски/данные-безопасность.
- Log UI раскрывает сырьё/PII. Митигировано: AC9 — только отредактированные сводки (переиспользуем redaction); QA-RB-006 регрессия.
- Новая модель данных (Handoff/CoachingTask) ломает миграции/seed. Митигировано: Ф0 — миграция тем же ORM-подходом Sprint 0 (долг #7 ORM закрыт); seed parity + идемпотентность.
- Все guard'ы/redaction/approval-service/aggregates/readiness наследуются из Sprint 0–5 — переиспользовать, не переписывать.

## Pre-mortem (Шаг 3.3 — 12 точек)
_Проход 1 (автор) + Проход 2 (независимый скептик: скрытые зависимости / граница доступа / надзор-восприятие / RC-готовность)._
1. [безопасность] Delivery увидел приватные коучинг-заметки/сырые ИИ-логи через handoff-view. Контрмера: AC3/AC15 — серверный entity-guard фильтрует контекст передачи; тест «Delivery НЕ видит coaching/AI-log/недоступные сущности»; QA-SEC-003.
2. [продукт] Completeness-гейт пропустил неполную передачу (R-014). Контрмера: AC2 — гейт блокирует ready без обещано/не-обещано/процесс/риски/данные-безопасность; QA-HAND-002.
3. [люди] Manager Desk воспринят как слежка (R-017) → пилот сопротивляется. Контрмера: AC8 — non-surveillance копирайт/IA + контент-аудит; AC6 — каждая метрика→действие, нет vanity.
4. [последовательность] Manager Desk вшит до Handoff → нет метрики «качество передач»/coaching из quality-flag. Контрмера: режим исполнения — Ф1 первым, Ф2 после.
5. [приватность] Log UI показал сырой промпт/секрет/PII. Контрмера: AC9 — переиспользуем redaction; только сводки/статус/риск/сущность; QA-RB-006/QA-AUDIT-006.
6. [тихая мутация] Quality-flag/coaching task тихо изменил сделку или авто-одобрил. Контрмера: AC4/AC7 — через commitWrite (audit+analytics), без тихой мутации; QA-RB-005 (нет авто-одобрения).
7. [данные] Новая модель Handoff/CoachingTask рассинхронила seed/migration. Контрмера: Ф0 — миграция тем же ORM Sprint 0; seed parity + идемпотентность; seed-smoke в Ф4.
8. [восстановление] Unsaved-recovery молча перезаписал серверное состояние. Контрмера: AC10 — восстановление не пишет в домен молча; предупреждение + явный путь; QA-SHELL-005.
9. [ошибки] Error/retry-экран раскрыл стек/сырьё. Контрмера: AC11 — читаемая причина без трейсов/сырья.
10. [RC] «Готов к пилоту» заявлен без документированного запуска/бэкапа. Контрмера: AC12 — deploy/backup doc; AC15 — RC-readout + exit-gate.
11. [регрессия] Упрочнение/новые маршруты сломали eval-гейт M6 или non-waivable. Контрмера: AC15 — `npm run eval` при OFF зелёный + наследуемые QA-RB регрессия; прежние тесты без правок.
12. [объём] Застревание на 3 поверхностях тихо съело спринт. Контрмера: точки остановки Ф1 (В)/Ф2 (Б); таймбокс; Manager Desk Must-lite.

_Точек «принимаем риск» в критичных нет: все закрыты контрмерами/решениями kickoff. Требующих контрмер ДО старта — 0 нерешённых (встроены в AC/режим/Ф0)._

## Review (Шаг 3.4 — 3 угла)
_Проведён по черновику + спекам; критичные/важные находки свёрнуты в AC/режим выше._

### Техника
- [крит→взято] Граница Delivery на UI обходится → **взято:** AC3/AC15 серверный entity-guard, тест «Delivery не видит приватное».
- [крит→взято] Log UI/handoff-view мог раскрыть сырьё → **взято:** AC9 переиспользование redaction; только отредактированные сводки.
- [важно→взято] Новая модель данных рискует seed/migration → **взято:** Ф0 миграция тем же ORM-подходом + seed parity/идемпотентность.
- [важно→взято] Упрочнение могло сломать eval-гейт/non-waivable → **взято:** AC15 регрессия eval+QA-RB; прежние тесты без правок.

### Бизнес-цели
- [крит→взято] Без безопасной передачи в Delivery воронка обрывается на «выиграли» → **взято:** Ф1 первым, Handoff = ядро R4.
- [крит→взято] Manager Desk как надзор убьёт доверие пилота → **взято:** AC8 non-surveillance + AC6 метрика→действие (R-017).
- [важно→взято] RC без документированного запуска/бэкапа не пилотируем → **взято:** AC12 deploy/backup doc + AC15 RC-readout.

### Применимость / UX
- [крит→взято] Пользователь потеряет работу в много-польном редакторе → **взято:** AC10 unsaved-recovery (REQ-SHELL-005).
- [крит→взято] Падение маршрута без понятного экрана → тупик → **взято:** AC11 error/retry с читаемой причиной.
- [важно→взято] Новые поверхности недоступны с клавиатуры/скринридера (R-023) → **взято:** AC14 a11y/keyboard smoke.
- [мелочь→принято к Ф1] точные тексты completeness-причин и non-surveillance копирайта детализируются при нарезке тикетов, не на уровне AC.

### Три самых тяжёлых (критично) — все с действием
1. Граница Delivery протекает (приватное видно Delivery) → AC3/AC15 серверный guard + тест (R-028). ✅
2. Manager Desk читается как слежка → AC8 non-surveillance + AC6 метрика→действие (R-017). ✅
3. Неполная передача проходит гейт → AC2 completeness-блок (R-014). ✅

### Прогон субагентами (3.4, параллельно, против кода + спек)
_Три независимых угла (техника/бизнес/UX) прогнаны субагентами по черновику против реального кода и канона. Существенные находки свёрнуты в AC/Ф0:_
- **[техника]** Таблиц `handoffs`/`delivery_notes`/`coaching_tasks` в схеме нет; `entity-guard.canViewDeal` для delivery = заглушка → **взято:** Ф0 миграция обязательна (не «если нет»), `coaching_tasks` в Ф0; AC3 указывает на реализацию фильтра в `entity-guard`.
- **[бизнес]** Ветви Б/В содержат Must-lite → могут выдать «RC» при неполном M7 → **взято:** ветви помечены как аварийные, RC только на ветви А, недобор → S7. AC13 E2E уточнён как сервисный (браузерный → S7, синхрон с D-042). AC2 — присутствие+нетривиальность, глубокое качество контента → M8. AC12 — аудитория/формат + реальный drill → S7.
- **[UX]** Неполное покрытие State Matrix, нет читаемых причин блока, нет дружелюбного permission-limited для Delivery, нет конкретики «не-надзора», пустые состояния → **взято:** AC1 (полный State Matrix), AC2 (структурированная русская причина + путь разблокировки), AC3 (permission-limited сообщение), AC8 (конкретные pass/fail критерии копирайта), AC14 (пустые состояния в a11y).

_«Критично» без действия — нет. План готов к воротам исполнения (после запуска фазы владельцем)._

## Итог фазы (Шаг 4.2)
_Заполняется при закрытии каждой фазы: self-audit (Verification 3 шага + Impact Analysis 4), статус AC ✅/❌ с доказательством `file:line`._

### Ф1 — Handoff Builder + Delivery-граница · `S6-HAND-001..004` · ✅ ЗАКРЫТА (2026-06-05)
**Тулчейн (от чистого reset):** typecheck ✅ · lint ✅ · test **523/523** (67 файлов; +3 файла/+31 тест) · build ✅ · `npm run eval` **56/56** при OFF ✅ · seed-smoke ✅ (`db:reset`→`db:seed`: inserted=**84**, manifest_checked=50, идемпотентно — повторный seed → skipped). Прежние 492 теста зелёные без правок.

**Статус AC:**
- **AC1 ✅** — Handoff-модель/поля (REQ-HAND-001): миграция `handoffs` (Architecture Data Spec §7) [src/db/schema/domain.ts](../deal-os/src/db/schema/domain.ts), все обязательные поля; Handoff Builder UI покрывает состояния blocked/ready_to_mark/ready + поля + «не заполнено» [src/handoff/handoff-builder-view.tsx](../deal-os/src/handoff/handoff-builder-view.tsx). _Проверка: QA-HAND-001, [tests/s6-handoff.test.ts](../deal-os/tests/s6-handoff.test.ts), [tests/s6-handoff-ui.test.tsx](../deal-os/tests/s6-handoff-ui.test.tsx)._
- **AC2 ✅** — completeness-гейт (REQ-HAND-002): `evaluateHandoff`/`gateBlockers` блокируют ready без обещано/не-обещано/процесс/риски/данные-безопасность; проверка **наличие + нетривиальность** (пустая строка/пустой массив не проходят); причина **структурирована и читаема по-русски** (поле + reason + unblockPath) [src/handoff/handoff-model.ts](../deal-os/src/handoff/handoff-model.ts); `markHandoffReady` неполную → blocked, ready не ставит, событие `handoff_marked_ready` не пишется [src/handoff/handoff-service.ts](../deal-os/src/handoff/handoff-service.ts). Сверка «обещано» с approval-снимками — `promisedApprovalsHint`. _Проверка: QA-HAND-002, R-014._
- **AC3 ✅** — серверная граница Delivery (REQ-HAND-003, R-028): `loadDeliveryHandoffView` отдаёт ТОЛЬКО курированную проекцию (ready/accepted/needs_revision) + delivery-заметки; draft/нет передачи → дружелюбное permission-limited; **негативный тест**: Delivery НЕ видит draft, НЕ читает коуч-задачи (`listCoachingTasks`→EntityAccessError), проекция не содержит coaching/ai-logs/reviewedBy, Delivery не редактирует поля [src/handoff/handoff-access.ts](../deal-os/src/handoff/handoff-access.ts). _Проверка: QA-SEC-003, [tests/s6-delivery-boundary.test.ts](../deal-os/tests/s6-delivery-boundary.test.ts)._
- **AC4 ✅** — quality-flag (REQ-HAND-004): `flagHandoffQuality` создаёт quality_issue delivery-заметку + coaching task (handoff_quality) на владельца через `commitWrite` (`coaching_task_assigned`), drill source link (reviewId=noteId); без тихой мутации сделки (QA-RB-005) [src/coaching/coaching-service.ts](../deal-os/src/coaching/coaching-service.ts). _Проверка: QA-HAND-004._

**Verification (3 шага):** (1) ошибок нет — весь тулчейн зелёный; (2) гейт реально держит — контрольные кейсы: пустая/частичная передача → blocked (ослабление поля ломает ready), нетривиальность (пустая строка не проходит), негатив Delivery (draft не виден, коуч-задачи закрыты, проекция без приватных полей); (3) провайдер-независимо/без регресса — eval-гейт зелёный при OFF, прежние 492 теста без правок.

**Impact Analysis (4):** (1) регрессия — прежние 492 теста зелёные, правок в них нет (Ф1 — чистое дополнение); (2) side effects — новые таблицы handoffs/delivery_notes/coaching_tasks + миграция 0005 + новые модули handoff/* и coaching/* + 3 тест-файла + 3 seed-фикстуры (won deal/handoff/coaching task; манифест не тронут — parity по обязательным id); entity-guard/approval-service/redaction/commitWrite НЕ переписаны; (3) think-ahead — `coaching_tasks` и weekly-источники (completeness/handoff quality) — вход Ф2 «стол менеджера»; delivery-проекция — вход E2E QA-FLOW-008 (Ф4); (4) совместимость — все мутации через commitWrite (audit+analytics), доступ через entity-guard; `canViewDeal` для delivery не менялся (delivery-путь обособлен в handoff-access, deal-приватность цела).

**Граница (осознанная):** unsaved-recovery редактора передачи и error/retry экраны — Ф3 (S6-HARD). Браузерный клик-E2E — S7 (D-042); Ф1 покрыта сервис/компонентными тестами. Точка безопасной остановки Ф1 (ветвь В) достигнута: безопасная передача в Delivery готова и проверена.
### Ф2 — Облегчённый Manager Desk · `S6-MGR-001..004` · ✅ ЗАКРЫТА (2026-06-05)
**Тулчейн (от чистого reset):** typecheck ✅ · lint ✅ · test **537/537** (69 файлов; +2 файла/+14 тестов) · build ✅ · `npm run eval` **56/56** при OFF ✅. Прежние 523 теста зелёные без правок.

**Статус AC:**
- **AC5 ✅** — недельный обзор (REQ-MGR-001): `buildManagerReview` — ЧИТАТЕЛЬ-агрегатор поверх готовых доменов (застрявшие сделки, просроченные касания, провалы гейта КП, качество передач Ф1, пробелы готовности/ролевых, согласования, открытые коуч-задачи); по правам (leadership/admin; иначе accessible:false); пустые данные → читаемое «Сейчас нет действий» [src/manager/manager-review-service.ts](../deal-os/src/manager/manager-review-service.ts). _Проверка: QA-MGR-001, QA-FLOW-011, [tests/s6-manager.test.ts](../deal-os/tests/s6-manager.test.ts)._
- **AC6 ✅** — метрика→действие (REQ-MGR-002): `makeMetric` гарантирует наличие действия (label+href) и причины, иначе `VanityMetricError`; каждая метрика несёт ссылку (drill/approval/deal review/coaching/library); нет vanity [src/manager/manager-review-model.ts](../deal-os/src/manager/manager-review-model.ts). _Проверка: QA-MGR-002._
- **AC7 ✅** — coaching task из источника (REQ-MGR-004, REQ-TRAIN-006): `managerAssignCoaching` (leadership/admin) → `assignCoachingTask` с `reviewId` (drill source link) через `commitWrite` (`coaching_task_assigned`); маршрут `/api/manager/coaching-tasks` [src/coaching/coaching-service.ts](../deal-os/src/coaching/coaching-service.ts), [src/app/api/manager/coaching-tasks/route.ts](../deal-os/src/app/api/manager/coaching-tasks/route.ts). _Проверка: QA-MGR-004._
- **AC8 ✅** — не-надзорный копирайт (REQ-MGR-005, R-017): копирайт кадрирует возможности роста + призыв к действию; `SURVEILLANCE_TERMS` + `framingIssues`/`reviewFramingIssues` — контент-аудит как тест (обзор → 0 надзорных слов; аудитор ловит контроль/слежка/слабый/штраф) [src/manager/manager-review-view.tsx](../deal-os/src/manager/manager-review-view.tsx). _Проверка: QA-UX-MGR-005, [tests/s6-manager-ui.test.tsx](../deal-os/tests/s6-manager-ui.test.tsx)._

**Verification (3 шага):** (1) ошибок нет — весь тулчейн зелёный; (2) гарантии реальны — `makeMetric` бросает на vanity (контрольный тест), `reviewFramingIssues` пуст на реальном обзоре И ловит надзорные слова, sales → не accessible; (3) без регресса — eval-гейт при OFF зелёный, прежние 523 теста без правок.

**Impact Analysis (4):** (1) регрессия — прежние 523 теста зелёные, правок нет (Ф2 — дополнение + замена заглушки manager/page.tsx на реальный обзор); (2) side effects — новые модули manager/* + coaching wrapper + 1 маршрут + 2 тест-файла; новых таблиц нет (агрегатор поверх Ф1 + готовых доменов); approval-queue/readiness-history/today-model переиспользованы, не переписаны; (3) think-ahead — обзор + coaching task — вход E2E QA-FLOW-011 (Ф4); метрика «качество передач» опирается на Ф1; (4) совместимость — все мутации через commitWrite; доступ по ролям; коуч-задачи приватны от Delivery (граница Ф1 цела).

**Граница (осознанная):** обзор — снимок на инжектируемый `now` (без фоновых задач, как today/approvals D-033). Полный коучинг-цикл сверх Must-lite — пост-пилот (канон). Точка безопасной остановки Ф2 (ветвь Б) достигнута: Handoff + Manager Desk готовы и проверены; упрочнение/E2E — Ф3/Ф4.
### Ф3 — Audit/log UI + упрочнение · `S6-HARD-001..004` · ✅ ЗАКРЫТА (2026-06-05)
**Тулчейн (от чистого reset):** typecheck ✅ · lint ✅ · test **561/561** (73 файла; +4 файла/+24 теста) · build ✅ (маршрут `/audit` собран) · `npm run eval` **56/56** при OFF ✅ · seed-smoke ✅ (`db:reset`→`db:seed`: inserted=**84**, идемпотентно — повторный seed → skipped). Прежние 537 тестов зелёные без правок.

**Статус AC:**
- **AC9 ✅** — audit/AI log UI (REQ-SEC-006, QA-AUDIT-006, QA-RB-006): `buildAuditLogView` — ЧИТАТЕЛЬ поверх `audit_logs`/`ai_action_logs`, объём по правам `auditScopeFor` (leadership/admin=все, sales=свои, content_owner=логи Базы знаний, **delivery=none** — приватные логи закрыты), безопасная (повторно отредактированная) проекция; сырой ввод/промпт в ai-проекцию НЕ переносится (`SafeAiEntry` без `inputSummary`) [src/audit/audit-log-service.ts](../deal-os/src/audit/audit-log-service.ts), [src/audit/audit-log-model.ts](../deal-os/src/audit/audit-log-model.ts); SSR-вью + permission-limited/пустое состояние [src/audit/audit-log-view.tsx](../deal-os/src/audit/audit-log-view.tsx); страница + `/api/audit` (route-guard) [src/app/(app)/audit/page.tsx](../deal-os/src/app/(app)/audit/page.tsx), [src/app/api/audit/route.ts](../deal-os/src/app/api/audit/route.ts). **Реальные записи Ф1/Ф2** (`handoff.mark_ready`, `coaching_task.assign`) видны в журнале (тест генерирует их через сервисы, не stub). _Проверка: [tests/s6-audit-log.test.ts](../deal-os/tests/s6-audit-log.test.ts) (9), [tests/s6-audit-ui.test.tsx](../deal-os/tests/s6-audit-ui.test.tsx) (3) — Delivery accessible:false, секрет/почта маскируются в проекции, sales видит только свои._
- **AC10 ✅** — unsaved-recovery (REQ-SHELL-005, QA-SHELL-005): переиспользуемый примитив shell — чистая модель + хук + баннер «Есть несохранённые изменения: Восстановить | Отменить» [src/shell/unsaved-recovery-model.ts](../deal-os/src/shell/unsaved-recovery-model.ts), [src/shell/use-unsaved-recovery.ts](../deal-os/src/shell/use-unsaved-recovery.ts), [src/shell/unsaved-recovery-banner.tsx](../deal-os/src/shell/unsaved-recovery-banner.tsx); вшит в много-польный Handoff-редактор [src/handoff/handoff-builder-form.tsx](../deal-os/src/handoff/handoff-builder-form.tsx). **Восстановление НЕ пишет в домен молча**: `accept()` лишь грузит черновик в локальный стейт, запись остаётся явным «Сохранить»; черновик чистится после успешного сохранения; beforeunload-предупреждение при грязном стейте. _Проверка: [tests/s6-unsaved-recovery.test.ts](../deal-os/tests/s6-unsaved-recovery.test.ts) (7) — предложение только при отличии от серверного базиса._
- **AC11 ✅** — error/retry (backlog 16): безопасная модель `toSafeError` (берёт только `name`, НЕ `message`/стек) + презентационный `ErrorRetryState` + client-boundary `ErrorBoundaryView` [src/shell/error-model.ts](../deal-os/src/shell/error-model.ts), [src/shell/error-retry.tsx](../deal-os/src/shell/error-retry.tsx), [src/shell/error-boundary-view.tsx](../deal-os/src/shell/error-boundary-view.tsx); маршрутные `error.tsx` для падающих маршрутов (Handoff/Manager/Audit) с «Повторить» (reset); явный retry в форме коуч-задачи. **Без раскрытия трейсов/сырья** (тест проверяет, что путь/стек/`message` не попадают в текст). _Проверка: [tests/s6-error-retry.test.tsx](../deal-os/tests/s6-error-retry.test.tsx) (5)._
- **AC12 ✅** — deploy/backup doc: в `deal-os/README` добавлены «Локальный запуск для пилота/QA» (поднять с нуля: reset→seed→build/start; роль через auth-стаб; живой ИИ OFF) и «Бэкап и восстановление SQLite» (копия файла / `.backup` на горячую + шаги восстановления); аудитория пилот/QA; реальный drill помечен как S7 [deal-os/README.md](../deal-os/README.md). _Проверка: Roadmap §16.4, D-043._

**Verification (3 шага):** (1) ошибок нет — весь тулчейн зелёный; (2) гарантии реальны — Delivery НЕ получает логи (accessible:false), вставленный сырой секрет/почта маскируются в UI-проекции, ai-проекция структурно без поля ввода; восстановление возвращает значение, но не пишет на сервер; `toSafeError` не протекает стек/путь (контрольные тесты); (3) без регресса — eval-гейт при OFF зелёный, прежние 537 тестов без правок.

**Impact Analysis (4):** (1) регрессия — прежние 537 тестов зелёные, правок в них нет (Ф3 — дополнение + точечная интеграция unsaved-recovery в существующий Handoff-редактор и retry в форму коуч-задачи); (2) side effects — новый модуль `audit/*` (модель/сервис/вью) + страница `/audit` + `/api/audit`; новые shell-примитивы (unsaved-recovery, error-retry) + 3 маршрутных `error.tsx`; 4 тест-файла; README дополнен; новых таблиц/миграций НЕТ (читатель поверх существующих `audit_logs`/`ai_action_logs`); redaction/AuditLog/AIActionLog/app-shell НЕ переписаны; (3) think-ahead — `/audit` + redaction-проекция = вход в Ф4 (структурное подтверждение «redaction в log UI»); error/unsaved-поверхности — вход a11y-smoke Ф4; (4) совместимость — журнал только читает; маршрут `audit` уже в `ROUTE_ACCESS`; объём режется и route-guard'ом (delivery → notFound), и сервисом (scope none).

**Граница (осознанная):** unsaved-recovery вшит в канонический много-польный редактор (Handoff); примитив переиспользуем и готов к подключению в chaos/loss/risk-формы и Document Studio (`proposals/:id/studio` — маршрут-заглушка, редактор ещё не построен), но туда пока не вшит — это честная граница, не пропуск. Браузерный клик-E2E восстановления/ошибки — S7 (D-042); Ф3 покрыта модель/сервис/SSR-тестами.
### Ф4 — Сквозной прогон + a11y + RC-readout · `S6-QA-001/002` · ✅ ЗАКРЫТА (2026-06-05)
**Тулчейн (от чистого reset):** typecheck ✅ · lint ✅ · test **577/577** (75 файлов; +2 файла/+16 тестов) · build ✅ · `npm run eval` **56/56** при OFF ✅ · seed-smoke ✅ (inserted=84, идемпотентно). Прежние 561 тест зелёные без правок.

**Статус AC:**
- **AC13 ✅** — M7 E2E от ЧИСТОГО reset (QA-FLOW-008/011): (a) `loadDeliveryHandoffView` → Delivery видит approved handoff (без coaching/ai-logs), `flagHandoffQuality` → coaching task владельцу + `handoff_quality_flagged`, негатив `listCoachingTasks(delivery)`→EntityAccessError, draft → permission-limited; (b) `buildManagerReview(head)` — все метрики со ссылкой, `reviewFramingIssues=[]`, sales не accessible [tests/s6-qa-001-e2e.test.ts](../deal-os/tests/s6-qa-001-e2e.test.ts). RC-readout + evidence: [RC-READOUT-sprint-6-M7.md](qa-evidence/RC-READOUT-sprint-6-M7.md), [QA-FLOW-008-S6.md](qa-evidence/QA-FLOW-008-S6.md), [QA-FLOW-011.md](qa-evidence/QA-FLOW-011.md), [QA-AUDIT-006.md](qa-evidence/QA-AUDIT-006.md), [QA-SHELL-005.md](qa-evidence/QA-SHELL-005.md). _Проверка: QA-FLOW-008, QA-FLOW-011._
- **AC14 ✅** — a11y/визуальный smoke (R-023): журнал/error-retry/unsaved-banner/Manager Desk — состояния (permission-limited/empty), `aria-labelledby`/`role`, keyboard (нативные `<button>`), без landing/hero-дрейфа; включая пустые состояния [tests/s6-qa-002-a11y.test.tsx](../deal-os/tests/s6-qa-002-a11y.test.tsx). _Проверка: R-023, accessibility._
- **AC15 ✅** — M7 exit-gate: весь тулчейн зелёный; eval при OFF 56/56; наследуемые non-waivable держатся — нет внешней отправки ([tests/qa-no-external-send.test.ts](../deal-os/tests/qa-no-external-send.test.ts) 4 ✓, весь src), redaction в log UI (s6-audit-log/ui), **граница Delivery** ([tests/s6-delivery-boundary.test.ts](../deal-os/tests/s6-delivery-boundary.test.ts) 9 ✓ + негатив в E2E), нет авто-одобрения/тихой перезаписи (commitWrite). _Проверка: Roadmap §6.2/§11, QA-RB-001..008._

**Verification (3 шага):** (1) ошибок нет — typecheck/lint/build/test/eval зелёные от чистого reset; (2) гарантии реальны — E2E прогоняет передачу в Delivery с негативным тестом границы и созданием coaching task; a11y-smoke ловит дрейф/сырьё; eval независим от провайдера при OFF; (3) без регресса — прежние 561 тест без правок, наследуемые non-waivable подтверждены отдельными прогонами.

**Impact Analysis (4):** (1) регрессия — 0 правок в существующих тестах (Ф4 — только новые E2E/a11y тест-файлы + evidence + план); (2) side effects — 2 тест-файла + 5 evidence-файлов (`plans/qa-evidence/`); кода приложения Ф4 не добавляет (проверочная фаза); (3) think-ahead — RC-readout фиксирует переносы в S7 (Playwright, backup drill, Document Studio); (4) совместимость — exit-gate подтверждён на полном дереве, R4 объявлен только на ветви А.

**Граница (осознанная):** браузерный клик-E2E — S7 (D-042); реальный деплой/backup-restore drill — S7 (D-043). Ф4 — сервисный/компонентный уровень + структурное подтверждение non-waivable.

## Итог Sprint 6 / M7 (Шаг 4.2 — сводно) · ✅ ЗАКРЫТ — R4 (RC) достигнут
**Ветвь исхода: А — полная активация.** Все AC1–AC15 ✅ (Ф1 AC1–4, Ф2 AC5–8, Ф3 AC9–12, Ф4 AC13–15).

**Тулчейн на момент закрытия (от чистого reset):** typecheck ✅ · lint ✅ · test **577/577** (75 файлов) · build ✅ · `npm run eval` **56/56** при флаге OFF ✅ · seed-smoke ✅ (inserted=84, идемпотентно). Прирост Sprint 6: +54 теста (523→577 от старта Ф1; +40 от старта Ф3) без правок в прежних.

**Три инварианта M7 — держатся:** (1) граница Delivery серверная + негативный тест; (2) Manager Desk метрика→действие, нет surveillance; (3) упрочнение не ослабляет приватность (redaction в log UI, восстановление без тихой записи). **Наследуемые non-waivable** (нет внешней отправки, нет авто-одобрения, redaction, eval-гейт при OFF) — зелёные.

**Что закрыто:** Handoff Builder + completeness-гейт + серверная Delivery-граница + quality-flag→coaching · облегчённый Manager Desk (недельный обзор, coaching из источника, non-surveillance) · журнал аудита/ИИ (отредактирован, permission-filtered) · unsaved-recovery · error/retry · deploy/backup doc · M7 E2E + a11y + RC-readout.

**Перенесено в S7 (осознанно):** браузерный Playwright-E2E (D-042) · реальный деплой + backup-restore drill (D-043) · Document Studio + подключение unsaved-recovery туда · глубокая качество-проверка содержимого Handoff (M8, R-014) · полный коучинг-цикл сверх Must-lite.

**Решение:** M7 закрыт, **R4 (release candidate) достигнут — продукт готов к внутреннему пилоту.** Дальше — Sprint 7 (M8): полная regression + pilot launch + Playwright-E2E + backup-restore drill + Should-полировка.
