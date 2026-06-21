// S3-FU-001/003 (Sprint 3 / M4, AC1/AC5) — чистая модель follow-up: контент (REQ-FU-001),
// полнота для пометки «отправлено вручную», и Should-предупреждения редактора (REQ-FU-005).
// Никаких эффектов/БД/AI — только проверки над введёнными полями.

import type { CadenceStage } from "./cadence";

/** Контент письма (REQ-FU-001): summary, 2-4 боли/потери, agreed/open, next step, client asks,
 *  owner/date, send timing. Всё опционально на этапе черновика; полнота требуется для sent_manually. */
export interface FollowUpContent {
  summary?: string | null;
  painsLosses?: string[];
  agreedItems?: string[];
  openItems?: string[];
  nextStep?: string | null;
  clientAsks?: string[];
  ownerName?: string | null;
  dueDate?: string | null;
  sendTiming?: string | null;
}

function nonEmpty(s: string | null | undefined): boolean {
  return typeof s === "string" && s.trim().length > 0;
}

export interface CompletenessResult {
  complete: boolean;
  missing: string[];
}

/**
 * Полнота письма для готовности к ручной отправке (REQ-FU-001).
 * Требуем: summary, 2–4 боли/потери, next step, owner, due date, send timing.
 * «Missing next step» — явное UX-состояние (REQ-FU-001), поэтому проверяется отдельной меткой.
 */
export function evaluateCompleteness(c: FollowUpContent): CompletenessResult {
  const missing: string[] = [];
  if (!nonEmpty(c.summary)) missing.push("summary");
  const pains = (c.painsLosses ?? []).filter(nonEmpty);
  if (pains.length < 2) missing.push("pains_losses_min_2");
  if (pains.length > 4) missing.push("pains_losses_max_4");
  if (!nonEmpty(c.nextStep)) missing.push("next_step");
  if (!nonEmpty(c.ownerName)) missing.push("owner");
  if (!nonEmpty(c.dueDate)) missing.push("due_date");
  if (!nonEmpty(c.sendTiming)) missing.push("send_timing");
  return { complete: missing.length === 0, missing };
}

/** Единый текст письма для unsafe-promise сканера и предупреждений (детерминированная склейка). */
export function composeFollowUpText(c: FollowUpContent): string {
  return [
    c.summary,
    ...(c.painsLosses ?? []),
    ...(c.agreedItems ?? []),
    ...(c.openItems ?? []),
    c.nextStep,
    ...(c.clientAsks ?? []),
    c.sendTiming,
  ]
    .filter((s): s is string => typeof s === "string" && s.trim().length > 0)
    .join("\n");
}

// ── S3-FU-003 (Should, REQ-FU-005) — предупреждения редактора ─────────────────
export type FollowUpWarningCode = "generic_pressure" | "false_urgency" | "too_long";

export interface FollowUpWarning {
  code: FollowUpWarningCode;
  message: string;
}

// Дженерик-давление без ценности: «ну что?», «есть новости?», «просто напоминаю» (follow-up-rules
// §Forbidden: no generic pressure / «ну что там?»).
const GENERIC_PRESSURE =
  /\bну\s+что\b|есть\s+(?:ли\s+)?(?:новост|подвижк|апдейт)|просто\s+напомина|когда\s+уже|жд[её]м\s+(?:вашего\s+)?ответ|any\s+update\?/i;
// Ложная срочность: «срочно», «только сегодня», «последний шанс», «горит».
const FALSE_URGENCY =
  /\bсрочно\b|только\s+сегодня|последн\w+\s+шанс|немедленн|это\s+горит|act\s+now|last\s+chance|только\s+до\s+конца\s+дня/i;
/** Порог «слишком длинно» (символов в склеенном тексте). */
export const TOO_LONG_THRESHOLD = 1200;

/** Should-предупреждения по контенту (REQ-FU-005). Не блокируют — это подсказки качества. */
export function followUpWarnings(c: FollowUpContent): FollowUpWarning[] {
  const text = composeFollowUpText(c);
  const out: FollowUpWarning[] = [];
  if (GENERIC_PRESSURE.test(text)) {
    out.push({
      code: "generic_pressure",
      message: "Похоже на дженерик-давление без ценности («ну что?», «просто напоминаю»). Добавьте конкретику: боль, договорённость, следующий шаг.",
    });
  }
  if (FALSE_URGENCY.test(text)) {
    out.push({
      code: "false_urgency",
      message: "Ложная срочность («срочно», «последний шанс»). Уберите давление, оставьте реальную причину и срок.",
    });
  }
  if (text.length > TOO_LONG_THRESHOLD) {
    out.push({
      code: "too_long",
      message: `Письмо слишком длинное (${text.length} символов). Короткое письмо читают; сократите до сути.`,
    });
  }
  return out;
}

/** Подпись UX-статуса письма для вью/демо. */
export function followUpStateLabel(args: {
  status: string;
  cadenceStage: CadenceStage;
  unsafePromiseStatus: string;
  complete: boolean;
}): string {
  if (args.status === "sent_manually") return "Отправлено вручную";
  if (args.unsafePromiseStatus === "blocked") return "Заблокировано: небезопасное обещание";
  if (args.unsafePromiseStatus === "approval_required") return "Требуется согласование";
  if (!args.complete) return "Черновик (не хватает полей)";
  if (args.unsafePromiseStatus === "clear") return "Готово к ручной отправке";
  return "Черновик";
}
