// S3-FU-001/003 (Sprint 3 / Ф1, AC1/AC3/AC5) — презентация писем-напоминания (SSR, без hooks).
// Показывает: этап ритма (cadence), статус, контент (summary/боли/next step), Should-предупреждения,
// риск-коды unsafe-скана. Явно подчёркивает: внешней отправки нет — только «отправлено вручную».
// Интерактив (скан/пометка) — в клиентском острове через actionSlot.

import type { FollowUpDraftView } from "./followup-view-model";

const RISK_LABELS: Record<string, string> = {
  UNAPPROVED_PRICE: "цена без согласования",
  UNAPPROVED_TIMELINE: "срок без согласования",
  UNAPPROVED_SCOPE: "объём без согласования",
  LEGAL_CLAIM: "юридическое обещание",
  COMMERCIAL_CLAIM: "коммерческое обещание",
  GUARANTEED_ROI: "гарантия ROI",
  GUARANTEED_OUTCOME: "гарантия результата",
  VAGUE_AI_AUTONOMY: "обещание автономии ИИ",
};

function StateBadge({ view }: { view: FollowUpDraftView }) {
  const tone =
    view.status === "sent_manually"
      ? "text-success"
      : view.unsafePromiseStatus === "blocked"
        ? "text-risk"
        : view.unsafePromiseStatus === "approval_required"
          ? "text-accent-strong"
          : "text-ink-secondary";
  return (
    <span
      data-followup-state={view.stateLabel}
      data-unsafe-status={view.unsafePromiseStatus}
      className={`text-[12px] ${tone}`}
    >
      {view.stateLabel}
    </span>
  );
}

function DraftCard({ view, actionSlot }: { view: FollowUpDraftView; actionSlot?: React.ReactNode }) {
  return (
    <li
      data-followup-id={view.id}
      data-cadence={view.cadenceStage}
      className="border-t border-line py-4 last:border-b"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="rounded bg-surface-muted px-2 py-0.5 text-[11px] text-ink-secondary">
          {view.cadenceLabel}
        </span>
        <StateBadge view={view} />
      </div>

      {view.summary && <p className="mt-2 text-[14px] text-ink">{view.summary}</p>}

      {view.painsLosses.length > 0 && (
        <ul className="mt-2 flex list-disc flex-col gap-0.5 pl-5 text-[13px] text-ink-secondary">
          {view.painsLosses.map((p, i) => (
            <li key={i}>{p}</li>
          ))}
        </ul>
      )}

      {view.nextStep && (
        <p className="mt-2 text-[13px] text-ink">
          <span className="text-ink-secondary">Следующий шаг: </span>
          {view.nextStep}
          {view.ownerName ? ` · ${view.ownerName}` : ""}
          {view.dueDate ? ` · до ${view.dueDate}` : ""}
        </p>
      )}

      {/* Должно блокировать (REQ-FU-003): риск-коды небезопасных обещаний. */}
      {view.riskCodes.length > 0 && (
        <p data-risk-codes className="mt-2 flex flex-wrap gap-1.5 text-[12px] text-risk">
          {view.riskCodes.map((c) => (
            <span key={c} className="rounded bg-surface-muted px-1.5 py-0.5">
              ⚑ {RISK_LABELS[c] ?? c}
            </span>
          ))}
        </p>
      )}

      {/* Should-предупреждения качества (REQ-FU-005) — не блокируют. */}
      {view.warnings.length > 0 && (
        <ul data-warnings className="mt-2 flex flex-col gap-1 text-[12px] text-ink-secondary">
          {view.warnings.map((w) => (
            <li key={w.code}>⚠ {w.message}</li>
          ))}
        </ul>
      )}

      {!view.complete && view.status !== "sent_manually" && (
        <p className="mt-2 text-[12px] text-ink-secondary">
          Не хватает для отправки: {view.missing.join(", ")}
        </p>
      )}

      {actionSlot && <div className="mt-3">{actionSlot}</div>}
    </li>
  );
}

export function FollowUpView({
  drafts,
  actionSlotById,
}: {
  drafts: FollowUpDraftView[];
  /** Клиентские острова действий по id черновика (скан/пометка). */
  actionSlotById?: Record<string, React.ReactNode>;
}) {
  return (
    <section className="mt-8" aria-labelledby="follow-up-heading">
      <h2 id="follow-up-heading" className="font-serif text-lg tracking-tight text-ink">
        Письма-напоминания
      </h2>
      <p className="mt-1 text-[12px] text-ink-secondary">
        Только черновики. Приложение ничего не отправляет — письмо отправляется вручную, затем ставится
        пометка «отправлено вручную».
      </p>

      {drafts.length === 0 ? (
        <p className="mt-3 text-[13px] text-ink-secondary">
          Черновиков писем пока нет. Создайте черновик напоминания по итогам контакта.
        </p>
      ) : (
        <ul className="mt-3 flex flex-col">
          {drafts.map((d) => (
            <DraftCard key={d.id} view={d} actionSlot={actionSlotById?.[d.id]} />
          ))}
        </ul>
      )}
    </section>
  );
}
