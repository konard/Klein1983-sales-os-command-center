// S1-TE-003 (Ф2, AC5) — экран «Обучение» = ВХОД нового менеджера, Editorial Growth OS. БЕЗ hooks
// (презентационный, тестируется renderToStaticMarkup — анти-LMS rubric QA-TRAIN-003). Интерактивная
// проверка передаётся слотом (клиентский остров), чтобы вью оставался SSR-тестируемым.
//
// АНТИ-LMS (negative-критерии AC5): нет модульного дерева (плоский список, одна задача на экран),
// нет progress-bar / completion-badge / геймификации / игровой лексики. Есть editorial-токены
// (serif-заголовок дня, золото/белый). Ядро продукта остаётся Deal OS (REQ-GLOB-001), training — вход.

import { WorkspaceHeader } from "@/shell/workspace-states";
import type { ReadinessView } from "./readiness-model";

export interface PathNodeView {
  id: string;
  title: string;
  subtitle: string;
  dayNumber: number | null;
  /** Day-1 узлы — активные (вход); остальные — editorial-скелет пути (не интерактив). */
  isEntry: boolean;
}

export function TrainingView({
  onboardingCompleted,
  pathNodes,
  readiness,
  checkSlot,
}: {
  onboardingCompleted: boolean;
  pathNodes: PathNodeView[];
  readiness: ReadinessView;
  checkSlot: React.ReactNode;
}) {
  const entryNodes = pathNodes.filter((n) => n.isEntry);
  const horizonNodes = pathNodes.filter((n) => !n.isEntry);

  return (
    <div className="mx-auto max-w-2xl">
      <WorkspaceHeader eyebrow="Обучение" title="День 1: вход и онбординг" />
      <p className="mt-4 max-w-[64ch] text-[14px] leading-7 text-ink-secondary">
        Спокойный вход в работу: что мы продаём и кому, базовые термины и безопасный первый шаг.
        Это вход в Deal OS, а не отдельный курс — освоил основу и работаешь со сделками.
      </p>

      {/* ОДНА ЗАДАЧА НА ЭКРАН: активная проверка Day-1 (или подтверждение входа). */}
      <section className="mt-8" aria-labelledby="day1-task">
        <h2 id="day1-task" className="font-serif text-xl tracking-tight text-ink">
          Задача дня
        </h2>
        <p className="mt-1 text-[13px] leading-6 text-ink-secondary">
          {entryNodes.map((n) => n.subtitle).join(" ")}
        </p>
        <div className="mt-4">
          {onboardingCompleted ? (
            <p className="inline-flex items-center gap-2 rounded-md bg-surface-muted px-3 py-1.5 text-[13px] text-ink">
              <span aria-hidden className="text-accent-strong">
                ✓
              </span>
              <span>Вход пройден — дневная работа со сделками открыта.</span>
            </p>
          ) : (
            checkSlot
          )}
        </div>
      </section>

      {/* 30-day path — ПЛОСКИЙ editorial-список (НЕ дерево, анти-LMS). Один уровень, без вложенности. */}
      <section className="mt-10" aria-labelledby="path-30">
        <h2 id="path-30" className="font-serif text-xl tracking-tight text-ink">
          Путь 30 дней
        </h2>
        <ol data-path="30day" className="mt-3 flex flex-col gap-px">
          {horizonNodes.map((n) => (
            <li
              key={n.id}
              className="flex items-baseline gap-3 border-t border-line py-3 text-[14px]"
            >
              <span className="w-16 shrink-0 text-[12px] uppercase tracking-wide text-accent-strong">
                {n.dayNumber ? `День ${n.dayNumber}` : "Этап"}
              </span>
              <span className="flex-1">
                <span className="block text-ink">{n.title}</span>
                <span className="block text-[13px] leading-6 text-ink-secondary">{n.subtitle}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>

      {/* Readiness — объяснимый КОУЧИНГОВЫЙ сигнал по компонентам, НЕ блокировка (AC5). */}
      <section className="mt-10" aria-labelledby="readiness">
        <h2 id="readiness" className="font-serif text-xl tracking-tight text-ink">
          Готовность по компонентам
        </h2>
        <p className="mt-1 text-[13px] leading-6 text-ink-secondary">
          Коучинговый сигнал для тебя и руководителя — где расти. После онбординга он{" "}
          <span className="text-ink">не блокирует</span> работу со сделками.
        </p>
        {readiness.sparse ? (
          <p className="mt-3 text-[13px] text-ink-secondary">
            Появится после первой практики discovery и role-play.
          </p>
        ) : (
          <dl className="mt-3 flex flex-col gap-px">
            {readiness.components.map((c) => (
              <div
                key={c.key}
                className="flex items-baseline gap-3 border-t border-line py-3 text-[14px]"
              >
                <dt className="w-40 shrink-0 text-ink">{c.label}</dt>
                <dd className="flex-1 text-[13px] leading-6 text-ink-secondary">
                  <span className="tabular text-ink">{c.score ?? "—"}</span>
                  <span className="mx-2 text-line">·</span>
                  {c.hint}
                </dd>
              </div>
            ))}
          </dl>
        )}
      </section>
    </div>
  );
}
