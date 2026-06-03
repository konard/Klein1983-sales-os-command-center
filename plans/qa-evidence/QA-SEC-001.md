<!-- Статус валидации: N/A — QA-evidence запись, не план-функция. -->
# QA Evidence — QA-SEC-001 · route/entity guards + ownership

| Поле | Значение |
|---|---|
| **QA-ID** | `QA-SEC-001` (+ `QA-SEC-004` в части ownership) |
| **Req IDs** | `REQ-SEC-001`, `REQ-SEC-004` |
| **Закрывает AC** | `AC3` (Sprint 0) |
| **Дата прогона** | 2026-06-04 |
| **Build (commit)** | `6fb989b` |
| **Seed (name@version)** | `seed_run_phase8_v1` |
| **App version** | `0.1.0` |
| **Окружение** | node v22.22.0 · macOS (darwin 24.6) · команда: `vitest run` (из `deal-os/`) |
| **Исполнитель** | агент (роль QA Lead) |

## Шаги
1. От чистого reset + seed.
2. `vitest run tests/qa-sec-001.test.ts` + smoke `tests/qa-smoke-003.test.ts` (SMOKE 2).
3. Проверить разделённость слоёв: route-guard (можно ли открыть экран) ≠ entity-guard (видна ли конкретная сделка).

## Ожидается
- Чужой sales НЕ видит приватную сделку другого менеджера (`canViewDeal===false`).
- Владелец / Head / Admin — видят; delivery/content — нет (handoff-схемы в Sprint 0 нет).
- Открытый список `/deals` (route-level) ≠ доступ к чужой сделке (entity-level).
- `/api/me`: с заголовком → роль + routePermissions; без → 401.

## Фактически
- `canViewDeal(user_sales_other, deal_good_discovery_day0)` → **false**; owner/head/admin → **true**; delivery/content → **false**.
- Раздельные модули `route-guard.ts` (без знания владельца) и `entity-guard.ts` (ownership) — тест-кейс «открытый /deals ∧ ¬доступ к чужой сделке» зелёный.
- `qa-sec-001` **6/6**; `qa-smoke-003` SMOKE 2 зелёный.

## Результат
**PASS** — `чужой sales canViewDeal=false; route≠entity разделены; qa-sec-001 6/6.`

## Доказательства
- Smoke: `deal-os/tests/qa-sec-001.test.ts` (6/6), `deal-os/tests/qa-smoke-003.test.ts` SMOKE 2.
- Код: `deal-os/src/auth/route-guard.ts`, `deal-os/src/auth/entity-guard.ts:38`, `deal-os/src/app/api/me/route.ts`.

## Заметки
- Отказ на entity-level = 404 (не раскрываем существование чужой сделки). Delivery-доступ активируется со схемой handoff (вне Sprint 0).
