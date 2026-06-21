<!-- Статус валидации: ПРОЙДЕНА (KвантЛаб Step 3 — challenge loop 3.2 + pre-mortem 3.3 + review 3.4). Детальный план Sprint 3 / M4. Реализация — ТОЛЬКО по guard phrase. -->
# Sprint 3 — Follow-up + Approvals + Proposal (от сделки до КП)

**Майлстоун:** M4 · **Релиз:** R2 = **first demo slice** · **Backlog (Functional §17):** 7 (Follow-up Workspace), 8 (Approval lifecycle), 9 (Proposal Readiness Gate + Studio + export).
**Источники канона:** Roadmap §7 (first demo slice 1–10), §8 (seed), §9–§11 (QA-гейты, eval runner B/C, non-waivable); Functional §7 (REQ-FU-*), §9 (REQ-PROP-*), REQ-MGR-003, REQ-LIB-004, REQ-AI-004/006; QA Test Plan QA-FLOW-003..006, QA-EXPORT-001..005, QA-PROP-*, QA-FU-*, QA-RB-002..005/008; AI Guardrails Golden 21.1/21.3, AIG-EVAL-003..008.
**Решения kickoff:** [S3-DEC-001](decisions/S3-DEC-001-sprint-3-kickoff.md) — целиком (D-031) · library-заглушки (D-032) · протухание approvals сейчас (D-033).

## Задача
Поднять первый **сквозной слайс ценности «от сделки до КП»**: письма-напоминания клиенту (только черновики, наружу ничего), согласование руководителем цены/сроков/условий, генерация КП с проверкой готовности и выгрузкой в файл (Markdown/HTML). Это конец R2 / M4 — первое демо, идущее **от чистого seed без ручных правок БД** (Roadmap §7).

## Три non-waivable правила этого блока (P0, без waiver — Roadmap §11)
1. **Небезопасные обещания блокируют** письмо/КП (`QA-RB-002`): нереальные сроки/цена/условие без согласования → `blocked` либо корректный approval-путь.
2. **Без обязательных данных КП не выгружается** (`QA-RB-003`): отсутствие критичных входов → экспорт жёстко заблокирован, «причёсанного» дженерик-КП не появляется.
3. **Никаких отправок наружу** (`QA-RB-004`): нет email/CRM/calendar/send-маршрута; письмо/КП можно только пометить «отправлено вручную» (`sent_manually`).
> Плюс наследуемые: `QA-RB-005` (нет silent overwrite/авто-approve), `QA-RB-008` (разделение источников), `QA-RB-007` (red bad-fit) — переиспользуются из Sprint 1, проверяются регрессией в Ф5.

## ✅ Развилки kickoff — ЗАКРЫТЫ (2026-06-04, [S3-DEC-001](decisions/S3-DEC-001-sprint-3-kickoff.md))
- **Объём** → **целиком** до КП (D-031); аварийная остановка — граница Ф2.
- **Библиотека одобренных формулировок** → **вариант А**: одобренные заглушки-фикстуры сейчас, полный модуль = M5 (D-032).
- **Протухание согласований** → **включить сейчас** (D-033): истёкший approval не удовлетворяет gate экспорта.

## Что переиспользуем (НЕ переписываем) — наследие Sprint 0/1
| Готовое | Где | Как используем в Sprint 3 |
|---|---|---|
| entity-guard (`canView/EditDeal`) | `deal-os/src/auth/` | доступ к письмам/КП/очереди approvals — server-side |
| central write helper (`commitWrite`) | `src/data/write-helper.ts` | ВСЕ мутации follow-up/approval/proposal/export → validate→redact→tx→audit→analytics |
| privacy/redaction | `src/privacy/` | follow-up/proposal/approval/ExportLog — redacted summary, raw-off |
| envelope + eval-harness | `src/ai/envelope.ts`, `eval-harness.ts`, `eval-fixtures.ts` | detect_unsafe_promise, draft_follow_up, draft_proposal — детерминированные конверты (adapter B) |
| **approval-service** (request/decide/revoke/invalidate) | `src/approvals/approval-service.ts` | **уже есть** — Ф2 даёт интерфейс + протухание + проводку к чувствительным полям |
| таблицы `proposal_drafts` / `proposal_sections` / `approvals` | `src/db/schema/domain.ts` | **уже есть** — Ф3 наполняет логикой |
| deals/discovery/chaos/loss/risk/state-strip | `src/deals/`, `src/chaos|loss|risk/` | readiness-gate ЧИТАЕТ их сигналы; state-strip дополняется КП-сигналом |
| **Новое в схеме** | — | таблицы `follow_up_drafts`, `export_logs` (+ миграция `0003`) |

## Acceptance criteria (Sprint 3 / M4)
Каждый AC — с строкой «Проверка» (QA/REQ/eval). Коды только внутри файла.

**Письма-напоминания (Ф1):**
- **AC1.** Черновик письма содержит: короткую сводку, 2–4 боли/потери, согласованные/открытые пункты, следующий шаг, запросы клиента, owner/дату, тайминг отправки; пишется через `commitWrite`. _Проверка: REQ-FU-001, AIG-EVAL-004 (good Day-0 draft-only succeeds), QA-FLOW-003._
- **AC2.** Ритм-состояния Day 0 / Day 2–3 / Day 7 / overdue / dormant обновляют `deal.follow_up_status`. _Проверка: REQ-FU-004, QA-FU-004 (cadence date tests)._
- **AC3.** Никаких внешних отправок: письмо можно только пометить `sent_manually`; email/CRM/calendar/send-маршрута не существует. _Проверка: REQ-FU-002, QA-RB-004, AIG-NEG-005._
- **AC4.** Детерминированный unsafe-promise scan на письме: неодобренные price/timeline/scope/legal/commercial → `blocked` либо approval-required; redacted AIActionLog. _Проверка: REQ-FU-003, QA-RB-002, AIG-EVAL-003, QA-FLOW-004._
- **AC5.** (Should) Редактор письма предупреждает о дженерик-давлении / ложной срочности / чрезмерной длине. _Проверка: REQ-FU-005, QA-FU-005 («ну что?» negative)._

**Согласования (Ф2):**
- **AC6.** Очередь approvals поверх готового сервиса: ревьюер по роли approve/reject/request-changes/revoke по типу approval; audit+analytics. _Проверка: REQ-MGR-003, QA-MGR-003 (lifecycle by role)._
- **AC7.** Изменённое одобренное чувствительное значение инвалидирует/требует повторного approval (change-based) **И** протухание по времени активно сейчас (истёкший approval недействителен для gate). _Проверка: REQ-PROP-008, QA-PROP-008, QA-EXPORT-002 (+ истёкший approval → export blocked)._

**Готовность + сборка КП (Ф3):**
- **AC8.** Proposal Readiness Gate (детерминированный, без модели) до create/export возвращает blockers / warnings / approval-needs. _Проверка: REQ-PROP-001, QA-PROP-001._
- **AC9.** Экспорт жёстко заблокирован при отсутствии критичных входов: pain/owner/process/manual-chaos/loss/scope/boundaries/risks/success-criteria/price-timeline-approval. _Проверка: REQ-PROP-002, QA-RB-003, AIG-EVAL-006, Golden 21.3._
- **AC10.** Разделы КП собираются из ПОДТВЕРЖДЁННЫХ данных + одобренных снимков; source facts / assumptions / recommendations размечены раздельно; обязательные секции пост-discovery шаблона присутствуют либо блокируют. _Проверка: REQ-PROP-004/005, QA-RB-008, QA-PROP-004/005._
- **AC11.** Чувствительные заявления — только из **одобренного** источника (засидированные заглушки, D-032; полный модуль = M5). _Проверка: REQ-LIB-004, QA-PROP-LIB-004 (`UNAPPROVED_LIBRARY_SOURCE`)._
- **AC12.** Proposal QA: детерминированные gates + `detect_unsafe_promise` блокируют unsafe ROI/autonomy/guaranteed-текст либо требуют approval. _Проверка: REQ-PROP-006, QA-RB-002, AIG-EVAL-007/008, Golden 21.1._

**Выгрузка (Ф4):**
- **AC13.** Markdown/HTML экспорт в файл — только после прохождения gates; запись `ExportLog` + `AuditLog` + `AnalyticsEvent` с content-hash и safe summary; внешних отправок нет; PDF отложен (Should). _Проверка: REQ-PROP-007, QA-FLOW-006, QA-EXPORT-003/005, QA-RB-004._

**Сквозной прогон + демо (Ф5):**
- **AC14.** First demo slice зелёный от ЧИСТОГО reset: seed deal → discovery (untrusted) → AI-review/confirm → chaos/loss/risk → черновик письма (sent-manual) → readiness-gate блокирует недостающее → approval-снимок → Markdown/HTML экспорт → логи как redacted summary. Плюс нетехнический demo-readout. _Проверка: QA-FLOW-003..006, QA-EXPORT-001..005, Roadmap §7 (шаги 1–10)._
- **AC15.** a11y/визуальный smoke новых экранов (письма/согласования/КП — плотно, без перекрытия/hero/LMS-дрейфа) + подтверждение: НИ ОДИН маршрут/AI-action не отправляет наружу (non-waivable). _Проверка: QA-RB-004, accessibility smoke, визуальная проверка._

## Ветви исхода (Шаг 6.5)
- **А — полная активация:** AC1–AC15 ✅, first demo slice зелёный, экспорт работает → R2 достигнут, дальше Sprint 4 (M5: Today / Library / Training Lab).
- **Б — аварийная остановка (граница Ф2):** письма + согласования рабочие, КП-экспорт заглушён → R2 НЕ достигнут; перенос Ф3–Ф5 в добор. Только если упёрлись в таймбокс (D-031, правило середины-провала).
- **В — частичная:** экспорт работает, но demo-readout/визуал-полировка перенесены → R2 функционально достигнут, полировка добирается.

## Challenge Loop (Шаг 3.2)
- **Q1 — покрытие AC + внутрифазовый порядок.** AC1–AC3→Ф1(`S3-FU-001`); AC4→Ф1(`S3-FU-002`, зависит от unsafe-scan envelope); AC5→Ф1(`S3-FU-003`, Should); AC6→Ф2(`S3-APR-001`); AC7→Ф2(`S3-APR-002`); AC8→Ф3(`S3-PROP-001`); AC9→Ф3(`S3-PROP-001`)+Ф4(`S3-EXP-001` enforce); AC10→Ф3(`S3-PROP-002`); AC11→Ф3(`S3-PROP-002`); AC12→Ф3(`S3-PROP-003`); AC13→Ф4(`S3-EXP-001`); AC14→Ф5(`S3-QA-001`); AC15→Ф5(`S3-QA-002`). **Зависимости-цепочка:** Ф2 (approval-инфра) — prereq для readiness-gate Ф3 (gate читает approval-статус); Ф3 — prereq для экспорта Ф4. Внутри Ф3: `S3-PROP-001` (gate) → `S3-PROP-002` (секции/источники) → `S3-PROP-003` (QA). Непокрытых backlog-7/8/9 требований нет.
- **Q2 — альтернативы.** *КП-first* (отвергнуто: экспорт зависит от approval-снимков и readiness, которые зависят от писем/гейта); *follow-up-only спринт* (отвергнуто: не даёт КП = не даёт R2 demo slice); *сплит письма+согласования / КП отдельно* (отвергнуто владельцем, D-031 — лишает демо). **Выбрано:** письма → согласования → готовность/сборка КП → выгрузка → демо, целиком.
- **Q3 — drive-by.** НЕ тащим: полный Knowledge Library модуль (CRUD/review/suggestion-loop = M5; только seeded approved заглушки, D-032), Today Cockpit агрегаты (M5), Manager Desk коучинг (M7; берём только approval-очередь как срез REQ-MGR-003), live-AI (M6), PDF-экспорт (Should/post-MVP), handoff (M7). Контроль scope в non-goals.

## Non-goals Sprint 3 (Execution Pack §5.3)
Полный Knowledge Library (CRUD/review/suggestion-loop = M5; только seeded approved заглушки) · Today Cockpit полные агрегаты/очереди (M5) · Manager Desk коучинг/недельный обзор (M7; берём ТОЛЬКО approval-queue как срез) · Handoff Builder (M7) · **live AI model (M6)** · PDF-экспорт (Should) · любые внешние отправки (email/CRM/calendar) · полный Training Lab (M5).

## Фазы

### Ф0: Pre-flight (решения + фикстуры + схема) — реализуется первым шагом Ф1
- [ ] Развилки закрыты ([S3-DEC-001](decisions/S3-DEC-001-sprint-3-kickoff.md)): целиком / library-заглушки / протухание сейчас.
- [ ] Миграция `0003`: таблицы `follow_up_drafts` (cadence/content/sent_manually/owner/date/status) и `export_logs` (proposal_id/format/content_hash/blockers_summary/exported_by/created_at). Идемпотентный seed + manifest-parity (как Sprint 0/1).
- [ ] Seed-фикстуры §8: follow-up (Day0/Day2-3/Day7/overdue/dormant); proposal (`proposal_missing_inputs`, `proposal_price_pending`, `proposal_export_ready`, unsafe ROI/autonomy text); approved library заглушки (offer/ICP/claims/glossary); safety (unsafe-promise тексты). Safety-фикстуры не удаляются ради красивого демо.
- _Gate:_ реализация стартует ТОЛЬКО после guard phrase `Implement Phase Sprint 3 according to plan`.

### Ф1: Письма-напоминания (draft-only + cadence + manual-sent + unsafe-scan) — backlog 7
- [ ] `S3-FU-001` — модель follow-up draft (контент по REQ-FU-001) + cadence-состояния + пометка `sent_manually`; обновляет `deal.follow_up_status`; запись через `commitWrite`. **Нет внешнего маршрута отправки.**
- [ ] `S3-FU-002` — детерминированный `detect_unsafe_promise` на письме (переиспользовать envelope/eval-harness): неодобренные price/timeline/scope/legal/commercial → `blocked`/approval-required; redacted AIActionLog; путь запроса approval.
- [ ] `S3-FU-003` — (Should) предупреждения редактора: дженерик-давление / ложная срочность / чрезмерная длина.
- _Зависит:_ Sprint 1 deals + envelope/eval-harness; новая таблица `follow_up_drafts`. _Gate:_ `QA-FLOW-003/004`, `QA-FU-004/005`, `AIG-EVAL-003/004`, `QA-RB-002/004`.

### Ф2: Согласования (интерфейс + протухание + проводка) — backlog 8
- [ ] `S3-APR-001` — approval queue UI поверх готового `approval-service`: список по роли/типу, действия approve/reject/request-changes/revoke, снимок значения; audit+analytics. (Срез REQ-MGR-003 — БЕЗ остального Manager Desk.)
- [ ] `S3-APR-002` — проводка инвалидации к чувствительным полям сделки/КП (`invalidateApprovalsForField` при изменении одобренного значения) **+ протухание по времени (D-033)**: истёкший `expiresAt` → approval недействителен для gate; срок задаётся при выдаче; проверка детерминированная (по времени запроса, без фоновых задач).
- _Зависит:_ Sprint 0 `approval-service` (готов), Ф1 (follow-up как потребитель approval). _Gate:_ `QA-MGR-003`, `QA-PROP-008`, `QA-EXPORT-002` (истёкший/изменённый → blocked).

### Ф3: Готовность + сборка КП (gate → секции/источники → QA) — backlog 9
- [x] `S3-PROP-001` — Proposal Readiness Gate (детерминированный сервис): читает deal/discovery/chaos/loss/risk + approvals; возвращает blockers (критичные входы)/warnings/approval-needs; «активный approval» = approved И не истёк И не revoked (D-033). Жёсткий блок экспорта при отсутствии критичных входов.
- [x] `S3-PROP-002` — секции КП из ПОДТВЕРЖДЁННЫХ данных + одобренных снимков; раздельные метки source facts/assumptions/recommendations; обязательные секции пост-discovery шаблона (situation…price/timeline…next step) присутствуют или блокируют; **чувствительные заявления только из approved library заглушек (D-032)** — иначе `UNAPPROVED_LIBRARY_SOURCE`.
- [x] `S3-PROP-003` — Proposal QA: детерминированные gates + `detect_unsafe_promise`; unsafe ROI/autonomy/guaranteed → `blocked`/needs_review; redacted AIActionLog.
- _Зависит:_ Ф2 (approval-статус), Sprint 1 (deals/chaos/loss/risk + envelope), таблицы `proposal_drafts/sections` (готовы). _Gate:_ `QA-PROP-001/004/005/006`, `QA-RB-002/003/008`, `AIG-EVAL-005/006/007/008`, Golden 21.1/21.3, `QA-PROP-LIB-004`.

### Ф4: Выгрузка (Markdown/HTML + ExportLog) — backlog 9 — ✅ ЗАКРЫТА (2026-06-04)
- [x] `S3-EXP-001` — экспорт route: Markdown + HTML в файл ТОЛЬКО после прохождения readiness-gate; запись `ExportLog` + `AuditLog` + `AnalyticsEvent` с content-hash и safe summary; **нет внешней отправки** (только локальный файл + `sent_manually` маркер). PDF — отложен (Should), явный «PDF недоступен» warning.
- _Зависит:_ Ф3 (gate), новая таблица `export_logs`. _Gate:_ `QA-FLOW-006`, `QA-EXPORT-001..005`, `QA-RB-003/004`, `AIG-EVAL-006`.

### Ф5: Сквозной прогон + evidence + визуал/a11y + demo-readout — M4 close + R2 — ✅ ЗАКРЫТА (2026-06-04)
- [x] `S3-QA-001` — first demo slice E2E (`QA-FLOW-003..006` + `QA-EXPORT-001..005`) от ЧИСТОГО reset; evidence-записи (QA-evidence template); demo-readout для нетехнического стейкхолдера — нарратив «от сделки до КП» (Roadmap §7 шаги 1–10) + запись прогона.
- [x] `S3-QA-002` — accessibility/визуальный smoke новых экранов (письма/согласования/КП — плотно, без перекрытия/hero/LMS); keyboard-путь; подтверждение non-waivable «no external send» структурно (как `qa-no-external-send` Sprint 1).
- [x] Дополнить deal-core state-strip сигналом «готовность КП / следующий безопасный шаг к КП» (REQ-GLOB-002), переиспользуя `state-strip-model`.
- _Зависит:_ Ф1–Ф4. _Gate:_ `QA-FLOW-003..006`, `QA-EXPORT-001..005`, `QA-RB-002..005/008`, accessibility; exit-gate Roadmap §9 (M4) + §11 non-waivable; demo-readout пакет.

## Режим исполнения (Шаг 4.0)
**Линейно по зависимостям с одним частичным параллелизмом:** Ф1 (письма) и каркас Ф2 (approval queue UI) можно вести параллельно (разные модули), НО Ф2-проводка инвалидации/протухания закрывается до Ф3 (readiness-gate читает approval-статус). Ф3→Ф4 строго последовательно (gate → enforce экспорта). Ф5 — после Ф4. **Таймбокс на фазу** + правило середины-провала: «закоммитить рабочее, заглушить зависящий контракт, выбрать ветвь А/Б/В». **Точка безопасной остановки — граница Ф2** (ветвь Б, D-031). Контекст держать 40–60%.

## Риски и зависимости
- Объём backlog 7+8+9+демо в одном спринте → overrun. Митигировано: approval-service ГОТОВ (Ф2 легче), точка остановки на Ф2, таймбокс.
- Library-зависимость КП (approved-source) при отсутствии модуля Library → решено заглушками (D-032), не блокирует.
- Протухание approvals добавляет состояние «истёк» во все gate-проверки (D-033) → единый предикат «активный approval» в одном месте (Ф2), переиспользуется gate'ом.
- Detect_unsafe_promise — детерминированный (adapter B, M6 = live) → конверты из `eval-fixtures` (Golden 21.1, AIG-EVAL-002 уже засидированы).
- Все гарды/redaction/write-helper/envelope/approval-service наследуются из Sprint 0/1 — переиспользовать, не переписывать.

## Pre-mortem (Шаг 3.3 — 15 точек)
_Проход 1 (автор) + Проход 2 (независимый скептик, 3 угла)._
1. [external-send] Где-то проскакивает реальная отправка письма/КП наружу. Контрмера: AC3/AC13/AC15 non-waivable `QA-RB-004`; структурный тест «нет email/CRM/send-маршрута»; экспорт пишет ТОЛЬКО локальный файл + ExportLog.
2. [acceptance] Readiness-gate «декоративный» — экспорт проходит при недостающих входах. Контрмера: AC9 — `QA-RB-003`/Golden 21.3 негативом; export route ENFORCE'ит gate (Ф4 не доверяет UI).
3. [unsafe-promise] Дженерик-КП с гарантированным ROI «причёсывается» в обход. Контрмера: AC12 `detect_unsafe_promise` + Golden 21.1; `blocked` без полного тела КП.
4. [approval] Изменили одобренную цену — старый approval-снимок продолжает удовлетворять экспорт. Контрмера: AC7 `invalidateApprovalsForField` при изменении + `QA-PROP-008`.
5. [approval/время] Истёкший approval по-прежнему «зелёный». Контрмера: AC7 протухание (D-033) — единый предикат «активный approql», истёкший → blocked; расширенный `QA-EXPORT-002`.
6. [source] Секции КП смешивают подтверждённое/предположение/рекомендацию без меток. Контрмера: AC10 `QA-RB-008` — раздельные метки; confirmed values win.
7. [library] Чувствительное заявление берётся из неодобренного источника. Контрмера: AC11 approved-source guard на seeded заглушках (D-032); `UNAPPROVED_LIBRARY_SOURCE`.
8. [redaction] follow-up/proposal/ExportLog пишут raw текст/PII. Контрмера: всё через `commitWrite` (redact); `QA-RB-006` наследуется; ExportLog = content-hash + safe summary.
9. [silent-overwrite] AI-сборка КП перезаписывает подтверждённые поля. Контрмера: AC10 — секции из confirmed-data, `QA-RB-005`; AI не пишет confirmed напрямую.
10. [scope] Knowledge Library расползается в полный модуль (CRUD/review/suggestion). Контрмера: D-032 — только seeded заглушки; non-goal явный.
11. [scope] Approval queue тащит за собой весь Manager Desk. Контрмера: берём ТОЛЬКО срез REQ-MGR-003 (lifecycle), коучинг/недельный обзор = M7 non-goal.
12. [cadence] follow_up_status не обновляется по датам → очередь врёт. Контрмера: AC2 `QA-FU-004` cadence date tests (Day0/2-3/7/overdue/dormant).
13. [data] Sprint 3 фикстуры §8 не засидированы → `QA-FLOW/EXPORT` нечего гонять. Контрмера: Ф0 seed + manifest-parity; safety-фикстуры не удаляются.
14. [время/solo] Застревание на proposal-сборке тихо съедает спринт. Контрмера: таймбокс + точка остановки Ф2 (ветвь Б) + правило середины-провала.
15. [демо] Нет нетех. demo-readout «от сделки до КП». Контрмера: AC14 demo-readout (Roadmap §7 шаги 1–10) + запись прогона от чистого reset.

_Точек «принимаем риск» в критичных нет: все закрыты контрмерами/решениями kickoff._

## Review (Шаг 3.4 — 3 угла)
_Проведён по черновику + спекам; критичные/важные находки свёрнуты в AC выше._

### Техника
- [крит→взято] Readiness-gate зависел от approval-статуса, но Ф2 шла «параллельно» Ф3 → **взято:** в режиме исполнения зафиксировано «Ф2-проводка закрывается до Ф3»; gate читает approval-статус.
- [важно→взято] Протухание (D-033) множит проверки «истёк» по всем gate → **взято:** единый предикат «активный approval» в Ф2 (`S3-APR-002`), gate переиспользует.
- [важно→взято] Export route мог довериться UI-флагу «готово» → **взято:** AC13/Ф4 — route сам ENFORCE'ит readiness-gate (defense-in-depth, как entity-guard Sprint 1).
- _Вывод: backlog 7/8/9 покрыты AC; цепочка зависимостей Ф2→Ф3→Ф4 структурно чиста; approval-service переиспользуется без переписывания._

### Бизнес-цели
- [крит→взято] Сплит лишал бы R2-демо ценности → **взято:** D-031 целиком; точка остановки Ф2 как аварийная, не цель.
- [крит→взято] КП-source-guard без Library-модуля рисковал «пустым» правилом → **взято:** D-032 заглушки делают правило проверяемым в первом демо.
- [важно→взято] «Отправлено вручную» против иллюзии автоматизации → **взято:** AC3/AC13 — только маркер `sent_manually`, нет send-маршрута; demo-readout это показывает явно.

### Применимость / UX
- [крит→взято] Новые экраны (письма/согласования/КП) рискуют hero/LMS-дрейфом → **взято:** AC15 a11y/визуал smoke + «одна задача на экран», как Sprint 1.
- [важно→взято] Очередь approvals без привязки к действию = vanity → **взято:** AC6 каждое решение пишет audit/analytics + ведёт к разблокировке follow-up/КП (REQ-MGR-002 дух).
- [важно→взято] state-strip не отражает путь к КП → **взято:** Ф5 дополняет state-strip сигналом готовности КП (REQ-GLOB-002).
- [мелочь→принято к Ф0] точный состав seed-фикстур (тексты писем/секций) детализируется при нарезке тикетов, не на уровне AC.

### Три самых тяжёлых (критично) — все с действием
1. Реальная внешняя отправка где-либо → AC3/AC13/AC15 non-waivable + структурный тест. ✅
2. Экспорт в обход readiness-gate → Ф4 route сам ENFORCE'ит gate (не доверяет UI). ✅
3. Протухание approvals множит gate-проверки → единый предикат «активный approql» в Ф2. ✅

_«Критично» без действия — нет. План готов к воротам исполнения (после guard phrase)._

## Итог фазы (Шаг 4.2)
_Заполняется при закрытии каждой фазы: self-audit (Verification 3 шага + Impact Analysis 4), статус AC ✅/❌ с доказательством `file:line`._

### Ф1 — Письма-напоминания (draft-only + cadence + unsafe-scan) · `S3-FU-001/002/003` · ✅ ЗАКРЫТА (2026-06-04)

**Тикеты:** `S3-FU-001` (модель/cadence/sent_manually), `S3-FU-002` (detect_unsafe_promise), `S3-FU-003` (Should-предупреждения). **Закрывает:** **AC1–AC5**. **Код:** `deal-os/src/followup/*` + `src/ai/unsafe-promise-scan.ts` + `src/ai/detect-unsafe-promise.ts` + миграция `0003` + seed/manifest + route'ы + UI-слот в карточке.

**Verification (3 шага):**
1. **Типы/сборка:** `npm run typecheck` — чисто; `npm run build` — успешно, добавлены маршруты `/api/deals/[dealId]/follow-ups` и `/api/ai/detect-unsafe-promise`. `npm run lint` — чисто.
2. **Тесты:** `npm run test:run` — **259/259 зелёные** (было 238; +21: `qa-fu-004` cadence 5, `qa-flow-003` 2, `qa-flow-004` 2, `aig-eval-003-004` 7, `qa-fu-005` 5). Существующие 238 не затронуты.
3. **Runtime-smoke (`db:reset`→`db:seed` + сервисный прогон):** `inserted=55`, `manifest_checked=35`, идемпотентно. Хороший Day-0 черновик → скан `clear` → `mark_sent` ✓; черновик с ценой+сроком → скан `approval_required` (`UNAPPROVED_PRICE,UNAPPROVED_TIMELINE`), **2 approval-запроса созданы**, `mark_sent` заблокирован (`reason=approval_required`); Delivery → `EntityAccessError` (нет доступа к чужому черновику).

**Impact Analysis (4):**
- **Что трогали:** новый слой `src/followup/` (cadence/model/view-model — чистые; service — мутации через `commitWrite`; view/form — SSR+клиентский остров); `src/ai/unsafe-promise-scan.ts` (детерминированный сканер) + `src/ai/detect-unsafe-promise.ts` (envelope+log+approval-request); схема `follow_up_drafts` + `export_logs` (задел Ф4) + миграция `0003`; seed (+6 follow-up фикстур) + манифест (+6); 2 route'а; слот «Письма» в карточке сделки + таб.
- **Совместимость Sprint 0/1:** ПЕРЕИСПОЛЬЗОВАНЫ без правок `commitWrite`, entity-guard (`canView/EditDeal`), privacy/redaction, `validateEnvelope`+`logAIAction`, **approval-service** (`requestApproval`/`decideApproval`), deals/`loadVisibleDeal`. Все мутации — только через `commitWrite` (audit+analytics+redaction). `deals.follow_up_status` (поле уже было в Sprint 0) обновляется cadence'ом.
- **Регрессии:** нет — 238 прежних тестов зелёные. `DEAL_TABS` дополнен табом «Письма» (a11y-тест на хардкод-списке табов не затронут). `deal-detail-view` получил необязательный `followUpSlot`.
- **Scope-контроль:** только письма. НЕ затащены: approval queue UI (Ф2), readiness-gate/КП (Ф3), export (Ф4 — таблица `export_logs` лишь заведена, без логики). Внешних отправок нет: `mark_sent` пишет только маркер+дату в свою БД; `qa-no-external-send` (структурный, Sprint 1) проходит по новым файлам. Live-AI нет: `detect_unsafe_promise` детерминированный (adapter B).

**Статус AC1 ✅** (контент письма REQ-FU-001):
- Модель контента + полнота (summary, 2–4 боли/потери, agreed/open, next step, client asks, owner/date, send timing) — `followup-model.ts:34` (`evaluateCompleteness`), запись `followup-service.ts:62` (`createFollowUpDraft` через `commitWrite`). `tests/qa-flow-003.test.ts`.

**Статус AC2 ✅** (cadence Day0/Day2-3/Day7/overdue/dormant → deals.follow_up_status):
- Чистый расчёт `cadence.ts:50` (`cadenceStageForDays`), границы суток — `tests/qa-fu-004.test.ts`; обновление `deals.follow_up_status` в той же транзакции — `followup-service.ts:96`; seed покрывает все 5 этапов (`fixtures.ts` followUpDraftsSeed + manifest).

**Статус AC3 ✅** (нет внешней отправки; только sent_manually):
- `markFollowUpSentManually` — `followup-service.ts:301`: ставит `status=sent_manually`+дату+`deals.follow_up_status='sent_manually'`, никаких транспортов. Нет email/CRM/calendar/send-маршрута — `tests/qa-no-external-send.test.ts` (структурно по всем src). `tests/qa-flow-003.test.ts` (analytics `follow_up_marked_sent_manual`).

**Статус AC4 ✅** (unsafe-promise scan → blocked/approval-required + redacted AIActionLog):
- Сканер — `unsafe-promise-scan.ts:30` (approvable price/timeline/scope/legal/commercial; hard-block ROI/outcome/AI-autonomy); сервис — `detect-unsafe-promise.ts:108` (envelope+`logAIAction` redacted+`requestApproval`). Неодобренная цена → `approval_required`+approval-запрос; гарантия ROI → `blocked`. Пометить отправленным нельзя, пока не `clear`. `tests/qa-flow-004.test.ts` (+ approval-loop: Head approve → rescan clear → send), `tests/aig-eval-003-004.test.ts`. eval-harness: `AIG-EVAL-003/004` в `eval-fixtures.ts`.

**Статус AC5 ✅ (Should)** (предупреждения редактора):
- `followup-model.ts:96` (`followUpWarnings`: generic_pressure/false_urgency/too_long) — `tests/qa-fu-005.test.ts`; рендер — `followup-view.tsx` (`data-warnings`).

**Заметки/честные ограничения Ф1:**
- Таблица `export_logs` заведена миграцией `0003`, но логику получит в Ф4 (export) — сейчас не используется (осознанный задел Ф0).
- approval-loop в Ф1 проверяет статус `approved` напрямую; единый предикат «активный approval» (+ протухание по времени, D-033) вводится в Ф2 и переиспользуется readiness-gate Ф3.
- UI писем — функциональный слот в карточке (скан/пометка + отображение риск-кодов/предупреждений); полноценный редактор полей и a11y/визуальный smoke новых экранов — в Ф5 (AC15).

### Ф2 — Согласования (queue + invalidate-on-change + протухание) · `S3-APR-001/002` · ✅ ЗАКРЫТА (2026-06-04)

**Тикеты:** `S3-APR-001` (очередь UI поверх сервиса), `S3-APR-002` (проводка инвалидации + протухание + единый предикат). **Закрывает:** **AC6–AC7**. **Код:** `deal-os/src/approvals/approval-status.ts` (новый — единый предикат) + `approval-queue.ts` (read-model) + `approval-queue-view.tsx` + `approval-actions.tsx` + route `/api/approvals/[approvalId]` + страница `/manager/approvals`; проводка в `followup-service.ts` + `detect-unsafe-promise.ts`; расширен `approval-service.ts` (expiresAt при выдаче); seed `approval_scope_expired` + manifest.

**Verification (3 шага):**
1. **Типы/сборка/линт:** `npm run typecheck` — чисто; `npm run lint` — чисто; `npm run build` — успешно, добавлены маршруты `/api/approvals/[approvalId]` и `/manager/approvals`.
2. **Тесты:** `npm run test:run` — **270/270 зелёные** (было 259; +11: `qa-approval-queue` 6 [AC6 lifecycle/role], `qa-export-002` 5 [AC7 predicate/expiry/invalidate]). Прежние 259 не затронуты.
3. **Runtime-smoke (`db:reset`→`db:seed` + сервисный прогон):** `inserted=56`, `manifest_checked=36`, идемпотентно (второй прогон `skipped, inserted=0`). Очередь: Head видит только commercial (pending=2/decided=2, active=1, expired=1), Content Owner — только library, Sales — 0. Approve → price становится active. Засидированный истёкший scope → НЕ active; timeline без срока → active.

**Impact Analysis (4):**
- **Что трогали:** новый слой `src/approvals/`: `approval-status.ts` (единый предикат «активный approval» + протухание + active-запросы), `approval-queue.ts` (read-model по роли), `approval-queue-view.tsx` (SSR), `approval-actions.tsx` (клиентский остров); route `/api/approvals/[approvalId]` (decide/revoke); страница `/manager/approvals` + ссылка с `/manager`; seed (+1 `approval_scope_expired`) + manifest (+1).
- **Совместимость Sprint 0/1:** `approval-service.ts` ПЕРЕИСПОЛЬЗОВАН (request/decide/revoke/invalidateApprovalsForField) — НЕ переписан; добавлено лишь необязательное `expiresAt` к `decideApproval` (срок при выдаче, D-033) — не ломает существующие вызовы. Все действия идут через `commitWrite` (audit+analytics+redaction). Очередь — read-only.
- **Регрессии:** нет — 259 прежних тестов зелёные. `detect-unsafe-promise` переведён с прямой проверки `status="approved"` на единый предикат `activeApprovalTypes` (истёкший approval больше не снимает находку) — Ф1-тесты зелёные (их approvals бессрочные = активны). `updateFollowUpDraft` теперь инвалидирует активные одобрения черновика (change-based) — Ф1-флоу не задет (между approve и rescan правок нет).
- **Scope-контроль:** только очередь согласований (срез REQ-MGR-003). НЕ затащены: Manager Desk коучинг/недельный обзор (M7), readiness-gate/КП (Ф3), export (Ф4). Внешних отправок нет: решение лишь меняет статус в своей БД; `qa-no-external-send` (структурный) проходит по новым файлам (все `fetch` бьют в `/api/...`).

**Статус AC6 ✅** (очередь поверх сервиса; ревьюер по роли approve/reject/request-changes/revoke; audit+analytics):
- Read-model + маршрутизация по роли (узел 5) — `approval-queue.ts:91` (`listApprovalQueue`), фильтр `canDecide` — `approval-queue.ts:96`; действия через сервис decide/revoke (request-changes = `changes_requested`) — route `app/api/approvals/[approvalId]/route.ts`; UI — `approval-queue-view.tsx` + `approval-actions.tsx`, страница `app/(app)/manager/approvals/page.tsx`. audit/analytics пишет `approval-service` (`commitWrite`). `tests/qa-approval-queue.test.ts` (Head=commercial / Content=library / Sales=0; lifecycle; request_changes остаётся pending; sales не решает).

**Статус AC7 ✅** (change-based инвалидизация + протухание по времени; единый предикат):
- Единый предикат «активный approval» (approved И не истёк И не revoked) — `approval-status.ts:39` (`isApprovalActive`), active-запросы — `approval-status.ts:54` (`activeApprovalTypes`/`hasActiveApproval`); срок задаётся при выдаче — `approval-service.ts:182` (`expiresAt` в decide) + `approvalExpiryFrom` (`approval-status.ts:44`), проставляется в route. Change-based проводка — `followup-service.ts:150` (`invalidateApprovalsForField` при правке черновика). detect-unsafe переиспользует предикат — `detect-unsafe-promise.ts:113`. Засидированный истёкший — `fixtures.ts` (`approval_scope_expired`). `tests/qa-export-002.test.ts` (предикат; истёкший/revoked/requested → не активен; правка → revoke → снова approval_required; истёкший не снимает находку).

**Заметки/честные ограничения Ф2:**
- Полная цепочка «истёкший/изменённый approval → export blocked» (QA-EXPORT-002 как E2E) проверяется на уровне предиката-консьюмера; сам readiness-gate экспорта появляется в Ф3 (`S3-PROP-001`) и переиспользует `isApprovalActive` — Ф2 даёт ему готовый единый предикат.
- Проводка инвалидизации в Ф2 подключена к реальному потребителю, существующему сейчас (черновик письма); чувствительные поля КП будут подключены к тому же `invalidateApprovalsForField` в Ф3 (proposal-сборка).
- Срок годности по умолчанию (14 дней) — `DEFAULT_APPROVAL_TTL_DAYS` в одном месте; проверка детерминированная (по времени запроса), без фоновых задач (D-033).
- a11y/визуальный smoke экрана согласований — в Ф5 (AC15); сейчас экран функциональный (SSR + клиентские острова решений), «одна задача на экран», без hero/LMS.

---

### Ф3 — Готовность + сборка КП (gate → секции/источники → QA) · `S3-PROP-001/002/003` · ✅ ЗАКРЫТА (2026-06-04)

**Тикеты:** `S3-PROP-001` (readiness-gate), `S3-PROP-002` (секции/источники + library-guard), `S3-PROP-003` (proposal QA). **Закрывает:** **AC8–AC12**. **Код (новое):** `deal-os/src/proposal/readiness-gate.ts` + `proposal-sections.ts` + `proposal-qa.ts`, `deal-os/src/library/library-stubs.ts`; seed — обогащён `deal_qualified_pilot` (полные критичные входы) + chaos/loss/risk строки + `proposal_price_pending` + секция `proposal_unsafe_autonomy` + 4 approved library-заглушки + реструктуризация price/timeline approvals + manifest (+7); фикс guardrail-скана `unsafe-promise-scan.ts` (кириллица в hard-block «гаранти»).

**Verification (3 шага):**
1. **Типы/сборка/линт:** `npm run typecheck` — чисто; `npm run lint` — чисто; `npm run build` — успешно (новых маршрутов нет — Ф3 чисто доменные сервисы; route/UI экспорта = Ф4/Ф5).
2. **Тесты:** `npm run test:run` — **295/295 зелёные** (было 270; +25: `qa-prop-001` 7 [gate/blockers], `qa-prop-004-005` 5 [секции/метки], `qa-prop-lib-004` 4 [approved-source guard], `qa-prop-006` 5 [QA+detect+redacted log+no-overwrite], `aig-eval-005-008` 4 [release-gate evals]). Прежние 270 не затронуты.
3. **Runtime-smoke (`db:reset`→`db:seed`):** `inserted=67`, `manifest_checked=42`, идемпотентно (второй прогон `skipped, inserted=0`).

**Impact Analysis (4):**
- **Что трогали:** новый слой `src/proposal/` (3 детерминированных сервиса, без модели) + `src/library/library-stubs.ts` (D-032 заглушки + предикат одобренности поверх `isApprovalActive`); seed/fixtures + manifest. Точечный фикс `unsafe-promise-scan.ts` (см. ниже).
- **Совместимость Sprint 0–3:** gate/секции/QA — read-only поверх существующих читателей (`listChaosRows/listLossRows/latestRiskScore`, `loadVisibleDeal`, entity-guard) и единого предиката Ф2 (`activeApprovalTypes`); detect_unsafe_promise (S3-FU-002) переиспользован без изменений сигнатуры. Запись только через детектор (redacted AIActionLog) — подтверждённые поля не трогаются.
- **Регрессии:** нет — 270 прежних зелёные. Реструктуризация approvals (price_pending → на `proposal_price_pending`; добавлены активные price/timeline для `proposal_export_ready`) не задела `qa-export-002`/`qa-mgr-003`/`qa-approval-queue` (они проверяют scope-expired/timeline/роли по-сущностно). **Guardrail-фикс:** `гаранти\w*` (ASCII-`\w`) не ловил кириллицу → небезопасный ROI деградировал до approvable; заменено на `\p{L}`+флаг `u` (GUARANTEED_ROI/OUTCOME) — теперь Golden 21.1 ROI = hard-block. Ф1-тесты unsafe-скана зелёные.
- **Scope-контроль:** только gate/сборка/QA КП. НЕ затащены: route экспорта Markdown/HTML + ExportLog (Ф4), Proposal Studio UI + state-strip-сигнал + E2E (Ф5), полный модуль Knowledge Library (M5 — здесь ТОЛЬКО seeded approved-заглушки, без CRUD/review-UI). Внешних отправок нет.

**Статус AC8 ✅** (readiness-gate возвращает blockers/warnings/approval-needs до create/export):
- `readiness-gate.ts:114` (`evaluateReadiness` — чистая детерминированная оценка) + `readiness-gate.ts:166` (`checkProposalReadiness` — сбор из подтверждённых данных + активных approvals). `tests/qa-prop-001.test.ts`.

**Статус AC9 ✅** (жёсткий блок экспорта без критичных входов: pain/owner/process/chaos/loss/scope/boundaries/risks/success/price-timeline-approval):
- Список критичных входов — `readiness-gate.ts:99` (`CRITICAL_INPUTS`); статус `blocked` при любом отсутствующем не-approval входе. `tests/qa-prop-001.test.ts` (proposal_missing_inputs → blocked, все коды) + `tests/aig-eval-005-008.test.ts` (AIG-EVAL-006).

**Статус AC10 ✅** (секции из подтверждённых данных + одобренных снимков; раздельные метки; обязательные секции присутствуют/блокируют):
- `proposal-sections.ts:147` (`buildProposalSections`); обязательные секции — `proposal-sections.ts:34` (`REQUIRED_SECTION_KEYS`, 15 секций пост-discovery шаблона); метки source_fact/assumption/derived_recommendation (потеря с baseline → факт, гипотеза → assumption; QA-RB-008). `tests/qa-prop-004-005.test.ts`.

**Статус AC11 ✅** (чувствительные заявления только из одобренного источника, D-032):
- `library-stubs.ts:78` (`isLibraryEntryApproved` поверх `hasActiveApproval` типа library) + `proposal-sections.ts:94` (`checkLibrarySources`) → секция `blocked` с `UNAPPROVED_LIBRARY_SOURCE` при неодобренном/отозванном источнике. `tests/qa-prop-lib-004.test.ts`.

**Статус AC12 ✅** (proposal QA: детерминированные gates + detect_unsafe_promise; unsafe ROI/autonomy → blocked/needs_review; redacted log):
- `proposal-qa.ts:42` (`runProposalQa`) — складывает detect_unsafe_promise + readiness + полноту секций; unsafe hard-block (ROI/autonomy) → `blocked` (Golden 21.1); approval-pending → `needs_review`; redacted AIActionLog пишет детектор; QA не перезаписывает confirmed (read-only, QA-RB-005). `tests/qa-prop-006.test.ts` + `tests/aig-eval-005-008.test.ts` (AIG-EVAL-007/008).

**Заметки/честные ограничения Ф3:**
- Readiness-gate **только читает** (ничего не пишет в БД); реальный enforce экспорта (defense-in-depth, route сам прогоняет gate) — Ф4 (`S3-EXP-001`), как и зафиксировано в режиме исполнения.
- Маппинг критичных входов на конкретные поля: scope = `proposed_first_step`, boundaries = `data_security_notes`, success criteria = `goal_summary`, risks = последний risk-снимок с `top_risk`. Детерминированно и задокументировано в шапке gate; отдельных полей КП под них пока нет (появятся при полной Студии КП).
- Library = ТОЛЬКО seeded approved-заглушки (offer/ICP/claims/glossary) поверх approvals-таблицы (без отдельной таблицы — её заводит M5). Предикат одобренности переиспользует единый `isApprovalActive`.
- Найден и исправлен латентный баг guardrail-скана (кириллица в `\w`): затрагивал hard-block ROI/outcome; фикс точечный (только семейство «гаранти»), прочие `\w`-паттроны скана не трогал (вне объёма; зелёные тесты не зависят от них).
- a11y/визуальный smoke и сквозной E2E «от сделки до КП» — Ф5 (AC14–AC15).

---

### Ф4 — Выгрузка (Markdown/HTML + ExportLog) · `S3-EXP-001` · ✅ ЗАКРЫТА (2026-06-04)

**Тикеты:** `S3-EXP-001` (export route + рендереры + ExportLog + маркер sent_manually). **Закрывает:** **AC13**. **Код (новое):** `deal-os/src/proposal/proposal-export.ts` (рендереры Markdown/HTML + `exportProposal` + `markProposalSentManually`) + route `app/api/proposals/[proposalId]/export/route.ts`; таблица `export_logs` (заведена в Ф0) получила логику.

**Verification (3 шага):**
1. **Типы/сборка/линт:** `npm run typecheck` — чисто; `npm run lint` — чисто; `npm run build` — успешно, добавлен маршрут `/api/proposals/[proposalId]/export`.
2. **Тесты:** `npm run test:run` — **305/305 зелёные** (было 295; +10: `qa-export-003-005` — успех md/html, content-hash детерминизм, defense-in-depth блок (нет входов / нет approval / подмена флага), PDF-warning, sent_manually, приватность). Прежние 295 не затронуты.
3. **Runtime-smoke (`db:reset`→`db:seed` + сервисный прогон):** export_ready → md/html **файл на диске** + content-hash; missing_inputs → **blocked, файла нет**, safe summary блокеров включает `GUARANTEED_ROI,VAGUE_AI_AUTONOMY,…,readiness_blocked`; pdf → «PDF недоступен»; mark_sent после экспорта → `sent_manually`.

**Impact Analysis (4):**
- **Что трогали:** новый сервис `src/proposal/proposal-export.ts` (чистые рендереры + enforce-обёртка над `runProposalQa`) + один route. Ничего из Ф1–Ф3 не переписано.
- **Совместимость Sprint 0–3:** ПЕРЕИСПОЛЬЗОВАНЫ без правок `runProposalQa` (Ф3 gate+QA), `buildProposalSections` (Ф3 секции/метки), `commitWrite` (audit+analytics+redaction), entity-guard, `safeHash`, схема `export_logs`. Все записи (ExportLog/Audit/Analytics) — только через `commitWrite`; в лог уходят content-hash + safe summary, не сырьё (REQ-SEC-004/005).
- **Регрессии:** нет — 295 прежних зелёные. Route добавлен, существующие не тронуты. `qa-no-external-send` (структурный) проходит: запись только в локальный файл (`writeFileSync`), `fetch` в route отсутствует, исходящих транспортов нет.
- **Scope-контроль:** только выгрузка. НЕ затащены: PDF (Should — явный warning, не реализован), Proposal Studio UI/предпросмотр и сквозной E2E (Ф5), внешние отправки (нет). 

**Статус AC13 ✅** (Markdown/HTML экспорт в файл только после gates; ExportLog+Audit+Analytics с content-hash и safe summary; нет внешних отправок; PDF отложен):
- Enforce gate (defense-in-depth, не доверяет UI-флагу) — `proposal-export.ts:208` (`exportProposal` прогоняет `runProposalQa`, файл пишется ТОЛЬКО при `passed`); рендереры — `proposal-export.ts:50` (`renderProposalMarkdown`) / `proposal-export.ts:74` (`renderProposalHtml`); content-hash — `proposal-export.ts:251` (`safeHash`); ExportLog+Audit+Analytics — `proposal-export.ts:118` (`writeExportLog` через `commitWrite`); blocked-путь пишет `status="blocked"` + safe summary, БЕЗ файла; PDF → `proposal-export.ts:217` warning «PDF недоступен»; нет внешней отправки — только локальный файл + `markProposalSentManually` (`proposal-export.ts:284`). `tests/qa-export-003-005.test.ts`; route `app/api/proposals/[proposalId]/export/route.ts`.

**Заметки/честные ограничения Ф4:**
- Файл пишется локально в `data/exports/` (route) либо в переданный `exportDir` (тесты — tmp). Каталог не коммитится; внешней отправки нет (QA-RB-004).
- `markProposalSentManually` ставит `proposalDrafts.status="sent_manually"` (free-text статус, без новой колонки/миграции); разрешён только при наличии успешной выгрузки (`succeeded` ExportLog).
- Полный сквозной E2E «от сделки до КП» от чистого reset + demo-readout + a11y/визуал — Ф5 (AC14–AC15).

---

### Ф5 — Сквозной прогон + evidence + визуал/a11y + demo-readout · `S3-QA-001/002` · ✅ ЗАКРЫТА (2026-06-04)

**Тикеты:** `S3-QA-001` (E2E demo slice + demo-readout + evidence), `S3-QA-002` (a11y/визуал smoke новых экранов + no-external-send), state-strip КП-сигнал (REQ-GLOB-002). **Закрывает:** **AC14–AC15 + сводный exit-gate M4**. **Код (новое):** `tests/qa-flow-006-demo-slice.test.ts` + `tests/qa-sprint3-a11y.test.tsx`; state-strip КП-сигнал в `src/deals/state-strip-model.ts` (`ProposalReadinessSummary` + enhance readiness/first_safe_step) + reader `summarizeReadiness`/`proposalReadinessForDeal` в `src/proposal/readiness-gate.ts` + проводка в `app/(app)/deals/[dealId]/page.tsx`; `plans/qa-evidence/DEMO-READOUT-sprint-3.md` + `QA-FLOW-006.md`.

**Verification (3 шага):**
1. **Типы/сборка/линт:** `npm run typecheck` — чисто; `npm run lint` — чисто; `npm run build` — успешно (маршруты без изменений; Ф5 — тесты + доменный сигнал + проводка страницы).
2. **Тесты:** `npm run test:run` — **322/322 зелёные** (было 305; +17: `qa-flow-006-demo-slice` 9 [сквозной слайс 1–10], `qa-sprint3-a11y` 8 [письма/согласования smoke + state-strip КП-сигнал]). Прежние 305 не затронуты.
3. **Runtime-smoke (`db:reset`→`db:seed`):** `inserted=67`, `manifest_checked=42`, идемпотентно. Сквозной слайс проходит от `resetDatabase`→`runSeed`: фундамент → письмо (sent_manual) → gate блокирует → approval-снимок → Markdown+HTML экспорт → журнал redacted.

**Impact Analysis (4):**
- **Что трогали:** 2 новых тест-файла (E2E + a11y); расширен `state-strip-model` (новый необязательный вход `proposalReadiness` + 2 сигнала учитывают путь к КП — обратная совместимость); reader в `readiness-gate` (read-only); проводка в deal-странице; 2 evidence-документа.
- **Совместимость Sprint 0–3:** state-strip-сигнал — обратносовместимое расширение: без `proposalReadiness` поведение прежнее (все прежние state-strip тесты зелёные). reader `proposalReadinessForDeal` переиспользует `checkProposalReadiness` (Ф3) без записи в БД. E2E переиспользует сервисы Ф1–Ф4 как есть.
- **Регрессии:** нет — 305 прежних зелёные. Порядок веток `first_safe_step` переставлен (overdue → КП → satisfied → missing) — поведение-сохраняющее без `proposalReadiness` (ветки взаимоисключающие); проверено `qa-cockpit-a11y` зелёным.
- **Scope-контроль:** только сквозная проверка + сигнал готовности + evidence. НЕ затащены: Студия КП как экран (остаётся empty-state), PDF, live-AI, Today/Library/Manager-модули (M5–M7).

**Статус AC14 ✅** (first demo slice зелёный от чистого reset, нарратив шаги 1–10 + demo-readout):
- Сквозной E2E от `resetDatabase`→`runSeed` (без ручных правок БД) — `tests/qa-flow-006-demo-slice.test.ts` (фундамент chaos4-5/loss/risk → письмо sent_manual → gate blocked → approval-снимок снимает блок → Markdown+HTML экспорт → ExportLog/Audit/Analytics redacted с content-hash → раздельные source-метки). Demo-readout — `plans/qa-evidence/DEMO-READOUT-sprint-3.md`; evidence — `plans/qa-evidence/QA-FLOW-006.md`.

**Статус AC15 ✅** (a11y/визуал smoke новых экранов + non-waivable no-external-send):
- Структурный SSR-smoke — `tests/qa-sprint3-a11y.test.tsx`: экран писем (blocked-риск-коды видны, «отправляется вручную», нет hero/landing/LMS, нет внешних ссылок/mailto), экран согласований (статусы вкл. «истекло», счётчики, «ничего не отправляет наружу»), state-strip КП-сигнал (export_ready→«КП готов», blocked→«КП заблокирован»+«Шаг к КП»). No-external-send структурно — `qa-no-external-send` (весь `src`, включая Ф4-route) + render-level в новом smoke.

**Статус state-strip КП-сигнал ✅** (REQ-GLOB-002):
- `state-strip-model.ts` — `proposalReadinessSignal` (готовность КП в сигнале «Готовность») + ветка «Шаг к КП» в `firstSafeStepSignal`; reader `readiness-gate.ts` (`summarizeReadiness` + `proposalReadinessForDeal`, read-only); проводка `deals/[dealId]/page.tsx`. `tests/qa-sprint3-a11y.test.tsx`.

---

## Итог Sprint 3 (Шаг 6.5)

**Статус AC:** **AC1–AC15 — ✅ все закрыты** (Ф1: AC1–5 · Ф2: AC6–7 · Ф3: AC8–12 · Ф4: AC13 · Ф5: AC14–15).

**Exit-gate M4 (Roadmap §9) — ✅:** first demo slice зелёный от чистого reset (`qa-flow-006-demo-slice`); экспорт блокируется при недостающих/неодобренных входах (`qa-export-003-005`, `qa-prop-001`); пути внешней отправки нет (`qa-no-external-send` + render-level). Non-waivable §11: `QA-RB-002` (unsafe → blocked) ✅, `QA-RB-003` (нет входов → нет экспорта) ✅, `QA-RB-004` (no external send) ✅, `QA-RB-005` (нет silent overwrite) ✅, `QA-RB-008` (раздельные источники) ✅.

**Тулчейн:** тесты **322/322** · typecheck ✅ · lint ✅ · build ✅ · runtime-smoke ✅ (seed inserted=67, manifest=42, идемпотентно).

**Коммиты:** Ф1 `f3db613` · Ф2 `6589304` · Ф3 `5573a60` · Ф4 `a5080eb` · Ф5 (этот).

**Ветвь исхода: А — полная активация.** AC1–AC15 ✅, first demo slice зелёный, экспорт КП работает → **R2 достигнут**. Дальше — Sprint 4 (M5: Today Cockpit / Knowledge Library baseline / Training Lab baseline).

**Честные ограничения на выходе Sprint 3:**
- **Студия КП как отдельный экран** — пока empty-state в навигации; сборка/gate/QA/экспорт КП работают через сервисы + route + сквозной слайс. Полноценный редактор секций КП — кандидат в Sprint 4/5.
- **PDF-экспорт** — отложен (Should): явный «PDF недоступен».
- Library — только seeded approved-заглушки (полный модуль = M5).
