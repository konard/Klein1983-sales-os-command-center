<!-- Статус валидации: N/A — QA-evidence запись, не план-функция. -->
# QA Evidence — QA-AUDIT-004 · AuditLog после валидной транзакции, без raw PII

| Поле | Значение |
|---|---|
| **QA-ID** | `QA-AUDIT-004` |
| **Req IDs** | `REQ-SEC-004` |
| **Закрывает AC** | `AC5` (Sprint 0) |
| **Дата прогона** | 2026-06-04 |
| **Build (commit)** | `6fb989b` |
| **Seed (name@version)** | `seed_run_phase8_v1` |
| **App version** | `0.1.0` |
| **Окружение** | node v22.22.0 · macOS (darwin 24.6) · команда: `vitest run` (из `deal-os/`) |
| **Исполнитель** | агент (роль QA Lead) |

## Шаги
1. От чистого reset + seed.
2. `vitest run tests/qa-audit-004.test.ts` + smoke (SMOKE 4).
3. Проверить порядок validate→redact→tx→log, атомарность отката, отсутствие raw PII, PRAGMA конкуренции.

## Ожидается
- Успешная мутация: домен изменён, AuditLog записан с redacted summary (нет `+7`/email/`sk-live`).
- Бросок в mutate → откат: ни мутации, ни AuditLog, ни AnalyticsEvent. Бросок в validate → 0 логов.
- PRAGMA: WAL + busy_timeout + foreign_keys; серия записей одним соединением консистентна; второе соединение пишет под busy_timeout без `SQLITE_BUSY`.

## Фактически
- Успех: `deals.next_step` обновлён; AuditLog `new_value_summary` содержит `[phone redacted]`/`[email redacted]`, нет сырого PII.
- Откат: бросок в mutate → 0 строк в audit_logs/analytics_events; next_step не изменён. Бросок в validate → 0 логов.
- PRAGMA: `journal_mode=wal`, `busy_timeout>0`, `foreign_keys=1`; 60 записей → 60 audit/60 analytics; второе соединение записало `ev_second_conn`.
- `qa-audit-004` **6/6**, smoke SMOKE 4 зелёный.

## Результат
**PASS** — `AuditLog только после валидной tx; нет raw PII; WAL+busy_timeout; qa-audit-004 6/6.`

## Доказательства
- Smoke: `deal-os/tests/qa-audit-004.test.ts` (6/6), `qa-smoke-003` SMOKE 4.
- Код: `deal-os/src/data/write-helper.ts` (порядок validate→redact→tx{mutate→audit→analytics}), `deal-os/src/db/client.ts` (PRAGMA).
- AuditLog ID: генерируется `randomUUID()` на запись (см. `write-helper.ts`).

## Заметки
- mutate + оба лога в ОДНОЙ транзакции (атомарность ≥ требования «лог после валидной tx»): при откате домена откатываются и логи. Реальная внутрипроцессная гонка невозможна (один синхронный writer = мера «одно соединение»).
