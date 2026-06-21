// S6-MGR-001/002/004 (Sprint 6 / M7) — SSR-вью недельного обзора. Каждая метрика → ссылка на действие
// (REQ-MGR-002). Копирайт коучинговый, не надзорный (REQ-MGR-005). Пустые данные → читаемое сообщение.

import Link from "next/link";
import type { ReactNode } from "react";
import type { ManagerReview, ManagerMetricTone } from "./manager-review-model";

const TONE_CLASS: Record<ManagerMetricTone, string> = {
  info: "text-ink-secondary",
  warn: "text-accent-strong",
  risk: "text-risk",
};

export function ManagerReviewView({
  review,
  coachingSlot,
}: {
  review: ManagerReview;
  coachingSlot?: ReactNode;
}) {
  if (!review.accessible) {
    return (
      <section className="mx-auto max-w-2xl px-4 py-12 text-center" aria-labelledby="mgr-locked">
        <h1 id="mgr-locked" className="font-serif text-xl tracking-tight text-ink">
          Недельный обзор
        </h1>
        <p className="mt-3 text-[14px] text-ink-secondary" role="status">
          {review.emptyMessage}
        </p>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-2xl px-4 py-8" aria-labelledby="mgr-title">
      <header className="flex flex-col gap-1">
        <p className="text-[12px] uppercase tracking-wide text-ink-secondary">Руководителю · недельный обзор</p>
        <h1 id="mgr-title" className="font-serif text-2xl tracking-tight text-ink">
          Где помочь команде на этой неделе
        </h1>
        <p className="mt-1 text-[13px] text-ink-secondary">
          Каждый пункт — возможность для коучинга и конкретный следующий шаг, а не оценка людей.
        </p>
      </header>

      {review.metrics.length === 0 ? (
        <p className="mt-8 rounded-md border border-line p-4 text-[14px] text-ink-secondary" role="status">
          {review.emptyMessage}
        </p>
      ) : (
        <ul className="mt-6 flex flex-col gap-3">
          {review.metrics.map((m) => (
            <li key={m.key} className="rounded-md border border-line p-4">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-[14px] font-medium text-ink">{m.label}</span>
                <span className={["text-[14px] font-medium", TONE_CLASS[m.tone]].join(" ")}>{m.count}</span>
              </div>
              <p className="mt-1 text-[13px] text-ink-secondary">{m.reason}</p>
              <Link
                href={m.action.href}
                className="mt-2 inline-block text-[13px] font-medium text-accent-strong outline-none hover:underline focus-visible:ring-2 focus-visible:ring-accent-strong"
              >
                {m.action.label} →
              </Link>
            </li>
          ))}
        </ul>
      )}

      {coachingSlot && (
        <div id="coaching" className="mt-10">
          <h2 className="font-serif text-lg tracking-tight text-ink">Назначить коуч-задачу</h2>
          <div className="mt-3">{coachingSlot}</div>
        </div>
      )}
    </section>
  );
}
