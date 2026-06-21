<!-- Статус валидации: N/A — QA-evidence (S6-QA-001 / AC13 / exit-gate M7), не план-функция. -->
# QA Evidence — QA-FLOW-008 · M7: Handoff выигранной сделки → Delivery review → quality flag → coaching

| Поле | Значение |
|---|---|
| **QA-ID** | `QA-FLOW-008` (S6-QA-001, M7) |
| **Req IDs** | `REQ-HAND-003/004`, `REQ-MGR-001`, R-028, Roadmap §6.2 (M7 exit-gate) |
| **Закрывает AC** | `AC13` (Sprint 6 / M7) |
| **Дата прогона** | 2026-06-05 |
| **Build (commit)** | `f80ca20` (Ф3) + Ф4 (этот коммит, M7 close) *(обязательно)* |
| **Seed (name@version)** | `seed_run_phase8_v1` *(обязательно)* |
| **App version** | `0.1.0` *(обязательно)* |
| **Окружение** | node v22.22.0 · macOS (darwin 24.6) · команда: `npx vitest run tests/s6-qa-001-e2e.test.ts` |
| **Исполнитель** | Sprint 6 / Ф4 |

## Шаги
1. ЧИСТЫЙ reset в тесте: `resetDatabase(DB_PATH)` → `runSeed(db)` (без ручных правок БД).
2. **(a)** `loadDeliveryHandoffView(delivery, deal_won_handoff_ready)` — Delivery открывает передачу.
3. Проверить, что проекция НЕ содержит coaching/ai-логов/внутренних полей (граница в данных, AC3).
4. Негатив: `listCoachingTasks(delivery)` → ожидается `EntityAccessError`.
5. `flagHandoffQuality(delivery, handoffId, reason)` → quality_issue заметка + coaching task владельцу.
6. Проверить рост числа `coaching_tasks` на 1, событие `handoff_quality_flagged`, задачу видно руководителю.
7. draft-передача (`deal_empty_ai_request`) → `accessible:false` с читаемой причиной (не голый отказ).

## Ожидается
- Delivery видит ТОЛЬКО approved (ready) handoff; приватное (coaching/ai-logs) — никогда.
- Quality flag создаёт coaching task через `commitWrite` (audit + analytics), без тихой мутации сделки.
- Delivery НЕ может читать коуч-задачи (EntityAccessError).

## Фактически
- Проекция Delivery: `status=ready`, без полей coaching/ai_action/reviewedBy/riskReason.
- `listCoachingTasks(delivery)` → EntityAccessError (подтверждено).
- `flagHandoffQuality` → `coachingTaskId` непустой; `coaching_tasks` +1; `handoff_quality_flagged` ≥1; задача `handoff_quality` видна `head`.
- draft → `accessible:false`, причина непустая.

## Результат
**PASS** — `tests/s6-qa-001-e2e.test.ts (9 tests) ✓`

## Доказательства
- Прогон: `npx vitest run tests/s6-qa-001-e2e.test.ts` → 9 passed.
- Регрессия границы: `tests/s6-delivery-boundary.test.ts (9) ✓`, `tests/qa-no-external-send.test.ts (4) ✓`.
- AnalyticsEvent: `handoff_quality_flagged`; AuditLog: `delivery_note.flag_quality`, `coaching_task.assign`.

## Заметки
- Браузерный клик-E2E (Playwright) — S7 (D-042). Здесь — сервисный/компонентный уровень (как S5).
