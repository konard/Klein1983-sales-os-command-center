// S1-DEAL-002/003/004 (Ф3, AC6–AC8) — карточка сделки. Sticky header (§5.2): компания/ICP/source/
// стадия; owner/economic buyer/champion; qualification score; риск; next step owner+дата; readiness;
// флаги unsafe/bad-fit. Презентационный (без hooks) → SSR-тестируемый. Интерактив редактирования —
// клиентские острова в слотах (stageEditorSlot/nextStepEditorSlot), вью остаётся под renderToStaticMarkup.

import {
  RISK_LEVEL_LABELS,
  stageLabel,
  statusLabel,
} from "./deal-model";
import { nextStepAlertText, type NextStepHealth } from "./next-step";
import { StateStrip } from "./state-strip";
import type { StateStripSignal } from "./state-strip-model";
import type { ContactRow } from "./deal-access";
import type { DealRow } from "./deal-model";

// Табы Deal Workspace (§5.2). Overview/Discovery (Ф4) + Chaos/Loss/Risk (Ф5) активны.
// href → in-page section id: табы — keyboard-focusable якоря (AC15 «Tab по deal-tabs», UX §10/§11).
const DEAL_TABS = [
  { key: "overview", label: "Обзор", active: true, href: "#next-step" },
  { key: "discovery", label: "Discovery", active: true, href: "#discovery" },
  { key: "manual-chaos", label: "Ручной хаос", active: true, href: "#manual-chaos" },
  { key: "loss-map", label: "Карта потерь", active: true, href: "#loss-map" },
  { key: "risk", label: "Риск", active: true, href: "#risk" },
  { key: "follow-up", label: "Письма", active: true, href: "#follow-up" },
];

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-[11px] uppercase tracking-[0.12em] text-ink-secondary">{label}</dt>
      <dd className="text-[14px] text-ink">{value ?? <span className="text-ink-secondary">—</span>}</dd>
    </div>
  );
}

function Flag({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-surface-muted px-2 py-1 text-[12px] text-risk">
      <span aria-hidden>⚑</span>
      {children}
    </span>
  );
}

export function DealDetailView({
  deal,
  ownerName,
  contacts,
  health,
  stateStrip,
  stageEditorSlot,
  nextStepEditorSlot,
  discoverySlot,
  assessmentSlot,
  followUpSlot,
  tagsSlot,
}: {
  deal: DealRow;
  ownerName: string;
  contacts: ContactRow[];
  health: NextStepHealth;
  /** Ф6 — 5 сигналов нарратива (REQ-GLOB-002): процесс→хаос→потери→готовность→первый шаг. */
  stateStrip: StateStripSignal[];
  stageEditorSlot: React.ReactNode;
  nextStepEditorSlot: React.ReactNode;
  /** Ф4 — Discovery / AI-review-секция (S1-AI-002). */
  discoverySlot?: React.ReactNode;
  /** Ф5 — Manual Chaos / Loss Map / Risk (S1-DEAL-006/007/008). */
  assessmentSlot?: React.ReactNode;
  /** Sprint 3 / Ф1 — письма-напоминания (draft-only, S3-FU-001). */
  followUpSlot?: React.ReactNode;
  /** Issue #3 — метки сделки (свободные ярлыки): чипы + добавить/снять. */
  tagsSlot?: React.ReactNode;
}) {
  const alert = nextStepAlertText(health);
  const badFit = deal.status === "bad_fit_review";
  const riskRed = deal.riskLevel === "red";

  return (
    <div className="mx-auto max-w-4xl">
      {/* Sticky deal header (§5.2) — критичные поля сделки всегда видны. */}
      <header className="sticky top-0 z-10 -mx-6 border-b border-line bg-surface px-6 pb-5 pt-1">
        <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-accent-strong">
          {deal.companyName}
        </p>
        <h1 className="mt-1 font-serif text-2xl leading-tight tracking-tight text-ink">
          {deal.title}
        </h1>

        <dl className="mt-4 grid grid-cols-2 gap-x-8 gap-y-4 sm:grid-cols-4">
          <Field label="ICP" value={deal.icpFit} />
          <Field label="Источник" value={deal.source} />
          <Field label="Стадия" value={stageLabel(deal.funnelStage)} />
          <Field label="Статус" value={statusLabel(deal.status)} />
          <Field label="Owner" value={ownerName} />
          <Field label="Economic buyer" value={deal.economicBuyer} />
          <Field label="Champion" value={deal.champion} />
          <Field
            label="Qualification"
            value={deal.qualificationScore != null ? `${deal.qualificationScore} / 100` : null}
          />
          <Field
            label="Риск"
            value={deal.riskLevel ? RISK_LEVEL_LABELS[deal.riskLevel] ?? deal.riskLevel : null}
          />
          <Field label="Готовность КП" value={deal.proposalReadinessStatus} />
          <Field
            label="Next step owner"
            value={deal.nextStepOwner}
          />
          <Field label="Next step срок" value={deal.nextStepDueAt} />
        </dl>

        {(badFit || riskRed) && (
          <div className="mt-4 flex flex-wrap gap-2">
            {riskRed && <Flag>Красный риск</Flag>}
            {badFit && <Flag>Bad-fit ревью</Flag>}
          </div>
        )}

        {/* Ф6 (AC13, REQ-GLOB-002) — state-strip нарратива: процесс→хаос→потери→готовность→первый шаг. */}
        <StateStrip signals={stateStrip} />
      </header>

      {/* Tabs (§5.2): Overview активен; остальные — Sprint 2. */}
      <nav className="mt-5 flex gap-1 border-b border-line" aria-label="Разделы сделки">
        {DEAL_TABS.map((t) =>
          t.active ? (
            <a
              key={t.key}
              href={t.href}
              data-tab={t.key}
              data-active={true}
              className="rounded-t border-b-2 border-accent-strong px-3 py-2 text-[13px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-accent-strong"
            >
              {t.label}
            </a>
          ) : (
            <span
              key={t.key}
              data-active={false}
              className="px-3 py-2 text-[13px] text-ink-secondary"
            >
              {t.label}
              <span className="ml-1 text-[10px] text-line">· S2</span>
            </span>
          ),
        )}
      </nav>

      {/* Next step alert (REQ-DEAL-009) — обязателен для здоровой активной сделки. */}
      <section className="mt-6" aria-labelledby="next-step">
        <h2 id="next-step" className="font-serif text-lg tracking-tight text-ink">
          Следующий шаг
        </h2>
        {alert ? (
          <p
            data-alert="next-step"
            className="mt-2 inline-flex items-center gap-2 rounded-md bg-surface-muted px-3 py-1.5 text-[13px] text-risk"
          >
            <span aria-hidden>⚠</span>
            {alert}
          </p>
        ) : health.required ? (
          <p className="mt-2 inline-flex items-center gap-2 rounded-md bg-surface-muted px-3 py-1.5 text-[13px] text-ink">
            <span aria-hidden className="text-accent-strong">
              ✓
            </span>
            {deal.nextStep} · {deal.nextStepOwner} · до {deal.nextStepDueAt}
          </p>
        ) : (
          <p className="mt-2 text-[13px] text-ink-secondary">
            Сделка не в статусе «в работе» — обязательный next step не требуется.
          </p>
        )}
        <div className="mt-3">{nextStepEditorSlot}</div>
      </section>

      {/* Stage / status editor (REQ-DEAL-008) — гейты переходов. */}
      <section className="mt-8" aria-labelledby="stage">
        <h2 id="stage" className="font-serif text-lg tracking-tight text-ink">
          Стадия и статус
        </h2>
        <div className="mt-3">{stageEditorSlot}</div>
      </section>

      {/* Контакты (S1-DEAL-004). */}
      <section className="mt-8" aria-labelledby="contacts">
        <h2 id="contacts" className="font-serif text-lg tracking-tight text-ink">
          Контакты
        </h2>
        {contacts.length === 0 ? (
          <p className="mt-2 text-[13px] text-ink-secondary">Контактов пока нет.</p>
        ) : (
          <ul className="mt-3 flex flex-col">
            {contacts.map((c) => (
              <li
                key={c.id}
                className="flex items-baseline gap-3 border-t border-line py-3 text-[14px] last:border-b"
              >
                <span className="flex-1">
                  <span className="block text-ink">{c.name}</span>
                  <span className="block text-[13px] text-ink-secondary">
                    {c.roleTitle ?? c.clientRole ?? "—"}
                  </span>
                </span>
                <span className="flex flex-wrap gap-1">
                  {c.isEconomicBuyer === 1 && (
                    <span className="rounded bg-surface-muted px-1.5 py-0.5 text-[11px] text-ink-secondary">
                      Economic buyer
                    </span>
                  )}
                  {c.isChampion === 1 && (
                    <span className="rounded bg-surface-muted px-1.5 py-0.5 text-[11px] text-ink-secondary">
                      Champion
                    </span>
                  )}
                  {c.isDecisionMaker === 1 && (
                    <span className="rounded bg-surface-muted px-1.5 py-0.5 text-[11px] text-ink-secondary">
                      ЛПР
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Метки (issue #3) — свободные ярлыки на сделке (сквозной срез): чипы + добавить/снять. */}
      {tagsSlot && (
        <section className="mt-8" aria-labelledby="tags">
          <h2 id="tags" className="font-serif text-lg tracking-tight text-ink">
            Метки
          </h2>
          <div className="mt-3">{tagsSlot}</div>
        </section>
      )}

      {/* Discovery / AI-review (Ф4, S1-AI-002) — недоверенный вход → детерминированный разбор. */}
      <div id="discovery">{discoverySlot}</div>

      {/* Manual Chaos / Loss Map / Risk (Ф5, S1-DEAL-006/007/008). */}
      {assessmentSlot}

      {/* Письма-напоминания (Sprint 3 / Ф1, S3-FU-001) — только черновики, без внешней отправки. */}
      <div id="follow-up">{followUpSlot}</div>
    </div>
  );
}
