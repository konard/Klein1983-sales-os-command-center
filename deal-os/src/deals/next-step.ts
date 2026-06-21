// S1-DEAL-003 (Ф3, AC8) — обязательный next step для здоровой активной сделки (REQ-DEAL-009).
// Чистая детерминированная логика (без DB/Date): «now» инжектится — тесты задают фиксированную точку,
// рантайм передаёт текущее время. Правило: здоровой активной сделке (status=active) обязателен
// next step = действие + owner + дата; отсутствие → алерт; дата в прошлом → алерт «overdue».

import { isHealthyActive } from "./deal-model";

export interface NextStepInput {
  status: string | null | undefined;
  nextStep: string | null | undefined;
  nextStepOwner: string | null | undefined;
  nextStepDueAt: string | null | undefined;
}

export type NextStepAlertKind = "missing" | "overdue" | null;

export interface NextStepHealth {
  /** Применимо ли требование (только к здоровой активной сделке). */
  required: boolean;
  /** Все три поля заданы И дата в будущем. */
  satisfied: boolean;
  /** Каких полей не хватает (action/owner/date). */
  missing: ("action" | "owner" | "date")[];
  /** Нужно ли показать алерт (REQ-DEAL-009). */
  alert: boolean;
  alertKind: NextStepAlertKind;
}

function isBlank(v: string | null | undefined): boolean {
  return !v || v.trim().length === 0;
}

/**
 * Здоровье next step сделки. now — точка отсчёта «просрочено» (инжектится для детерминизма).
 * Неактивная/нездоровая сделка: требование не применяется (алерта нет — это не «здоровая активная»).
 */
export function nextStepHealth(deal: NextStepInput, now: Date): NextStepHealth {
  if (!isHealthyActive(deal.status)) {
    return { required: false, satisfied: false, missing: [], alert: false, alertKind: null };
  }

  const missing: NextStepHealth["missing"] = [];
  if (isBlank(deal.nextStep)) missing.push("action");
  if (isBlank(deal.nextStepOwner)) missing.push("owner");
  if (isBlank(deal.nextStepDueAt)) missing.push("date");

  if (missing.length > 0) {
    return { required: true, satisfied: false, missing, alert: true, alertKind: "missing" };
  }

  // Все три заданы — проверяем срок. Невалидная дата трактуется как «missing date».
  const due = Date.parse(deal.nextStepDueAt as string);
  if (Number.isNaN(due)) {
    return {
      required: true,
      satisfied: false,
      missing: ["date"],
      alert: true,
      alertKind: "missing",
    };
  }
  if (due < now.getTime()) {
    return { required: true, satisfied: false, missing: [], alert: true, alertKind: "overdue" };
  }

  return { required: true, satisfied: true, missing: [], alert: false, alertKind: null };
}

/** Краткий человекочитаемый текст алерта (для заголовка сделки / списка). */
export function nextStepAlertText(h: NextStepHealth): string | null {
  if (!h.alert) return null;
  if (h.alertKind === "overdue") return "Срок next step истёк — обнови действие, owner или дату";
  const ru: Record<string, string> = { action: "действие", owner: "owner", date: "дату" };
  return `Нет next step: укажи ${h.missing.map((m) => ru[m]).join(", ")}`;
}
