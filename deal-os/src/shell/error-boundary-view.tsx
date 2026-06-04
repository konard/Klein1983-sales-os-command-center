"use client";

// S6-HARD-003 (Sprint 6 / M7) — client error-boundary view для маршрутных error.tsx (backlog 16).
// Next App Router зовёт error.tsx с { error, reset }. Показываем БЕЗОПАСНОЕ сообщение (toSafeError —
// только name, не message/стек) + «Повторить» (reset перерисовывает сегмент). Сырьё наружу не идёт.

import { ErrorRetryState } from "./error-retry";
import { toSafeError } from "./error-model";

export function ErrorBoundaryView({
  error,
  reset,
  context,
}: {
  error: Error;
  reset: () => void;
  context?: string;
}) {
  const safe = toSafeError(error, context);
  return (
    <ErrorRetryState
      error={safe}
      retrySlot={
        <button
          type="button"
          onClick={reset}
          className="rounded-md bg-ink px-4 py-2 text-[13px] font-medium text-canvas outline-none focus-visible:ring-2 focus-visible:ring-accent-strong"
        >
          Повторить
        </button>
      }
    />
  );
}
