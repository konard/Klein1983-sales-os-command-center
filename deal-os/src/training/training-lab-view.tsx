// S4-TRN-001/002/003 (Sprint 4 / M5, AC4–AC8) — экран «Тренажёрный зал» (ежедневный слой обучения).
// Презентационный (SSR-тестируемый, без hooks), строится ПОВЕРХ входа новичка. Интерактив
// (закрыть повторение) — клиентский остров через слот.
//
// АНТИ-LMS (AC15, как Sprint 1): ПЛОСКИЕ списки «одна задача на экран», БЕЗ progress-bar /
// бейджей / геймификации / игровой лексики. Состояния — текстом. Ядро остаётся Deal OS.

import { WorkspaceHeader } from "@/shell/workspace-states";
import { CHECK_TYPE_LABEL, type CompletionCheckType } from "./path-content";
import type { ModuleProgressView, ModuleState } from "./progress-service";
import type { ReviewQueue } from "./spaced-review";
import type { ReadinessReport } from "./readiness-history";

const STATE_LABEL: Record<ModuleState, string> = {
  not_started: "не начат",
  in_progress: "в работе",
  check_required: "ждёт проверки",
  completed: "пройден",
};

export interface ScenarioCardView {
  id: string;
  title: string;
  objection: string;
  difficultyLevel: string;
}

export function TrainingLabView({
  path,
  reviews,
  readiness,
  scenarios,
  reviewActionSlotById,
}: {
  path: ModuleProgressView[];
  reviews: ReviewQueue;
  readiness: ReadinessReport;
  scenarios: ScenarioCardView[];
  reviewActionSlotById?: Record<string, React.ReactNode>;
}) {
  const dueAndOverdue = [...reviews.overdue, ...reviews.dueToday];

  return (
    <section className="mx-auto mt-12 max-w-2xl border-t border-line pt-10" aria-labelledby="lab">
      <WorkspaceHeader eyebrow="Тренажёрный зал" title="Ежедневная практика" />
      <p className="mt-3 max-w-[64ch] text-[13px] leading-6 text-ink-secondary">
        Путь 30 дней, ролевые тренировки и повторения. Модуль закрывается только активной проверкой —
        тестом, рабочим продуктом, ролевой или проверкой руководителя. Чтение не закрывает модуль.
      </p>

      {/* Путь 30 дней — плоский список с состоянием и типом проверки. */}
      <div className="mt-8" data-section="path">
        <h3 className="font-serif text-lg tracking-tight text-ink">Путь 30 дней</h3>
        <ol className="mt-3 flex flex-col gap-px">
          {path.map((m) => (
            <li
              key={m.id}
              data-module={m.id}
              data-state={m.state}
              className="flex items-baseline gap-3 border-t border-line py-3 text-[14px]"
            >
              <span className="w-16 shrink-0 text-[12px] uppercase tracking-wide text-accent-strong">
                {m.dayNumber ? `День ${m.dayNumber}` : "Этап"}
              </span>
              <span className="flex-1">
                <span className="block text-ink">{m.title}</span>
                <span className="block text-[13px] leading-6 text-ink-secondary">{m.subtitle}</span>
              </span>
              <span className="w-44 shrink-0 text-right text-[12px] text-ink-secondary">
                <span className="text-ink">{STATE_LABEL[m.state]}</span>
                {m.checkType ? (
                  <span className="block">{CHECK_TYPE_LABEL[m.checkType as CompletionCheckType]}</span>
                ) : null}
              </span>
            </li>
          ))}
        </ol>
      </div>

      {/* Повторения к выполнению — overdue/due с активным закрытием. */}
      <div className="mt-10" data-section="reviews">
        <h3 className="font-serif text-lg tracking-tight text-ink">Повторения к выполнению</h3>
        {dueAndOverdue.length === 0 ? (
          <p className="mt-2 text-[13px] text-ink-secondary">Просроченных и сегодняшних повторений нет.</p>
        ) : (
          <ul className="mt-3 flex flex-col gap-px">
            {dueAndOverdue.map((r) => (
              <li
                key={r.id}
                data-review={r.id}
                data-state={r.state}
                className="flex items-center gap-3 border-t border-line py-3 text-[14px]"
              >
                <span className="w-28 shrink-0 text-[12px] uppercase tracking-wide text-accent-strong">
                  {r.state === "overdue_review" ? "Просрочено" : "Сегодня"}
                </span>
                <span className="flex-1 text-ink-secondary">
                  {r.sourceId ?? "повторение"} · интервал {r.intervalDays ?? "—"} дн.
                </span>
                <span className="shrink-0">{reviewActionSlotById?.[r.id] ?? null}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-[12px] text-ink-secondary">
          Предстоящие повторения: {reviews.counts.upcoming}.
        </p>
      </div>

      {/* Готовность — компоненты + динамика (история), не одна цифра. */}
      <div className="mt-10" data-section="readiness-history">
        <h3 className="font-serif text-lg tracking-tight text-ink">Готовность: компоненты и динамика</h3>
        {readiness.current.sparse ? (
          <p className="mt-2 text-[13px] text-ink-secondary">Появится после первой практики и ролевой.</p>
        ) : (
          <>
            <dl className="mt-3 flex flex-col gap-px">
              {readiness.current.components.map((c) => (
                <div key={c.key} className="flex items-baseline gap-3 border-t border-line py-2.5 text-[14px]">
                  <dt className="w-40 shrink-0 text-ink">{c.label}</dt>
                  <dd className="flex-1 text-[13px] text-ink-secondary">
                    <span className="tabular text-ink">{c.score ?? "—"}</span>
                    <span className="mx-2 text-line">·</span>
                    {c.hint}
                  </dd>
                </div>
              ))}
            </dl>
            {readiness.hasHistory ? (
              <p className="mt-3 text-[12px] text-ink-secondary" data-history>
                Динамика балла:{" "}
                {readiness.history
                  .slice()
                  .reverse()
                  .map((h) => h.score ?? "—")
                  .join(" → ")}
              </p>
            ) : null}
          </>
        )}
      </div>

      {/* Ролевые сценарии — ключевые возражения. */}
      <div className="mt-10" data-section="roleplay">
        <h3 className="font-serif text-lg tracking-tight text-ink">Ролевые тренировки</h3>
        <ul className="mt-3 flex flex-col gap-px">
          {scenarios.map((s) => (
            <li key={s.id} data-scenario={s.id} className="border-t border-line py-3 text-[14px]">
              <span className="block text-ink">{s.title}</span>
              <span className="block text-[13px] leading-6 text-ink-secondary">«{s.objection}»</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
