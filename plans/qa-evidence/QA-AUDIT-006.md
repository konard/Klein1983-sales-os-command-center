<!-- Статус валидации: N/A — QA-evidence (S6-HARD-001 / AC9), не план-функция. -->
# QA Evidence — QA-AUDIT-006 · журнал аудита/ИИ: отредактированные сводки, permission-filtered

| Поле | Значение |
|---|---|
| **QA-ID** | `QA-AUDIT-006` / `QA-RB-006` (S6-HARD-001) |
| **Req IDs** | `REQ-SEC-006`, `REQ-SEC-003`, `REQ-AI-005` |
| **Закрывает AC** | `AC9` (Sprint 6 / M7) |
| **Дата прогона** | 2026-06-05 |
| **Build (commit)** | `f80ca20` (Ф3) *(обязательно)* |
| **Seed (name@version)** | `seed_run_phase8_v1` *(обязательно)* |
| **App version** | `0.1.0` *(обязательно)* |
| **Окружение** | node v22.22.0 · macOS · команда: `npx vitest run tests/s6-audit-log.test.ts tests/s6-audit-ui.test.tsx` |
| **Исполнитель** | Sprint 6 / Ф3 |

## Шаги
1. ЧИСТЫЙ reset → seed; сгенерировать реальные записи Ф1/Ф2 через сервисы (`managerAssignCoaching`, `markHandoffReady`).
2. `buildAuditLogView` для ролей: head/admin (all), sales (own), content_owner (library), delivery (none).
3. Вставить сырой секрет/почту в строку `audit_logs`/`ai_action_logs` и проверить маскирование в проекции.
4. Проверить, что `SafeAiEntry` не содержит поля сырого ввода (только output-сводка/статус/риск/сущность).

## Ожидается
- Delivery → `accessible:false` (приватные логи закрыты — QA-RB-006).
- head/admin видят реальные `handoff.mark_ready` + `coaching_task.assign`; sales — только свои.
- Сырьё (sk-…, email) маскируется (`[secret redacted]`/`[email redacted]`); сырой ввод не отдаётся.

## Фактически
- Объём по правам подтверждён (`auditScopeFor`: all/own/library/none).
- Секрет/почта замаскированы в UI-проекции; `SafeAiEntry` структурно без `inputSummary`/`inputHash`.

## Результат
**PASS** — `tests/s6-audit-log.test.ts (9) ✓`, `tests/s6-audit-ui.test.tsx (3) ✓`.

## Доказательства
- Прогон: 12 тестов passed. Глобальный redaction-контракт: `tests/qa-rb-*`, `src/privacy/redaction.ts`.

## Заметки
- Маршрут `/audit` + `/api/audit` режутся route-guard'ом (delivery → notFound) и сервисом (scope none).
