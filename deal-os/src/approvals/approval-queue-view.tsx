// S3-APR-001 (Sprint 3 / Ф2, AC6) — презентация очереди согласований (SSR, без hooks). Одна задача
// на экран (§12.1): «что согласовать» — без hero/LMS. Показывает тип/категорию, кто и что просит,
// снимок значения (redacted), статус (ожидает/одобрено/истёк/отозвано). Действия — клиентский остров
// через actionSlot. Внешних отправок нет — решение лишь меняет статус в своей БД.

import { WorkspaceHeader } from "@/shell/workspace-states";
import type { ApprovalQueueItem, ApprovalQueueView as QueueView } from "./approval-queue";

const TYPE_LABELS: Record<string, string> = {
  price: "цена",
  timeline: "срок",
  scope: "объём",
  legal: "юридическое",
  commercial: "коммерческое",
  security: "безопасность",
  library: "библиотека",
};

const STATUS_LABELS: Record<string, string> = {
  requested: "ожидает решения",
  changes_requested: "запрошены правки",
  approved: "одобрено",
  rejected: "отклонено",
  revoked: "отозвано",
};

function StatusBadge({ item }: { item: ApprovalQueueItem }) {
  const label = item.expired ? "одобрение истекло" : STATUS_LABELS[item.status] ?? item.status;
  const tone = item.expired
    ? "text-risk"
    : item.active
      ? "text-success"
      : item.status === "rejected" || item.status === "revoked"
        ? "text-risk"
        : item.status === "changes_requested"
          ? "text-accent-strong"
          : "text-ink-secondary";
  return (
    <span data-approval-status={item.status} data-approval-expired={item.expired} className={`text-[12px] ${tone}`}>
      {label}
    </span>
  );
}

function ApprovalCard({ item, actionSlot }: { item: ApprovalQueueItem; actionSlot?: React.ReactNode }) {
  return (
    <li
      data-approval-id={item.id}
      data-approval-type={item.approvalType}
      data-approval-category={item.category}
      className="border-t border-line py-4 last:border-b"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="rounded bg-surface-muted px-2 py-0.5 text-[11px] text-ink-secondary">
          {TYPE_LABELS[item.approvalType] ?? item.approvalType} · {item.category === "library" ? "библиотека" : "коммерческое"}
        </span>
        <StatusBadge item={item} />
      </div>

      {item.requestReason && <p className="mt-2 text-[14px] text-ink">{item.requestReason}</p>}

      {item.proposedValueSummary && (
        <p className="mt-1 text-[13px] text-ink-secondary">
          <span className="text-ink-secondary">Значение: </span>
          {item.proposedValueSummary}
        </p>
      )}

      <p className="mt-2 flex flex-wrap gap-x-3 gap-y-0.5 text-[12px] text-ink-secondary">
        {item.requestedBy && <span>запросил: {item.requestedBy}</span>}
        <span>сущность: {item.entityType}</span>
        {item.expiresAt && <span>срок до: {item.expiresAt.slice(0, 10)}</span>}
      </p>

      {actionSlot && <div className="mt-3">{actionSlot}</div>}
    </li>
  );
}

export function ApprovalQueueView({
  view,
  actionSlotById,
}: {
  view: QueueView;
  /** Клиентские острова действий по id approval (approve/reject/request-changes/revoke). */
  actionSlotById?: Record<string, React.ReactNode>;
}) {
  return (
    <section className="mx-auto max-w-2xl" aria-labelledby="approvals-heading">
      <WorkspaceHeader eyebrow="Руководителю" title="Согласования" />
      <p id="approvals-heading" className="mt-3 text-[13px] text-ink-secondary">
        Решения по запросам менеджеров: цена, срок, объём, формулировки. Приложение ничего не отправляет
        наружу — решение лишь снимает блокировку письма/КП.
      </p>

      <p className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-ink-secondary">
        <span data-count-pending>Ожидают: {view.counts.pending}</span>
        <span data-count-active>Активных одобрений: {view.counts.active}</span>
        {view.counts.expired > 0 && (
          <span data-count-expired className="text-risk">
            Истекли: {view.counts.expired}
          </span>
        )}
      </p>

      <h2 className="mt-8 font-serif text-lg tracking-tight text-ink">Ожидают решения</h2>
      {view.pending.length === 0 ? (
        <p className="mt-2 text-[13px] text-ink-secondary">Нет запросов, ожидающих вашего решения.</p>
      ) : (
        <ul className="mt-2 flex flex-col">
          {view.pending.map((it) => (
            <ApprovalCard key={it.id} item={it} actionSlot={actionSlotById?.[it.id]} />
          ))}
        </ul>
      )}

      {view.decided.length > 0 && (
        <>
          <h2 className="mt-8 font-serif text-lg tracking-tight text-ink">Решённые</h2>
          <ul className="mt-2 flex flex-col">
            {view.decided.map((it) => (
              <ApprovalCard key={it.id} item={it} actionSlot={actionSlotById?.[it.id]} />
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
