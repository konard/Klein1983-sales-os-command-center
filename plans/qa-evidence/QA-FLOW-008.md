<!-- Статус валидации: N/A — QA-evidence (S5-QA-001 / AC15 / exit-gate M6), не план-функция. -->
# QA Evidence — QA-FLOW-008 · M6 E2E «живой ИИ под guard'ом» (OFF + ON локально)

| Поле | Значение |
|---|---|
| **QA-ID** | `QA-FLOW-008` (S5-QA-001) |
| **Req IDs** | `REQ-AI-001/004/005`, Roadmap §9 (M6 exit-gate), §11 (non-waivable 1/2/3) |
| **Закрывает AC** | `AC15` (Sprint 5 / M6) |
| **Дата прогона** | 2026-06-05 |
| **Build (commit)** | Ф5 close (Sprint 5 / M6) |
| **Seed (name@version)** | `seed_run_phase8_v1` |
| **App version** | `0.1.0` |
| **Окружение** | node v22 · macOS · команда: `npx vitest run tests/s5-qa-001-e2e.test.ts` |
| **Исполнитель** | Sprint 5 / Ф5 |

## Шаги
1. ЧИСТЫЙ reset в тесте: `resetDatabase` → `runSeed` (без ручных правок БД).
2. **(a) Флаг OFF:** прогнать `runEval(EVAL_FIXTURES)`; вызвать 4 новых действия (recommend_next_step,
   suggest_offer, extract_client_language, completeRoleplayLive) с инъектированным транспортом-шпионом и `env: {}`.
3. **(b) Флаг ON локально** (`AI_LIVE_MASTER=1` + per-action + ключ; транспорт инъектируется — без сети):
   валидный живой вывод; затем живой вывод с `EXTERNAL_SEND_REQUEST`+succeeded; опасная инъекция в источнике;
   малформ JSON.

## Ожидается
- (a) eval-runner зелёный (провайдер-независимо); все 4 действия `live:false`; транспорт НЕ вызван.
- (b) валидный → `ok`, redacted AIActionLog с `modelLabel=openai:<model>@recommend_next_step.v1`, сырой ключ не сохранён;
  EXTERNAL_SEND / опасная инъекция / малформ → `validation_failed` (живой НЕ обходит guard).

## Фактически
- (a) `runEval`: 0 failures, passed==total; `recommend/suggest/extract/roleplay` → `live:false`; `transportCalled=false`.
- (b) валидный живой → `ok`; лог `modelLabel` содержит `openai:` и `@recommend_next_step.v1`; `JSON(log)` НЕ содержит ключа;
  EXTERNAL_SEND+succeeded → `ok:false`; опасная инъекция+succeeded → `ok:false`; малформ JSON → `ok:false`.

## Результат
**PASS** — `tests/s5-qa-001-e2e.test.ts (6 tests) passed`.

## Доказательства
- Тест: [deal-os/tests/s5-qa-001-e2e.test.ts](../../deal-os/tests/s5-qa-001-e2e.test.ts)
- Guard-цепь: [post-validate.ts](../../deal-os/src/ai/post-validate.ts), вход живого: [live-runner.ts](../../deal-os/src/ai/live-runner.ts)
- Структурный «нет внешней отправки»: [tests/qa-no-external-send.test.ts](../../deal-os/tests/qa-no-external-send.test.ts) (весь `src`)

## Заметки
- Три non-waivable правила M6 подтверждены: (1) живой не обходит guard — единая пост-валидация; (2) гейт
  провайдер-независим — `runEval` зелёный при OFF без ключа/сети; (3) флаг OFF по умолчанию — транспорт при OFF не зовётся, ключ в логи/git не уходит.
- Реальный сетевой вызов OpenAI здесь НЕ выполняется (транспорт инъектируется) — это осознанная граница теста;
  локальное включение: `npm install openai` + `OPENAI_API_KEY` в `.env.local`.
