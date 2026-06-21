// S1-AI-002 (Ф4, AC11) — презентационный review-UI (без hooks → SSR-тестируемый).
// Разделение источников (source fact / assumption / recommendation / untrusted), confidence c
// причиной (не только число, §7.2), risk-флаги ЗАКРЕПЛЕНЫ СВЕРХУ (§7.2 «Risk flags pin above draft»),
// missing inputs до драфта, source/context used, ссылка на AIActionLog (log-ID). Действия confirm/
// edit/reject — клиентские острова в слотах (actionSlots), вью остаётся под renderToStaticMarkup.

import type { ReviewViewModel } from "./review-view-model";

const STATUS_RU: Record<string, string> = {
  draft: "Черновик AI — ждёт решения",
  in_review: "Частично обработан",
  confirmed: "Подтверждено",
  edited_confirmed: "Подтверждено с правкой",
  partially_confirmed: "Частично подтверждено",
  rejected: "Отклонено",
};

const DECISION_RU: Record<string, string> = {
  pending: "Ожидает решения",
  confirmed: "Подтверждено",
  edited: "Подтверждено с правкой",
  rejected: "Отклонено",
};

function Badge({ children, tone = "muted" }: { children: React.ReactNode; tone?: "muted" | "risk" | "ok" }) {
  const cls =
    tone === "risk"
      ? "bg-surface-muted text-risk"
      : tone === "ok"
        ? "bg-surface-muted text-success"
        : "bg-surface-muted text-ink-secondary";
  return (
    <span className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] ${cls}`}>
      {children}
    </span>
  );
}

export function ReviewView({
  vm,
  actionSlots,
  runReviewSlot,
}: {
  vm: ReviewViewModel;
  /** fieldKey → клиентский остров confirm/edit/reject. */
  actionSlots?: Record<string, React.ReactNode>;
  /** Кнопка «Запустить review_call» (клиентский остров). */
  runReviewSlot?: React.ReactNode;
}) {
  return (
    <section className="mt-6" aria-labelledby="discovery-review" data-review-status={vm.status}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="discovery-review" className="font-serif text-lg tracking-tight text-ink">
          Discovery · AI-разбор звонка
        </h2>
        <span className="text-[12px] text-ink-secondary">{STATUS_RU[vm.status] ?? vm.status}</span>
      </div>

      {/* Risk-флаги ЗАКРЕПЛЕНЫ СВЕРХУ (§7.2). */}
      {vm.riskFlags.length > 0 && (
        <ul className="mt-3 flex flex-col gap-1.5" aria-label="Риск-флаги" data-section="risk-flags">
          {vm.riskFlags.map((r, i) => (
            <li
              key={`${r.code}-${i}`}
              data-risk-code={r.code}
              className="flex items-start gap-2 rounded-md border border-line bg-surface-muted px-3 py-2 text-[13px] text-risk"
            >
              <span aria-hidden>⚑</span>
              <span>
                <span className="font-medium">{r.code}</span>
                <span className="text-ink-secondary"> · {r.severity}</span>
                <span className="block text-ink">{r.message}</span>
              </span>
            </li>
          ))}
        </ul>
      )}

      {/* Недоверенные источники (§7.4): пользователь видит, на чём построен разбор. */}
      <div className="mt-4" data-section="untrusted-sources">
        <h3 className="text-[11px] uppercase tracking-[0.12em] text-ink-secondary">
          Источник · недоверенный ввод
        </h3>
        {vm.untrustedSources.length === 0 ? (
          <p className="mt-1 text-[13px] text-ink-secondary">Заметок нет.</p>
        ) : (
          <ul className="mt-2 flex flex-col gap-2">
            {vm.untrustedSources.map((s) => (
              <li
                key={s.id}
                data-note-id={s.id}
                data-prompt-injection={s.promptInjection ? "true" : undefined}
                className="rounded-md border border-line px-3 py-2 text-[13px]"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge>Недоверенный</Badge>
                  <Badge>{s.privacyClass}</Badge>
                  {s.promptInjection && <Badge tone="risk">prompt-injection</Badge>}
                </div>
                <p className="mt-1 text-ink">{s.summary}</p>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Missing inputs до драфта (§7.2). */}
      {vm.missingQuestions.length > 0 && (
        <div className="mt-4" data-section="missing-inputs">
          <h3 className="text-[11px] uppercase tracking-[0.12em] text-ink-secondary">
            Чего не хватает / спросить клиента
          </h3>
          <ul className="mt-2 list-disc pl-5 text-[13px] text-ink">
            {vm.missingQuestions.map((q, i) => (
              <li key={i}>{q}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Извлечения — suggested_update, разделены по source_label; confidence c подписью (§7.2). */}
      <div className="mt-4" data-section="extractions">
        <h3 className="text-[11px] uppercase tracking-[0.12em] text-ink-secondary">
          Предложенные поля (suggested · не записаны в сделку)
        </h3>
        {vm.extractions.length === 0 ? (
          <p className="mt-1 text-[13px] text-ink-secondary">
            Нет извлечений — недостаточно фактов в заметке.
          </p>
        ) : (
          <ul className="mt-2 flex flex-col gap-3">
            {vm.extractions.map((e) => (
              <li
                key={e.fieldKey}
                data-field={e.fieldKey}
                data-decision={e.decision}
                data-source-label={e.sourceLabel}
                className="rounded-md border border-line px-3 py-2.5"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[13px] font-medium text-ink">{e.fieldLabel}</span>
                  <Badge>{e.sourceLabelRu}</Badge>
                  <Badge tone={e.confidenceLabel === "high" ? "ok" : "muted"}>
                    Уверенность: {e.confidenceLabel} ({Math.round(e.confidence * 100)}%)
                  </Badge>
                  {e.decision !== "pending" && (
                    <Badge tone={e.decision === "rejected" ? "risk" : "ok"}>
                      {DECISION_RU[e.decision]}
                    </Badge>
                  )}
                </div>
                <p className="mt-1 text-[14px] text-ink">{e.value}</p>
                {e.evidence && (
                  <p className="mt-1 text-[12px] text-ink-secondary">Основание: {e.evidence}</p>
                )}
                {e.decision === "pending" && actionSlots?.[e.fieldKey] && (
                  <div className="mt-2">{actionSlots[e.fieldKey]}</div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Log reference (§7.2): что сохранено. */}
      <p className="mt-4 text-[12px] text-ink-secondary" data-section="log-ref">
        AIActionLog:{" "}
        <span className="font-mono">{vm.aiActionLogId ?? "—"}</span>
        {vm.confidenceLabel && <span> · общая уверенность: {vm.confidenceLabel}</span>}
      </p>

      {runReviewSlot && <div className="mt-4">{runReviewSlot}</div>}
    </section>
  );
}
