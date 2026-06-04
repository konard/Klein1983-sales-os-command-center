// S1-DEAL-003 (Ф3, AC8) — гейты переходов стадии (REQ-DEAL-008). Источник: Architecture Data Spec
// §10.1 (Stage Gates) + sales-process-playbook. Чистая функция: blockers (жёсткий блок) +
// warnings (предупреждение, но переход разрешён). Контекст инжектится (поля сделки + наличие
// связанных строк Chaos/Loss/Risk) — так логика тестируется без HTTP/DB.
//
// Гейтим ТОЛЬКО движение вперёд по воронке (stageOrder растёт). Возврат назад/в тот же — без блока
// (с аудитом). Терминальные переходы (won/lost/handoff) — мягкие, без жёстких блоков на уровне Ф3.

import { stageOrder, type FunnelStage } from "./deal-model";

/** Контекст для оценки гейта: поля сделки + счётчики связанных сущностей (§10.1 inputs). */
export interface GateContext {
  painSummary: string | null | undefined;
  goalSummary: string | null | undefined;
  processSummary: string | null | undefined;
  ownerOfProcess: string | null | undefined;
  proposedFirstStep: string | null | undefined;
  dataSecurityNotes: string | null | undefined;
  champion: string | null | undefined;
  budgetStatus: string | null | undefined;
  nextStep: string | null | undefined;
  /** Наличие строк карты ручного хаоса / потерь / снимков риска у сделки (Ф5-сущности, уже в схеме). */
  chaosRowCount: number;
  lossRowCount: number;
  riskScoreCount: number;
}

export interface GateRequirement {
  key: string;
  label: string;
  satisfied: (ctx: GateContext) => boolean;
}

export interface GateRule {
  blockers: GateRequirement[];
  warnings: GateRequirement[];
}

function present(v: string | null | undefined): boolean {
  return !!v && v.trim().length > 0;
}

// Требования по ЦЕЛЕВОЙ стадии (§10.1). Стадии без явной строки — без жёстких требований.
const STAGE_GATES: Partial<Record<FunnelStage, GateRule>> = {
  qualification: {
    blockers: [
      {
        key: "pain_or_goal",
        label: "Боль или бизнес-проблема зафиксирована",
        satisfied: (c) => present(c.painSummary) || present(c.goalSummary),
      },
      {
        key: "process_owner",
        label: "Кандидат-владелец процесса назван",
        satisfied: (c) => present(c.ownerOfProcess),
      },
    ],
    warnings: [
      { key: "budget_known", label: "Бюджет не выяснен", satisfied: (c) => present(c.budgetStatus) },
      { key: "champion", label: "Нет чемпиона", satisfied: (c) => present(c.champion) },
    ],
  },
  discovery_meeting: {
    blockers: [
      {
        key: "process_summary",
        label: "Сводка процесса заполнена",
        satisfied: (c) => present(c.processSummary),
      },
      { key: "owner", label: "Владелец процесса назначен", satisfied: (c) => present(c.ownerOfProcess) },
      { key: "next_step", label: "Назначен следующий шаг", satisfied: (c) => present(c.nextStep) },
    ],
    warnings: [
      {
        key: "data_security",
        label: "Слабые заметки о данных/безопасности",
        satisfied: (c) => present(c.dataSecurityNotes),
      },
    ],
  },
  presale_scoping: {
    blockers: [
      { key: "manual_chaos", label: "Есть строки ручного хаоса", satisfied: (c) => c.chaosRowCount > 0 },
      { key: "loss_hypothesis", label: "Есть гипотезы потерь", satisfied: (c) => c.lossRowCount > 0 },
      { key: "risks", label: "Риски оценены", satisfied: (c) => c.riskScoreCount > 0 },
      {
        key: "proposed_first_step",
        label: "Предложен первый безопасный шаг",
        satisfied: (c) => present(c.proposedFirstStep),
      },
    ],
    warnings: [],
  },
  proposal: {
    blockers: [
      { key: "confirmed_pain", label: "Подтверждённая боль", satisfied: (c) => present(c.painSummary) },
      { key: "process", label: "Процесс описан", satisfied: (c) => present(c.processSummary) },
      { key: "owner", label: "Владелец назначен", satisfied: (c) => present(c.ownerOfProcess) },
      {
        key: "scope_first_step",
        label: "Границы / первый шаг заданы",
        satisfied: (c) => present(c.proposedFirstStep),
      },
    ],
    warnings: [],
  },
};

export interface GateEvaluation {
  allowed: boolean;
  /** Невыполненные жёсткие требования (блокируют переход). */
  blockers: { key: string; label: string }[];
  /** Невыполненные мягкие требования (переход разрешён, но предупреждаем). */
  warnings: { key: string; label: string }[];
  /** Двигаемся ли вперёд по воронке (гейт применяется только к forward). */
  forward: boolean;
}

/**
 * Оценить переход fromStage → toStage по контексту. Forward + есть невыполненные blockers → allowed=false.
 * Назад/в ту же стадию → allowed=true (гейт не применяется), warnings не считаем.
 */
export function evaluateStageTransition(
  fromStage: string | null | undefined,
  toStage: FunnelStage,
  ctx: GateContext,
): GateEvaluation {
  const forward = stageOrder(toStage) > stageOrder(fromStage);
  const rule = STAGE_GATES[toStage];

  if (!forward || !rule) {
    return { allowed: true, blockers: [], warnings: [], forward };
  }

  const blockers = rule.blockers
    .filter((r) => !r.satisfied(ctx))
    .map((r) => ({ key: r.key, label: r.label }));
  const warnings = rule.warnings
    .filter((r) => !r.satisfied(ctx))
    .map((r) => ({ key: r.key, label: r.label }));

  return { allowed: blockers.length === 0, blockers, warnings, forward };
}
