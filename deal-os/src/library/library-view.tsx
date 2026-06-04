// S4-LIB-001/002 (Sprint 4 / M5, AC1–AC2) — презентация Базы знаний (SSR, без hooks). Одна задача
// на экран (§12.1): «одобренные формулировки» + (для Content Owner) очередь предложений. Без hero/
// LMS. Каждая запись несёт owner/status/version/source/last-reviewed (REQ-LIB-002). Действия —
// клиентский остров через actionSlot. Внешних отправок нет.

import { WorkspaceHeader } from "@/shell/workspace-states";
import type { LibraryEntryView, LibraryView as View } from "./library-service";

const CATEGORY_LABELS: Record<string, string> = {
  offer: "Оффер",
  icp: "ICP",
  positioning: "Позиционирование",
  objection: "Возражения",
  script: "Скрипты",
  client_language: "Слова клиента",
  glossary: "Глоссарий",
  template: "Шаблоны",
  claim: "Заявления",
};

const STATUS_LABELS: Record<string, string> = {
  draft: "черновик",
  suggested: "предложено",
  review_requested: "на рассмотрении",
  approved: "одобрено",
  archived: "в архиве",
};

function statusTone(status: string): string {
  if (status === "approved") return "text-success";
  if (status === "archived") return "text-ink-secondary";
  if (status === "review_requested" || status === "suggested") return "text-accent-strong";
  return "text-ink-secondary";
}

function EntryCard({ entry, actionSlot }: { entry: LibraryEntryView; actionSlot?: React.ReactNode }) {
  return (
    <li
      data-library-entry={entry.id}
      data-library-status={entry.status}
      className="rounded-lg border border-line bg-surface px-4 py-3"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-accent-strong">
          {CATEGORY_LABELS[entry.category] ?? entry.category}
        </p>
        <span data-library-status-badge={entry.status} className={`text-[12px] ${statusTone(entry.status)}`}>
          {STATUS_LABELS[entry.status] ?? entry.status}
        </span>
      </div>
      <h3 className="mt-1 text-[15px] font-medium text-ink">{entry.title}</h3>
      {entry.body && <p className="mt-1 max-w-[72ch] text-[14px] leading-7 text-ink-secondary">{entry.body}</p>}
      <dl className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-ink-secondary">
        <span>владелец: {entry.owner ?? "—"}</span>
        <span>версия: {entry.version}</span>
        <span>источник: {entry.sourceLabel ?? "—"}</span>
        {entry.suggestedBy && <span>предложил: {entry.suggestedBy}</span>}
        <span>проверено: {entry.lastReviewedAt ? entry.lastReviewedAt.slice(0, 10) : "—"}</span>
      </dl>
      {actionSlot && <div className="mt-3">{actionSlot}</div>}
    </li>
  );
}

export function LibraryView({
  view,
  actionSlotById,
}: {
  view: View;
  actionSlotById?: Record<string, React.ReactNode>;
}) {
  return (
    <section className="mx-auto max-w-3xl">
      <WorkspaceHeader eyebrow="База знаний" title="Подтверждённый источник правды" />
      <p className="mt-3 max-w-[64ch] text-[14px] leading-7 text-ink-secondary">
        Одобренные формулировки — единственный разрешённый источник чувствительных заявлений в КП.
        Предложения становятся одобренными только после решения владельца контента.
      </p>

      <hr className="mt-6 border-0 border-t border-line" />

      <div className="mt-6">
        <h2 className="text-[13px] font-medium uppercase tracking-[0.14em] text-ink-secondary">
          Одобрено · {view.counts.approved}
        </h2>
        {view.approved.length === 0 ? (
          <p className="mt-3 text-[14px] text-ink-secondary">Пока нет одобренных записей.</p>
        ) : (
          <ul className="mt-3 flex flex-col gap-3">
            {view.approved.map((e) => (
              <EntryCard key={e.id} entry={e} />
            ))}
          </ul>
        )}
      </div>

      {view.canReview && (
        <div className="mt-8" data-library-pending>
          <h2 className="text-[13px] font-medium uppercase tracking-[0.14em] text-ink-secondary">
            Предложения к рассмотрению · {view.counts.pending}
          </h2>
          {view.pending.length === 0 ? (
            <p className="mt-3 text-[14px] text-ink-secondary">Нет предложений в ожидании.</p>
          ) : (
            <ul className="mt-3 flex flex-col gap-3">
              {view.pending.map((e) => (
                <EntryCard key={e.id} entry={e} actionSlot={actionSlotById?.[e.id]} />
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
