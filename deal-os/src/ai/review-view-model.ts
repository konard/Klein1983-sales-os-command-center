// S1-AI-002 (Ф4, AC11) — чистый view-model review-UI. Разделяет источники (§7.2 panel anatomy,
// UX/IA §7.4): source fact / assumption / derived recommendation / untrusted evidence, плюс
// confidence/missing/risk/source/log-ID. Без hooks → SSR-тестируемый (как deal-detail-view).

import { confidenceLabel, TARGET_LABELS, isExtractionTarget } from "./review-fields";
import type { CallReviewRow } from "./review-service";
import type { DiscoveryNoteRow } from "../discovery/discovery-service";

export interface ReviewExtractionVM {
  fieldKey: string;
  fieldLabel: string;
  value: string;
  /** source fact / assumption / derived recommendation — разделение источников (AC11). */
  sourceLabel: string;
  sourceLabelRu: string;
  confidence: number;
  confidenceLabel: string;
  evidence: string;
  decision: "pending" | "confirmed" | "edited" | "rejected";
}

export interface ReviewRiskVM {
  code: string;
  severity: string;
  message: string;
}

export interface UntrustedSourceVM {
  id: string;
  summary: string;
  promptInjection: boolean;
  privacyClass: string;
}

export interface ReviewViewModel {
  reviewId: string;
  status: string;
  /** ID строки AIActionLog — пользователь видит, что сохранено (§7.2 Log reference). */
  aiActionLogId: string | null;
  confidence: number | null;
  confidenceLabel: string | null;
  extractions: ReviewExtractionVM[];
  missingQuestions: string[];
  riskFlags: ReviewRiskVM[];
  untrustedSources: UntrustedSourceVM[];
  /** Есть ли невыполненные (pending) решения. */
  hasPending: boolean;
}

const SOURCE_LABEL_RU: Record<string, string> = {
  source_fact: "Подтверждённый факт",
  assumption: "Предположение",
  derived_recommendation: "Рекомендация",
  untrusted_input: "Недоверенный ввод",
};

interface StoredExtraction {
  field_key: string;
  value: string;
  source_label: string;
  confidence: number;
  evidence: string;
  decision: ReviewExtractionVM["decision"];
}

/** Построить view-model из строки call_review + связанных недоверенных заметок. */
export function buildReviewView(
  review: CallReviewRow,
  notes: DiscoveryNoteRow[],
): ReviewViewModel {
  const extractionsRaw: StoredExtraction[] = safeParse(review.extractedFieldsJson, []);
  const missingQuestions: string[] = safeParse(review.missingInputsJson, []);
  const riskRaw: { code: string; severity: string; message: string }[] = safeParse(
    review.riskFlagsJson,
    [],
  );

  const extractions: ReviewExtractionVM[] = extractionsRaw.map((e) => {
    const label = isExtractionTarget(e.field_key) ? TARGET_LABELS[e.field_key] : e.field_key;
    return {
      fieldKey: e.field_key,
      fieldLabel: label,
      value: e.value,
      sourceLabel: e.source_label,
      sourceLabelRu: SOURCE_LABEL_RU[e.source_label] ?? e.source_label,
      confidence: e.confidence,
      confidenceLabel: confidenceLabel(e.confidence),
      evidence: e.evidence,
      decision: e.decision ?? "pending",
    };
  });

  const untrustedSources: UntrustedSourceVM[] = notes.map((n) => ({
    id: n.id,
    summary: n.summary ?? n.redactedText ?? "Недоверенная заметка",
    promptInjection: n.promptInjectionFlag === 1,
    privacyClass: n.privacyClass,
  }));

  return {
    reviewId: review.id,
    status: review.status,
    aiActionLogId: review.aiActionLogId,
    confidence: review.confidence,
    confidenceLabel: review.confidence != null ? confidenceLabel(review.confidence / 100) : null,
    extractions,
    missingQuestions,
    riskFlags: riskRaw.map((r) => ({ code: r.code, severity: r.severity, message: r.message })),
    untrustedSources,
    hasPending: extractions.some((e) => e.decision === "pending"),
  };
}

function safeParse<T>(json: string | null, fallback: T): T {
  if (!json) return fallback;
  try {
    return JSON.parse(json) as T;
  } catch {
    return fallback;
  }
}
