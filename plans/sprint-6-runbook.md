<!-- Статус валидации: N/A — runbook/лаунчер фаз (операционный чеклист), не план-функция. -->
# Sprint 6 — Runbook (запуск фаз)

Файл-пульт: из него запускаешь каждую фазу. Для старта — **скопируй блок «▶ ЗАПУСК»** фазы и вставь как сообщение агенту (можно в новой сессии). Каждый запуск самодостаточен: цель, тикеты, AC, правило закрытия.

- **План (источник правды):** [2026-06-05-sprint-6-handoff-manager-hardening.md](2026-06-05-sprint-6-handoff-manager-hardening.md)
- **Решения:** [S6-DEC-001 (весь M7 одним спринтом / Playwright→S7 / deploy+backup документируем)](decisions/S6-DEC-001-sprint-6-kickoff.md)
- **Repo (Канал 1):** https://github.com/Klein1983/sales-os-command-center (private)
- **Запуск фазы:** по обычной просьбе владельца. Блок «▶ ЗАПУСК» ниже — удобный шаблон постановки, дословность не обязательна.
- **Правила:** [../AGENTS.md](../AGENTS.md) · **Навигация:** [../CLAUDE.md](../CLAUDE.md) · **Предыдущее:** [история/handover Sprint 5 (M6 complete)](история/2026-06-05-handover-sprint-5-M6-complete.md)

> **Раскладка В:** весь код в подпапке **`deal-os/`**; npm-команды из неё (`cd deal-os`). Пути к спекам в промптах (`App/Outputs/…`) — vault в корне, читаются как есть.
> **Живой ИИ-слой M6 (шов+флаги+eval-гейт) готов** — переиспользуй, не переписывай. Флаг живого ИИ OFF по умолчанию.

## Три ключевых инварианта M7 (exit-gate, Roadmap §6.2 + §11) — держать на каждом шаге
1. **Граница Delivery нерушима** — Delivery видит только approved/review-ready handoff + delivery-заметки; приватные коучинг-заметки/сырые ИИ-логи — никогда; граница серверная (entity-guard), не UI.
2. **«Коучинг, не слежка»** — каждая метрика Manager Desk → действие; нет vanity-метрик; non-surveillance копирайт/IA.
3. **Упрочнение не ослабляет приватность** — log UI только отредактированные сводки; восстановление несохранённого не пишет в домен молча.
> Плюс наследуемые: `QA-RB-001/002/004/005/006/008` + eval-гейт M6 (`npm run eval` при OFF).

## Что переиспользуем (НЕ переписывать)
entity/route-guard + roles (delivery) · deal-access (`loadVisibleDeal`) · approval-service + предикат активного approval · `commitWrite` · privacy/redaction · AIActionLog/AuditLog helpers · today/manager aggregates (паттерн) + готовая manager-страница и `/manager/approvals` · readiness/roleplay/readiness-history · followup cadence · proposal readiness gate · app-shell/nav. **Новое:** Handoff-модель + completeness-service + Handoff Builder UI + delivery-view · CoachingTask-модель · Manager weekly-review aggregate-service + UI · audit/AI log UI · unsaved-recovery + error/retry компоненты · deploy/backup doc.

## Как пользоваться
1. Открой нужную фазу. Проверь, что предыдущая ✅ и зависимости закрыты.
2. Скопируй её блок **▶ ЗАПУСК** целиком → отправь агенту.
3. Агент: Step 0 verify → реализует тикеты → self-audit (Шаг 4.2) → коммит → **стоп на ревью**.
4. Сверь AC ✅/❌, отметь статус ниже, переходи дальше.

## Карта прогресса
| Фаза | Тикеты | Закрывает AC | Milestone | Статус |
|---|---|---|---|---|
| Ф0 Pre-flight (миграция handoffs/delivery_notes/coaching_tasks + seed-задел) | — (S6-DEC-001) + миграция | — | — | ✅ 2026-06-05 (миграция 0005; seed 84, идемпотентно; манифест не тронут) |
| Ф1 Handoff Builder + Delivery-граница | S6-HAND-001/002/003/004 | AC1–AC4 ✅ | M7 (backlog 14) | ✅ 2026-06-05 (test 523/523, build ✓, eval 56/56 при OFF; серверная граница Delivery + негативный тест; completeness-гейт + читаемые причины; quality-flag→coaching task) |
| Ф2 Облегчённый Manager Desk | S6-MGR-001/002/003/004 | AC5–AC8 ✅ | M7 (backlog 15) | ✅ 2026-06-05 (test 537/537, build ✓, eval 56/56 при OFF; недельный обзор метрика→действие, нет vanity; coaching task из источника; не-надзорный контент-аудит) |
| Ф3 Audit/log UI + упрочнение | S6-HARD-001/002/003/004 | AC9–AC12 ✅ | M7 (backlog 16) | ✅ 2026-06-05 (test 561/561, build ✓, eval 56/56 при OFF; журнал аудита/ИИ — отредактирован + permission-filtered, Delivery закрыт; unsaved-recovery в Handoff без тихой записи; error/retry без трейсов; README — запуск+бэкап) |
| Ф4 Сквозной прогон + a11y + RC-readout | S6-QA-001/002 | AC13–AC15 + exit-gate M7 ✅ | M7 close + R4 (RC) | ✅ 2026-06-05 (test 577/577, build ✓, eval 56/56 при OFF; M7 E2E Handoff→Delivery→coaching + недельный обзор; a11y-smoke новых поверхностей; RC-readout собран) |

> **ИТОГ Sprint 6 — ветвь А (полная активация): M7 закрыт, R4 (RC) достигнут.** AC1–AC15 ✅; продукт готов к внутреннему пилоту. RC-readout: [qa-evidence/RC-READOUT-sprint-6-M7.md](qa-evidence/RC-READOUT-sprint-6-M7.md). Дальше — Sprint 7 (M8): полная regression + pilot launch + Playwright-E2E + backup-restore drill.

> Правило середины-провала: застрял в таймбоксе → закоммить рабочее, выбери ветвь А/Б/В. **Точки безопасной остановки — граница Ф1 (ветвь В) и граница Ф2 (ветвь Б)**; обе = НЕПОЛНЫЙ M7 (недобор → S7), RC только на ветви А (D-041). Контекст 40–60%.

---

## Ф1 — Handoff Builder + Delivery-граница
**Тикеты:** `S6-HAND-001/002/003/004`. **Закрывает:** **AC1–AC4**. **Backlog:** 14. **Зависит:** deal-access, approval-service, entity-guard, commitWrite, redaction (Sprint 0–3).
**Gate:** `REQ-HAND-001..004`, `QA-HAND-001..004`, `QA-SEC-003`, `R-014`, `R-028`. **Точка остановки В.**

> **▶ ЗАПУСК Ф1**
> ```
> Сделай Step 0 verify, затем реализуй Фазу 1 по plans/2026-06-05-sprint-6-handoff-manager-hardening.md.
> Код — в deal-os/. ПЕРЕИСПОЛЬЗУЙ deal-access, approval-service, entity-guard, commitWrite, redaction — НЕ
> переписывай. Все мутации — через commitWrite (audit+analytics).
> СНАЧАЛА Ф0-задел: миграция (таблиц НЕТ в схеме) handoffs/delivery_notes/coaching_tasks тем же Drizzle/
>   better-sqlite3, что Sprint 0; seed выигранной сделки с handoff-ready кандидатом + delivery-пользователь +
>   пример coaching task (parity, идемпотентность).
> - S6-HAND-001: Handoff-модель + completeness-service — обязательные поля (REQ-HAND-001); completeness-score
>   гейтит handoff_ready; missing обещано/не-обещано/процесс/риски/данные-безопасность → blocked (REQ-HAND-002).
>   Проверка наличие+нетривиальность (не только присутствие). Причина блока структурирована и читаема по-русски
>   (поле + фраза + путь разблокировки). Мутации через commitWrite (handoff_marked_ready).
> - S6-HAND-002: Handoff Builder UI — много-польный редактор, состояния State Matrix (empty/loading/error/
>   blocked/warning/ready/permission-limited/stale/unsaved); «что обещано» сверяется с approval-снимками; раздел
>   «не обещано» обязателен.
> - S6-HAND-003: Delivery-граница СЕРВЕРНАЯ (entity-guard, не UI) — реализуй handoff-ready фильтр в
>   entity-guard.canViewDeal (сейчас delivery → false заглушка); Delivery видит approved/review-ready handoff +
>   delivery-заметки, НЕ коучинг-заметки и не сырые ИИ-логи; недоступное → дружелюбное permission-limited
>   сообщение, не голый 403. Делай delivery-view (read + add note). ЯВНЫЙ негативный тест: Delivery → coaching
>   task/AIActionLog/недоступная сущность → пусто/отказ без утечки.
> - S6-HAND-004: quality-flag — Delivery помечает проблему качества → coaching task / deal review item через
>   commitWrite (coaching_task_assigned); без тихой мутации сделки.
> Перед кодом прочитай Functional REQ-HAND-001..004; QA Test Plan QA-HAND-001..004, QA-SEC-003; UX IA Spec §6.2
> (State Matrix), §6.3 (blocking vs warning); Risk R-014/R-028; Architecture Data Spec (схемы handoff/delivery/
> coaching).
> Закрой AC1–AC4 (gate выше). В конце: self-audit 4.2 со статусом AC и file:line,
> обнови карту в plans/sprint-6-runbook.md, коммит, стоп на ревью.
> ```

---

## Ф2 — Облегчённый Manager Desk
**Тикеты:** `S6-MGR-001/002/003/004`. **Закрывает:** **AC5–AC8**. **Backlog:** 15. **Зависит:** Ф1 (качество передач, coaching task), today/manager aggregates, readiness/roleplay, followup, proposal, approval-service.
**Gate:** `REQ-MGR-001/002/004/005`, `REQ-TRAIN-006`, `QA-MGR-001/002/004`, `QA-UX-MGR-005`, `QA-FLOW-011`, `R-017`. **Точка остановки Б.**

> **▶ ЗАПУСК Ф2**
> ```
> Сделай Step 0 verify, затем реализуй Фазу 2 по plans/2026-06-05-sprint-6-handoff-manager-hardening.md.
> Код — в deal-os/. ПЕРЕИСПОЛЬЗУЙ паттерн агрегатов today-service, readiness/roleplay, followup cadence,
> proposal readiness, approval-service, CoachingTask-модель (Ф1) — НЕ переписывай. Manager-страница и
> /manager/approvals уже есть — достраивай.
> - S6-MGR-001: weekly-review aggregate-service — застрявшие сделки, просроченные касания, провалы гейта КП,
>   качество передач (Ф1 completeness), пробелы readiness/ролевых, согласования; по правам; пустые данные →
>   читаемое состояние «нет действий» (REQ-MGR-001). Это НОВЫЙ недельный сервис (today-service дневной —
>   переиспользуй паттерн, не логику).
> - S6-MGR-002: связь метрика→действие — каждый агрегат несёт ссылку (drill/approval/deal review/library/
>   coaching task); нет vanity-метрик; негативный кейс (метрика без действия → предупреждение) (REQ-MGR-002).
> - S6-MGR-003: coaching task из источника — из риска сделки/пробела ролевых/проблемы касания/проблемы передачи;
>   drill source link (REQ-MGR-004, REQ-TRAIN-006).
> - S6-MGR-004: non-surveillance копирайт/IA (REQ-MGR-005, R-017) — каждая метрика заканчивается призывом к
>   действию, не оценкой человека; запрещены надзорные формулировки (контроль/мониторинг/штраф/сравнение людей);
>   кадрирование «возможность роста». Контент-аудит с конкретными pass/fail как тест.
> Перед кодом прочитай Functional REQ-MGR-001..005, REQ-TRAIN-006, REQ-TC-005/006; QA QA-MGR-001..005,
> QA-UX-MGR-005, QA-FLOW-011; Risk R-017; UX IA Spec (Manager Desk IA, surveillance-framing).
> Закрой AC5–AC8 (gate выше). В конце: self-audit 4.2 со статусом AC и file:line,
> обнови карту в plans/sprint-6-runbook.md, коммит, стоп на ревью.
> ```

---

## Ф3 — Audit/log UI + упрочнение
**Тикеты:** `S6-HARD-001/002/003/004`. **Закрывает:** **AC9–AC12**. **Backlog:** 16. **Зависит:** AuditLog/AIActionLog/redaction, app-shell/unsaved-state паттерны, новые audit-записи Ф1/Ф2.
**Gate:** `REQ-SEC-006`, `REQ-SHELL-005`, `QA-AUDIT-006`, `QA-SHELL-005`, `QA-RB-006`.

> **▶ ЗАПУСК Ф3**
> ```
> Сделай Step 0 verify, затем реализуй Фазу 3 по plans/2026-06-05-sprint-6-handoff-manager-hardening.md.
> Код — в deal-os/. ПЕРЕИСПОЛЬЗУЙ redaction, AuditLog/AIActionLog helpers, app-shell — НЕ переписывай.
> - S6-HARD-001: audit/AI log UI — отредактированные сводки/статус/риск/сущность из AuditLog/AIActionLog;
>   permission-filtered; НЕ сырые промпты/секреты/PII (REQ-SEC-006, QA-AUDIT-006, QA-RB-006). Покажи в т.ч.
>   реальные записи Ф1/Ф2 (handoff_marked_ready, coaching_task_assigned), не stub.
> - S6-HARD-002: unsaved-change recovery — предупреждение + путь восстановления для много-польных редакторов
>   (Handoff/chaos/loss/risk) и Document Studio; восстановление НЕ пишет в домен молча (REQ-SHELL-005,
>   QA-SHELL-005). Пример: «Есть несохранённые изменения: Восстановить | Отменить».
> - S6-HARD-003: error/retry состояния — читаемая причина + retry для падающих маршрутов (сохранение поля
>   Handoff, coaching task, загрузка weekly-review); без раскрытия трейсов/сырья.
> - S6-HARD-004: deploy/backup doc — режим локального запуска (как поднять/сидировать) + простая политика
>   бэкапа SQLite (копия файла + шаги восстановления) в deal-os/README; аудитория пилот/QA. Реальный drill — S7.
> Перед кодом прочитай Functional REQ-SEC-006, REQ-SHELL-005; QA QA-AUDIT-006, QA-SHELL-005, QA-RB-006; UX IA
> Spec §6.2 (State Matrix: unsaved/error/permission-limited); Roadmap §16.4 (deployment documented).
> Закрой AC9–AC12 (gate выше). В конце: self-audit 4.2 со статусом AC и file:line,
> обнови карту в plans/sprint-6-runbook.md, коммит, стоп на ревью.
> ```

---

## Ф4 — Сквозной прогон + a11y + RC-readout
**Тикеты:** `S6-QA-001/002`. **Закрывает:** **AC13–AC15 + exit-gate M7**. **Milestone:** M7 close + R4 (RC). **Зависит:** Ф1–Ф3.
**Gate:** Roadmap §6.2 (M7 exit-gate), §11 (non-waivable); `QA-FLOW-008/011`, `QA-RB-001..008`; accessibility (R-023); RC-readout пакет.

> **▶ ЗАПУСК Ф4**
> ```
> Сделай Step 0 verify, затем реализуй Фазу 4 по plans/2026-06-05-sprint-6-handoff-manager-hardening.md.
> Код — в deal-os/.
> - S6-QA-001: M7 E2E от ЧИСТОГО reset (db:reset->db:seed) СЕРВИСНОГО/КОМПОНЕНТНОГО уровня (как S5; браузерный
>   Playwright — S7):
>   (a) Handoff выигранной сделки → Delivery review — Delivery видит только approved handoff, помечает проблему
>   качества → coaching task (QA-FLOW-008);
>   (b) недельный обзор менеджера — все метрики со ссылкой на действие, non-surveillance кадрирование (QA-FLOW-011).
>   Собери RC-readout «продукт готов к пилоту» + evidence (QA-evidence template, plans/qa-evidence/) + запись прогона.
> - S6-QA-002: a11y/визуальный smoke новых/изменённых поверхностей (Handoff Builder, Manager Desk, log UI,
>   error/retry, unsaved-warning — без перекрытия/hero/landing), ВКЛЮЧАЯ пустые состояния; keyboard-путь;
>   структурно подтверди наследуемые non-waivable: «нет внешней отправки» (весь src), redaction в log UI,
>   ГРАНИЦА DELIVERY (негативный тест из AC3), eval-гейт (npm run eval) зелёный при флаге OFF.
> Перед кодом прочитай Roadmap §6.2 (M7 exit-gate), §11 (non-waivable); Execution Pack §8 (QA-evidence template).
> Закрой AC13–AC15 + сводный exit-gate M7. В конце: ПОЛНЫЙ self-audit Sprint 6 по всем AC (Шаг 4.2), заполни
> «Итог Sprint 6» в плане, выбери ветвь исхода А/Б/В, обнови карту в plans/sprint-6-runbook.md, коммит. Затем
> закрытие сессии по Шагу 5.2 (handover + startup prompt) в plans/история/, обнови статус S6 в
> plans/sprint-roadmap-master.md.
> ```
