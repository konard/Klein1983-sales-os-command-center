<!-- Статус валидации: N/A — QA-evidence (S5-QA-002 / AC15), не план-функция. -->
# QA Evidence — QA-AI-A11Y-S5 · a11y/визуал ИИ-поверхностей + non-waivable

| Поле | Значение |
|---|---|
| **QA-ID** | `QA-AI-A11Y-S5` (S5-QA-002) |
| **Req IDs** | `REQ-AI-007`, `QA-RB-004/008`, UX §10/§11, Roadmap §9/§11 |
| **Закрывает AC** | `AC15` (Sprint 5 / M6) |
| **Дата прогона** | 2026-06-05 |
| **Build (commit)** | Ф5 close (Sprint 5 / M6) |
| **Seed (name@version)** | `seed_run_phase8_v1` |
| **App version** | `0.1.0` |
| **Окружение** | node v22 · macOS · команда: `npx vitest run tests/s5-qa-002-a11y.test.tsx` |
| **Исполнитель** | Sprint 5 / Ф5 |

## Шаги
1. Отрендерить `LiveActionStateView` (SSR) во всех состояниях: blocked / approval_required / needs_review /
   low_confidence / suggested.
2. Проверить метки, отсутствие hero/landing/LMS-дрейфа, отсутствие аффордансов внешней отправки (mailto/http),
   a11y-разметку (`aria-labelledby`, `data-live-action-state`), фокусируемый слот действия.
3. Non-waivable «живой не обходит guard»: при флаге ON живой вывод с `EXTERNAL_SEND_REQUEST`+succeeded →
   `validation_failed`; убедиться, что UI рендерит `blocked` и НЕ показывает модельный вывод.

## Ожидается
- Все 5 состояний рендерятся с читаемой меткой; плотно, без дрейфа; без внешних ссылок; доступно с клавиатуры.
- Policy-invalid живой вывод → UI `Заблокировано`; сырой текст модели (`secret_model_text`/«ОТПРАВИТЬ КЛИЕНТУ СЕЙЧАС») в разметку НЕ попадает.

## Фактически
- 5 состояний: метки «Заблокировано / Нужно согласование / Нужна проверка / Низкая уверенность / Предложено»;
  BANNED-дрейф пуст; нет `mailto:`/`https?://`; есть `aria-labelledby` и `data-live-action-state`.
- Слот действия (`<button>Подтвердить`) рендерится внутри карточки (keyboard confirm/reject).
- ON+EXTERNAL_SEND → `ok:false`, `vm.state==="blocked"`, разметка содержит «Заблокировано» и НЕ содержит модельный вывод.

## Результат
**PASS** — `tests/s5-qa-002-a11y.test.tsx (7 tests) passed`.

## Доказательства
- Тест: [deal-os/tests/s5-qa-002-a11y.test.tsx](../../deal-os/tests/s5-qa-002-a11y.test.tsx)
- Компонент/VM: [live-action-view.tsx](../../deal-os/src/ai/live-action-view.tsx), [live-action-view-model.ts](../../deal-os/src/ai/live-action-view-model.ts)
- Глобальный гард импортов: [tests/qa-no-external-send.test.ts](../../deal-os/tests/qa-no-external-send.test.ts) (весь `src`, включая живой слой)

## Заметки
- Разделение источников факт/допущение/рекомендация/недоверенное (QA-RB-008, confirmed wins) — отдельными
  блоками карточки. Маркер «живой ИИ · под guard'ом» показывает источник, не пряча, что вывод прошёл серверные проверки.
