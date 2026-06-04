// S6-HARD-001 (Sprint 6 / M7) — SSR-вью журнала аудита/ИИ. Презентационный: показывает ТОЛЬКО
// безопасные (отредактированные) проекции из сервиса (REQ-SEC-006). Permission-limited и пустое
// состояние — читаемые. Без hero/landing (одна задача на экран).

import type { AuditLogView } from "./audit-log-service";
import type { SafeAiEntry, SafeAuditEntry } from "./audit-log-model";

function StatusPill({ label, tone }: { label: string; tone: "ok" | "warn" | "risk" | "muted" }) {
  const cls = {
    ok: "text-success",
    warn: "text-accent-strong",
    risk: "text-risk",
    muted: "text-ink-secondary",
  }[tone];
  return <span className={["text-[12px] font-medium", cls].join(" ")}>{label}</span>;
}

function AuditRow({ e }: { e: SafeAuditEntry }) {
  return (
    <li className="rounded-md border border-line p-3">
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-mono text-[13px] text-ink">{e.action}</span>
        <span className="text-[12px] text-ink-secondary">{e.createdAt}</span>
      </div>
      <p className="mt-1 text-[12px] text-ink-secondary">
        {e.actorType} · {e.entityType}:{e.entityId} · {e.privacyClass}
      </p>
      {e.newValueSummary && (
        <p className="mt-1 text-[13px] text-ink">{e.newValueSummary}</p>
      )}
      {e.reason && <p className="mt-1 text-[12px] text-ink-secondary">Причина: {e.reason}</p>}
    </li>
  );
}

function AiStatusTone(status: string): "ok" | "warn" | "risk" | "muted" {
  if (status === "validation_failed" || status === "blocked" || status === "human_rejected") return "risk";
  if (status === "human_confirmed" || status === "human_edited_confirmed" || status === "completed") return "ok";
  if (status === "needs_review" || status === "review_required") return "warn";
  return "muted";
}

function AiRow({ e }: { e: SafeAiEntry }) {
  return (
    <li className="rounded-md border border-line p-3">
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-mono text-[13px] text-ink">{e.actionType}</span>
        <StatusPill label={e.status} tone={AiStatusTone(e.status)} />
      </div>
      <p className="mt-1 text-[12px] text-ink-secondary">
        {e.entityType ?? "—"}
        {e.entityId ? `:${e.entityId}` : ""}
        {e.confidence != null ? ` · уверенность ${e.confidence}%` : ""}
        {e.riskFlagCount > 0 ? ` · риск-флагов: ${e.riskFlagCount}` : ""}
        {e.humanReviewRequired ? " · нужна проверка человеком" : ""}
      </p>
      {e.outputSummary && <p className="mt-1 text-[13px] text-ink">{e.outputSummary}</p>}
      {e.blockedReason && <p className="mt-1 text-[12px] text-risk">Заблокировано: {e.blockedReason}</p>}
      <p className="mt-1 text-[11px] text-ink-secondary">{e.createdAt}</p>
    </li>
  );
}

export function AuditLogViewComponent({ view }: { view: AuditLogView }) {
  if (!view.accessible) {
    return (
      <section className="mx-auto max-w-2xl px-4 py-12 text-center" aria-labelledby="audit-locked">
        <h1 id="audit-locked" className="font-serif text-xl tracking-tight text-ink">
          Журнал действий
        </h1>
        <p className="mt-3 text-[14px] text-ink-secondary" role="status">
          {view.message}
        </p>
      </section>
    );
  }

  const empty = view.auditEntries.length === 0 && view.aiEntries.length === 0;

  return (
    <section className="mx-auto max-w-2xl px-4 py-8" aria-labelledby="audit-title">
      <header className="flex flex-col gap-1">
        <p className="text-[12px] uppercase tracking-wide text-ink-secondary">Прозрачность · журнал</p>
        <h1 id="audit-title" className="font-serif text-2xl tracking-tight text-ink">
          Журнал действий и ИИ
        </h1>
        <p className="mt-1 text-[13px] text-ink-secondary">
          Только отредактированные сводки: статус, риск и сущность. Сырые промпты, секреты и личные
          данные сюда не попадают.
        </p>
      </header>

      {empty ? (
        <p className="mt-8 rounded-md border border-line p-4 text-[14px] text-ink-secondary" role="status">
          {view.message}
        </p>
      ) : (
        <div className="mt-6 flex flex-col gap-8">
          {view.auditEntries.length > 0 && (
            <div>
              <h2 className="text-[13px] font-medium uppercase tracking-wide text-ink-secondary">
                Действия пользователей и системы
              </h2>
              <ul className="mt-3 flex flex-col gap-2">
                {view.auditEntries.map((e) => (
                  <AuditRow key={e.id} e={e} />
                ))}
              </ul>
            </div>
          )}
          {view.aiEntries.length > 0 && (
            <div>
              <h2 className="text-[13px] font-medium uppercase tracking-wide text-ink-secondary">
                Действия ИИ
              </h2>
              <ul className="mt-3 flex flex-col gap-2">
                {view.aiEntries.map((e) => (
                  <AiRow key={e.id} e={e} />
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
