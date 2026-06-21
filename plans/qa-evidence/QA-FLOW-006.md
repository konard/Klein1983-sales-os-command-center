<!-- Статус валидации: N/A — QA-evidence запись (S3-QA-001 / AC14), не план-функция. -->
# QA Evidence — QA-FLOW-006 · Сквозной слайс «от сделки до КП» + экспорт

| Поле | Значение |
|---|---|
| **QA-ID** | `QA-FLOW-006` (+ `QA-EXPORT-001..005`, `QA-RB-002..005/008`, `AIG-EVAL-006`) |
| **Req IDs** | `REQ-PROP-002/007`, `REQ-FU-002/003`, `REQ-GLOB-002`, Roadmap §7/§9/§11 |
| **Закрывает AC** | `AC14` (+ опора на `AC1–AC13`) |
| **Дата прогона** | 2026-06-04 |
| **Build (commit)** | `a5080eb` + рабочее дерево Ф5 *(обязательно)* |
| **Seed (name@version)** | `seed_run_phase8_v1` (inserted=67, manifest_checked=42) *(обязательно)* |
| **App version** | `0.1.0` *(обязательно)* |
| **Окружение** | node `v22.22.0` · macOS (darwin 24.6) · команда: `npx vitest run` |
| **Исполнитель** | QA Lead (агент-разработчик) |

## Шаги
1. `resetDatabase` → `runSeed` (чистый старт, без ручных правок БД).
2. Фундамент сделки `deal_qualified_pilot`: подтверждённые chaos(4–5)/loss/risk присутствуют.
3. Письмо Day-0: безопасный черновик → скан `clear` → пометка `sent_manually`; небезопасное (ROI) → `blocked`.
4. Gate готовности: `proposal_missing_inputs` → `blocked`; экспорт → blocked, файла нет.
5. `proposal_price_pending` → `approval_pending` (цена не активна); экспорт → blocked.
6. Head утверждает `approval_price_pending` → readiness `export_ready`.
7. Экспорт Markdown + HTML → файл на диске; `ExportLog`(succeeded)+`AuditLog`+`AnalyticsEvent` с content-hash.
8. Секции КП: метки `source_fact` / `derived_recommendation` присутствуют раздельно (QA-RB-008).

## Ожидается
- Письмо нельзя отправить наружу (только маркер); небезопасное обещание блокирует.
- Без критичных входов/без активного approval — экспорт жёстко заблокирован, дженерик-КП не появляется.
- После approval-снимка — экспорт проходит; журналы хранят hash + safe summary, не сырьё.

## Фактически
- `qa-flow-006-demo-slice.test.ts` — **9/9 PASS**; `qa-export-003-005.test.ts` — 10/10; `qa-sprint3-a11y.test.tsx` — 8/8.
- Полный прогон: **322/322 PASS** (47 файлов). typecheck/lint/build — чисто.
- Экспорт-файл создан в tmp-каталоге прогона; при blocked-путях `readdirSync(dir).length` не растёт.

## Результат
**PASS** — first demo slice зелёный от чистого reset; экспорт блокируется при недостающих/неодобренных входах; пути внешней отправки нет (exit-gate M4 §9 выполнен).

## Доказательства
- Логи / вывод: `npx vitest run` → `Test Files 47 passed (47) · Tests 322 passed (322)`.
- ExportLog: `status=succeeded`, `content_hash=sha256:…`, `blockers_summary=null` (succeeded) / коды блокеров (blocked).
- AuditLog action: `proposal.export`; AnalyticsEvent: `proposal_exported` / `proposal_export_blocked`.
- Структурный no-external-send: `qa-no-external-send` (весь `src`) + `qa-sprint3-a11y` (новые вью).

## Заметки
- PDF отложен (Should): явный warning «PDF недоступен», файл/лог не создаются.
- Студия КП как отдельный экран — empty-state; экспорт подтверждён через сервис/route и сквозной слайс.
