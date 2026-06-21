// S1-TE-003 (Ф2, AC5) — объяснимый readiness-score ПО КОМПОНЕНТАМ. ЧИСТАЯ (без React/DB).
//
// КОУЧИНГОВЫЙ/advisory сигнал: показывается менеджеру и Head по 6 измерениям (pain discovery / loss /
// clarity / safety / next step / handoff), но ПОСЛЕ онбординга НЕ блокирует дневную работу (REQ-TRAIN-004,
// §12.4 «scores must be compact but explainable»). Не «один непрозрачный балл» — всегда с разбивкой.

import { READINESS_COMPONENTS, type ReadinessComponent } from "./content";

/** Форма строки readiness_snapshots (подмножество колонок, нужное для разбивки). */
export interface ReadinessSnapshotLike {
  score: number | null;
  painDiscoveryScore: number | null;
  lossMappingScore: number | null;
  clarityScore: number | null;
  safetyScore: number | null;
  nextStepScore: number | null;
  handoffScore: number | null;
}

export interface ReadinessComponentView {
  key: ReadinessComponent["key"];
  label: string;
  hint: string;
  /** null → данных пока нет (sparse data, §REQ-TRAIN-004 opaque-score warning state). */
  score: number | null;
}

export interface ReadinessView {
  overall: number | null;
  components: ReadinessComponentView[];
  /** Контракт: это коучинговый сигнал, НЕ повторная блокировка после онбординга (AC5). */
  advisory: true;
  /** Нет ни одного компонента с данными (показать «появится после практики»). */
  sparse: boolean;
}

const COLUMN: Record<ReadinessComponent["key"], keyof ReadinessSnapshotLike> = {
  pain_discovery: "painDiscoveryScore",
  loss_mapping: "lossMappingScore",
  clarity: "clarityScore",
  safety: "safetyScore",
  next_step: "nextStepScore",
  handoff: "handoffScore",
};

/** Построить объяснимую разбивку readiness из снимка (или пустую при отсутствии данных). */
export function buildReadinessView(snapshot: ReadinessSnapshotLike | null): ReadinessView {
  const components: ReadinessComponentView[] = READINESS_COMPONENTS.map((c) => ({
    key: c.key,
    label: c.label,
    hint: c.hint,
    score: snapshot ? snapshot[COLUMN[c.key]] ?? null : null,
  }));
  const sparse = components.every((c) => c.score === null);
  return { overall: snapshot?.score ?? null, components, advisory: true, sparse };
}
