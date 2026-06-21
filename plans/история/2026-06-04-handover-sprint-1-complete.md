<!-- Статус валидации: N/A — handover/закрытие сессии (Шаг 5.2), не план-функция. -->
# Handover — Sprint 1 «Training-entry + Deal-core» завершён (2026-06-04)

## Итог сессии
**Sprint 1 закрыт по ветви А (полная активация, сплит на Ф3).** Все **AC1–AC8** ✅, сводный exit-gate
§5.1 (training-вход → deal-baseline) ✅. M3 (AC9–AC15) — в Sprint 2 без изменения формулировок.

**Тулчейн (HEAD `03b74f4`):** test **135/135** (19 файлов) · typecheck ✅ · lint ✅ · build ✅.
**Live smoke:** `db:reset`→`db:seed` = `inserted=45`, `manifest_checked=24`, `seed_run_phase8_v1`.
**Repo (Канал 1):** `Klein1983/sales-os-command-center` (private). Код — в `deal-os/` (раскладка В).

## Что сделано по фазам (коммиты)
| Фаза | Коммит | Закрывает | Содержимое |
|---|---|---|---|
| Ф1 App Shell (role-aware) | `d2d1b14` | AC1 | левый rail (7 destinations, role-видимость server-side) + command/search + main + сворачиваемый «Советник» (правая панель, не прячет критичные поля) |
| Ф2 Training-entry (вход) | `cec9f8f` | AC2–AC5 | state default-route по `onboarding_completed`; seeded Day-1/glossary/readiness-exam; active-check (не чтение); мягкий boolean-гейт + readiness-коучинг; анти-LMS экран |
| Ф3 Deal baseline + gates | `03b74f4` | AC6–AC8 | deals list/detail с server-side permission-фильтром; ядро карточки + контакты; stage-гейты §10.1 + обязательный next step; мутации → AuditLog+AnalyticsEvent |

## Состояние кода (`deal-os/src/`) — добавлено в Sprint 1
- `shell/` — role-aware App Shell (nav-model, command-model, advisor-model + презентация); серверный `(app)/layout.tsx` — единая точка permission + onboarding-гейта.
- `training/` — onboarding-gate (server-side default-route), content (seeded канон), onboarding-check (детерминированный грейдер), onboarding-service (флаг через write helper), readiness-model; `training-view` (анти-LMS).
- **`deals/` (Ф3, новое):**
  - `deal-model.ts` — канонические `FUNNEL_STAGES`/`DEAL_STATUSES` + RU-метки + хелперы (stageOrder, isHealthyActive).
  - `deal-access.ts` — server-side видимость (`listVisibleDeals`/`loadVisibleDeal`/`hasDealListAccess`) через entity-guard.
  - `stage-gates.ts` — таблица гейтов §10.1 + `evaluateStageTransition` (чистая, тестируется без DB).
  - `next-step.ts` — `nextStepHealth` (обязательный next step, missing/overdue alert; now инжектится).
  - `deal-service.ts` — мутации `changeDealStage`/`setDealNextStep`/`updateDealCardFields`/`addDealContact` — ВСЕ через `commitWrite`.
  - `deals-list-view.tsx` / `deal-detail-view.tsx` — презентация (SSR-тестируемая); `deal-stage-form.tsx` / `deal-next-step-form.tsx` — клиентские острова.
- `app/api/deals/[dealId]/route.ts` — PATCH (dispatch по `op`); `app/(app)/deals/{page.tsx,[dealId]/page.tsx}`.
- **Переиспользовано из Sprint 0 без правок:** entity-guard, central write helper, route-guard, current-user, доменная schema (миграция в Ф3 не понадобилась — все поля уже были в `S0-FND-003`).
- `tests/` — 19 файлов, 135 тестов (Ф3 +22: `qa-deal-001/008/009`).

## Demo-readout (для нетехнического стейкхолдера) — training-entry → deal-core

**Сцена: новый менеджер по продажам выходит на работу.**
1. **Вход — обучение, не хаос.** Новый менеджер логинится и попадает НЕ на сделки, а на экран **«Обучение» (День 1)**: что мы продаём и кому, базовые термины, безопасный первый шаг. Пока он не прошёл вход — система не пускает его в ежедневную работу со сделками (попытка открыть `/deals` или `/today` напрямую возвращает на обучение). Это не «курс ради курса»: один спокойный вход, ядро продукта — управление сделкой.
2. **Допуск — по делу, не по «прочитал».** Завершить вход можно только **активной проверкой** (термины + мини-экзамен по безопасности), а не пролистыванием. Сдал — доступ к сделкам открывается навсегда. Дальше «готовность по компонентам» (discovery, потери, ясность, безопасность, next step, передача) показывается как **подсказка для роста**, а не повторный барьер.
3. **Сделки — каждый видит своё.** Менеджер видит **только свои** сделки; руководитель — **все**; деливери — ограниченное состояние без утечки чужих данных. Это решает не интерфейс, а сервер — обойти через URL нельзя.
4. **Карточка сделки — одна правда.** Открыв сделку, менеджер видит «шапку»: компания, ICP, источник, стадия и операционный статус (это разные оси), владелец / экономический покупатель / чемпион, квалификация и риск, **следующий шаг с владельцем и датой**, готовность КП, флаги (красный риск / bad-fit). Плюс контакты.
5. **Дисциплина процесса — встроена.** Двинуть сделку вперёд по воронке можно только если закрыты **требования стадии** (например, в квалификацию — без зафиксированной боли и владельца процесса система **не пустит** и покажет, чего не хватает). А у любой здоровой активной сделки **обязан быть следующий шаг** (действие + владелец + дата) — иначе карточка и список подсвечивают **алерт** («нет next step» или «срок истёк»).
6. **Каждое изменение — под запись.** Смена стадии/статуса и обновление next step пишут **журнал аудита и аналитическое событие** (`deal_stage_changed`, `next_step_updated`), причём без утечки персональных данных в логи. Ничего не уходит наружу.

**Что demo НЕ показывает (честно, → Sprint 2):** живой AI-разбор звонка (discovery → review → подтверждение полей человеком), карты ручного хаоса / потерь / риска и сквозную «полосу состояния» сделки (процесс → хаос → потери → готовность → первый безопасный шаг). Поэтому бизнес-метрика «улучшенная сделка» поднимается в Sprint 2; Sprint 1 даёт **вход + структуру**.

## Долг/хвосты (перенос в Sprint 2, ничто не блокирует Sprint 1)
1. **AC9–AC15 (M3)** — discovery как недоверенный вход, детерминированный `review_call` → envelope + redacted AIActionLog, confirm/edit/reject, Manual Chaos/Loss/Risk, state-strip, E2E + demo-readout, a11y/визуал.
2. **`deal_opened`-аналитика** (QA-хук REQ-DEAL-001) — read-уровень Today; осознанно не эмитится в Ф3.
3. **Полный CRUD Chaos/Loss/Risk** — Ф5; сейчас stage-гейт presale/proposal лишь ЧИТАЕТ их счётчики.
4. **Маршруты `deals/:id/discovery|manual-chaos|loss-map|risk`** — табы карточки сейчас placeholder «S2».
5. **D-020 (AI-провайдер)** — РЕШЁН структурно (универсальный adapter, S1-DEC-001); live-AI = M6, но Ф4 envelope-обвязку можно строить на провайдер-нейтральном каноне.
6. **founder-пользователь** по-прежнему отсутствует в seed (reviewer-routing покрыт `head_of_sales`).

## Следующий фокус — Sprint 2 (M3, Ф4–Ф6)
Discovery-вход (недоверенный, raw-off) → детерминированный `review_call` (валидный envelope, redacted log, без silent overwrite) → confirm/edit/reject человеком → Manual Chaos/Loss/Risk + red override → state-strip + E2E + demo-readout + a11y. Запуск — блоки **▶ ЗАПУСК Ф4/Ф5/Ф6** в [sprint-1-runbook.md](../sprint-1-runbook.md) (они уже написаны).

---

## Startup prompt для следующей сессии (копировать целиком)
```
Step 0 verify: прочитай CLAUDE.md, AGENTS.md, plans/sprint-1-runbook.md (Sprint 1 закрыт, ветвь А)
и plans/история/2026-06-04-handover-sprint-1-complete.md.

Контекст: Sprint 1 «Training-entry + Deal-core» завершён (HEAD 03b74f4, test 135/135, build ✓, smoke ✓).
AC1–AC8 ✅. Код — в deal-os/ (раскладка В), npm-команды из неё. Guard phrase: «Implement Phase Sprint 1
according to plan» (тот же план — Sprint 2 = Ф4–Ф6 того же плана, объём M3/AC9–AC15).

Задача — Sprint 2 (M3): начни с Фазы 4. Скопируй блок «▶ ЗАПУСК Ф4» из plans/sprint-1-runbook.md
и выполни его (discovery-недоверенный-вход + детерминированный review_call + confirm/edit/reject).
ПРЕДУСЛОВИЕ Ф4: блокер (а) D-020 решён (универсальный adapter, S1-DEC-001) — envelope строй на
провайдер-нейтральном каноне Sprint 0, live-AI не подключаем (M6).

Переиспользуй (НЕ переписывай): entity-guard, central write helper (commitWrite), privacy/redaction-
контракт, AIOutputEnvelope-валидатор и eval-harness Sprint 0; deals-схему и deal-service Ф3.
В конце каждой фазы: self-audit 4.2 (AC + file:line), обнови карту в runbook, коммит, стоп на ревью.
```
