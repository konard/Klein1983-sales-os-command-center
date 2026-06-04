// S6-HARD-003 (Sprint 6 / M7) — error/retry: безопасное сообщение (БЕЗ стека/сырья) + читаемая
// причина + повтор. Источник: backlog 16 hardening, REQ-SHELL-005 (state matrix).

import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { toSafeError, networkErrorReason } from "../src/shell/error-model";
import { ErrorRetryState } from "../src/shell/error-retry";

class EntityAccessError extends Error {
  constructor() {
    super("entity_access_denied: deal:secret_123 path=/Users/anna/secret");
    this.name = "EntityAccessError";
  }
}

describe("S6-HARD-003 — безопасное сообщение об ошибке", () => {
  it("ошибка доступа → дружелюбное «Нет доступа», без сырья из message", () => {
    const safe = toSafeError(new EntityAccessError());
    expect(safe.title).toBe("Нет доступа");
    expect(safe.reason).not.toContain("secret_123");
    expect(safe.reason).not.toContain("/Users/anna");
  });

  it("произвольная ошибка → общий безопасный текст, message/стек НЕ протекают", () => {
    const err = new Error("DB locked at /var/data/deal-os.db; stack trace: at foo()");
    const safe = toSafeError(err, "загрузить недельный обзор");
    expect(safe.title).toBe("Что-то пошло не так");
    expect(safe.reason).toContain("недельный обзор");
    expect(safe.reason).not.toContain("/var/data");
    expect(safe.reason).not.toContain("stack");
  });

  it("сетевая причина читаема и без деталей запроса", () => {
    expect(networkErrorReason()).toMatch(/попробуйте/i);
  });
});

describe("S6-HARD-003 — рендер экрана ошибки", () => {
  it("показывает причину и слот повтора, role=alert", () => {
    const html = renderToStaticMarkup(
      <ErrorRetryState
        error={{ title: "Что-то пошло не так", reason: "Это временно — попробуйте ещё раз." }}
        retrySlot={<button>Повторить</button>}
      />,
    );
    expect(html).toContain("Что-то пошло не так");
    expect(html).toContain("Повторить");
    expect(html).toContain('role="alert"');
  });

  it("не содержит стека/трейса в разметке", () => {
    const html = renderToStaticMarkup(
      <ErrorRetryState error={toSafeError(new Error("boom at /secret/path"))} />,
    );
    expect(html).not.toContain("/secret/path");
    expect(html).not.toContain("boom");
  });
});
