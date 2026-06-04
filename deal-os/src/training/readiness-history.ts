// S4-TRN-003 (Sprint 4 / M5, AC7) — балл готовности с КОМПОНЕНТАМИ и ИСТОРИЕЙ (не одна цифра).
// Источник: Functional REQ-TRAIN-004 (explainable by components AND history), §7.4, RISK R-013.
//
// Строится ПОВЕРХ readiness-model.ts (Sprint 1, разбивка по 6 компонентам). Добавляет: запись
// нового снимка (после ролевой/проверки) и ИСТОРИЮ снимков (динамика балла во времени). Запись —
// через central write helper; чтение детерминированно (по createdAt). Сигнал коучинговый (advisory).

import { randomUUID } from "node:crypto";
import { desc, eq } from "drizzle-orm";
import { readinessSnapshots } from "../db/schema";
import { commitWrite } from "../data/write-helper";
import type { Db } from "../db/client";
import { READINESS_COMPONENTS, type ReadinessComponent } from "./content";
import { buildReadinessView, type ReadinessView, type ReadinessSnapshotLike } from "./readiness-model";

/** Колонки компонентов снимка (для записи). */
const COLUMN: Record<ReadinessComponent["key"], keyof typeof readinessSnapshots.$inferInsert> = {
  pain_discovery: "painDiscoveryScore",
  loss_mapping: "lossMappingScore",
  clarity: "clarityScore",
  safety: "safetyScore",
  next_step: "nextStepScore",
  handoff: "handoffScore",
};

export interface RecordReadinessInput {
  userId: string;
  /** Баллы по 6 компонентам (1–5 или 0–100 — единая шкала на уровне источника). */
  components: Partial<Record<ReadinessComponent["key"], number>>;
  /** Доп. метрика (напр. дисциплина по сделкам). */
  dealHygieneScore?: number | null;
  /** Происхождение снимка (roleplay/quiz/manual) — в source_metrics. */
  basis?: string;
  now?: string;
  id?: string;
}

/** Записать снимок готовности (overall = среднее доступных компонентов). */
export function recordReadinessSnapshot(db: Db, input: RecordReadinessInput): string {
  const id = input.id ?? randomUUID();
  const present = READINESS_COMPONENTS.map((c) => input.components[c.key]).filter(
    (v): v is number => typeof v === "number",
  );
  const overall = present.length > 0 ? Math.round(present.reduce((a, b) => a + b, 0) / present.length) : null;

  commitWrite(db, {
    validate: () => input,
    mutate: (tx) => {
      const values: typeof readinessSnapshots.$inferInsert = {
        id,
        userId: input.userId,
        score: overall,
        dealHygieneScore: input.dealHygieneScore ?? null,
        sourceMetricsJson: JSON.stringify({ basis: input.basis ?? "manual" }),
      };
      for (const c of READINESS_COMPONENTS) {
        const v = input.components[c.key];
        if (typeof v === "number") {
          (values as Record<string, unknown>)[COLUMN[c.key]] = v;
        }
      }
      if (input.now) {
        values.createdAt = input.now;
        values.updatedAt = input.now;
      }
      tx.insert(readinessSnapshots).values(values).run();
    },
    audit: {
      actorUserId: input.userId,
      action: "training.readiness.snapshot",
      entityType: "readiness_snapshot",
      entityId: id,
      newValueSummary: `overall=${overall ?? "—"} (${input.basis ?? "manual"})`,
    },
    analytics: {
      eventName: "readiness_snapshot_created",
      userId: input.userId,
      entityType: "readiness_snapshot",
      entityId: id,
      payload: { overall: overall ?? null, basis: input.basis ?? "manual" },
    },
  });
  return id;
}

/** Точка истории: балл во времени (для динамики, не одна цифра). */
export interface ReadinessHistoryPoint {
  id: string;
  score: number | null;
  createdAt: string;
}

export interface ReadinessReport {
  /** Текущая разбивка по компонентам (последний снимок) — REQ-TRAIN-004 «components». */
  current: ReadinessView;
  /** История баллов (новые → старые) — REQ-TRAIN-004 «history». */
  history: ReadinessHistoryPoint[];
  /** Есть ли более одного снимка (показывать динамику). */
  hasHistory: boolean;
}

/**
 * Объяснимый отчёт готовности: компоненты последнего снимка + история баллов.
 * Не «одна непрозрачная цифра» (REQ-TRAIN-004): всегда разбивка + динамика.
 */
export function buildReadinessReport(db: Db, userId: string, limit = 10): ReadinessReport {
  const rows = db
    .select()
    .from(readinessSnapshots)
    .where(eq(readinessSnapshots.userId, userId))
    .orderBy(desc(readinessSnapshots.createdAt))
    .limit(limit)
    .all();

  const latest: ReadinessSnapshotLike | null = rows[0]
    ? {
        score: rows[0].score,
        painDiscoveryScore: rows[0].painDiscoveryScore,
        lossMappingScore: rows[0].lossMappingScore,
        clarityScore: rows[0].clarityScore,
        safetyScore: rows[0].safetyScore,
        nextStepScore: rows[0].nextStepScore,
        handoffScore: rows[0].handoffScore,
      }
    : null;

  const history: ReadinessHistoryPoint[] = rows.map((r) => ({
    id: r.id,
    score: r.score,
    createdAt: r.createdAt,
  }));

  return {
    current: buildReadinessView(latest),
    history,
    hasHistory: history.length > 1,
  };
}
