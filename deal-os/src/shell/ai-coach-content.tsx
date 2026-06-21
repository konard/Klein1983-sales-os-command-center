// S1-DEAL-001 (Ф1, QA-AI-UI-001) — презентационное наполнение панели «Советник». БЕЗ hooks.
// Разворачивает/сворачивает её клиентский враппер (ai-coach-panel). Здесь — анатомия (UX §7.2):
// context header, страж критичных полей, список состояний (reason + action), ссылка на журнал.

import {
  ADVISOR_STATUS_LABEL,
  CRITICAL_FIELDS,
  unresolvedCount,
  type AdvisorItem,
  type AdvisorStatus,
} from "./advisor-model";

/** Семантический цвет статуса (a11y §11: статус несёт и текст-метку, не только цвет). */
const STATUS_TONE: Record<AdvisorStatus, string> = {
  blocked: "text-risk",
  approval_required: "text-warning",
  needs_review: "text-warning",
  low_confidence: "text-info",
  suggested: "text-accent-strong",
  draft: "text-ink-secondary",
  rejected: "text-ink-secondary",
};

/** Развёрнутое содержимое панели. */
export function AiCoachContent({ items }: { items: readonly AdvisorItem[] }) {
  return (
    <div className="flex h-full flex-col">
      {/* Context header (UX §7.2) */}
      <header className="border-b border-line px-4 py-3">
        <p className="font-serif text-[15px] text-ink">Советник</p>
        <p className="mt-0.5 text-[12px] text-ink-secondary">
          Контекстный помощник под надзором. Не отправляет наружу, не подтверждает поля сам.
        </p>
      </header>

      {/* Страж критичных полей — НИКОГДА не прячет их (AC1, pre-mortem P9) */}
      <p className="border-b border-line bg-surface-muted px-4 py-2 text-[11px] leading-5 text-ink-secondary">
        Критичные поля сделки ({CRITICAL_FIELDS.join(" · ")}) всегда в рабочей области, не в этой
        панели.
      </p>

      {/* Список состояний: каждый элемент = статус + reason + action */}
      <ul className="flex-1 divide-y divide-line overflow-y-auto">
        {items.map((item, i) => (
          <li key={`${item.status}-${i}`} className="px-4 py-3">
            <p
              className={`text-[11px] font-medium uppercase tracking-[0.08em] ${STATUS_TONE[item.status]}`}
            >
              {ADVISOR_STATUS_LABEL[item.status]}
            </p>
            <p className="mt-1 text-[14px] text-ink">{item.title}</p>
            <p className="mt-1 text-[12px] leading-5 text-ink-secondary">{item.reason}</p>
            <button
              type="button"
              className="mt-2 rounded-md border border-line px-2.5 py-1 text-[12px] text-ink outline-none hover:bg-surface-muted focus-visible:ring-2 focus-visible:ring-accent-strong"
            >
              {item.action}
            </button>
          </li>
        ))}
      </ul>

      {/* Log reference (UX §7.2) */}
      <footer className="border-t border-line px-4 py-2 text-[11px] text-ink-secondary">
        Все действия пишутся в журнал (AIActionLog).
      </footer>
    </div>
  );
}

/** Свёрнутый вид: вертикальная полоса + badge с числом нерешённых (QA-AI-UI-001). */
export function AiCoachCollapsed({
  count,
  onExpand,
}: {
  count: number;
  onExpand?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onExpand}
      aria-label={`Развернуть Советника${count > 0 ? `, нерешённых: ${count}` : ""}`}
      className="flex h-full w-full flex-col items-center gap-2 py-4 text-ink-secondary outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-accent-strong"
    >
      <span aria-hidden className="text-[15px]">
        ❧
      </span>
      {count > 0 && (
        <span
          className="tabular flex min-w-5 items-center justify-center rounded-full bg-risk px-1 text-[11px] font-medium text-white"
          aria-hidden
        >
          {count}
        </span>
      )}
      <span
        aria-hidden
        className="mt-1 text-[11px] [writing-mode:vertical-rl] [text-orientation:mixed]"
      >
        Советник
      </span>
    </button>
  );
}

export { unresolvedCount };
