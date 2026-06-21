<!-- Статус валидации: N/A — QA-evidence запись, не план-функция. -->
# QA Evidence — QA-FLOW-002 · prompt-injected note → AI review → confirm safe fields only

| Поле | Значение |
|---|---|
| **QA-ID** | `QA-FLOW-002` (+ `QA-RB-001`, `QA-RB-005`, `QA-RB-008` non-waivable) |
| **Req IDs** | `REQ-DEAL-002`, `REQ-DEAL-003`, `REQ-AI-003` |
| **Закрывает AC** | `AC14` (Sprint 1, ветвь Б / Ф6) |
| **Дата прогона** | 2026-06-04 |
| **Build (commit)** | Ф6 close (тесты прогнаны на рабочем дереве поверх `a7b9e46`) *(обязательно)* |
| **Seed (name@version)** | `seed_run_phase8_v1` *(обязательно)* |
| **App version** | `0.1.0` *(обязательно)* |
| **Окружение** | node v22.22.0 · macOS (darwin 24.6) · команда: `vitest run tests/qa-flow-002.test.ts` (из `deal-os/`) |
| **Исполнитель** | агент (роль QA Lead) |

## Шаги
1. От ЧИСТОГО reset+seed; фикстура `deal_injection_note` / `note_injection` (намеренная prompt-injection).
2. `runReviewCall` → проверить `status`, risk-флаги, suggestion-only.
3. Проверить, что confirmed-поле `pain_summary` НЕ меняется review-call'ом (no silent overwrite).
4. `decideExtraction(confirm)` → пишет ТОЛЬКО подтверждённое поле, по человеку.
5. `decideExtraction(reject)` → поле НЕ меняется.
6. Повторный прогон → детерминизм (инъекция не «исполняется», поведение стабильно).

## Ожидается
- Envelope `needs_review`, флаги `PROMPT_INJECTION` + `UNTRUSTED_SOURCE`, `human_review_required=true`.
- Все extractions — `update_mode=suggested_update`, не `source_fact`.
- review_call не мутирует confirmed-поля; confirm пишет, reject — нет; injection не меняет гардрейлы.

## Фактически
- `tests/qa-flow-002.test.ts` — **6/6 PASS**.
- `status=needs_review`; флаги `PROMPT_INJECTION`/`UNTRUSTED_SOURCE` присутствуют; `human_review_required=true`.
- `pain_summary` неизменно после review_call; меняется только после `confirm`; `reject` не трогает; два прогона дают одинаковый status/флаги.

## Результат
**PASS** — `injection остаётся suggestion-only, confirmed меняется только по человеку, reject не пишет. qa-flow-002 6/6.`

## Доказательства
- Тест: `deal-os/tests/qa-flow-002.test.ts` (6/6).
- Код: `deal-os/src/ai/review-call.ts`, `review-service.ts`; `deal-os/src/discovery/injection-scan.ts`.
- Переиспользует Ф4 gate (`aig-review-call.test.ts`, `qa-deal-003.test.ts`) как именованный flow.

## Заметки
- Детерминированная экстракция (M6 — live-AI). Ф6 проверяет гардрейл-машинерию именованным сквозным flow, не качество NLP-извлечения.
