// S6-MGR-001/002/004 (Sprint 6 / M7) — чистая логика «стола менеджера». Источник: Functional
// REQ-MGR-001 (недельный обзор), REQ-MGR-002 (каждая метрика → действие, нет vanity), REQ-MGR-005
// (коучинг, не слежка), R-017. Без React/записи — тестируется как property.

export type ManagerMetricTone = "info" | "warn" | "risk";

/** Действие, к которому ведёт метрика (drill/approval/deal review/coaching/library). Обязательно. */
export interface ManagerAction {
  label: string;
  href: string;
}

export interface ManagerMetric {
  key: string;
  label: string;
  count: number;
  /** Почему это важно — кадрируется как возможность роста, не как надзор. */
  reason: string;
  action: ManagerAction;
  tone: ManagerMetricTone;
  /** Тип источника метрики (для трассировки/аналитики). */
  sourceType: string;
}

/** Ошибка vanity-метрики (REQ-MGR-002): метрика без действия запрещена. */
export class VanityMetricError extends Error {
  constructor(key: string) {
    super(`manager_metric_without_action: ${key}`);
    this.name = "VanityMetricError";
  }
}

export interface MakeMetricInput {
  key: string;
  label: string;
  count: number;
  reason: string;
  action: ManagerAction;
  tone?: ManagerMetricTone;
  sourceType: string;
}

function blank(v: string | null | undefined): boolean {
  return !v || v.trim().length === 0;
}

/**
 * Конструктор метрики с гарантией «есть действие» (REQ-MGR-002). Бросает VanityMetricError,
 * если нет ссылки на действие (label/href) или причины.
 */
export function makeMetric(input: MakeMetricInput): ManagerMetric {
  if (blank(input.reason)) throw new VanityMetricError(input.key);
  if (blank(input.action?.label) || blank(input.action?.href)) throw new VanityMetricError(input.key);
  return {
    key: input.key,
    label: input.label.trim(),
    count: input.count,
    reason: input.reason.trim(),
    action: { label: input.action.label.trim(), href: input.action.href.trim() },
    tone: input.tone ?? "info",
    sourceType: input.sourceType,
  };
}

/**
 * Надзорные формулировки (REQ-MGR-005, R-017): корни слов, запрещённые в копирайте «стола менеджера».
 * Метрики кадрируем как возможность роста (drill/coaching), не как контроль/наказание/сравнение людей.
 */
export const SURVEILLANCE_TERMS = [
  "контрол",
  "слежк",
  "слежен",
  "мониторинг",
  "надзор",
  "надзир",
  "штраф",
  "наказ",
  "слаб", // «слабый продавец»
  "отстаю",
  "хуже всех",
  "ленив",
] as const;

/** Найти надзорные формулировки в тексте (для контент-аудита). Пусто → текст «коучинговый». */
export function framingIssues(text: string): string[] {
  const lower = text.toLowerCase();
  return SURVEILLANCE_TERMS.filter((t) => lower.includes(t));
}

/** Проверить весь обзор на не-надзорный копирайт (label+reason+action.label всех метрик). */
export function reviewFramingIssues(metrics: ManagerMetric[]): { metricKey: string; term: string }[] {
  const issues: { metricKey: string; term: string }[] = [];
  for (const m of metrics) {
    for (const term of framingIssues(`${m.label} ${m.reason} ${m.action.label}`)) {
      issues.push({ metricKey: m.key, term });
    }
  }
  return issues;
}

export interface ManagerReview {
  viewer: { name: string; role: string };
  accessible: boolean;
  metrics: ManagerMetric[];
  /** Сумма действий (всех count) — для заголовка. */
  totalActions: number;
  /** Читаемое сообщение, если действий нет (REQ-MGR-001 «пустые данные»). */
  emptyMessage: string | null;
  generatedAt: string;
}
