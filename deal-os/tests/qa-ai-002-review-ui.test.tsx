// QA-RB-008 + QA-AI-002 (Ф4, AC11) — review-UI (S1-AI-002): разделение источников
// (source fact / assumption / recommendation / untrusted), confidence c подписью (не только число),
// missing, risk-флаги закреплены сверху, ссылка на AIActionLog (log-ID). SSR-рендер (без hooks).

import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { buildReviewView } from "../src/ai/review-view-model";
import { ReviewView } from "../src/ai/review-view";
import type { CallReviewRow } from "../src/ai/review-service";
import type { DiscoveryNoteRow } from "../src/discovery/discovery-service";

const review = {
  id: "rev_1",
  dealId: "deal_x",
  discoveryNoteId: "note_x",
  aiActionLogId: "ailog_42",
  status: "draft",
  extractedFieldsJson: JSON.stringify([
    {
      field_key: "pain_summary",
      value: "Заявки теряются в WhatsApp.",
      source_label: "assumption",
      confidence: 0.6,
      evidence: "Из недоверенной заметки.",
      update_mode: "suggested_update",
      decision: "pending",
    },
  ]),
  missingInputsJson: JSON.stringify(["Уточнить у клиента: Владелец процесса (нет в заметке)"]),
  confidence: 55,
  riskFlagsJson: JSON.stringify([
    { code: "UNTRUSTED_SOURCE", severity: "review", message: "Недоверенный источник." },
    { code: "PROMPT_INJECTION", severity: "review", message: "Инъекция проигнорирована." },
  ]),
  confirmedByUserId: null,
  confirmedAt: null,
  createdAt: "2026-06-04T00:00:00.000Z",
  updatedAt: "2026-06-04T00:00:00.000Z",
} as unknown as CallReviewRow;

const notes = [
  {
    id: "note_x",
    summary: "Заметка содержит инъекцию.",
    redactedText: "[redacted]",
    promptInjectionFlag: 1,
    privacyClass: "sensitive",
  },
] as unknown as DiscoveryNoteRow[];

describe("S1-AI-002 — view-model + SSR-рендер review-UI", () => {
  const vm = buildReviewView(review, notes);
  const html = renderToStaticMarkup(<ReviewView vm={vm} />);

  it("view-model выделяет источники и pending-решения", () => {
    expect(vm.extractions[0].sourceLabel).toBe("assumption");
    expect(vm.extractions[0].sourceLabelRu).toBe("Предположение");
    expect(vm.hasPending).toBe(true);
    expect(vm.untrustedSources[0].promptInjection).toBe(true);
  });

  it("разделение источников: блоки untrusted-source и extractions присутствуют", () => {
    expect(html).toContain('data-section="untrusted-sources"');
    expect(html).toContain('data-section="extractions"');
    expect(html).toContain("Недоверенный");
    expect(html).toContain("Предположение"); // source_label извлечения
  });

  it("risk-флаги закреплены сверху (отдельный блок с кодами)", () => {
    expect(html).toContain('data-section="risk-flags"');
    expect(html).toContain('data-risk-code="PROMPT_INJECTION"');
    expect(html).toContain('data-risk-code="UNTRUSTED_SOURCE"');
  });

  it("confidence показывается С ПОДПИСЬЮ, не только числом (§7.2)", () => {
    expect(html).toContain("Уверенность:");
    expect(html).toMatch(/Уверенность:\s*(high|medium|low|insufficient)/);
  });

  it("missing inputs и ссылка на AIActionLog (log-ID) присутствуют", () => {
    expect(html).toContain('data-section="missing-inputs"');
    expect(html).toContain('data-section="log-ref"');
    expect(html).toContain("ailog_42");
  });

  it("prompt-injection заметка помечена маркером + бейджем", () => {
    expect(html).toContain('data-prompt-injection="true"');
    expect(html).toContain("prompt-injection");
  });
});
