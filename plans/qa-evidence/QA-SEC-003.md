<!-- Статус валидации: N/A — QA-evidence запись, не план-функция. -->
# QA Evidence — QA-SEC-003 · redaction секретов/PII до логов

| Поле | Значение |
|---|---|
| **QA-ID** | `QA-SEC-003` (+ `QA-RB-006`) |
| **Req IDs** | `REQ-SEC-003`, `REQ-AI-005` |
| **Закрывает AC** | `AC4` (Sprint 0) |
| **Дата прогона** | 2026-06-04 |
| **Build (commit)** | `6fb989b` |
| **Seed (name@version)** | `seed_run_phase8_v1` |
| **App version** | `0.1.0` |
| **Окружение** | node v22.22.0 · macOS (darwin 24.6) · команда: `vitest run` (из `deal-os/`) |
| **Исполнитель** | агент (роль QA Lead) |

## Шаги
1. От чистого reset + seed (включает `log_secret_fixture` — намеренный raw с RU-PII/секретами).
2. `vitest run tests/qa-rb-006.test.ts tests/qa-ai-001.test.ts` + smoke (SMOKE 3).
3. Проверить, что email/телефон/API-ключ/полный raw-блок маскируются до записи в AIActionLog/AuditLog.

## Ожидается
- `+7`-телефоны, кириллические ФИО по метке, email, токены (`sk-`, `ghp_`, `AKIA`, Bearer), длинные raw-блоки — замаскированы; обычные русские слова-метки сохранены.
- AIActionLog хранит redacted summary + hash, не сырьё (email/phone/API key в AI-логе → только redacted).

## Фактически
- `redact(log_secret_fixture.rawText)` → нет `+7 916 123-45-67`, нет `ivan.client@example.com`, нет `sk-live-…`, нет `ghp_…`; метки «Контакт клиента/почта/ключ интеграции» на месте.
- AIActionLog (`qa-ai-001`): source_context summary → `[phone redacted]`, risk evidence → `[secret redacted]`; `input_hash` = `sha256:…`; confidence как int.
- `qa-rb-006` **13/13**, `qa-ai-001` **6/6**, smoke SMOKE 3 зелёный.

## Результат
**PASS** — `seed-секрет редактируется до логов; AIActionLog redacted+hash; qa-rb-006 13/13.`

## Доказательства
- Smoke: `deal-os/tests/qa-rb-006.test.ts` (13/13), `deal-os/tests/qa-ai-001.test.ts` (6/6), `qa-smoke-003` SMOKE 3.
- Код: `deal-os/src/privacy/redaction.ts`, `hash.ts`; `deal-os/src/ai/ai-action-log.ts`.

## Заметки
- «кириллица» трактована как Cyrillic-safe-редакция (структурный PII + ФИО по метке), а не маскировка всего русского текста — иначе summary логов стали бы нечитаемы. Зафиксировано в плане §Корректировки Ф4.
