// S4-TC-001/002 (Sprint 4 / M5, AC9–AC13) — экран «Сводки дня». Презентационный (SSR-тестируемый,
// без hooks). ПЛОТНАЯ доска приоритетов: виджеты (риск/застряли/письма/согласования/обучение/активные)
// + очереди (письма по ритму, готовность КП, обучение). БЕЗ hero/landing/LMS-дрейфа — editorial.
//
// КАЖДАЯ карточка показывает причину + безопасное действие + ответственного + срок (REQ-TC-002,
// exit-gate M5). «Карточка без действия» структурно невозможна (makeCard в today-model).

import { WorkspaceHeader } from "@/shell/workspace-states";
import type { SignalTone } from "@/deals/state-strip-model";
import type { TodayBoard, TodayCard } from "./today-model";

const TONE_CLASS: Record<SignalTone, string> = {
  ok: "text-success",
  warn: "text-warning",
  risk: "text-risk",
  neutral: "text-ink-secondary",
};

/** ISO → YYYY-MM-DD (пусто, если нет/невалидно). */
function fmtDate(iso: string | null): string {
  if (!iso) return "";
  const t = Date.parse(iso);
  return Number.isNaN(t) ? "" : new Date(t).toISOString().slice(0, 10);
}

function Card({ card }: { card: TodayCard }) {
  const due = fmtDate(card.date);
  const inner = (
    <>
      <div className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 truncate text-[14px] text-ink">{card.title}</span>
        <span aria-hidden className={`shrink-0 text-[11px] ${TONE_CLASS[card.tone]}`}>
          ●
        </span>
      </div>
      {/* Причина (REQ-TC-002) */}
      <p data-card-reason className="mt-1 text-[12px] leading-5 text-ink-secondary">
        {card.reason}
      </p>
      {/* Безопасное действие (REQ-TC-002 — обязательно) */}
      <p data-card-action className="mt-1.5 text-[13px] leading-5 text-ink">
        <span className="text-ink-secondary">→ </span>
        {card.action}
      </p>
      {/* Ответственный + срок (REQ-TC-002 — когда применимо) */}
      <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-0.5 text-[12px] text-ink-secondary">
        <span data-card-owner>Ответственный: {card.owner ?? "—"}</span>
        <span data-card-date>Срок: {due || "—"}</span>
      </div>
    </>
  );
  return (
    <li data-card data-card-kind={card.kind} className="border-t border-line py-3 last:border-b">
      {card.href ? (
        <a href={card.href} className="block hover:bg-surface-muted">
          {inner}
        </a>
      ) : (
        inner
      )}
    </li>
  );
}

function Widget({ kind, label, cards }: { kind: string; label: string; cards: TodayCard[] }) {
  return (
    <section data-widget={kind} className="mt-8" aria-labelledby={`w-${kind}`}>
      <div className="flex items-baseline justify-between">
        <h2 id={`w-${kind}`} className="font-serif text-lg tracking-tight text-ink">
          {label}
        </h2>
        <span className="tabular text-[12px] text-ink-secondary">{cards.length}</span>
      </div>
      <ul className="mt-2 flex flex-col">
        {cards.map((c) => (
          <Card key={`${c.kind}:${c.entityType}:${c.entityId}`} card={c} />
        ))}
      </ul>
    </section>
  );
}

export function TodayView({ board }: { board: TodayBoard }) {
  const { emailQueue, proposalQueue, trainingQueue } = board;
  const queuesEmpty =
    emailQueue.total === 0 &&
    proposalQueue.counts.ready + proposalQueue.counts.approvalPending + proposalQueue.counts.blocked === 0 &&
    trainingQueue.counts.overdue + trainingQueue.counts.due + trainingQueue.counts.gaps === 0;
  const empty = board.totalCards === 0 && queuesEmpty;

  return (
    <div data-today-board className="mx-auto max-w-3xl">
      <WorkspaceHeader eyebrow="Сводка дня" title="Что сегодня главное" />
      <p className="mt-3 text-[13px] text-ink-secondary">
        {empty
          ? "На сегодня нет приоритетов к действию — портфель чистый."
          : `Приоритетов к действию: ${board.totalCards}. Каждый — с причиной, безопасным действием, ответственным и сроком.`}
      </p>

      {/* Виджеты приоритетов (REQ-TC-001/002) */}
      {board.widgets.map((w) => (
        <Widget key={w.kind} kind={w.kind} label={w.label} cards={w.cards} />
      ))}

      {/* Очередь писем по этапам ритма (REQ-TC-003) */}
      {emailQueue.total > 0 && (
        <section data-queue="email" className="mt-10 border-t border-line pt-6" aria-labelledby="q-email">
          <h2 id="q-email" className="font-serif text-lg tracking-tight text-ink">
            Очередь писем
          </h2>
          {emailQueue.groups.map((g) => (
            <div key={g.stage} data-email-group={g.stage} className="mt-3">
              <p className="text-[12px] font-medium uppercase tracking-[0.12em] text-ink-secondary">
                {g.label} · {g.entries.length}
              </p>
              <ul className="mt-1 flex flex-col">
                {g.entries.map((e) => (
                  <li key={e.draftId} data-email-entry className="border-t border-line py-2 last:border-b">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="min-w-0 truncate text-[13px] text-ink">{e.company}</span>
                      <span className="shrink-0 text-[12px] text-ink-secondary">
                        {e.sentManually ? "отправлено вручную" : fmtDate(e.date) || "—"}
                      </span>
                    </div>
                    {e.summary && (
                      <p className="mt-0.5 truncate text-[12px] text-ink-secondary">{e.summary}</p>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      )}

      {/* Очередь готовности КП (REQ-TC-004) */}
      {proposalQueue.counts.ready + proposalQueue.counts.approvalPending + proposalQueue.counts.blocked > 0 && (
        <section data-queue="proposal" className="mt-10 border-t border-line pt-6" aria-labelledby="q-prop">
          <h2 id="q-prop" className="font-serif text-lg tracking-tight text-ink">
            Готовность КП
          </h2>
          <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-3">
            {(
              [
                ["ready", "Готовы к выгрузке", proposalQueue.ready],
                ["approval_pending", "Ждут согласования", proposalQueue.approvalPending],
                ["blocked", "Заблокированы", proposalQueue.blocked],
              ] as const
            ).map(([bucket, label, entries]) => (
              <div key={bucket} data-proposal-bucket={bucket}>
                <p className="text-[12px] font-medium uppercase tracking-[0.12em] text-ink-secondary">
                  {label} · {entries.length}
                </p>
                <ul className="mt-1 flex flex-col">
                  {entries.map((e) => (
                    <li key={e.dealId} className="border-t border-line py-2 last:border-b">
                      <a href={`/deals/${e.dealId}`} className="block hover:bg-surface-muted">
                        <span className="block truncate text-[13px] text-ink">{e.company}</span>
                        {e.nextAction && (
                          <span className="mt-0.5 block text-[12px] text-ink-secondary">→ {e.nextAction}</span>
                        )}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Очередь обучения (REQ-TC-005) */}
      {trainingQueue.counts.overdue + trainingQueue.counts.due + trainingQueue.counts.gaps > 0 && (
        <section data-queue="training" className="mt-10 border-t border-line pt-6" aria-labelledby="q-train">
          <h2 id="q-train" className="font-serif text-lg tracking-tight text-ink">
            Обучение к выполнению
          </h2>
          {(
            [
              ["overdue", "Просроченные повторения", trainingQueue.overdueReviews],
              ["due", "Повторения сегодня", trainingQueue.dueReviews],
              ["gaps", "Пробелы готовности", trainingQueue.readinessGaps],
            ] as const
          )
            .filter(([, , list]) => list.length > 0)
            .map(([key, label, list]) => (
              <div key={key} data-training-group={key} className="mt-3">
                <p className="text-[12px] font-medium uppercase tracking-[0.12em] text-ink-secondary">
                  {label} · {list.length}
                </p>
                <ul className="mt-1 flex flex-col">
                  {list.map((t) => (
                    <li key={t.id} className="border-t border-line py-2 text-[13px] text-ink last:border-b">
                      <a href="/training" className="flex items-baseline justify-between gap-3 hover:bg-surface-muted">
                        <span className="min-w-0 truncate">{t.label}</span>
                        <span className="shrink-0 text-[12px] text-ink-secondary">{fmtDate(t.date) || "—"}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
        </section>
      )}
    </div>
  );
}
