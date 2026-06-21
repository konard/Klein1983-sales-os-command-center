<!-- Статус валидации: N/A — handover/закрытие сессии (Шаг 5.2), не план-функция. -->
# Handover — Sprint 3 ПОЛНОСТЬЮ завершён (AC1–AC15, ветвь А) · 2026-06-04

> Закрытие **полного** объёма Sprint 3 (M4 / R2 = first demo slice): Ф1–Ф5 закрыты в один день.
> Предыдущее: [handover Sprint 1 full](2026-06-04-handover-sprint-1-full-AC1-15-complete.md).

## Итог — что это значит
**Sprint 3 закрыт ПОЛНОСТЬЮ — все AC1–AC15 ✅, ветвь А (R2 достигнут).** Поднят первый сквозной
слой ценности **«от сделки до КП»**: письмо-напоминание (только черновик, наружу ничего) → согласование
руководителем цены/срока → сборка КП из подтверждённых данных с gate готовности → **выгрузка
Markdown/HTML в файл** с честным журналом. Три non-waivable правила держатся: небезопасные обещания
блокируют, без обязательных данных КП не выгружается, **внешней отправки нет** (только `sent_manually`).

**Тулчейн (Ф5 close, поверх `a5080eb`):** test **322/322** (47 файлов) · typecheck ✅ · lint ✅ · build ✅ (+1 маршрут `/api/proposals/[proposalId]/export`).
**Runtime-smoke:** `db:reset`→`db:seed` = `inserted=67`, `manifest_checked=42`, `seed_run_phase8_v1`, идемпотентно. Сквозной слайс зелёный от чистого reset.
**Repo (Канал 1):** `Klein1983/sales-os-command-center` (private). Код — в `deal-os/` (раскладка В).

## Что сделано по фазам (коммиты)
| Фаза | Коммит | Закрывает | Содержимое |
|---|---|---|---|
| Ф1 Письма-напоминания | `f3db613` | AC1–AC5 | draft-only follow-up + cadence + `sent_manually` + детерм. `detect_unsafe_promise` (blocked/approval-required) |
| Ф2 Согласования | `6589304` | AC6–AC7 | approval queue UI поверх сервиса + единый предикат «активный approval» (протухание D-033) + change-based инвалидизация |
| Ф3 Готовность + сборка КП | `5573a60` | AC8–AC12 | readiness-gate (детерм.) + секции/source-метки + approved-library guard + Proposal QA |
| Ф4 Выгрузка | `a5080eb` | AC13 | export route Markdown/HTML в файл + ExportLog (content-hash+safe summary) + defense-in-depth gate + `sent_manually` |
| **Ф5 Сквозной прогон + evidence** | **(этот)** | **AC14–AC15** | E2E demo slice от чистого reset + a11y/визуал smoke новых экранов + state-strip КП-сигнал + demo-readout |

## Состояние кода — что добавила Ф5
- **`deals/state-strip-model.ts`** — необязательный вход `proposalReadiness` (`ProposalReadinessSummary`); сигнал «Готовность» отражает готовность КП, «Первый безопасный шаг» — «Шаг к КП» (unblock-действие gate). **Обратно совместимо** (без входа — прежнее поведение). Читатель, без записи в БД.
- **`proposal/readiness-gate.ts`** — `summarizeReadiness` + `proposalReadinessForDeal` (read-only сводка по последнему КП сделки).
- **`app/(app)/deals/[dealId]/page.tsx`** — проводка КП-сигнала в state-strip.
- **`tests/`** (+2 файла, +17 тестов): `qa-flow-006-demo-slice` (9 — сквозной слайс 1–10), `qa-sprint3-a11y` (8 — письма/согласования smoke + state-strip КП-сигнал).
- **Переиспользовано без правок:** весь слой Ф1–Ф4 (followup/approval/proposal-сервисы), entity-guard, commitWrite. **Миграция не нужна.**

## Evidence (Канал 2, `plans/qa-evidence/`)
- [QA-FLOW-006.md](../qa-evidence/QA-FLOW-006.md) — сквозной слайс «от сделки до КП» + экспорт, PASS (322/322).
- [DEMO-READOUT-sprint-3.md](../qa-evidence/DEMO-READOUT-sprint-3.md) — нетехнический нарратив 1–10 + клавиатурный путь + запись прогона.

## Честные ограничения / долг (перенос за Sprint 3, ничто не блокирует R2)
1. **Студия КП как отдельный экран** — пока empty-state в навигации (`/proposals`); сборка/gate/QA/экспорт работают через сервисы + route + сквозной слайс. Полноценный редактор секций КП — кандидат в Sprint 4/5.
2. **PDF-экспорт** — отложен (Should): явный «PDF недоступен».
3. **Knowledge Library** — только seeded approved-заглушки (offer/ICP/claims/glossary); полный модуль (CRUD/review/suggestion) = M5.
4. **Live-AI** — детерминированные конверты (adapter B); live за флагом = M6.
5. **Реальные desktop-скриншоты** AC15 — ручное evidence; авто-проверена СТРУКТУРА новых экранов (no-overlap/no-LMS/keyboard/no-external-send), не пиксели.
6. **export-файлы** пишутся локально в `data/exports/` (не коммитятся); внешней отправки нет.

## Следующий фокус — S4 / M5 (R3 = operating cockpit slice)
Канон M5 (Roadmap §4–§5): **Today Cockpit + Knowledge Library baseline + Training Lab baseline** —
ежедневный операционный слой и цикл обучения. Exit-gate M5 (§9): Today-виджеты несут reason/action/
owner/date; Training требует активных проверок; Library suggestion не может авто-одобряться. Это
**новый план** — требует kvantlab Step 3 (нарезка фаз/AC/гейтов), БЕЗ кода до guard phrase.

---

## Startup prompt для следующей сессии (копировать целиком)
```
Step 0 verify: прочитай CLAUDE.md, AGENTS.md, plans/sprint-roadmap-master.md,
plans/история/2026-06-04-handover-sprint-3-full-AC1-15-complete.md.

Контекст: Sprint 3 «Follow-up + Approvals + КП» закрыт ПОЛНОСТЬЮ (поверх a5080eb, test 322/322,
build ✓, smoke ✓). Все AC1–AC15 ✅, ветвь А — R2 (first demo slice) достигнут. Слой «от сделки
до КП» работает: письмо (sent_manual) → согласование цены/срока → readiness-gate → Markdown/HTML
экспорт в файл + ExportLog. Код — в deal-os/ (раскладка В), npm-команды из неё.

Задача — спланировать СЛЕДУЮЩИЙ спринт S4 / M5 (R3 = operating cockpit slice): Today Cockpit +
Knowledge Library baseline + Training Lab baseline. Это ПЛАНИРОВАНИЕ (документы), НЕ код — guard
phrase ещё не давать. Прогони kvantlab Step 3: нарезка фаз + AC + QA-гейты + pre-mortem + review
(3 угла), оформи план в plans/ + runbook с блоками ▶ ЗАПУСК по фазам.

Перед планированием прочитай: Roadmap §4–§5 (M5/R3), §9 (M5 gate: Today reason/action/owner/date;
Training активные проверки; Library не авто-одобряет), §10–§11; Execution Pack §5.3 non-goals;
Functional REQ-TC-* (Today), REQ-LIB-* (Library), REQ-TRAIN-* (Training); QA Test Plan
QA-TC-001..005, QA-LIB-001..004, QA-TRAIN-001..005. Переиспользуй (НЕ переписывай) весь слой
Sprint 0–3: entity-guard, commitWrite, privacy/redaction, envelope+eval-harness, approval-service,
proposal/readiness-gate, state-strip. Library уже имеет seeded approved-заглушки (D-032) — M5
добавляет CRUD/review/suggestion поверх.

На развилках — текст «А/Б + рекомендация», без интерактивных UI. Контекст держать 40–60%.
```
