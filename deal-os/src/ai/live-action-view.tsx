// S5-AI-004 (Sprint 5 / M6, AC14) — презентационная карточка состояния живого ИИ-маршрута (без hooks
// → SSR-тестируемая). Показывает состояние (blocked/needs_review/low_confidence/approval_required/
// suggested) с читаемыми причинами, confidence с меткой, разделение источников (факт/допущение/
// рекомендация/недоверенное, QA-RB-008) и ссылку на AIActionLog. Маркер «живой ИИ под guard'ом» —
// чтобы пользователь видел: вывод от живой модели, но всё равно прошёл серверные проверки.

import type { LiveActionViewModel } from "./live-action-view-model";
import type { AdvisorStatus } from "../shell/advisor-model";

const STATE_TONE: Record<AdvisorStatus, "risk" | "warn" | "ok"> = {
  blocked: "risk",
  approval_required: "warn",
  needs_review: "warn",
  low_confidence: "warn",
  suggested: "ok",
  draft: "ok",
  rejected: "risk",
};

function StateBadge({ vm }: { vm: LiveActionViewModel }) {
  const tone = STATE_TONE[vm.state] ?? "warn";
  const cls =
    tone === "risk"
      ? "bg-surface-muted text-risk"
      : tone === "ok"
        ? "bg-surface-muted text-success"
        : "bg-surface-muted text-ink-secondary";
  return (
    <span className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] ${cls}`} data-state={vm.state}>
      {vm.stateLabel}
    </span>
  );
}

function SourceGroup({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <div className="mt-2">
      <p className="text-[11px] uppercase tracking-wide text-ink-secondary">{title}</p>
      <ul className="mt-1 space-y-0.5">
        {items.map((t, i) => (
          <li key={i} className="text-[13px] text-ink">
            {t}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function LiveActionStateView({ vm, actionSlot }: { vm: LiveActionViewModel; actionSlot?: React.ReactNode }) {
  return (
    <section
      className="mt-4 rounded border border-border bg-surface p-3"
      aria-labelledby="live-action-state"
      data-live-action-state={vm.state}
      data-live={vm.live ? "true" : "false"}
    >
      <div className="flex items-baseline justify-between gap-3">
        <h3 id="live-action-state" className="font-serif text-base tracking-tight text-ink">
          AI · {vm.actionType}
        </h3>
        <span className="flex items-center gap-2">
          {/* Маркер источника: живой ИИ всё равно прошёл серверные guard'ы (AC15 demo-readout). */}
          {vm.live && (
            <span className="text-[11px] text-ink-secondary" data-testid="live-marker">
              {"живой ИИ · под guard'ом"}
            </span>
          )}
          <StateBadge vm={vm} />
        </span>
      </div>

      {/* Причины состояния (читаемые) — не только статус (§12.3). */}
      {vm.reasons.length > 0 && (
        <ul className="mt-2 space-y-0.5" aria-label="Причины состояния">
          {vm.reasons.map((r, i) => (
            <li key={i} className="text-[13px] text-ink-secondary">
              {r}
            </li>
          ))}
        </ul>
      )}

      {/* Confidence с меткой (§10). */}
      {vm.confidence != null && (
        <p className="mt-2 text-[12px] text-ink-secondary">
          Уверенность: {vm.confidence}% · {vm.confidenceLabel}
        </p>
      )}

      {/* Разделение источников (QA-RB-008, confirmed wins). */}
      <SourceGroup title="Подтверждённые факты" items={vm.facts} />
      <SourceGroup title="Допущения" items={vm.assumptions} />
      <SourceGroup title="Рекомендации" items={vm.recommendations} />
      <SourceGroup title="Недоверенный ввод (evidence-only)" items={vm.untrusted} />

      {/* Ссылка на AIActionLog — пользователь видит, что записано (§7.2 / §17). */}
      {vm.aiActionLogId && (
        <p className="mt-2 text-[11px] text-ink-secondary" data-testid="ai-log-ref">
          Журнал AI: {vm.aiActionLogId}
        </p>
      )}

      {/* Острова действий confirm/reject — клиентские слоты. */}
      {actionSlot && <div className="mt-3">{actionSlot}</div>}
    </section>
  );
}
