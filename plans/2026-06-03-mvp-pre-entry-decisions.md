<!-- Статус валидации: N/A — pre-entry decisions log (шаг 3.1), не план-функция. -->
# Pre-entry decisions — MVP Sales OS Command Center / Deal OS

**Дата:** 2026-06-03
**Slug:** mvp-pre-entry-decisions
**Шаг методики:** 3.1 (закрытие архитектурных/продуктовых узлов до старта разработки)

## Описание фазы
Закрываем 5 «критических открытых вопросов» из `App/Outputs/Team lab/Gaps Assumptions Open Questions ...` (раздел Critical) до старта реализации. Большинство уже имели принятый default в `Build-ready/Spec Readiness Checklist` (DEC-P8-*) и Privacy & Retention Policy v1 — здесь они ратифицированы; узел 1 переопределён владельцем.

## Решения

### Узел 1: Первый демо-flow / якорный опыт продукта
- А) Deal Workspace-first — ядро ценности «улучшенная сделка»; так указывали Roadmap first demo slice и Spec Readiness (app boot → Deal Workspace).
- Б) Today Cockpit-first — обзор пайплайна, но на старте пустой; ценность discovery/AI не видна.
- В) Training Lab-first — вход через обучение менеджеров.
- **Выбрано: В, в трактовке (б).** Обоснование: владелец задаёт приоритет «сначала обучить менеджера, потом пускать в сделки». При этом **ядро продукта остаётся Deal OS** — анти-позиционирование §2.3 и решение D-004 (НЕ LMS, дневная ценность = улучшенная сделка) сохраняются. Training Lab — точка входа/онбординга и первого демо, а не новая суть продукта.
- _Отвергнута трактовка (а) «полный разворот в training-first продукт»_ — продукт не превращается в LMS/академию.

### Узел 2: Пилотный пользователь
- А) Малая команда: Founder/Head + 1 sales manager + Content Owner + Delivery reviewer + QA observer.
- Б) Только Founder.
- **Выбрано: А.** Обоснование: проверяет роль менеджера, handoff и аппрувы; = принятый DEC-P8-002.

### Узел 3: Форматы экспорта в Release 1
- А) Markdown + HTML; PDF — post-MVP.
- Б) + PDF сразу в R1.
- **Выбрано: А.** Обоснование: достаточно для внутреннего пилота, не раздувает scope Proposal Studio; = DEC-P8-004.

### Узел 4: Что хранить локально (privacy)
- А) Redacted заметки/summary + proposal drafts + структурированные AI-outputs; raw-транскрипты выключены по умолчанию.
- Б) Хранить raw-транскрипты.
- **Выбрано: А.** Обоснование: privacy/security + уменьшает поверхность prompt-injection; = DEC-P8-005 + Privacy & Retention Policy v1.

### Узел 5: Кто аппрувит price/timeline/scope
- А) Head/Founder аппрувит price/timeline/scope/sensitive claims; Content Owner — обновления библиотеки.
- Б) Менеджер сам.
- **Выбрано: А.** Обоснование: сохраняет quality gate — цель продукта; = DEC-P8-003.

## Последствия для спек-пакета (из-за узла 1 = В/б)
Точечные правки (не разработка — это редактура документов; сделать до нарезки задач):
- [ ] **UX/IA Spec** — зафиксировать Training Lab как точку входа/онбординга нового менеджера; Deal Workspace остаётся ежедневным ядром. Уточнить first screen по роли (новый менеджер → Training Lab; опытный → Deal Workspace/Cockpit).
- [ ] **Implementation Roadmap — first demo slice** — добавить/вынести training-first слайс (Day 1 / onboarding / readiness) перед Deal Workspace-путём, либо параллельно.
- [ ] **Implementation Execution Pack** — пересмотреть порядок Sprint: сейчас Sprint 1 = deal-core; решить, идёт ли training-slice раньше/параллельно.
- [ ] **PRD §1–2** — НЕ менять позиционирование (остаётся Deal OS, анти-LMS), но добавить явную строку: «онбординг — training-first, ядро ценности — сделка».
- [ ] North Star без изменений (улучшенная сделка); readiness-обучение — gating-шаг перед работой со сделками.

## Отложенные узлы (для следующего 3.1 при входе в разработку)
| Узел | Почему откладываем | Когда решаем |
|---|---|---|
| AI-провайдер и ключи | MVP стартует на deterministic-адаптере (Spec Readiness, AI mode) | Перед подключением live-AI за feature-flag |
| Auth-stub для MVP | Internal-first, basic roles; не блокирует demo slice | На старте App Shell (Sprint 0) |
| Точка входа отдельного код-репозитория (Канал 1) | Код не в vault; репозиторий заводим к началу разработки | При guard phrase «Implement Phase N» |

## Согласовано
- Дата: 2026-06-03
- Согласовал: владелец проекта (Founder / Head of Sales) — по узлам решает он (DEC-P8-003).
