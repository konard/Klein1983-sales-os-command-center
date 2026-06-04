// S6-HAND-002 (Sprint 6 / M7) — view-model передачи: состояние + тон + читаемые блокеры.
// Чистая логика (тестируется как property), без React. Источник состояний: UX State Matrix §6.2
// (blocked/warning/ready), REQ-HAND-002.

import type { HandoffBlocker, HandoffEvaluation } from "./handoff-model";

export type HandoffStateKey = "blocked" | "ready_to_mark" | "ready";

export interface HandoffViewModel {
  stateKey: HandoffStateKey;
  stateLabel: string;
  /** Семантический тон для UI (risk/accent/success) — маппится на токены дизайна. */
  tone: "risk" | "accent" | "success";
  score: number;
  blockers: HandoffBlocker[];
  /** Можно ли нажимать «Пометить готовой» (гейт пройден, ещё не ready). */
  canMarkReady: boolean;
}

/**
 * Построить view-model из оценки передачи + текущего статуса.
 * - есть блокеры → blocked (risk): показываем причины и путь разблокировки;
 * - блокеров нет, статус не ready → ready_to_mark (accent): гейт пройден, можно пометить;
 * - статус ready → ready (success).
 */
export function buildHandoffViewModel(
  evaluation: HandoffEvaluation,
  status: string,
): HandoffViewModel {
  if (status === "ready") {
    return {
      stateKey: "ready",
      stateLabel: "Готова к передаче",
      tone: "success",
      score: evaluation.score,
      blockers: [],
      canMarkReady: false,
    };
  }
  if (!evaluation.canMarkReady) {
    return {
      stateKey: "blocked",
      stateLabel: "Заблокирована: заполните обязательные разделы",
      tone: "risk",
      score: evaluation.score,
      blockers: evaluation.blockers,
      canMarkReady: false,
    };
  }
  return {
    stateKey: "ready_to_mark",
    stateLabel: "Гейт пройден — можно пометить готовой",
    tone: "accent",
    score: evaluation.score,
    blockers: [],
    canMarkReady: true,
  };
}
