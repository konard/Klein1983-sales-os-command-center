<!-- Статус валидации: N/A — QA-evidence запись (S4-QA-002 / AC15), не план-функция. -->
# QA Evidence — S4-QA-002 · a11y/визуальный smoke новых экранов M5

| Поле | Значение |
|---|---|
| **QA-ID** | `QA-COCKPIT-A11Y-S4` (+ опора на `qa-no-external-send`, `QA-RB-004`) |
| **Req IDs** | UX §10/§11, Roadmap §9 (M5 «no decorative/landing drift»), §11 (no external send) |
| **Закрывает AC** | `AC15` |
| **Дата прогона** | 2026-06-04 |
| **Build (commit)** | `30f409b` (Ф3) + рабочее дерево Ф4 *(обязательно)* |
| **Seed (name@version)** | `seed_run_phase8_v1` (inserted=81, manifest_checked=50) *(обязательно)* |
| **App version** | `0.1.0` *(обязательно)* |
| **Окружение** | node `v22.22.0` · macOS (darwin 24.6) · команда: `npx vitest run` |
| **Исполнитель** | QA Lead (агент-разработчик) |

## Шаги
1. SSR-рендер трёх новых экранов M5 от чистого seed: Сводка дня (`TodayView`), База знаний (`LibraryView`), Тренажёрный зал (`TrainingLabView`).
2. Сводка: проверить `data-today-board`, виджеты; число `data-card` == числу `data-card-action` (нет vanity-карточки); присутствуют `data-card-reason/owner/date`; карточки/очереди — фокусируемые `<a href>`.
3. База знаний: заголовок + видимые статусы записей (`data-library-status`, «одобрено»).
4. Тренажёрный зал: плоские секции (`path`/`reviews`/`readiness-history`), правило «модуль закрывается только активной проверкой» — текстом, не progress-bar.
5. По всем трём: отсутствие hero/landing/LMS-дрейфа (BANNED-список) и отсутствие аффордансов внешней отправки (`mailto:`/`http(s)://`).

## Ожидается
- Экраны плотные, editorial, «одна задача на экран»; без геймификации/бейджей/progress-bar/спарринга.
- Сводка дня — не «доска тревог»: каждая карточка структурно несёт действие.
- Нет ни одного маршрута внешней отправки на уровне разметки; глобально — структурный гард импортов.

## Фактически
- `qa-cockpit-a11y-s4.test.tsx` — **8/8 PASS** (Сводка / База знаний / Тренажёрный зал).
- `qa-no-external-send.test.ts` (весь `src`, включая `src/today`) — PASS; абсолютных http(s)/транспортов нет.
- Полный прогон: **383/383 PASS** (53 файла).

## Результат
**PASS** — новые экраны M5 без landing/LMS-дрейфа; Сводка ведёт к действию; keyboard-путь через `<a>`; non-waivable «нет внешней отправки» сохранён структурно.

## Доказательства
- Логи / вывод: `npx vitest run tests/qa-cockpit-a11y-s4.test.tsx` → `8 passed`.
- BANNED-проверка (`hero/landing/progress-bar/completion-badge/достижени/геймификац/спарринг/…`) — 0 совпадений в разметке.

## Заметки
- Скриншоты — ручное evidence demo-readout (`DEMO-READOUT-sprint-4.md`); здесь — машинно-проверяемая структура.
- Статус-метка записи Базы знаний (`data-library-status-badge`) — это статус (draft/suggested/approved), не геймификация; в BANNED-списке только `completion-badge`.
