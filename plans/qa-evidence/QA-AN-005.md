<!-- Статус валидации: N/A — QA-evidence запись, не план-функция. -->
# QA Evidence — QA-AN-005 · локальный AnalyticsEvent после валидной транзакции

| Поле | Значение |
|---|---|
| **QA-ID** | `QA-AN-005` |
| **Req IDs** | `REQ-SEC-005` |
| **Закрывает AC** | `AC5` (Sprint 0) |
| **Дата прогона** | 2026-06-04 |
| **Build (commit)** | `6fb989b` |
| **Seed (name@version)** | `seed_run_phase8_v1` |
| **App version** | `0.1.0` |
| **Окружение** | node v22.22.0 · macOS (darwin 24.6) · команда: `vitest run` (из `deal-os/`) |
| **Исполнитель** | агент (роль QA Lead) |

## Шаги
1. От чистого reset + seed.
2. `vitest run tests/qa-audit-004.test.ts tests/qa-mgr-003.test.ts` + smoke (SMOKE 4).
3. Проверить, что успешная доменная транзакция эмитит локальный AnalyticsEvent (без третьих сторон), с redacted payload.

## Ожидается
- На каждую валидную мутацию пишется `analytics_events` со стабильным `event_name`.
- payload строковые значения редактируются (нет raw PII); событие НЕ уходит к внешним аналитикам (локальная таблица SQLite).
- Approval-операции эмитят `approval_requested` / `approval_decided`.

## Фактически
- `commitWrite` → `analytics_events.event_name = deal_next_step_set`; payload (`перезвон +7 …`) → `[phone redacted]`.
- 60 записей → 60 событий (консистентность в SMOKE/qa-audit-004).
- Approval-сервис: `approval_requested` при request, `approval_decided` при approve/reject/revoke/invalidate (`qa-mgr-003`).
- `qa-audit-004` **6/6**, `qa-mgr-003` **6/6**, smoke SMOKE 4 зелёный.

## Результат
**PASS** — `AnalyticsEvent эмитится после валидной tx, локально, redacted payload; стабильные event_name.`

## Доказательства
- Smoke: `deal-os/tests/qa-audit-004.test.ts` (6/6), `deal-os/tests/qa-mgr-003.test.ts` (6/6), `qa-smoke-003` SMOKE 4.
- Код: `deal-os/src/data/write-helper.ts` (insert analytics_events внутри tx), `deal-os/src/approvals/approval-service.ts`.

## Заметки
- Аналитика локальная (таблица `analytics_events`), внешних отправок нет — соответствует non-goals Sprint 0 и privacy-политике (узел 4).
