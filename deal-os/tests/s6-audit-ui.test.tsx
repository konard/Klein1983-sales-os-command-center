// S6-HARD-001 (Sprint 6 / M7) — SSR-вью журнала аудита/ИИ: permission-limited, пустое состояние,
// рендер отредактированных записей. Источник: REQ-SEC-006, QA-AUDIT-006.

import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { AuditLogViewComponent } from "../src/audit/audit-log-view";
import type { AuditLogView } from "../src/audit/audit-log-service";

function view(over: Partial<AuditLogView> = {}): AuditLogView {
  return {
    accessible: true,
    scope: "all",
    viewer: { name: "Head", role: "head_of_sales" },
    auditEntries: [
      {
        kind: "audit",
        id: "a1",
        createdAt: "2026-06-05T10:00:00.000Z",
        actorType: "user",
        action: "handoff.mark_ready",
        entityType: "handoff",
        entityId: "h1",
        oldValueSummary: null,
        newValueSummary: "статус → ready",
        reason: null,
        privacyClass: "client_confidential",
      },
    ],
    aiEntries: [
      {
        kind: "ai",
        id: "ai1",
        createdAt: "2026-06-05T10:05:00.000Z",
        actionType: "review_call",
        status: "blocked",
        entityType: "deal",
        entityId: "deal_x",
        outputSummary: "сводка вывода",
        blockedReason: "unsafe_promise",
        confidence: 70,
        riskFlagCount: 2,
        humanReviewRequired: true,
      },
    ],
    message: null,
    ...over,
  };
}

describe("S6-HARD-001 — рендер журнала", () => {
  it("показывает действие аудита и сводку ИИ", () => {
    const html = renderToStaticMarkup(<AuditLogViewComponent view={view()} />);
    expect(html).toContain("handoff.mark_ready");
    expect(html).toContain("review_call");
    expect(html).toContain("риск-флагов: 2");
  });

  it("не accessible → permission-limited сообщение (delivery)", () => {
    const html = renderToStaticMarkup(
      <AuditLogViewComponent
        view={view({ accessible: false, auditEntries: [], aiEntries: [], message: "Журнал действий доступен автору записей, руководителю и администратору." })}
      />,
    );
    expect(html).toContain("доступен автору");
  });

  it("пустые данные → читаемое «нет записей»", () => {
    const html = renderToStaticMarkup(
      <AuditLogViewComponent view={view({ auditEntries: [], aiEntries: [], message: "Пока нет записей в журнале." })} />,
    );
    expect(html).toContain("нет записей");
  });
});
