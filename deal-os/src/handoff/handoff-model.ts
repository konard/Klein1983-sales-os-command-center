// S6-HAND-001 (Sprint 6 / M7) — чистая логика передачи: полнота + гейт + читаемые причины.
// Источник: Functional REQ-HAND-001 (обязательные поля), REQ-HAND-002 (гейт ready), R-014.
//
// Гейт ready (REQ-HAND-002): handoff_ready блокируется, если НЕ заполнены гейт-поля —
// «что обещано»/«что НЕ обещано», процесс, риски, заметки данные/безопасность. Проверяем
// НАЛИЧИЕ + НЕТРИВИАЛЬНОСТЬ (не только присутствие поля). completeness_score — доля всех
// обязательных полей (для отображения), отдельно от жёсткого гейта.
//
// Никаких побочных эффектов/записи — только вычисление (тестируется как property).

/** Поля передачи, релевантные для полноты/гейта (подмножество строки handoffs). */
export interface HandoffFields {
  businessProblem?: string | null;
  desiredResult?: string | null;
  currentProcess?: string | null;
  whereProcessBreaks?: string | null;
  usersJson?: string | null;
  toolsJson?: string | null;
  integrations?: string | null;
  dataNotes?: string | null;
  securityLegalNotes?: string | null;
  timeline?: string | null;
  budgetStatus?: string | null;
  promised?: string | null;
  mustNotBePromised?: string | null;
  risksUnknownsJson?: string | null;
  agreedNextStep?: string | null;
  materialsSentJson?: string | null;
}

/** Минимальная длина «нетривиального» текстового поля (после trim). */
const MIN_TEXT = 3;

/** Непустой нетривиальный текст. */
export function isNonTrivial(value: string | null | undefined, min = MIN_TEXT): boolean {
  return typeof value === "string" && value.trim().length >= min;
}

/** Непустой JSON-массив (≥1 непустой элемент). Невалидный JSON → false. */
export function hasListItems(json: string | null | undefined): boolean {
  if (typeof json !== "string" || json.trim().length === 0) return false;
  try {
    const parsed = JSON.parse(json);
    if (!Array.isArray(parsed)) return false;
    return parsed.some((x) => typeof x === "string" && x.trim().length > 0);
  } catch {
    return false;
  }
}

/** Структурированная причина блокировки (читаема по-русски: поле + что не так + путь разблокировки). */
export interface HandoffBlocker {
  field: string;
  label: string;
  reason: string;
  unblockPath: string;
}

/** Все обязательные поля передачи (REQ-HAND-001) — для completeness_score. */
const REQUIRED_FIELDS: { field: keyof HandoffFields; kind: "text" | "list" }[] = [
  { field: "businessProblem", kind: "text" },
  { field: "desiredResult", kind: "text" },
  { field: "currentProcess", kind: "text" },
  { field: "whereProcessBreaks", kind: "text" },
  { field: "usersJson", kind: "list" },
  { field: "toolsJson", kind: "list" },
  { field: "integrations", kind: "text" },
  { field: "dataNotes", kind: "text" },
  { field: "securityLegalNotes", kind: "text" },
  { field: "timeline", kind: "text" },
  { field: "budgetStatus", kind: "text" },
  { field: "promised", kind: "text" },
  { field: "mustNotBePromised", kind: "text" },
  { field: "risksUnknownsJson", kind: "list" },
  { field: "agreedNextStep", kind: "text" },
  { field: "materialsSentJson", kind: "list" },
];

function fieldPresent(h: HandoffFields, field: keyof HandoffFields, kind: "text" | "list"): boolean {
  return kind === "list" ? hasListItems(h[field]) : isNonTrivial(h[field]);
}

/** Доля заполненных обязательных полей, 0..100 (для отображения, не жёсткий гейт). */
export function completenessScore(h: HandoffFields): number {
  const present = REQUIRED_FIELDS.filter((f) => fieldPresent(h, f.field, f.kind)).length;
  return Math.round((present / REQUIRED_FIELDS.length) * 100);
}

/**
 * Жёсткие гейт-блокеры (REQ-HAND-002): без них handoff_ready невозможен. Возвращает читаемые причины.
 * Пусто → передачу можно помечать ready.
 */
export function gateBlockers(h: HandoffFields): HandoffBlocker[] {
  const blockers: HandoffBlocker[] = [];

  if (!isNonTrivial(h.promised)) {
    blockers.push({
      field: "promised",
      label: "Что обещано",
      reason: "Раздел «Что обещано клиенту» не заполнен.",
      unblockPath: "Опишите, что именно обещано клиенту на этом этапе.",
    });
  }
  if (!isNonTrivial(h.mustNotBePromised)) {
    blockers.push({
      field: "mustNotBePromised",
      label: "Что НЕ обещано",
      reason: "Раздел «Что НЕ обещано / границы» не заполнен.",
      unblockPath: "Зафиксируйте, что Delivery не должна обещать (границы scope).",
    });
  }
  if (!isNonTrivial(h.currentProcess)) {
    blockers.push({
      field: "currentProcess",
      label: "Процесс клиента",
      reason: "Текущий процесс клиента не описан.",
      unblockPath: "Опишите, как сейчас устроен процесс у клиента.",
    });
  }
  if (!hasListItems(h.risksUnknownsJson)) {
    blockers.push({
      field: "risksUnknownsJson",
      label: "Риски и неизвестные",
      reason: "Список рисков/неизвестных пуст.",
      unblockPath: "Добавьте хотя бы один риск или открытый вопрос для Delivery.",
    });
  }
  if (!isNonTrivial(h.dataNotes) || !isNonTrivial(h.securityLegalNotes)) {
    blockers.push({
      field: "dataSecurity",
      label: "Данные и безопасность",
      reason: "Не заполнены заметки по данным и/или безопасности/легал.",
      unblockPath: "Заполните и заметки по данным, и заметки по безопасности/легал.",
    });
  }

  return blockers;
}

export type HandoffReadiness = "ready" | "blocked";

export interface HandoffEvaluation {
  score: number;
  readiness: HandoffReadiness;
  blockers: HandoffBlocker[];
  canMarkReady: boolean;
}

/** Полная оценка передачи: score + жёсткий гейт + блокеры. */
export function evaluateHandoff(h: HandoffFields): HandoffEvaluation {
  const blockers = gateBlockers(h);
  const canMarkReady = blockers.length === 0;
  return {
    score: completenessScore(h),
    readiness: canMarkReady ? "ready" : "blocked",
    blockers,
    canMarkReady,
  };
}
