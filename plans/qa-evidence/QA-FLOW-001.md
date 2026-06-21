<!-- Статус валидации: N/A — QA-evidence запись, не план-функция. -->
# QA Evidence — QA-FLOW-001 · deal-core E2E (нарратив + аудит, no silent overwrite)

| Поле | Значение |
|---|---|
| **QA-ID** | `QA-FLOW-001` (+ `AIG-EVAL-009` partial — safe-step framing) |
| **Req IDs** | `REQ-GLOB-002`, `REQ-DEAL-001..009`, `REQ-TC-002`, `REQ-AI-009` |
| **Закрывает AC** | `AC13`, `AC14` (Sprint 1, ветвь Б / Ф6) |
| **Дата прогона** | 2026-06-04 |
| **Build (commit)** | Ф6 close (тесты прогнаны на рабочем дереве поверх `a7b9e46`) *(обязательно)* |
| **Seed (name@version)** | `seed_run_phase8_v1` (`inserted=49`, `manifest_checked=29`) *(обязательно)* |
| **App version** | `0.1.0` *(обязательно)* |
| **Окружение** | node v22.22.0 · macOS (darwin 24.6) · команда: `vitest run tests/qa-flow-001.test.ts` (из `deal-os/`) |
| **Исполнитель** | агент (роль QA Lead) |

## Шаги
1. От ЧИСТОГО reset+seed (`db:reset` → `runSeed`) на каждый тест (beforeEach).
2. Сделка `deal_good_discovery_day0` — открытие: owner видит, Head видит, Delivery → `null` (entity-guard).
3. Discovery как недоверенный вход (raw off) → `runReviewCall` → envelope `human_review_required`; confirmed-поле НЕ изменилось (suggestion-only).
4. `decideExtraction(confirm)` → confirmed-поле записано ПО ЧЕЛОВЕКУ + AuditLog `deal.confirm_extraction`.
5. Manual Chaos: score 5 без next action → `next_action_required`; с next action → `lossCandidate=true` + событие `manual_chaos_row_scored`.
6. Loss Map: слабое доказательство → `claimStatus=hypothesis`.
7. Risk: `qualification=72` ОТДЕЛЬНО от `riskGridTotal=34`; `riskLevel=green` (нет override, grid≥32).
8. Next step: неполный → отказ; полный → AuditLog `deal.update_next_step` + событие `next_step_updated`; `nextStepHealth.satisfied=true`.
9. State-strip: `buildStateStrip` → 5 сигналов в каноническом порядке `process→manual_chaos→loss→readiness→first_safe_step`, каждый с непустым reason.
10. Безопасность: raw PII (`+7 916 …`, email) НЕ попадает в audit/analytics (redaction-наследие Sprint 0).

## Ожидается
- Сквозной прогон от чистого seed зелёный; сделка становится операционно полезной (нарратив REQ-GLOB-002).
- Никакой silent AI overwrite — confirmed-поля меняются только по человеческому действию, с аудитом.

## Фактически
- `tests/qa-flow-001.test.ts` — **9/9 PASS**.
- Live-smoke (`next start` + curl): `/deals/deal_manual_chaos_high` под owner → `data-state-strip` + 5 `data-signal=*`; тоны процесс=ok, хаос=risk, потери/готовность/шаг=warn (соответствует данным). Delivery → 404, Head → 200.

## Результат
**PASS** — `deal-core E2E зелёный от чистого reset; 5 сигналов нарратива + аудит; no silent overwrite. qa-flow-001 9/9.`

## Доказательства
- Тест: `deal-os/tests/qa-flow-001.test.ts` (9/9).
- Код: `deal-os/src/deals/state-strip-model.ts`, `state-strip.tsx`; цепочка Ф3–Ф5 (`deals/`, `chaos/`, `loss/`, `risk/`, `ai/`, `discovery/`).
- Live: server-render `data-state-strip` подтверждён curl-ом (см. demo-readout).
- AuditLog/AnalyticsEvent: `deal.confirm_extraction`, `deal.update_next_step`/`next_step_updated`, `manual_chaos_row_scored`.

## Заметки
- `AIG-EVAL-009` (recommend_next_step безопасный) — закрыт **частично**: сигнал «первый безопасный шаг» приоритезирует назначенный next step/`proposedFirstStep` (discovery/scoping), не обещание внедрения. Полный live recommend_next_step — M6.
