// S1-DEAL-006/007/008 (Ф5, AC12) — презентационная инспекция Manual Chaos / Loss Map / Risk
// (без hooks → SSR-тестируемая). Источник: UX/IA §5.2 (deal tabs). score-бейджи, hypothesis/claim,
// qualification 0-100 ОТДЕЛЬНО от risk-grid, red-override флаги. Create-острова — в слотах.

import { isLossCandidate } from "../chaos/chaos-model";
import { lossClaimStatus } from "../loss/loss-model";
import { RED_OVERRIDE_LABELS, RISK_CRITERION_LABELS, interpretation, isRedOverride, type RiskCriterion } from "../risk/risk-model";
import type { ChaosRow } from "../chaos/chaos-service";
import type { LossRow } from "../loss/loss-service";
import type { RiskScoreRow } from "../risk/risk-service";

function Badge({ children, tone = "muted" }: { children: React.ReactNode; tone?: "muted" | "risk" | "ok" }) {
  const cls = tone === "risk" ? "text-risk" : tone === "ok" ? "text-success" : "text-ink-secondary";
  return <span className={`inline-flex items-center rounded bg-surface-muted px-1.5 py-0.5 text-[11px] ${cls}`}>{children}</span>;
}

function ChaosSection({ rows, addSlot }: { rows: ChaosRow[]; addSlot?: React.ReactNode }) {
  return (
    <section className="mt-8" aria-labelledby="manual-chaos" data-section="manual-chaos">
      <h2 id="manual-chaos" className="font-serif text-lg tracking-tight text-ink">Ручной хаос</h2>
      {rows.length === 0 ? (
        <p className="mt-2 text-[13px] text-ink-secondary">Строк пока нет.</p>
      ) : (
        <ul className="mt-3 flex flex-col">
          {rows.map((r) => (
            <li
              key={r.id}
              data-chaos-row={r.id}
              data-score={r.score ?? ""}
              data-loss-candidate={isLossCandidate(r.score) ? "true" : undefined}
              className="flex items-baseline gap-3 border-t border-line py-3 text-[14px] last:border-b"
            >
              <span className="flex-1">
                <span className="block text-ink">{r.processStep ?? "—"} · {r.manualAction ?? ""}</span>
                <span className="block text-[13px] text-ink-secondary">{r.whatBreaks ?? ""}</span>
              </span>
              <span className="flex flex-wrap items-center gap-1">
                <Badge tone={(r.score ?? 0) >= 4 ? "risk" : "muted"}>score {r.score ?? "—"}</Badge>
                {isLossCandidate(r.score) && <Badge tone="risk">loss-кандидат</Badge>}
                {r.nextAction && <Badge tone="ok">next: {r.nextAction}</Badge>}
              </span>
            </li>
          ))}
        </ul>
      )}
      {addSlot && <div className="mt-3">{addSlot}</div>}
    </section>
  );
}

function LossSection({ rows, addSlot }: { rows: LossRow[]; addSlot?: React.ReactNode }) {
  return (
    <section className="mt-8" aria-labelledby="loss-map" data-section="loss-map">
      <h2 id="loss-map" className="font-serif text-lg tracking-tight text-ink">Карта потерь</h2>
      {rows.length === 0 ? (
        <p className="mt-2 text-[13px] text-ink-secondary">Строк пока нет.</p>
      ) : (
        <ul className="mt-3 flex flex-col">
          {rows.map((r) => {
            const status = lossClaimStatus({ evidence: r.evidence, confidence: r.confidence, baselineStatus: r.baselineStatus });
            return (
              <li
                key={r.id}
                data-loss-row={r.id}
                data-claim-status={status}
                data-hypothesis={status === "hypothesis" ? "true" : undefined}
                className="flex items-baseline gap-3 border-t border-line py-3 text-[14px] last:border-b"
              >
                <span className="flex-1">
                  <span className="block text-ink">{r.loss ?? "—"}</span>
                  <span className="block text-[13px] text-ink-secondary">{r.lossCategory ?? ""} · {r.whereItHappens ?? ""}</span>
                </span>
                <span className="flex flex-wrap items-center gap-1">
                  <Badge tone="muted">conf: {r.confidence ?? "—"}</Badge>
                  {status === "hypothesis" ? <Badge tone="risk">гипотеза</Badge> : <Badge tone="ok">подтверждено</Badge>}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {addSlot && <div className="mt-3">{addSlot}</div>}
    </section>
  );
}

function RiskSection({ snapshot, addSlot }: { snapshot: RiskScoreRow | null; addSlot?: React.ReactNode }) {
  const overrides: string[] = snapshot?.redOverridesJson ? safe(snapshot.redOverridesJson) : [];
  const criteria: Partial<Record<RiskCriterion, number>> = snapshot?.criteriaJson ? safe(snapshot.criteriaJson) : {};
  return (
    <section className="mt-8" aria-labelledby="risk" data-section="risk">
      <h2 id="risk" className="font-serif text-lg tracking-tight text-ink">Риск и квалификация</h2>
      {!snapshot ? (
        <p className="mt-2 text-[13px] text-ink-secondary">Снимка риска пока нет.</p>
      ) : (
        <div className="mt-3 flex flex-col gap-3" data-risk-snapshot={snapshot.id} data-risk-level={snapshot.riskLevel ?? ""}>
          {/* qualification 0-100 ОТДЕЛЬНО от risk-grid (REQ-DEAL-006). */}
          <div className="flex flex-wrap items-center gap-2 text-[13px]">
            <Badge tone="muted">Qualification: {snapshot.score0100 ?? "—"} / 100</Badge>
            <Badge tone="muted">Risk-grid: {snapshot.riskGridTotal ?? "—"} / 40</Badge>
            <Badge tone={snapshot.riskLevel === "red" ? "risk" : snapshot.riskLevel === "green" ? "ok" : "muted"}>
              Уровень: {snapshot.riskLevel ?? "—"}
            </Badge>
            <Badge tone="muted">{interpretation(snapshot.riskGridTotal ?? 0)}</Badge>
          </div>
          {overrides.length > 0 && (
            <ul className="flex flex-col gap-1" data-section="red-overrides">
              {overrides.filter(isRedOverride).map((o) => (
                <li key={o} data-red-override={o} className="rounded-md border border-line bg-surface-muted px-3 py-1.5 text-[13px] text-risk">
                  ⚑ Red override: {RED_OVERRIDE_LABELS[o]}
                </li>
              ))}
            </ul>
          )}
          {Object.keys(criteria).length > 0 && (
            <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-[12px] sm:grid-cols-4">
              {Object.entries(criteria).map(([k, v]) => (
                <div key={k} className="flex justify-between gap-2">
                  <dt className="text-ink-secondary">{RISK_CRITERION_LABELS[k as RiskCriterion] ?? k}</dt>
                  <dd className="text-ink">{String(v)}</dd>
                </div>
              ))}
            </dl>
          )}
          {snapshot.topRisk && <p className="text-[13px] text-ink">Top risk: {snapshot.topRisk}</p>}
          {snapshot.nextAction && <p className="text-[13px] text-ink-secondary">Next action: {snapshot.nextAction}</p>}
        </div>
      )}
      {addSlot && <div className="mt-3">{addSlot}</div>}
    </section>
  );
}

export function AssessmentView({
  chaosRows,
  lossRows,
  riskSnapshot,
  chaosAddSlot,
  lossAddSlot,
  riskAddSlot,
}: {
  chaosRows: ChaosRow[];
  lossRows: LossRow[];
  riskSnapshot: RiskScoreRow | null;
  chaosAddSlot?: React.ReactNode;
  lossAddSlot?: React.ReactNode;
  riskAddSlot?: React.ReactNode;
}) {
  return (
    <>
      <ChaosSection rows={chaosRows} addSlot={chaosAddSlot} />
      <LossSection rows={lossRows} addSlot={lossAddSlot} />
      <RiskSection snapshot={riskSnapshot} addSlot={riskAddSlot} />
    </>
  );
}

function safe<T>(json: string): T {
  try {
    return JSON.parse(json) as T;
  } catch {
    return [] as unknown as T;
  }
}
