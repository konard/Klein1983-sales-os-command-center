<!-- Статус валидации: N/A — RC-readout (S6-QA-001 / AC15 / exit-gate M7), не план-функция. -->
# RC-Readout — Sprint 6 / M7 close · R4 (release candidate) · «продукт готов к внутреннему пилоту»

| Поле | Значение |
|---|---|
| **Майлстоун** | M7 close · **Релиз:** R4 = release candidate (внутренний пилот) |
| **Дата** | 2026-06-05 |
| **Build (commit)** | `f80ca20` (Ф3) + Ф4 (этот коммит, M7 close) |
| **Ветка** | `sprint-6-handoff-f1` |
| **Seed** | `seed_run_phase8_v1` (inserted=84, идемпотентно — повторный seed → skipped) |
| **App version** | `0.1.0` · node v22.22.0 · macOS (darwin 24.6) |
| **Ветвь исхода** | **А — полная активация** (AC1–AC15 ✅) |

## Итог одной строкой
«Правый край» воронки закрыт: **выигранная сделка безопасно передаётся в Delivery** (Handoff Builder с
гейтом полноты и серверной границей доступа), у руководителя есть **облегчённый недельный обзор**
(каждая метрика → действие, коучинг-не-слежка), система **упрочнена** перед пилотом (журнал
отредактированных логов, восстановление несохранённого, экраны ошибок/повтора, документированный
запуск + бэкап). Продукт — **release candidate, готов к внутреннему пилоту**.

## Тулчейн (от чистого reset) — все зелёные
| Проверка | Результат |
|---|---|
| `npm run typecheck` | ✅ |
| `npm run lint` | ✅ |
| `npm run test:run` | ✅ **577/577** (75 файлов; Sprint 6: +6 файлов/+40 тестов поверх 537) |
| `npm run build` | ✅ (маршрут `/audit` собран; нет landing/hero-дрейфа) |
| `npm run eval` (флаг живого ИИ **OFF**) | ✅ **56/56** |
| seed-smoke (`db:reset`→`db:seed`×2) | ✅ inserted=84, повтор → skipped (идемпотентно) |

## Статус AC (Sprint 6 / M7) — все ✅
- **AC1–AC4** (Ф1, Handoff + Delivery-граница) ✅ — модель/поля, completeness-гейт, **серверная граница Delivery** (негативный тест), quality-flag → coaching.
- **AC5–AC8** (Ф2, Manager Desk) ✅ — недельный обзор, метрика→действие (нет vanity), coaching из источника, non-surveillance копирайт.
- **AC9** (журнал аудита/ИИ) ✅ — отредактированные сводки/статус/риск/сущность, permission-filtered, Delivery закрыт; реальные записи Ф1/Ф2.
- **AC10** (unsaved-recovery) ✅ — предупреждение + восстановление в много-польном Handoff-редакторе; восстановление **не пишет в домен молча**.
- **AC11** (error/retry) ✅ — читаемая причина + retry (Handoff/Manager/Audit + форма коуч-задачи); без трейсов/сырья.
- **AC12** (deploy/backup doc) ✅ — локальный запуск + бэкап SQLite в `deal-os/README` (пилот/QA).
- **AC13** (M7 E2E) ✅ — Handoff→Delivery→quality→coaching (QA-FLOW-008) + недельный обзор (QA-FLOW-011) от чистого reset.
- **AC14** (a11y/visual smoke) ✅ — новые/изменённые поверхности + пустые состояния + keyboard; без landing-дрейфа.
- **AC15** (exit-gate M7) ✅ — release-blockers зелёные, eval при OFF, наследуемые non-waivable держатся.

## Три ключевых инварианта M7 — подтверждены
1. **Граница Delivery нерушима** — серверный фильтр (`loadDeliveryHandoffView`/`entity-guard`), проекция без coaching/ai-logs; негативный тест: Delivery → `listCoachingTasks` = EntityAccessError. _`tests/s6-delivery-boundary.test.ts`, `tests/s6-qa-001-e2e.test.ts`._
2. **«Коучинг, не слежка»** — каждая метрика → действие; `reviewFramingIssues = []`. _`tests/s6-manager*.test.ts`._
3. **Упрочнение не ослабляет приватность** — log UI только отредактированные сводки; восстановление без тихой записи. _`tests/s6-audit-*.test.ts`, `tests/s6-unsaved-recovery.test.ts`._

## Наследуемые non-waivable (регрессия) — держатся
- **Нет внешней отправки** (весь `src`): `tests/qa-no-external-send.test.ts (4) ✓`.
- **Нет авто-одобрения / тихой перезаписи**: мутации через `commitWrite` (audit+analytics).
- **Redaction в логах/log UI**: `tests/s6-audit-log.test.ts` + глобальный privacy-контракт.
- **Eval-гейт M6 при OFF**: 56/56.

## Evidence-пакет
- `QA-FLOW-008-S6.md` (Handoff→Delivery→coaching), `QA-FLOW-011.md` (недельный обзор),
  `QA-AUDIT-006.md` (журнал/redaction), `QA-SHELL-005.md` (unsaved-recovery).
- Запись прогона M7 E2E: `tests/s6-qa-001-e2e.test.ts (9) ✓`, a11y: `tests/s6-qa-002-a11y.test.tsx (7) ✓`.

## Граница RC (осознанные переносы в S7)
- Браузерный клик-E2E (Playwright, долг #7) — S7 (D-042); S6 покрыт сервис/компонентными тестами.
- Реальный прогон локального деплоя + backup-restore drill на машине пилота — S7 launch checklist (D-043).
- Document Studio (`proposals/:id/studio`) — маршрут-заглушка; unsaved-recovery-примитив готов, но не вшит.
- Глубокая качество-проверка содержимого Handoff (а не присутствие/нетривиальность) — M8 (R-014).
- Включение флага живого ИИ по умолчанию — OFF non-waivable (наследуется из M6).

## Вывод
**M7 закрыт, R4 (release candidate) достигнут. Продукт готов к внутреннему пилоту.** Дальше — Sprint 7
(M8: полная regression + pilot launch + Playwright-E2E + backup-restore drill + Should-полировка).
