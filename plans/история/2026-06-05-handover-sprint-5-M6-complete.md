<!-- Статус валидации: N/A — handover/закрытие сессии (Шаг 5.2), не план-функция. -->
# Handover — Sprint 5 ПОЛНОСТЬЮ завершён (AC1–AC15, ветвь А, M6/R3-часть) · 2026-06-05

> Закрытие **полного** объёма Sprint 5 (M6 / R3 = живой ИИ-слой за флагом). Ф0–Ф5 закрыты.
> Предыдущее: [handover Sprint 4 (M5)](2026-06-04-handover-sprint-4-M5-complete.md).
> План-источник: [2026-06-04-sprint-5-ai-eval.md](../2026-06-04-sprint-5-ai-eval.md) · Runbook: [sprint-5-runbook.md](../sprint-5-runbook.md).

## Итог — что это значит
**Sprint 5 закрыт ПОЛНОСТЬЮ — все AC1–AC15 ✅, ветвь А (M6 закрыт, R3-часть достигнута).** Это переход
«ИИ-подделка по правилам» → **supervised живой ИИ под guard'ами**:
- **Живой OpenAI-adapter за рубильником, OFF по умолчанию.** Подключается через единый шов `AIAdapter`;
  на API уходит только permission-filtered + redacted контекст (context-assembler), сырьё — никогда.
  Ключ только локально (`.env.local`); при OFF — ноль внешних вызовов, ключ не нужен (ленивый импорт SDK).
- **Живой ИИ физически не обходит ни один guard.** Любой вывод (живой/детерминированный) проходит одну
  серверную пост-валидацию: схема §7.1 → инъекции → небезопасные обещания → согласования → редакция →
  «нет внешней отправки». Malformed/policy-invalid → `validation_failed`, до UI не доходит.
- **Релиз-гейт детерминированный и провайдер-независимый.** `npm run eval` (56) зелёный при OFF, без
  ключа/сети: release-blocking минимум + golden §21 + негативный набор §22 (долг №3 Sprint 0 закрыт).
- **8 ИИ-действий suggestion-only.** 4 новых в Ф4 (recommend_next_step, suggest_offer,
  extract_client_language, live roleplay) — всё «только предложение»; запись в домен — после подтверждения
  человеком; красный риск/missing-вход → blocked/BAD_FIT; язык клиента → ревью Content Owner (не авто-одобрение).
- **UI-состояния** blocked/approval_required/needs_review/low_confidence/suggested с читаемыми причинами,
  разделением факт/допущение/рекомендация (confirmed wins) и маркером «живой ИИ под guard'ом».

Три non-waivable правила M6 держатся; внешней отправки по-прежнему нет.

**Тулчейн (Ф5 close, от чистого reset):** typecheck ✅ · lint ✅ · test **492/492** (64 файла) · build ✅ ·
`npm run eval` **56/56** при флаге OFF · seed-smoke ✅ (`db:reset`→`db:seed`: inserted=81, manifest_checked=50, идемпотентно).
**Repo (Канал 1):** `Klein1983/sales-os-command-center` (private). Код — в `deal-os/` (раскладка В).

## Что сделано по фазам (коммиты на `main`)
| Фаза | Коммит | Закрывает | Содержимое |
|---|---|---|---|
| Ф1 Eval runner C | `93e688b` | AC1–AC4 | release-blocking eval + golden §21 + negative §22 (долг №3) + `npm run eval` |
| Ф2 Context assembler + seam | `6d8817c` | AC5–AC7 | assembler по правам + шов `AIAdapter` + единая пост-валидация |
| Ф3 Живой OpenAI-adapter за флагом | `47b658f` | AC8–AC10 | live-adapter за флагом + пост-валидация живого + triggered regression (E) |
| Ф4 Живые ИИ-действия + UI + аналитика | `8fed3d1` | AC11–AC14 | 4 действия suggestion-only + UI-состояния + analytics |
| **Ф5 Сквозной прогон + evidence** | **(этот коммит)** | **AC15 + exit-gate M6** | E2E OFF+ON + a11y 5 состояний + demo-readout + evidence + закрытие M6 |

## Состояние кода — что добавил Sprint 5 (в `deal-os/src/ai/`, если не указано иное)
- **Ф1:** `release-blocking.ts` (манифест) + eval-fixtures расширены; тесты `s5-eval-*`, `s5-golden-21`, `s5-neg-suite`.
- **Ф2:** `context-assembler.ts`, `adapter.ts` (шов), `post-validate.ts` (единая guard-цепь).
- **Ф3:** `ai-flags.ts` (флаги, OFF default), `openai-adapter.ts` (ленивый import), `live-runner.ts`,
  `prompt-registry.ts` (версии промптов), `regression-fingerprint.ts` (этап E).
- **Ф4:** `recommend-next-step.ts`, `suggest-offer.ts`, `extract-client-language.ts`, `live-action.ts`
  (единый живо-или-детерм. поток), `ai-analytics.ts` (телеметрия), `live-action-view-model.ts` +
  `live-action-view.tsx` (UI-состояния); `training/roleplay-service.ts` +`completeRoleplayLive`;
  манифест +AIG-EVAL-009/010/011.
- **Ф5:** тесты `s5-qa-001-e2e.test.ts`, `s5-qa-002-a11y.test.tsx`; evidence `QA-FLOW-008.md`,
  `QA-AI-A11Y-S5.md`, `DEMO-READOUT-sprint-5.md`.

## Переиспользовано (НЕ переписано)
envelope-валидатор · eval-harness/fixtures · детерминированные адаптеры (review_call/detect_unsafe_promise/
roleplay-scorer) · injection-scan · AIActionLog helper · privacy/redaction · entity/route-guard ·
approval-service + предикат «активный approval» · `commitWrite` · state-strip-model / readiness /
follow-up cadence / library-service.

## Корректировки по ходу (детали — в плане §Корректировки)
- **Step 0 (Ф4):** восстановлен зелёный typecheck — введён `EnvLike` вместо `NodeJS.ProcessEnv` в env-ридерах
  (Next.js делает `NODE_ENV` обязательным; тесты-литералы ломали typecheck; рантайм был зелёным). Чистая аннотация.
- **Ф4:** `turbopackIgnore`/`webpackIgnore` на ленивый `import("openai")` — bundled training-route стал тянуть
  live-runner→openai-adapter; build остаётся провайдер-независимым (пакет не в package.json, ставится локально).
- **Ф4:** телеметрия `ai_action_completed/blocked` для suggestion-only — лёгкий `recordAIActionEvent` (своя
  транзакция, как `logAIAction`); доменные мутации подтверждений — через `commitWrite`. Имена событий — канон спека.
- **Ф3:** `openai` НЕ в package.json (ленивый импорт); async-вариант шва `AsyncAIAdapter`.

## Точка входа для следующей сессии (startup prompt)
```
Прочитай CLAUDE.md и AGENTS.md, затем plans/sprint-roadmap-master.md и plans/история/
2026-06-05-handover-sprint-5-M6-complete.md. Sprint 5 / M6 закрыт ПОЛНОСТЬЮ (ветвь А). Дальше — Sprint 6 / M7
(R4 RC): Handoff Builder + Delivery-граница, Manager Desk (коучинг, REQ-TRAIN-006), audit/log UI,
unsaved-change recovery, error/retry экраны; QA-FLOW-008/011, QA-HAND-001..003, QA-MGR-001..005,
QA-AUDIT-006, QA-SHELL-005. Сделай kickoff Sprint 6 по методологии КвантЛаб (Step 0–3): закрой развилки,
напиши план+runbook, валидация. Код — в deal-os/. Живой ИИ-слой (шов+флаги+eval-гейт) уже готов —
переиспользуй, не переписывай. Реализация — по запуску фазы владельцем.
```

## Состояние на момент закрытия
- Все автотесты зелёные (492), сборка зелёная, eval-гейт зелёный при OFF, seed идемпотентен.
- Флаг живого ИИ OFF по умолчанию; для локального включения: `npm install openai` + `OPENAI_API_KEY` в `deal-os/.env.local`.
- Незакрытых развилок Sprint 5 нет. Долг №3 Sprint 0 закрыт (Ф1).
