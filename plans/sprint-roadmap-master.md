<!-- Статус валидации: N/A — мастер-обзор спринтов (карта M0–M8 → спринты), не план-функция. Каждый спринт валидируется отдельным детальным планом при kickoff (КвантЛаб 3.2/3.3/3.4). -->
# Мастер-роадмап спринтов — Sales OS / Deal OS (S0 → Pilot RC)

**Назначение:** одна карта «весь путь по спринтам» — как майлстоуны **M0–M8** и релизы **R0–R5** ложатся на спринты после сплита Sprint 1 (ветвь А). Это обзор-altitude; **детальный план каждого спринта** (AC + фазы + pre-mortem 3.3 + challenge loop 3.2 + review 3.4 + runbook) создаётся **при его kickoff**, как для S0/S1 — не вперёд (анти-преждевременная детализация).

**Источники канона:** Execution Pack §5–§6 (тикеты, exit-gate, dependency board) · Roadmap §4–§5 (майлстоуны, релизы) · [S1-DEC-001](decisions/S1-DEC-001-sprint-1-kickoff.md) (сплит, провайдер, гейт).

> **Эффект сплита (ветвь А):** канонический §6.2 клал M2+M3 в Sprint 1. Мы вынесли M3 в Sprint 2 → всё ниже сдвинуто; для solo/малой команды — **1 тяжёлый майлстоун ≈ 1 спринт** (Roadmap §5: «keep each slice small enough to end with a working seeded flow»).

## Карта спринтов

| Спринт | Майлстоуны | Релиз | Главное (что доказываем) | Exit-gate (ключевые QA) | Статус |
|---|---|---|---|---|---|
| **S0** Фундамент | M0 + M1 | R0 | безопасно хранить/менять/сидировать/логировать данные; без UI/live-AI | `QA-SEED-001`, `QA-SEC-001/003`, `QA-AUDIT-004`, `QA-AN-005`, `QA-RB-006` | ✅ **выполнен** (HEAD b67a2c9, 58/58) |
| **S1** Вход + основа сделки | M1.5 + M2 | R1 (часть) | training-first вход (мягкий onboarding-гейт) + role-aware shell + deal baseline + stage/next-step | `QA-SHELL-001..004`, `QA-DEAL-001/008/009`, `QA-TRAIN-001..003` (subset), `QA-AI-UI-001` | ✅ **выполнен** (полный объём AC1–AC15 под планом Sprint 1; Ф1–Ф3 = `03b74f4`) |
| **S2** Ядро discovery→risk | M3 | R1 (завершение) | discovery как недоверенный вход → детерм. `review_call` → confirm/edit/reject → Manual Chaos / Loss / Risk + red override + state-strip/E2E | `QA-FLOW-001/002`, `AIG-EVAL-001/002`, `QA-DEAL-003..007`, `QA-RB-001/005/008`, Golden 21.2 | ✅ **выполнен под планом Sprint 1** (Ф4–Ф6, AC9–AC15; HEAD `3205441`, test 238/238) |
| **S3** Follow-up + approvals + КП | M4 | **R2 = first demo slice** | draft-only follow-up (manual-sent), approval lifecycle, Proposal Readiness Gate + Studio + Markdown/HTML export, ExportLog | first demo зелёный; `QA-FLOW-003..006`, `QA-RB-002..005`, `AIG-EVAL-003..008`, `QA-EXPORT-001..005`, Golden 21.1/21.3 | ✅ **выполнен** (AC1–AC15; ветвь А, R2 достигнут; test 322/322, build ✓; [handover](история/2026-06-04-handover-sprint-3-full-AC1-15-complete.md)) |
| **S4** Дневной слой | M5 | **R3 = operating cockpit slice** | Today Cockpit (агрегаты) + Knowledge Library baseline + **полный** Training Lab (active practice, spaced review, readiness-история) | `QA-TC-001..005`, `QA-LIB-001..004`, `QA-TRAIN-001..005` | ✅ **выполнен** (AC1–AC15; ветвь А, R3 достигнут; test 383/383, build ✓; [handover](история/2026-06-04-handover-sprint-4-M5-complete.md)) |
| **S5** AI-интеграция + eval runner | M6 | R3 (часть) | supervised AI за feature-flag (универсальный adapter — D-020), context assembler, полный eval-runner, blocked/review UI | release-blocking `AIG-EVAL-*`, Golden 21.1..21.3, `AIG-NEG` сюиты | ✅ **выполнен** (AC1–AC15; ветвь А, M6 закрыт / R3-часть = живой ИИ-слой; test 492/492, build ✓, eval 56/56 при OFF; [handover](история/2026-06-05-handover-sprint-5-M6-complete.md)) |
| **S6** Handoff + Manager + hardening | M7 | R4 (RC) | Handoff Builder + Delivery-граница, Manager Desk (коучинг), audit/log UI, unsaved-recovery, error/retry | `QA-FLOW-008/011`, `QA-HAND-001..003`, `QA-MGR-001..005`, `QA-AUDIT-006`, `QA-SHELL-005` | ✅ **выполнен** (AC1–AC15; ветвь А, M7 закрыт / R4 = release candidate; test 577/577, build ✓, eval 56/56 при OFF; [handover](история/2026-06-05-handover-sprint-6-M7-complete.md), [RC-readout](qa-evidence/RC-READOUT-sprint-6-M7.md)) |
| **S7** Pilot RC + polish | M8 | R5 | полная regression, launch-checklist, онбординг пользователей, Should-полировка | full regression `QA-RB-*` + `QA-FLOW-001..011` + Must-матрица; нет невыполненных release-blockers | ⬜ |

_Гибкость: M5/M6 (S4/S5) при нехватке ёмкости можно слить или, наоборот, расщепить UI/domain внутри майлстоуна — но не закрывать майлстоун, пока end-to-end не тестируется (Roadmap §5). Нумерация S2–S7 — предложение; пересматривается по факту скорости._

## Что уже зафиксировано для будущих спринтов (решения владельца)
- **S2/S5 AI:** провайдер = **универсальный adapter** (Claude/OpenAI/DeepSeek/локальная), envelope = провайдер-нейтральный канон; live-AI за флагом — S5/M6 ([S1-DEC-001](decisions/S1-DEC-001-sprint-1-kickoff.md)).
- **S3 approvals:** аппрувят price/timeline/scope/sensitive — Head/Founder; библиотеку — Content Owner (узел 5, [pre-entry](2026-06-03-mvp-pre-entry-decisions.md)).
- **S3 export:** Markdown + HTML; PDF — post-MVP (узел 3).
- **Все спринты privacy:** raw-транскрипты off по умолчанию (узел 4).
- **S7 пилот:** малая команда (Founder/Head + 1 sales + Content Owner + Delivery reviewer + QA observer) (узел 2).

## Открытые решения, которые встанут на будущих kickoff
- **S3:** реальные аппруверы по именам + порядок approval-invalidate-on-change в живых мутациях (долг #4 Sprint 0).
- **S4:** объём seed training/library-контента (кто наполняет канон Knowledge Library).
- ~~**S5:** какой провайдер подключать первым за флагом + политика ключей (Канал 3); полный deterministic-адаптер `AIG-NEG-001..006` (долг #3 Sprint 0).~~ → **ЗАКРЫТО** [S5-DEC-001](decisions/S5-DEC-001-sprint-5-kickoff.md): OpenAI первым (ключи локально, Канал 3); этапы eval C+D целиком; долг #3 закрываем; флаг живого ИИ на действие, OFF по умолчанию.
- ~~**S6/S7:** режим локального деплоя + бэкап SQLite (Roadmap §6 критич. решение 3); Playwright/E2E (долг #7).~~ → **ЗАКРЫТО для S6** [S6-DEC-001](decisions/S6-DEC-001-sprint-6-kickoff.md): весь M7 одним спринтом (D-041); deploy+backup **документируем** в S6, реальный прогон → S7 (D-043); браузерный Playwright/E2E **отложен в S7** (D-042, долг #7 остаётся открытым до финала).

## Дисциплина (как «продолжаем»)
1. Завершить/смёрджить планирование **S1** (PR #1).
2. На kickoff каждого следующего спринта — **отдельный детальный план** `plans/<дата>-sprint-N-*.md` + `plans/sprint-N-runbook.md` по образцу S0/S1 (3.2 + 3.3 + 3.4 + AC + фазы), валидация ПРОЙДЕНА до кода.
3. Код спринта — только по guard phrase `Implement Phase Sprint N according to plan`.
4. После спринта — handover + startup в `plans/история/`, обновить статус в этой карте.

> **Итого на вопрос «готов ли весь план по всем спринтам»:** путь целиком виден (эта карта + канон M0–M8). Выполнены **S0, S1, S2, S3, S4, S5, S6** (AC1–AC15 каждого; R0–R4 достигнуты, **R4 = release candidate, продукт готов к внутреннему пилоту**; [handover S6](история/2026-06-05-handover-sprint-6-M7-complete.md)). Дальше — **S7 / M8** (R5, pilot launch): полная regression + браузерный Playwright-E2E (долг #7) + реальный деплой/backup-restore drill + Should-полировка — нарезается на своём kickoff.
