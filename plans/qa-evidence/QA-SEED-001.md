<!-- Статус валидации: N/A — QA-evidence запись, не план-функция. -->
# QA Evidence — QA-SEED-001 · идемпотентный seed от чистого reset

| Поле | Значение |
|---|---|
| **QA-ID** | `QA-SEED-001` |
| **Req IDs** | `REQ-ADM-002`, `REQ-DATA-001` |
| **Закрывает AC** | `AC2` (Sprint 0) |
| **Дата прогона** | 2026-06-04 |
| **Build (commit)** | `6fb989b` *(тестируемый код фундамента; smoke-сюита `qa-smoke-003` коммитится в фазе Ф6)* |
| **Seed (name@version)** | `seed_run_phase8_v1` |
| **App version** | `0.1.0` |
| **Окружение** | node v22.22.0 · macOS (darwin 24.6) · команды: `npm run db:reset`, `npm run db:seed` ×2, `vitest run` (из `deal-os/`) |
| **Исполнитель** | агент (роль QA Lead) |

## Шаги
1. `npm run db:reset` — удалить файл БД + заново применить миграции (0000 инфра → 0001 домен).
2. `npm run db:seed` — первый прогон.
3. `npm run db:seed` — повтор (проверка идемпотентности).
4. `vitest run tests/qa-seed-001.test.ts` + smoke `tests/qa-smoke-003.test.ts` (SMOKE 1).

## Ожидается
- Первый прогон вставляет фикстуры; второй — `inserted=0` (без дублей).
- `seed_runs` пишет name/version/status; fixture-ID совпадают с manifest; покрыты training/readiness + блоки «Сводки дня»/«Сделок, требующих внимания».

## Фактически
- `db:reset` → `dropped + re-migrated → deal-os/data/deal-os.db`.
- `db:seed` #1 → **`succeeded: inserted=31, manifest_checked=15, version=seed_run_phase8_v1`**.
- `db:seed` #2 → **`skipped: inserted=0, manifest_checked=15`** (идемпотентно).
- `vitest`: `qa-seed-001` **6/6**; `qa-smoke-003` SMOKE 1 зелёный (firstInserted>0, secondInserted=0).

## Результат
**PASS** — `seed#1 inserted=31 / seed#2 inserted=0; manifest_checked=15; qa-seed-001 6/6.`

## Доказательства
- Вывод CLI: `[db:seed] succeeded: inserted=31 …` → `[db:seed] skipped: inserted=0 …`.
- Smoke: `deal-os/tests/qa-seed-001.test.ts` (6/6), `deal-os/tests/qa-smoke-003.test.ts` SMOKE 1.
- Код: `deal-os/src/seed/seed.ts` (assertManifestParity, onConflictDoNothing, seed_runs), миграции `deal-os/drizzle/0000_*`+`0001_*`.

## Заметки
- «Без дублей» проверяется по доменным таблицам (inserted=0 на повторе); `seed_runs` намеренно пишет строку каждого прогона (аудит-трасса).
