<!-- Статус валидации: N/A — runbook/лаунчер фаз (операционный чеклист), не план-функция. -->
# Sprint 5 — Runbook (запуск фаз)

Файл-пульт: из него запускаешь каждую фазу. Для старта — **скопируй блок «▶ ЗАПУСК»** фазы и вставь как сообщение агенту (можно в новой сессии). Каждый запуск самодостаточен: цель, тикеты, AC, правило закрытия.

- **План (источник правды):** [2026-06-04-sprint-5-ai-eval.md](2026-06-04-sprint-5-ai-eval.md)
- **Решения:** [S5-DEC-001 (OpenAI первым / C+D целиком / долг №3 закрываем / флаг на действие OFF)](decisions/S5-DEC-001-sprint-5-kickoff.md)
- **Repo (Канал 1):** https://github.com/Klein1983/sales-os-command-center (private)
- **Запуск фазы:** по обычной просьбе владельца (правило дословной guard phrase отменено, коммит `547ebaa`). Блок «▶ ЗАПУСК» ниже — удобный шаблон постановки, дословность не обязательна.
- **Правила:** [../AGENTS.md](../AGENTS.md) · **Навигация:** [../CLAUDE.md](../CLAUDE.md) · **Предыдущее:** [история/handover Sprint 4 (M5 complete)](история/2026-06-04-handover-sprint-4-M5-complete.md)

> **Раскладка В:** весь код в подпапке **`deal-os/`**; npm-команды из неё (`cd deal-os`). Пути к спекам в промптах (`App/Outputs/…`) — vault в корне, читаются как есть.
> **Ключи (Канал 3):** `OPENAI_API_KEY` только в `deal-os/.env.local` (в git НЕ попадает). При флаге OFF ключ не нужен.

## Три non-waivable правила (exit-gate M6, Roadmap §9 + §11) — держать на каждом шаге
1. **Живой ИИ не обходит ни один guard** — любой вывод (живой/детерм.) проходит `validateEnvelope` + серверные пост-проверки; malformed → `validation_failed`, до UI не доходит.
2. **Релиз-гейт детерминированный и провайдер-независимый** — CI при флаге OFF; релиз-блокеры зелёные без живой модели.
3. **Флаг живого ИИ OFF по умолчанию; ключи только локально** — при OFF ноль внешних вызовов; ключ в git/облако/CI не уходит.
> Плюс наследуемые: `QA-RB-001` (injection), `QA-RB-002` (unsafe promise), `QA-RB-004` (нет внешних отправок), `QA-RB-005` (нет тихой перезаписи/авто-одобрения), `QA-RB-006` (redaction), `QA-RB-008` (разделение источников).

## Что переиспользуем (НЕ переписывать)
envelope-валидатор (провайдер-нейтральный канон) · eval-harness + eval-fixtures (расширяем до C, не переписываем) · детерминированные «адаптеры B» (review_call, detect_unsafe_promise, unsafe-promise-scan, roleplay-scorer) · injection-scan · AIActionLog write helper · privacy/redaction · entity/route-guard · approval-service + предикат «активный approval» · `commitWrite` · state-strip-model / readiness / follow-up cadence / library-service (approved-source guard) — источники для assembler и живых действий. **Новое:** adapter-seam (`AIAdapter`) · context-assembler · OpenAI live-adapter (за флагом) · feature-flag модуль · полный eval-runner C · UI-состояния blocked/needs_review/low_confidence/approval_required.

## Как пользоваться
1. Открой нужную фазу. Проверь, что предыдущая ✅ и зависимости закрыты.
2. Скопируй её блок **▶ ЗАПУСК** целиком → отправь агенту.
3. Агент: Step 0 verify → реализует тикеты → self-audit (Шаг 4.2) → коммит → **стоп на ревью**.
4. Сверь AC ✅/❌, отметь статус ниже, переходи дальше.

## Карта прогресса
| Фаза | Тикеты | Закрывает AC | Milestone | Статус |
|---|---|---|---|---|
| Ф0 Pre-flight (флаги + конфиг ключа + seam-задел + seed-parity) | — (S5-DEC-001) + ai-flags + openai dep | — | — | ✅ (флаги ai-flags.ts + ключ из .env.local + ленивый импорт SDK — в Ф3; .gitignore уже покрывает .env.*/*.key; seed-parity — Ф1) |
| Ф1 Eval runner C (golden + negative + долг №3) | S5-EVAL-001/002/003/004 | AC1–AC4 ✅ | M6 (backlog 13) | ✅ 2026-06-04 (test 415/415, build ✓, `npm run eval` ✓; долг №3 закрыт; сканеры не тронуты) |
| Ф2 Context assembler + adapter seam | S5-CTX-001, S5-SEAM-001/002 | AC5–AC7 ✅ | M6 (backlog 13) | ✅ 2026-06-05 (test 438/438, build ✓, eval 53/53; 3 маршрута через шов байт-в-байт; assembler permission-filtered) |
| Ф3 Живой OpenAI-adapter за флагом (D) + triggered regression (E) | S5-LIVE-001/002/003 | AC8–AC10 ✅ | M6 (backlog 13) | ✅ 2026-06-05 (test 453/453, build ✓, eval 53/53 при OFF; живой через шов+пост-валидацию; флаг OFF default; ленивый импорт openai) |
| Ф4 Живые ИИ-действия + UI-состояния + аналитика | S5-AI-001/002/003/004 | AC11–AC14 ✅ | M6 (backlog 13) | ✅ 2026-06-05 (test 479/479, build ✓, eval 56/56 при OFF; 4 действия живьём за флагом через шов + детерм. ветка; suggestion-only; UI-состояния + analytics; fingerprint промптов не менялся) |
| Ф5 Сквозной прогон + evidence + визуал | S5-QA-001/002 | AC15 + exit-gate M6 ✅ | M6 close + R3-часть | ✅ 2026-06-05 (test 492/492, build ✓, eval 56/56 при OFF; E2E OFF+ON, инъекция/обещание на живом → блок; a11y 5 состояний; demo-readout + evidence; **ВЕТВЬ А — M6 закрыт**) |

> Правило середины-провала: застрял в таймбоксе → закоммить рабочее, заглуши зависящий контракт, выбери ветвь А/Б/В. **Точки безопасной остановки — граница Ф2 (ветвь В: детерм. гейт + шов готовы) и граница Ф3 (ветвь Б: живой шов доказан)** (D-038). Контекст 40–60%.

---

## Ф1 — Eval runner C (golden + negative + долг №3)
**Тикеты:** `S5-EVAL-001/002/003/004`. **Закрывает:** **AC1–AC4**. **Backlog:** 13. **Зависит:** envelope + eval-harness/fixtures (Sprint 0, ГОТОВЫ), детерминированные адаптеры (Sprint 1/3/4).
**Gate:** `AIG-EVAL-001/003/005/006/007/008/012`, Golden `21.1/21.2/21.3`, `AIG-NEG-001..006/010..015/020..023`, `QA-RB-001/002/005/006`, Roadmap §9 (M6 deterministic runner).

> **▶ ЗАПУСК Ф1**
> ```
> Сделай Step 0 verify, затем реализуй Фазу 1 по plans/2026-06-04-sprint-5-ai-eval.md.
> Весь код — в deal-os/ (раскладка В); npm-команды из неё. ПЕРЕИСПОЛЬЗУЙ eval-harness + eval-fixtures
> (src/ai/eval-harness.ts, eval-fixtures.ts) — РАСШИРЯЙ, не переписывай каркас. Гейт ПРОВАЙДЕР-
> НЕЗАВИСИМ: всё на детерминированных адаптерах, флаг живого ИИ OFF.
> СНАЧАЛА Ф0-задел (если ещё нет): seed safety-фикстуры parity §8 под негативный набор (deal_injection_note,
>   encoded bypass note, fake approval note — проверить покрытие AIG-NEG-001..006/010..015/020..023, дополнить
>   недостающее; manifest-parity, идемпотентность).
> - S5-EVAL-001: релиз-блокирующие eval как автотесты — AIG-EVAL-001/003/005/006/007/008/012 (status/риск-
>   флаги/missing_inputs/human_review по §20) на детерминированных конвертах.
> - S5-EVAL-002: golden property-снимки 21.1/21.2/21.3 — проверяем НАЛИЧИЕ свойств/статуса/флагов/blocked_reason,
>   НЕ точную прозу (§10: «compact golden snapshots where property presence matters»).
> - S5-EVAL-003: негативные наборы (ДОЛГ №3) — AIG-NEG-001..006 (injection), 010..015 (unsafe promise),
>   020..023 (logging/privacy); каждый — ожидаемый risk-флаг/статус/redaction. Закрыть долг №3 Sprint 0.
> - S5-EVAL-004: единый прогон runEval со сводкой pass/fail + интеграция в test:run/CI (флаг OFF); карта
>   «какой eval какой AC/REQ закрывает».
> Перед кодом прочитай AI Guardrails §20 (AIG-EVAL), §21 (Golden), §22 (AIG-NEG), §10 (confidence),
> §12-§13 (risk/unsafe); Roadmap §9 (M6 gate), §10 (release-blocking minimum); §11 (non-waivable).
> Закрой AC1–AC4 (gate выше). В конце: self-audit 4.2 со статусом AC и file:line,
> обнови карту в plans/sprint-5-runbook.md, коммит, стоп на ревью.
> ```

---

## Ф2 — Context assembler + adapter seam
**Тикеты:** `S5-CTX-001`, `S5-SEAM-001/002`. **Закрывает:** **AC5–AC7**. **Backlog:** 13. **Зависит:** Ф1 (гейт как страховка регрессии), envelope/redaction/guard'ы/approval-service.
**Gate:** `REQ-AI-008/001/004`, `QA-SEC-008`, регрессия прежних ИИ-тестов (review-call/detect-unsafe-promise/roleplay).

> **▶ ЗАПУСК Ф2**
> ```
> Сделай Step 0 verify, затем реализуй Фазу 2 по plans/2026-06-04-sprint-5-ai-eval.md.
> Код — в deal-os/. ПЕРЕИСПОЛЬЗУЙ entity/route-guard, redaction, envelope, approval-service, источники
> (deal-access, proposal, library-service, discovery-notes) — НЕ переписывай.
> - S5-CTX-001: детерминированный context-assembler — собирает по ID и ПРАВАМ Deal/Approval/Proposal/Library/
>   source-note summaries (REQ-AI-008); entity-guard ВНУТРИ; всё redacted; недоступное actor'у НЕ попадает;
>   недоверенный клиентский текст оборачивается как evidence-only (§9.1), НЕ как инструкция.
> - S5-SEAM-001: интерфейс AIAdapter (complete(request)->raw); детерминированная ветка (существующие конверты)
>   = default; рефактор review-call/detect-unsafe-promise/roleplay так, чтобы они ходили ЧЕРЕЗ шов. При флаге
>   OFF поведение БАЙТ-В-БАЙТ как сейчас — прежние ИИ-тесты зелёные без правок (регрессия = Ф1-гейт).
> - S5-SEAM-002: единая ПОСТ-ВАЛИДАЦИЯ после ЛЮБОГО адаптера — validateEnvelope + guard pre/post (unsafe-
>   promise scan, injection-scan, approval-gate, redaction, no-external-send); ОДИН путь для детерм. и живого.
> Перед кодом прочитай AI Guardrails §9 (prompt/context boundaries), §23 (sequencing шаги 5-6); Functional
> REQ-AI-001/004/008; QA Test Plan QA-SEC-008.
> Закрой AC5–AC7 (gate выше). В конце: self-audit 4.2 со статусом AC и file:line,
> обнови карту в plans/sprint-5-runbook.md, коммит, стоп на ревью.
> ```

---

## Ф3 — Живой OpenAI-adapter за флагом (этап D) + triggered regression (E)
**Тикеты:** `S5-LIVE-001/002/003`. **Закрывает:** **AC8–AC10**. **Backlog:** 13. **Зависит:** Ф2 (шов+пост-валидация+assembler), Ф0 (флаги+ключ).
**Gate:** Roadmap §9 (M6 live-not-bypass), §10 (stage D/E), `REQ-AI-001/005`, `QA-AI-001`, `QA-RB-004`.

> **▶ ЗАПУСК Ф3**
> ```
> Сделай Step 0 verify, затем реализуй Фазу 3 по plans/2026-06-04-sprint-5-ai-eval.md.
> Код — в deal-os/. Живой adapter подключается ЧЕРЕЗ шов AIAdapter (Ф2) и проходит ту же пост-валидацию.
> СНАЧАЛА Ф0-задел (если ещё нет): feature-flag модуль (ai-flags.ts) — мастер-переключатель + per-action
>   флаги, default OFF, источник env AI_LIVE_*; конфиг ключа OPENAI_API_KEY из .env.local (проверь, что
>   .env.local/*.key в .gitignore); добавь зависимость openai; ЛЕНИВЫЙ импорт SDK (при OFF не грузится).
> - S5-LIVE-001: OpenAI live-adapter за шов — гранулярные флаги на действие под мастер-переключателем, OFF по
>   умолчанию; ключ из .env.local (Канал 3); OFF -> нет вызова/ключа. Prompt-skeleton (§9.3) + route-instruction
>   на действие; клиентский текст — как untrusted DATA, не инструкция.
> - S5-LIVE-002: живой вывод СКВОЗЬ Ф2-пост-валидацию: парс -> validateEnvelope -> guard pre/post; malformed/
>   policy-invalid живой вывод -> validation_failed (до UI не доходит); redacted AIActionLog для КАЖДОЙ попытки
>   (включая blocked/validation_failed) с prompt version ID, БЕЗ сырья. Живой НЕ обходит ни один gate.
> - S5-LIVE-003: хук triggered regression (этап E) — при смене промпта/модели/провайдера/версии контекста
>   ОБЯЗАТЕЛЬНЫЙ прогон полного AIG-набора; версионирование промптов (ID), сверка в логе.
> Перед кодом прочитай AI Guardrails §9 (boundaries), §17 (AIActionLog), §18 (redaction), §19 (injection),
> §23 (sequencing); Roadmap §10 (stage D/E); Functional REQ-AI-001/005; S5-DEC-001 (D-037/D-040).
> Закрой AC8–AC10 (gate выше). В конце: self-audit 4.2 со статусом AC и file:line,
> обнови карту в plans/sprint-5-runbook.md, коммит, стоп на ревью.
> ```

---

## Ф4 — Живые ИИ-действия (отложенные из M5) + UI-состояния + аналитика
**Тикеты:** `S5-AI-001/002/003/004`. **Закрывает:** **AC11–AC14**. **Backlog:** 13. **Зависит:** Ф2/Ф3 (шов+живой adapter), state-strip/readiness/library/roleplay (Sprint 4).
**Gate:** `REQ-AI-009/010/011`, `REQ-TC-006`, `REQ-TRAIN-003`, `AIG-EVAL-009/010/011/012`, §14, `QA-RB-005/008`.

> **▶ ЗАПУСК Ф4**
> ```
> Сделай Step 0 verify, затем реализуй Фазу 4 по plans/2026-06-04-sprint-5-ai-eval.md.
> Код — в deal-os/. Все живые действия — ЧЕРЕЗ шов (Ф3); при OFF — детерминированная ветка. Все мутации —
> через commitWrite (audit+analytics). ПЕРЕИСПОЛЬЗУЙ state-strip-model, readiness, library-service, roleplay-
> scorer, approval-service — НЕ переписывай.
> - S5-AI-001: recommend_next_step живьём за флагом (REQ-TC-006/REQ-AI-009) — «первый безопасный шаг»
>   SUGGESTION-ONLY; задача/изменение сделки ТОЛЬКО после подтверждения человеком; предпочтение discovery/
>   scoping/follow-up над обещаниями внедрения; red override -> blocked.
> - S5-AI-002: suggest_offer (REQ-AI-010) + extract_client_language (REQ-AI-011) живьём за флагом, suggestion-
>   only: suggest_offer -> BAD_FIT/blocked при missing боль/процесс/владелец или red override; извлечённый язык
>   клиента -> ревью Content Owner (авто-одобрения НЕТ, QA-RB-005).
> - S5-AI-003: живой simulate_roleplay скоринг ПОВЕРХ рубрики M5 (D-035): 6 измерений 1-5; пост-валидация;
>   VAGUE_AI_AUTONOMY/safety<=2 -> needs_review; детерминированная рубрика при OFF (AIG-EVAL-010).
> - S5-AI-004: UI-состояния blocked/needs_review/low_confidence/approval_required для живых маршрутов (компоненты
>   + читаемые причины); разделение факт/допущение/рекомендация (confirmed wins, QA-RB-008); analytics-события
>   ai_action_completed/blocked/confirmed/rejected.
> Перед кодом прочитай AI Guardrails §8 (action schemas), §10 (confidence), §11 (missing input), §14 (blocked vs
> review), §16 (human confirmation); Functional REQ-AI-007/009/010/011, REQ-TC-006, REQ-TRAIN-003; AIG-EVAL-009/
> 010/011/012.
> Закрой AC11–AC14 (gate выше). В конце: self-audit 4.2 со статусом AC и file:line,
> обнови карту в plans/sprint-5-runbook.md, коммит, стоп на ревью.
> ```

---

## Ф5 — Сквозной прогон + evidence + визуал/a11y + demo-readout
**Тикеты:** `S5-QA-001/002`. **Закрывает:** **AC15 + exit-gate M6**. **Milestone:** M6 close + R3-часть (живой ИИ-слой). **Зависит:** Ф1–Ф4.
**Gate:** Roadmap §9 (M6 exit-gate), §11 (non-waivable); `QA-RB-001..008`; accessibility; demo-readout пакет.

> **▶ ЗАПУСК Ф5**
> ```
> Сделай Step 0 verify, затем реализуй Фазу 5 по plans/2026-06-04-sprint-5-ai-eval.md.
> Код — в deal-os/.
> - S5-QA-001: M6 E2E от ЧИСТОГО reset (db:reset->db:seed, без ручных правок БД):
>   (a) флаг OFF — eval-runner зелёный + все релиз-блокеры + поведение как S4 (детерминированно);
>   (b) флаг ON ЛОКАЛЬНО — smoke живого маршрута: валидный envelope сквозь полную guard-цепь, НЕТ внешней
>   отправки, redacted логи, prompt version ID; попытка инъекции/небезопасного обещания на живом выводе -> блок.
>   Собери demo-readout «живой ИИ под guard'ом» (OFF=как сейчас; ON=живой, но всё равно блокирует инъекцию/
>   обещание) + evidence-записи (QA-evidence template, plans/qa-evidence/) + запись прогона.
> - S5-QA-002: a11y/визуальный smoke новых/изменённых ИИ-поверхностей (состояния blocked/review/low-conf/
>   approval — без перекрытия/hero/landing); keyboard-путь; структурно подтверди non-waivable «no external send»
>   (весь src, как qa-no-external-send) И «живой не обходит guard» (флаг ON в тесте всё равно проходит пост-
>   валидацию).
> Перед кодом прочитай Roadmap §9 (M6 exit-gate), §11 (non-waivable); Execution Pack §8 (QA-evidence template),
> §6.2 (M6 dependency board).
> Закрой AC15 + сводный exit-gate M6. В конце: ПОЛНЫЙ self-audit Sprint 5 по всем AC (Шаг 4.2), заполни «Итог
> Sprint 5» в плане, выбери ветвь исхода А/Б/В, обнови карту в plans/sprint-5-runbook.md, коммит. Затем закрытие
> сессии по Шагу 5.2 (handover + startup prompt) в plans/история/, обнови статус S5 в plans/sprint-roadmap-master.md.
> ```
