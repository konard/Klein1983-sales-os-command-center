// S1-DEAL-002 (Ф3, AC6) — список сделок. Колонки §6.1: компания/owner, стадия, статус, риск,
// next step (с алертом REQ-DEAL-009), score. Презентационный (без hooks) → SSR-тестируемый
// (renderToStaticMarkup, QA-DEAL-001). Permission-limited state (AC6, §6.2) — отдельный блок без утечки.

import { WorkspaceHeader } from "@/shell/workspace-states";
import {
  RISK_LEVEL_LABELS,
  stageLabel,
  statusLabel,
} from "./deal-model";
import { nextStepAlertText, nextStepHealth } from "./next-step";
import type { DealListItem } from "./deal-access";

function RiskDot({ level }: { level: string | null }) {
  const color =
    level === "red"
      ? "bg-risk"
      : level === "yellow"
        ? "bg-warning"
        : level === "green"
          ? "bg-success"
          : "bg-line";
  return (
    <span className="inline-flex items-center gap-1.5 text-[13px] text-ink-secondary">
      <span aria-hidden className={`h-2 w-2 rounded-full ${color}`} />
      {level ? RISK_LEVEL_LABELS[level] ?? level : "—"}
    </span>
  );
}

/** Permission-limited (AC6): объясняет границу доступа без утечки контента (§6.2 state matrix). */
export function DealsPermissionLimited() {
  return (
    <section className="mx-auto max-w-2xl">
      <WorkspaceHeader eyebrow="Сделки" title="Доступ ограничен" />
      <hr className="mt-6 border-0 border-t border-line" />
      <p className="mt-6 inline-flex items-center gap-2 rounded-md bg-surface-muted px-3 py-1.5 text-[13px] text-ink-secondary">
        <span aria-hidden>🔒</span>
        <span>Доступ к сделкам ограничен вашей ролью</span>
      </p>
      <p className="mt-4 max-w-[64ch] text-[14px] leading-7 text-ink-secondary">
        Деливери видит сделки только после подтверждённой передачи (handoff). Пока передач нет —
        список пуст. Запросите доступ у владельца сделки или вернитесь на доступный экран.
      </p>
    </section>
  );
}

export function DealsListView({ items, nowIso }: { items: DealListItem[]; nowIso: string }) {
  const now = new Date(nowIso);

  return (
    <div className="mx-auto max-w-4xl">
      <WorkspaceHeader eyebrow="Сделки" title="Досье сделок" />
      <p className="mt-3 text-[13px] text-ink-secondary">
        {items.length === 0
          ? "Пока нет видимых вам сделок."
          : `Видимых сделок: ${items.length}. Откройте карточку, чтобы вести стадии и next step.`}
      </p>

      {items.length > 0 && (
        <ul className="mt-6 flex flex-col" data-testid="deals-list">
          {items.map((d) => {
            const health = nextStepHealth(d, now);
            const alert = nextStepAlertText(health);
            return (
              <li key={d.id} className="border-t border-line last:border-b">
                <a
                  href={`/deals/${d.id}`}
                  className="grid grid-cols-[1.6fr_1fr_0.8fr_0.9fr_auto] items-center gap-4 py-3.5 hover:bg-surface-muted"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-[14px] text-ink">{d.companyName}</span>
                    <span className="block truncate text-[12px] text-ink-secondary">{d.title}</span>
                  </span>
                  <span className="text-[13px] text-ink-secondary">
                    <span className="block text-ink">{stageLabel(d.funnelStage)}</span>
                    <span className="block text-[12px]">{statusLabel(d.status)}</span>
                  </span>
                  <RiskDot level={d.riskLevel} />
                  <span className="min-w-0 text-[13px]">
                    {alert ? (
                      <span
                        data-alert="next-step"
                        className="inline-flex items-center gap-1 text-risk"
                      >
                        <span aria-hidden>⚠</span>
                        <span className="truncate">{alert}</span>
                      </span>
                    ) : (
                      <span className="truncate text-ink-secondary">{d.nextStep ?? "—"}</span>
                    )}
                  </span>
                  <span className="tabular text-right text-[13px] text-ink-secondary">
                    {d.qualificationScore ?? "—"}
                  </span>
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
