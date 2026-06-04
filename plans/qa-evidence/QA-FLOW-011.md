<!-- Статус валидации: N/A — QA-evidence (S6-QA-001 / AC13 / exit-gate M7), не план-функция. -->
# QA Evidence — QA-FLOW-011 · M7: недельный обзор менеджера — метрика→действие, не-надзор

| Поле | Значение |
|---|---|
| **QA-ID** | `QA-FLOW-011` (S6-QA-001, M7) |
| **Req IDs** | `REQ-MGR-001/002/005`, R-017, Roadmap §6.2 (M7 exit-gate) |
| **Закрывает AC** | `AC13` (Sprint 6 / M7) |
| **Дата прогона** | 2026-06-05 |
| **Build (commit)** | `f80ca20` (Ф3) + Ф4 (этот коммит, M7 close) *(обязательно)* |
| **Seed (name@version)** | `seed_run_phase8_v1` *(обязательно)* |
| **App version** | `0.1.0` *(обязательно)* |
| **Окружение** | node v22.22.0 · macOS (darwin 24.6) · команда: `npx vitest run tests/s6-qa-001-e2e.test.ts` |
| **Исполнитель** | Sprint 6 / Ф4 |

## Шаги
1. ЧИСТЫЙ reset → seed в тесте.
2. `buildManagerReview(head, now)` — собрать недельный обзор.
3. Проверить, что КАЖДАЯ метрика несёт `action.href` + `action.label` (нет vanity).
4. `reviewFramingIssues(metrics)` → ожидается `[]` (нет surveillance-формулировок).
5. `buildManagerReview(sales)` → `accessible:false` (permission-limited).

## Ожидается
- Каждая метрика ведёт к конкретному действию (drill/approval/deal review/coaching/library).
- Кадрирование — коучинговое, не надзорное (нет «контроль/слежка/слабый/штраф»).
- Обзор доступен только leadership/admin.

## Фактически
- `metrics.length > 0`, у всех `action.href`/`action.label` непустые.
- `reviewFramingIssues` → `[]`.
- `sales` → `accessible:false`.

## Результат
**PASS** — `tests/s6-qa-001-e2e.test.ts` (блок «недельный обзор») ✓; UI: `tests/s6-manager-ui.test.tsx (4) ✓`.

## Доказательства
- Прогон: `npx vitest run tests/s6-qa-001-e2e.test.ts tests/s6-manager.test.ts tests/s6-manager-ui.test.tsx`.
- Контент-аудит non-surveillance: `reviewFramingIssues`/`framingIssues` (s6-manager.test.ts).

## Заметки
- Полный коучинг-цикл сверх Must-lite — пост-пилот (канон).
