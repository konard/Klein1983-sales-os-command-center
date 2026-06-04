// S1-DEAL-001 (Ф1, AC1 / QA-AI-UI-001) — модель правой панели «Советник» (AI Coach). ЧИСТАЯ.
//
// Панель — НЕ автономный продавец и НЕ пункт rail (UX §7.1): supervised assistant, all outputs
// require human review. Состояния вывода (UX §7.3 + AC1): 7 статусов, каждый с reason + action.
// Свёрнутый вид → badge с числом НЕРЕШЁННЫХ. Панель НИКОГДА не прячет критичные поля сделки —
// они живут в рабочей области (CRITICAL_FIELDS), панель лишь советует (pre-mortem P9).
//
// В Ф1 live-AI нет (M6, non-goal): SAMPLE_ADVISOR — детерминированный демо-набор «по одному
// элементу на статус», чтобы QA-AI-UI-001 проверил рендер всех состояний и badge.

export type AdvisorStatus =
  | "draft"
  | "suggested"
  | "needs_review"
  | "low_confidence"
  | "approval_required"
  | "blocked"
  | "rejected";

export interface AdvisorStateMeta {
  status: AdvisorStatus;
  label: string;
  /** Считается ли «нерешённым» (входит в badge свёрнутой панели). */
  unresolved: boolean;
}

/** Метаданные 7 состояний (UX §7.3, порядок приоритета сверху вниз). */
export const ADVISOR_STATES: readonly AdvisorStateMeta[] = [
  { status: "blocked", label: "Заблокировано", unresolved: true },
  { status: "approval_required", label: "Нужно согласование", unresolved: true },
  { status: "needs_review", label: "Нужна проверка", unresolved: true },
  { status: "low_confidence", label: "Низкая уверенность", unresolved: true },
  { status: "suggested", label: "Предложено", unresolved: true },
  { status: "draft", label: "Черновик", unresolved: false },
  { status: "rejected", label: "Отклонено", unresolved: false },
] as const;

export const ADVISOR_STATUS_LABEL: Record<AdvisorStatus, string> = Object.fromEntries(
  ADVISOR_STATES.map((s) => [s.status, s.label]),
) as Record<AdvisorStatus, string>;

export interface AdvisorItem {
  status: AdvisorStatus;
  /** Что заметил Советник. */
  title: string;
  /** Почему это важно (UX §12.3: статус = последствие). */
  reason: string;
  /** Глагол+объект для действия пользователя (Design Tokens v1 §UX-copy). */
  action: string;
}

/**
 * Критичные поля сделки — НИКОГДА не прячутся панелью Советника (AC1, pre-mortem P9).
 * Рендерятся в рабочей области (main), а не в правой панели.
 */
export const CRITICAL_FIELDS: readonly string[] = [
  "владелец",
  "ICP",
  "стадия",
  "статус",
  "next step",
] as const;

/** Сколько элементов «нерешённых» (для badge свёрнутой панели). */
export function unresolvedCount(items: readonly AdvisorItem[]): number {
  const unresolvedByStatus = new Map(ADVISOR_STATES.map((s) => [s.status, s.unresolved]));
  return items.filter((i) => unresolvedByStatus.get(i.status) === true).length;
}

/** Ф1 demo-набор: по одному элементу на каждый из 7 статусов (без live-AI). */
export const SAMPLE_ADVISOR: readonly AdvisorItem[] = [
  {
    status: "blocked",
    title: "Не указан владелец процесса у клиента",
    reason: "Без владельца процесса нельзя двигать сделку — критичный вход отсутствует.",
    action: "Заполнить владельца",
  },
  {
    status: "approval_required",
    title: "Обещание по срокам внедрения требует согласования",
    reason: "Чувствительное обязательство — нельзя фиксировать без проверки руководителем.",
    action: "Запросить согласование",
  },
  {
    status: "needs_review",
    title: "Извлечённый бюджет из заметки требует подтверждения",
    reason: "Источник — недоверенная заметка; поле не обновляется автоматически.",
    action: "Проверить и подтвердить",
  },
  {
    status: "low_confidence",
    title: "Противоречие в роли покупателя",
    reason: "Заметки расходятся: экономический покупатель и чемпион указаны как одно лицо.",
    action: "Уточнить роли",
  },
  {
    status: "suggested",
    title: "Предложен next step по сделке",
    reason: "У активной сделки нет следующего шага с датой — есть риск застревания.",
    action: "Принять или изменить",
  },
  {
    status: "draft",
    title: "Черновик follow-up письма",
    reason: "Сгенерирован как черновик; не источник правды, отправки наружу нет.",
    action: "Редактировать черновик",
  },
  {
    status: "rejected",
    title: "Отклонённая рекомендация по скидке",
    reason: "Пользователь отклонил; причина сохранена в журнале действий.",
    action: "Посмотреть в журнале",
  },
] as const;
