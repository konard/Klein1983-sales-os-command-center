// S1-DEAL-009 (Ф6, AC13) — deal-core state-strip. Источник: REQ-GLOB-002 (core narrative
// `процесс → ручной хаос → карта потерь → готовность → первый безопасный шаг`), REQ-TC-002
// (каждый сигнал несёт reason + owner + дату когда применимо), REQ-AI-009 (первый шаг — безопасный
// discovery/scoping, не обещание внедрения). ЧИСТАЯ детерминированная логика (без React/DB/Date):
// «now» инжектится → SSR/тест-детерминизм. Агрегирует уже посчитанные сигналы Ф3–Ф5
// (deal baseline, Manual Chaos, Loss Map, Risk) в одну объяснимую ленту заголовка сделки.

import { CHAOS_SCORE_MEANINGS, isLossCandidate } from "../chaos/chaos-model";
import { lossClaimStatus } from "../loss/loss-model";
import { RED_OVERRIDE_LABELS, isRedOverride, type RedOverride } from "../risk/risk-model";
import { RISK_LEVEL_LABELS } from "./deal-model";
import { nextStepAlertText, type NextStepHealth } from "./next-step";
import type { DealRow } from "./deal-model";
import type { ChaosRow } from "../chaos/chaos-service";
import type { LossRow } from "../loss/loss-service";
import type { RiskScoreRow } from "../risk/risk-service";

/** Канонический порядок сигналов нарратива (REQ-GLOB-002). */
export const STATE_STRIP_KEYS = [
  "process",
  "manual_chaos",
  "loss",
  "readiness",
  "first_safe_step",
] as const;
export type StateStripKey = (typeof STATE_STRIP_KEYS)[number];

/** Тон сигнала: ok=в порядке, warn=требует внимания, risk=стоп/эскалация, neutral=данных нет. */
export type SignalTone = "ok" | "warn" | "risk" | "neutral";

export interface StateStripSignal {
  key: StateStripKey;
  label: string;
  /** Короткое состояние (бейдж). */
  state: string;
  tone: SignalTone;
  /** Почему такое состояние (REQ-TC-002 — reason обязателен). */
  reason: string;
  /** Ответственный (REQ-TC-002 — owner когда применимо). */
  owner: string | null;
  /** Срок / дата привязки (REQ-TC-002 — due date когда применимо). */
  date: string | null;
}

export const STATE_STRIP_LABELS: Record<StateStripKey, string> = {
  process: "Процесс",
  manual_chaos: "Ручной хаос",
  loss: "Карта потерь",
  readiness: "Готовность",
  first_safe_step: "Первый безопасный шаг",
};

/**
 * Сводка готовности КП (S3-QA-002, REQ-GLOB-002) — производная от readiness-gate Ф3 (read-only).
 * Передаётся в state-strip, чтобы сигналы «готовность» и «первый безопасный шаг» отражали путь к КП.
 */
export interface ProposalReadinessSummary {
  status: "export_ready" | "approval_pending" | "blocked";
  /** Сколько критичных входов/согласований не выполнено. */
  blockerCount: number;
  /** Верхний блокер (label) — для сигнала готовности. */
  topBlocker: string | null;
  /** Следующее безопасное действие к КП (unblock верхнего блокера). */
  nextAction: string | null;
}

export interface StateStripInput {
  deal: DealRow;
  /** RU-имя owner-сделки (для подписи ответственного, когда у сигнала нет своего). */
  ownerName: string;
  chaosRows: ChaosRow[];
  lossRows: LossRow[];
  riskSnapshot: RiskScoreRow | null;
  /** Здоровье next step (Ф3) — переиспользуется для «первого безопасного шага». */
  health: NextStepHealth;
  /**
   * Готовность КП (Sprint 3 / Ф5). Если задана — сигналы «Готовность» и «Первый безопасный шаг»
   * отражают путь к КП. Не задана (undefined) → прежнее поведение (риск/квалификация). Read-only.
   */
  proposalReadiness?: ProposalReadinessSummary | null;
}

function isBlank(v: string | null | undefined): boolean {
  return !v || v.trim().length === 0;
}

/** Процесс: задокументирован ли процесс клиента и кто его владелец. */
function processSignal(deal: DealRow, ownerName: string): StateStripSignal {
  const documented = !isBlank(deal.processSummary);
  const owner = !isBlank(deal.ownerOfProcess) ? deal.ownerOfProcess! : ownerName;
  if (documented) {
    return {
      key: "process",
      label: STATE_STRIP_LABELS.process,
      state: "Задокументирован",
      tone: "ok",
      reason: deal.processSummary!.trim(),
      owner,
      date: null,
    };
  }
  return {
    key: "process",
    label: STATE_STRIP_LABELS.process,
    state: "Не задокументирован",
    tone: "warn",
    reason: "Процесс клиента ещё не зафиксирован — начни с discovery, чтобы увидеть хаос и потери.",
    owner,
    date: null,
  };
}

/** Ручной хаос: максимальный score и признак loss-кандидата (Ф5, QA-DEAL-004). */
function chaosSignal(rows: ChaosRow[], ownerName: string): StateStripSignal {
  if (rows.length === 0) {
    return {
      key: "manual_chaos",
      label: STATE_STRIP_LABELS.manual_chaos,
      state: "Не картирован",
      tone: "neutral",
      reason: "Ручной хаос ещё не оценён — заполни карту, чтобы найти кандидатов на quick win.",
      owner: ownerName,
      date: null,
    };
  }
  // Берём строку с максимальным score как «верхнюю» (она и определяет тон/owner сигнала).
  const top = rows.reduce((a, b) => ((b.score ?? 0) > (a.score ?? 0) ? b : a));
  const score = top.score ?? 0;
  const candidate = isLossCandidate(top.score);
  const meaning = CHAOS_SCORE_MEANINGS[score] ?? "Оценка хаоса проставлена.";
  return {
    key: "manual_chaos",
    label: STATE_STRIP_LABELS.manual_chaos,
    state: `Макс. score ${score}${rows.length > 1 ? ` · строк ${rows.length}` : ""}`,
    tone: candidate ? "risk" : score >= 3 ? "warn" : "ok",
    reason: candidate
      ? `${meaning} → кандидат на карту потерь и первый безопасный шаг.`
      : meaning,
    owner: !isBlank(top.owner) ? top.owner! : ownerName,
    date: null,
  };
}

/** Карта потерь: подтверждено vs гипотеза (Ф5, QA-DEAL-005 — слабый evidence = гипотеза). */
function lossSignal(rows: LossRow[], ownerName: string): StateStripSignal {
  if (rows.length === 0) {
    return {
      key: "loss",
      label: STATE_STRIP_LABELS.loss,
      state: "Пусто",
      tone: "neutral",
      reason: "Потери ещё не картированы — свяжи их с верхними строками ручного хаоса.",
      owner: ownerName,
      date: null,
    };
  }
  let claims = 0;
  let hypotheses = 0;
  for (const r of rows) {
    const status = lossClaimStatus({
      evidence: r.evidence,
      confidence: r.confidence,
      baselineStatus: r.baselineStatus,
    });
    if (status === "claim") claims += 1;
    else hypotheses += 1;
  }
  if (claims > 0) {
    return {
      key: "loss",
      label: STATE_STRIP_LABELS.loss,
      state: `${claims} подтв.${hypotheses > 0 ? ` · ${hypotheses} гипотез` : ""}`,
      tone: "risk",
      reason: "Есть подтверждённые потери (high confidence + evidence + baseline) — можно нести в КП как факт.",
      owner: ownerName,
      date: null,
    };
  }
  return {
    key: "loss",
    label: STATE_STRIP_LABELS.loss,
    state: `${hypotheses} гипотез`,
    tone: "warn",
    reason: "Только гипотезы (слабое доказательство) — нельзя нести в КП как факт, нужен next proof.",
    owner: ownerName,
    date: null,
  };
}

/** КП-готовность как сигнал ленты (Ф5): export_ready/approval_pending/blocked → ok/warn/risk. */
function proposalReadinessSignal(p: ProposalReadinessSummary, ownerName: string): StateStripSignal {
  if (p.status === "export_ready") {
    return {
      key: "readiness",
      label: STATE_STRIP_LABELS.readiness,
      state: "КП готов к выгрузке",
      tone: "ok",
      reason: "Все критичные входы собраны, согласование цены/срока активно — можно выгружать Markdown/HTML.",
      owner: ownerName,
      date: null,
    };
  }
  if (p.status === "approval_pending") {
    return {
      key: "readiness",
      label: STATE_STRIP_LABELS.readiness,
      state: "КП ждёт согласования",
      tone: "warn",
      reason: p.topBlocker ?? "Критичные входы есть, но нет активного согласования цены/срока.",
      owner: ownerName,
      date: null,
    };
  }
  return {
    key: "readiness",
    label: STATE_STRIP_LABELS.readiness,
    state: `КП заблокирован${p.blockerCount > 0 ? ` · ${p.blockerCount}` : ""}`,
    tone: "risk",
    reason: p.topBlocker ?? "Не хватает критичных входов для КП — экспорт жёстко заблокирован.",
    owner: ownerName,
    date: null,
  };
}

/** Готовность: производная от риска / red-override / qualification / proposal-readiness. */
function readinessSignal(
  deal: DealRow,
  snapshot: RiskScoreRow | null,
  ownerName: string,
  proposal?: ProposalReadinessSummary | null,
): StateStripSignal {
  const overrides: RedOverride[] = parseOverrides(snapshot?.redOverridesJson);
  const isRed = deal.riskLevel === "red" || snapshot?.riskLevel === "red";
  const escalated = deal.status === "bad_fit_review" || deal.status === "risk_review";

  // Красный риск/эскалация — приоритет безопасности (блокирует и путь КП). Иначе, если есть КП —
  // показываем готовность КП (Ф5, REQ-GLOB-002). Без КП — прежняя логика риск/квалификация.
  if (!(overrides.length > 0 || isRed || escalated) && proposal) {
    return proposalReadinessSignal(proposal, ownerName);
  }

  if (overrides.length > 0 || isRed || escalated) {
    const overrideText = overrides.length > 0 ? RED_OVERRIDE_LABELS[overrides[0]] : null;
    return {
      key: "readiness",
      label: STATE_STRIP_LABELS.readiness,
      state: deal.status === "bad_fit_review" ? "Bad-fit ревью" : "Красный риск",
      tone: "risk",
      reason:
        overrideText ??
        snapshot?.topRisk ??
        "Красный риск форсит ревью — обычный путь КП/оффера заблокирован до эскалации.",
      // Эскалация — на Head (red override владеет Head, REQ-DEAL-007).
      owner: deal.nextStepOwner && deal.status !== "active" ? deal.nextStepOwner : ownerName,
      date: null,
    };
  }

  const qual = deal.qualificationScore ?? snapshot?.score0100 ?? null;
  if (qual != null) {
    const tone: SignalTone = qual >= 60 ? "ok" : qual >= 40 ? "warn" : "risk";
    return {
      key: "readiness",
      label: STATE_STRIP_LABELS.readiness,
      state: `Qualification ${qual} / 100`,
      tone,
      reason:
        deal.riskLevel != null
          ? `Риск: ${RISK_LEVEL_LABELS[deal.riskLevel] ?? deal.riskLevel}. Квалификация — отдельный сигнал от risk-grid.`
          : "Квалификация посчитана; risk-grid — отдельный сигнал.",
      owner: ownerName,
      date: null,
    };
  }

  if (deal.riskLevel != null) {
    return {
      key: "readiness",
      label: STATE_STRIP_LABELS.readiness,
      state: `Риск: ${RISK_LEVEL_LABELS[deal.riskLevel] ?? deal.riskLevel}`,
      tone: deal.riskLevel === "green" ? "ok" : "warn",
      reason: "Уровень риска проставлен; квалификация ещё не оценена.",
      owner: ownerName,
      date: null,
    };
  }

  return {
    key: "readiness",
    label: STATE_STRIP_LABELS.readiness,
    state: "Не оценена",
    tone: "neutral",
    reason: "Риск и квалификация ещё не посчитаны — готовность к КП не определена.",
    owner: ownerName,
    date: null,
  };
}

/** Первый безопасный шаг: переиспределяет nextStepHealth (Ф3) + proposedFirstStep + путь к КП (Ф5). */
function firstSafeStepSignal(
  deal: DealRow,
  health: NextStepHealth,
  ownerName: string,
  proposal?: ProposalReadinessSummary | null,
): StateStripSignal {
  const owner = !isBlank(deal.nextStepOwner) ? deal.nextStepOwner! : ownerName;

  // Просроченный обязательный шаг — самый срочный (время-критично), приоритет над путём к КП.
  if (health.alert && health.alertKind === "overdue") {
    return {
      key: "first_safe_step",
      label: STATE_STRIP_LABELS.first_safe_step,
      state: "Просрочен",
      tone: "warn",
      reason: nextStepAlertText(health) ?? "Нужен безопасный следующий шаг (действие + owner + дата).",
      owner,
      date: deal.nextStepDueAt ?? null,
    };
  }

  // КП не готов → следующий безопасный шаг = unblock-действие gate (Ф5): конкретнее, чем «назначь шаг».
  if (proposal && proposal.status !== "export_ready" && proposal.nextAction) {
    return {
      key: "first_safe_step",
      label: STATE_STRIP_LABELS.first_safe_step,
      state: "Шаг к КП",
      tone: "warn",
      reason: proposal.nextAction,
      owner,
      date: deal.nextStepDueAt ?? null,
    };
  }

  if (health.required && health.satisfied) {
    return {
      key: "first_safe_step",
      label: STATE_STRIP_LABELS.first_safe_step,
      state: "Назначен",
      tone: "ok",
      reason: deal.nextStep!.trim(),
      owner,
      date: deal.nextStepDueAt ?? null,
    };
  }

  // Недостающий обязательный шаг (не просрочен) — без пути к КП.
  if (health.alert) {
    return {
      key: "first_safe_step",
      label: STATE_STRIP_LABELS.first_safe_step,
      state: "Не назначен",
      tone: "risk",
      reason: nextStepAlertText(health) ?? "Нужен безопасный следующий шаг (действие + owner + дата).",
      owner,
      date: deal.nextStepDueAt ?? null,
    };
  }

  // Неактивная сделка: обязательного next step нет, но безопасный первый шаг можно показать.
  if (!isBlank(deal.proposedFirstStep)) {
    return {
      key: "first_safe_step",
      label: STATE_STRIP_LABELS.first_safe_step,
      state: "Предложен",
      tone: "ok",
      reason: deal.proposedFirstStep!.trim(),
      owner,
      date: deal.nextStepDueAt ?? null,
    };
  }

  return {
    key: "first_safe_step",
    label: STATE_STRIP_LABELS.first_safe_step,
    state: "—",
    tone: "neutral",
    reason: "Сделка не в активной работе — обязательный безопасный шаг не требуется.",
    owner,
    date: null,
  };
}

/**
 * Построить state-strip заголовка сделки: 5 сигналов в каноническом порядке нарратива
 * (REQ-GLOB-002), каждый с reason + owner + датой когда применимо (REQ-TC-002).
 * Агрегирует уже посчитанные сигналы Ф3–Ф5; ничего не пишет в БД.
 */
export function buildStateStrip(input: StateStripInput): StateStripSignal[] {
  const { deal, ownerName, chaosRows, lossRows, riskSnapshot, health, proposalReadiness } = input;
  return [
    processSignal(deal, ownerName),
    chaosSignal(chaosRows, ownerName),
    lossSignal(lossRows, ownerName),
    readinessSignal(deal, riskSnapshot, ownerName, proposalReadiness),
    firstSafeStepSignal(deal, health, ownerName, proposalReadiness),
  ];
}

function parseOverrides(json: string | null | undefined): RedOverride[] {
  if (!json) return [];
  try {
    const arr = JSON.parse(json);
    return Array.isArray(arr) ? arr.filter((v): v is RedOverride => typeof v === "string" && isRedOverride(v)) : [];
  } catch {
    return [];
  }
}
