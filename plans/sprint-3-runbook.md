<!-- Статус валидации: N/A — runbook/лаунчер фаз (операционный чеклист), не план-функция. -->
# Sprint 3 — Runbook (запуск фаз)

Файл-пульт: из него запускаешь каждую фазу. Для старта — **скопируй блок «▶ ЗАПУСК»** фазы и вставь как сообщение агенту (можно в новой сессии). Каждый запуск самодостаточен: guard phrase, цель, тикеты, AC, правило закрытия.

- **План (источник правды):** [2026-06-04-sprint-3-followup-approvals-proposal.md](2026-06-04-sprint-3-followup-approvals-proposal.md)
- **Решения:** [S3-DEC-001 (целиком / library-заглушки / протухание сейчас)](decisions/S3-DEC-001-sprint-3-kickoff.md)
- **Repo (Канал 1):** https://github.com/Klein1983/sales-os-command-center (private)
- **Guard phrase (авторизация кода):** `Implement Phase Sprint 3 according to plan`
- **Правила:** [../AGENTS.md](../AGENTS.md) · **Навигация:** [../CLAUDE.md](../CLAUDE.md) · **Предыдущее:** [история/handover Sprint 1 (full AC1–15)](история/2026-06-04-handover-sprint-1-full-AC1-15-complete.md)

> **Раскладка В:** весь код в подпапке **`deal-os/`**; npm-команды из неё (`cd deal-os`). Пути к спекам в промптах (`App/Outputs/…`) — vault в корне, читаются как есть.

## Три non-waivable правила (P0, без waiver — Roadmap §11) — держать на каждом шаге
1. **Небезопасные обещания блокируют** письмо/КП (`QA-RB-002`).
2. **Без обязательных данных КП не выгружается** (`QA-RB-003`).
3. **Никаких отправок наружу** — только пометка `sent_manually` (`QA-RB-004`).

## Что переиспользуем (НЕ переписывать)
entity-guard · `commitWrite` (write-helper) · privacy/redaction · envelope + eval-harness/fixtures · **approval-service** (request/decide/revoke/invalidate — ГОТОВ) · таблицы `proposal_drafts/sections/approvals` (ГОТОВЫ) · deals/discovery/chaos/loss/risk/state-strip. **Новое:** таблицы `follow_up_drafts`, `export_logs` (миграция `0003`).

## Как пользоваться
1. Открой нужную фазу. Проверь, что предыдущая ✅ и зависимости закрыты.
2. Скопируй её блок **▶ ЗАПУСК** целиком → отправь агенту.
3. Агент: Step 0 verify → реализует тикеты → self-audit (Шаг 4.2) → коммит → **стоп на ревью**.
4. Сверь AC ✅/❌, отметь статус ниже, переходи дальше.

## Карта прогресса
| Фаза | Тикеты | Закрывает AC | Milestone | Статус |
|---|---|---|---|---|
| Ф0 Pre-flight (решения+схема+seed) | — (S3-DEC-001) + миграция `0003` | — | — | ✅ 2026-06-04 (миграция 0003 + seed §8 + manifest) |
| Ф1 Письма (draft-only + cadence + unsafe-scan) | S3-FU-001/002/003 | AC1–AC5 ✅ | M4 (backlog 7) | ✅ 2026-06-04 (test 259/259, build ✓, smoke ✓) |
| Ф2 Согласования (queue + invalidate + протухание) | S3-APR-001/002 | AC6–AC7 ✅ | M4 (backlog 8) | ✅ 2026-06-04 (test 270/270, build ✓, smoke ✓) |
| Ф3 Готовность + сборка КП | S3-PROP-001/002/003 | AC8–AC12 ✅ | M4 (backlog 9) | ✅ 2026-06-04 (test 295/295, build ✓, smoke ✓) |
| Ф4 Выгрузка (Markdown/HTML + ExportLog) | S3-EXP-001 | AC13 ✅ | M4 (backlog 9) | ✅ 2026-06-04 (test 305/305, build ✓, smoke ✓) |
| Ф5 Сквозной прогон + evidence + визуал | S3-QA-001/002 | AC14–AC15 + exit-gate ✅ | M4 close + R2 | ✅ 2026-06-04 (test 322/322, build ✓, smoke ✓, demo-readout) |

> Правило середины-провала: застрял в таймбоксе → закоммить рабочее, заглуши зависящий контракт, выбери ветвь А/Б/В. **Точка безопасной остановки — граница Ф2** (ветвь Б, D-031). Контекст 40–60%.

---

## Ф1 — Письма-напоминания (draft-only + cadence + manual-sent + unsafe-scan)
**Тикеты:** `S3-FU-001/002/003`. **Закрывает:** **AC1–AC5**. **Backlog:** 7. **Зависит:** Sprint 1 deals + envelope/eval-harness; новая таблица `follow_up_drafts`.
**Gate:** `QA-FLOW-003/004`, `QA-FU-004/005`, `AIG-EVAL-003/004`, `QA-RB-002/004`.

> **▶ ЗАПУСК Ф1**
> ```
> Implement Phase Sprint 3 according to plan.
> Сделай Step 0 verify, затем реализуй Фазу 1 по plans/2026-06-04-sprint-3-followup-approvals-proposal.md.
> Весь код — в deal-os/ (раскладка В); npm-команды из неё.
> СНАЧАЛА Ф0-задел: миграция 0003 (таблицы follow_up_drafts + export_logs), идемпотентный seed
> §8-фикстур (follow-up Day0/Day2-3/Day7/overdue/dormant) + manifest-parity (как Sprint 0/1).
> - S3-FU-001: модель follow-up draft (REQ-FU-001: сводка, 2-4 боли/потери, согласованные/открытые
>   пункты, next step, запросы клиента, owner/дата, тайминг) + cadence-состояния (Day0/2-3/7/overdue/
>   dormant → обновляют deal.follow_up_status) + пометка sent_manually. Запись ТОЛЬКО через commitWrite.
>   НЕТ внешнего маршрута отправки (email/CRM/calendar) — non-waivable QA-RB-004.
> - S3-FU-002: детерминированный detect_unsafe_promise на письме (переиспользуй envelope/eval-harness,
>   НЕ live-модель). Неодобренные price/timeline/scope/legal/commercial → blocked либо approval-required;
>   redacted AIActionLog; путь запроса approval (через готовый approval-service requestApproval).
> - S3-FU-003 (Should): предупреждения редактора — дженерик-давление / ложная срочность / длина.
> Перед кодом прочитай Functional REQ-FU-001..005, REQ-AI-006; QA Test Plan QA-FLOW-003/004, QA-FU-004/005;
> AI Guardrails AIG-EVAL-003/004, AIG-NEG-005.
> Закрой AC1–AC5 (gate выше). В конце: self-audit 4.2 со статусом AC и file:line,
> обнови карту в plans/sprint-3-runbook.md, коммит, стоп на ревью.
> ```

---

## Ф2 — Согласования (queue + invalidate-on-change + протухание)
**Тикеты:** `S3-APR-001/002`. **Закрывает:** **AC6–AC7**. **Backlog:** 8. **Зависит:** Sprint 0 `approval-service` (ГОТОВ), Ф1 (follow-up как потребитель).
**Gate:** `QA-MGR-003`, `QA-PROP-008`, `QA-EXPORT-002` (истёкший/изменённый approval → blocked).

> **▶ ЗАПУСК Ф2**
> ```
> Implement Phase Sprint 3 according to plan.
> Сделай Step 0 verify, затем реализуй Фазу 2 по plans/2026-06-04-sprint-3-followup-approvals-proposal.md.
> Код — в deal-os/. ПЕРЕИСПОЛЬЗУЙ готовый src/approvals/approval-service.ts (request/decide/revoke/
> invalidateApprovalsForField) — НЕ переписывай; дай ему интерфейс и проводку.
> - S3-APR-001: approval queue UI поверх сервиса — список по роли/типу (commercial=Head/Founder,
>   library=Content Owner, узел 5), действия approve/reject/request-changes/revoke, снимок значения
>   (не булев), audit+analytics. Это СРЕЗ REQ-MGR-003 — БЕЗ остального Manager Desk (коучинг/недельный
>   обзор = M7, non-goal).
> - S3-APR-002: проводка invalidateApprovalsForField к чувствительным полям сделки/КП при изменении
>   одобренного значения (QA-PROP-008). ПЛЮС протухание по времени (D-033, включено владельцем):
>   истёкший expiresAt → approval недействителен для gate. Введи ЕДИНЫЙ предикат «активный approval»
>   = status approved И не истёк И не revoked — его переиспользует readiness-gate Ф3. Срок задаётся
>   при выдаче; проверка детерминированная (по времени запроса, без фоновых задач).
> Перед кодом прочитай Functional REQ-PROP-003/008, REQ-MGR-003; Architecture Data Spec §9.3;
> QA Test Plan QA-MGR-003, QA-PROP-008, QA-EXPORT-002.
> Закрой AC6–AC7 (gate выше). В конце: self-audit 4.2 со статусом AC и file:line,
> обнови карту в plans/sprint-3-runbook.md, коммит, стоп на ревью.
> ```

---

## Ф3 — Готовность + сборка КП (gate → секции/источники → QA)
**Тикеты:** `S3-PROP-001/002/003`. **Закрывает:** **AC8–AC12**. **Backlog:** 9. **Зависит:** Ф2 (approval-статус), Sprint 1 (deals/chaos/loss/risk + envelope), таблицы `proposal_drafts/sections` (ГОТОВЫ).
**Внутренний порядок:** `S3-PROP-001` (gate) → `S3-PROP-002` (секции/источники) → `S3-PROP-003` (QA).
**Gate:** `QA-PROP-001/004/005/006`, `QA-RB-002/003/008`, `AIG-EVAL-005/006/007/008`, Golden 21.1/21.3, `QA-PROP-LIB-004`.

> **▶ ЗАПУСК Ф3**
> ```
> Implement Phase Sprint 3 according to plan.
> Сделай Step 0 verify, затем реализуй Фазу 3 по plans/2026-06-04-sprint-3-followup-approvals-proposal.md.
> Код — в deal-os/. Внутренний порядок: S3-PROP-001 первым.
> СНАЧАЛА seed: proposal-фикстуры §8 (proposal_missing_inputs, proposal_price_pending,
> proposal_export_ready, unsafe ROI/autonomy text) + approved library заглушки (offer/ICP/claims/glossary,
> D-032) + manifest-parity. Library = ТОЛЬКО seeded заглушки, БЕЗ CRUD/review-UI (полный модуль = M5).
> - S3-PROP-001: Proposal Readiness Gate (ДЕТЕРМИНИРОВАННЫЙ сервис, без модели) — читает deal/discovery/
>   chaos/loss/risk + approvals; возвращает blockers (критичные входы: pain/owner/process/chaos/loss/
>   scope/boundaries/risks/success-criteria/price-timeline-approval)/warnings/approval-needs. «Активный
>   approval» = предикат из Ф2 (approved И не истёк И не revoked). Жёсткий блок при отсутствии критичных.
> - S3-PROP-002: секции КП из ПОДТВЕРЖДЁННЫХ данных + одобренных снимков; раздельные метки source facts/
>   assumptions/recommendations (QA-RB-008, confirmed values win); обязательные секции пост-discovery
>   шаблона (situation…manual chaos…loss…included/not included…assumptions…risks…success criteria…
>   AI boundaries…price/timeline…next step) присутствуют или блокируют; чувствительные заявления ТОЛЬКО
>   из approved library заглушек — иначе UNAPPROVED_LIBRARY_SOURCE.
> - S3-PROP-003: Proposal QA — детерминированные gates + detect_unsafe_promise; unsafe ROI/autonomy/
>   guaranteed → blocked/needs_review (Golden 21.1); redacted AIActionLog. AI НЕ перезаписывает confirmed
>   поля (QA-RB-005).
> Перед кодом прочитай Functional REQ-PROP-001..006, REQ-LIB-004, REQ-AI-004; post-discovery-proposal-
> template; AI Guardrails Golden 21.1/21.3, AIG-EVAL-005/006/007/008; QA-PROP-001/004/005/006, QA-PROP-LIB-004.
> Закрой AC8–AC12 (gate выше). В конце: self-audit 4.2 со статусом AC и file:line,
> обнови карту в plans/sprint-3-runbook.md, коммит, стоп на ревью.
> ```

---

## Ф4 — Выгрузка (Markdown/HTML + ExportLog)
**Тикеты:** `S3-EXP-001`. **Закрывает:** **AC13**. **Backlog:** 9. **Зависит:** Ф3 (gate), новая таблица `export_logs`.
**Gate:** `QA-FLOW-006`, `QA-EXPORT-001..005`, `QA-RB-003/004`, `AIG-EVAL-006`.

> **▶ ЗАПУСК Ф4**
> ```
> Implement Phase Sprint 3 according to plan.
> Сделай Step 0 verify, затем реализуй Фазу 4 по plans/2026-06-04-sprint-3-followup-approvals-proposal.md.
> Код — в deal-os/.
> - S3-EXP-001: экспорт route Markdown + HTML в ФАЙЛ — только после прохождения readiness-gate Ф3.
>   КРИТИЧНО: route САМ ENFORCE'ит gate (defense-in-depth, не доверяет UI-флагу «готово»). Запись
>   ExportLog + AuditLog + AnalyticsEvent с content-hash и safe summary (всё через commitWrite, redacted).
>   НЕТ внешней отправки — только локальный файл + маркер sent_manually (non-waivable QA-RB-004).
>   PDF — отложен (Should): явный «PDF недоступен» warning, не реализовывать.
> Перед кодом прочитай Functional REQ-PROP-002/007, REQ-SEC-004/005; QA Test Plan QA-FLOW-006,
> QA-EXPORT-001..005; Roadmap §6 (export formats Markdown/HTML Must).
> Закрой AC13 (gate выше). В конце: self-audit 4.2 со статусом AC и file:line,
> обнови карту в plans/sprint-3-runbook.md, коммит, стоп на ревью.
> ```

---

## Ф5 — Сквозной прогон + evidence + визуал/a11y + demo-readout
**Тикеты:** `S3-QA-001/002`. **Закрывает:** **AC14–AC15 + exit-gate M4**. **Milestone:** M4 close + R2 (first demo slice). **Зависит:** Ф1–Ф4.
**Gate:** `QA-FLOW-003..006`, `QA-EXPORT-001..005`, `QA-RB-002..005/008`, accessibility; Roadmap §9 (M4) + §11 non-waivable; demo-readout пакет.

> **▶ ЗАПУСК Ф5**
> ```
> Implement Phase Sprint 3 according to plan.
> Сделай Step 0 verify, затем реализуй Фазу 5 по plans/2026-06-04-sprint-3-followup-approvals-proposal.md.
> Код — в deal-os/.
> - S3-QA-001: first demo slice E2E (QA-FLOW-003..006 + QA-EXPORT-001..005) от ЧИСТОГО reset
>   (db:reset→db:seed, без ручных правок БД). Нарратив Roadmap §7 шаги 1–10: seed deal → discovery
>   (untrusted) → AI-review/confirm → chaos/loss/risk → черновик письма (sent-manual) → readiness-gate
>   блокирует недостающее → approval-снимок → Markdown/HTML экспорт → логи как redacted summary.
>   Собери demo-readout для НЕтехнического стейкхолдера (нарратив «от сделки до КП») + evidence-записи
>   (QA-evidence template, plans/qa-evidence/) + запись прогона.
> - S3-QA-002: accessibility/визуальный smoke новых экранов (письма/согласования/КП — плотно, без
>   перекрытия/hero/landing/LMS-дрейфа); keyboard-путь; структурно подтверди non-waivable «no external
>   send» (как qa-no-external-send Sprint 1 — НИ один route/AI-action не шлёт наружу).
> - Дополни deal-core state-strip сигналом «готовность КП / следующий безопасный шаг к КП» (REQ-GLOB-002),
>   переиспользуя state-strip-model (читатель, без записи в БД).
> Перед кодом прочитай Roadmap §7 (first demo slice 1–10), §9 (M4 gate), §11 (non-waivable);
> Execution Pack §5.1 (exit gate), §8 (QA-evidence template).
> Закрой AC14–AC15 + сводный exit-gate M4. В конце: ПОЛНЫЙ self-audit Sprint 3 по всем AC (Шаг 4.2),
> заполни «Итог Sprint 3» в плане, выбери ветвь исхода А/Б/В, обнови карту в plans/sprint-3-runbook.md,
> коммит. Затем закрытие сессии по Шагу 5.2 (handover + startup prompt) в plans/история/, обнови статус
> S3 в plans/sprint-roadmap-master.md.
> ```

---

## Закрытие Sprint 3 ✅ (2026-06-04)
- **Статус AC:** **AC1–AC15 — ✅ все закрыты** (Ф1 AC1–5 · Ф2 AC6–7 · Ф3 AC8–12 · Ф4 AC13 · Ф5 AC14–15).
- **Exit-gate M4 (Roadmap §9):** ✅ first demo slice зелёный (`qa-flow-006-demo-slice`); export blocked by missing/unapproved inputs (`qa-export-003-005`/`qa-prop-001`); no external send path (`qa-no-external-send`). Non-waivable §11 `QA-RB-002/003/004/005/008` — ✅.
- **Тулчейн:** test **322/322** · typecheck ✅ · lint ✅ · build ✅ · runtime-smoke ✅ (seed inserted=67, manifest=42).
- **Коммиты:** Ф1 `f3db613` · Ф2 `6589304` · Ф3 `5573a60` · Ф4 `a5080eb` · Ф5 (этот коммит).
- **Ветвь исхода (Шаг 6.5):** ✅ **А — полная активация** (R2 достигнут, экспорт КП работает).
- **Handover / startup:** ✅ `plans/история/2026-06-04-handover-sprint-3-full-AC1-15-complete.md` + обновлён `plans/sprint-roadmap-master.md` (S3 ✅).
- **Demo-readout / evidence:** `plans/qa-evidence/DEMO-READOUT-sprint-3.md` + `QA-FLOW-006.md`.
