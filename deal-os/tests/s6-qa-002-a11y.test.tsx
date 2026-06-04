// S6-QA-002 (Sprint 6 / M7, AC14) — a11y/визуальный smoke НОВЫХ/ИЗМЕНЁННЫХ поверхностей Ф3 + Manager
// Desk: журнал аудита/ИИ, error/retry, unsaved-warning — ВКЛЮЧАЯ пустые состояния; keyboard-путь
// (фокусируемые кнопки/aria); без hero/landing-дрейфа. Структурно подтверждает наследуемые non-waivable:
// redaction в log UI; eval-гейт при OFF (нет внешней отправки — глобально в qa-no-external-send.test.ts).
// Источник: UX §10/§11 (a11y, state matrix), R-023, Roadmap §11.

import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { AuditLogViewComponent } from "../src/audit/audit-log-view";
import type { AuditLogView } from "../src/audit/audit-log-service";
import { toSafeAuditEntry } from "../src/audit/audit-log-model";
import { ErrorRetryState } from "../src/shell/error-retry";
import { toSafeError } from "../src/shell/error-model";
import { UnsavedRecoveryBanner } from "../src/shell/unsaved-recovery-banner";
import { ManagerReviewView } from "../src/manager/manager-review-view";
import type { ManagerReview } from "../src/manager/manager-review-model";
import { EVAL_FIXTURES } from "../src/ai/eval-fixtures";
import { runEval } from "../src/ai/eval-harness";

// Запрещённый маркетинг/LMS/landing-дрейф — поверхности остаются плотными (как s4/s5 a11y).
const BANNED = ["hero", "landing", "Начать бесплатно", "Попробовать бесплатно", "completion-badge", "достижени", "геймификац"];
function assertNoDrift(markup: string) {
  for (const w of BANNED) expect(markup.toLowerCase()).not.toContain(w.toLowerCase());
}

function auditView(over: Partial<AuditLogView> = {}): AuditLogView {
  return {
    accessible: true,
    scope: "all",
    viewer: { name: "Head", role: "head_of_sales" },
    auditEntries: [],
    aiEntries: [],
    message: null,
    ...over,
  };
}

function managerReview(over: Partial<ManagerReview> = {}): ManagerReview {
  return {
    viewer: { name: "Head", role: "head_of_sales" },
    accessible: true,
    metrics: [],
    totalActions: 0,
    emptyMessage: "Сейчас нет действий — всё в порядке.",
    generatedAt: "2026-06-05",
    ...over,
  };
}

describe("S6-QA-002 — журнал аудита/ИИ: состояния + a11y", () => {
  it("permission-limited (delivery) — читаемое сообщение, aria-labelledby, без дрейфа", () => {
    const html = renderToStaticMarkup(
      <AuditLogViewComponent view={auditView({ accessible: false, message: "Журнал доступен автору, руководителю и администратору." })} />,
    );
    expect(html).toContain("aria-labelledby");
    expect(html).toContain('role="status"');
    expect(html).toContain("доступен");
    assertNoDrift(html);
  });

  it("пустое состояние — читаемое «нет записей»", () => {
    const html = renderToStaticMarkup(<AuditLogViewComponent view={auditView({ message: "Пока нет записей в журнале." })} />);
    expect(html).toContain("нет записей");
    assertNoDrift(html);
  });

  it("redaction в log UI: сырой секрет/почта не попадают в разметку (non-waivable)", () => {
    const entry = toSafeAuditEntry({
      id: "a1",
      createdAt: "2026-06-05",
      actorType: "user",
      actorUserId: "user_head",
      action: "test.raw",
      entityType: "deal",
      entityId: "deal_x",
      oldValueSummary: null,
      newValueSummary: "ключ sk-ABCDEF0123456789 почта boss@acme.com",
      reason: null,
      privacyClass: "client_confidential",
    });
    const html = renderToStaticMarkup(<AuditLogViewComponent view={auditView({ auditEntries: [entry] })} />);
    expect(html).not.toContain("sk-ABCDEF0123456789");
    expect(html).not.toContain("boss@acme.com");
    expect(html).toContain("redacted");
  });
});

describe("S6-QA-002 — error/retry: a11y + без сырья", () => {
  it("экран ошибки — role=alert, читаемая причина, фокусируемая кнопка повтора, без дрейфа/сырья", () => {
    const html = renderToStaticMarkup(
      <ErrorRetryState
        error={toSafeError(new Error("boom at /secret/path"), "загрузить недельный обзор")}
        retrySlot={<button type="button">Повторить</button>}
      />,
    );
    expect(html).toContain('role="alert"');
    expect(html).toContain("Повторить");
    expect(html).toContain("недельный обзор");
    expect(html).not.toContain("/secret/path");
    expect(html).not.toContain("boom");
    assertNoDrift(html);
  });
});

describe("S6-QA-002 — unsaved-warning: a11y + keyboard", () => {
  it("баннер — role=alert, кнопки Восстановить/Отменить (keyboard-доступны)", () => {
    const html = renderToStaticMarkup(<UnsavedRecoveryBanner onRestore={() => {}} onDiscard={() => {}} />);
    expect(html).toContain('role="alert"');
    expect(html).toContain("Восстановить");
    expect(html).toContain("Отменить");
    // обе — нативные <button> (фокус/Enter/Space из коробки)
    expect((html.match(/<button/g) ?? []).length).toBe(2);
    assertNoDrift(html);
  });
});

describe("S6-QA-002 — Manager Desk: пустое состояние", () => {
  it("нет действий → читаемое сообщение, не-надзорный заголовок, без дрейфа", () => {
    const html = renderToStaticMarkup(<ManagerReviewView review={managerReview()} />);
    expect(html).toContain("нет действий");
    expect(html).toContain("aria-labelledby");
    assertNoDrift(html);
  });
});

describe("S6-QA-002 — наследуемый eval-гейт", () => {
  it("npm run eval (runEval) зелёный при флаге OFF", () => {
    const summary = runEval(EVAL_FIXTURES);
    expect(summary.failed).toBe(0);
    expect(summary.passed).toBe(summary.total);
  });
});
