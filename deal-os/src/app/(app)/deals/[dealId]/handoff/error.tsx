"use client";

// S6-HARD-003 (Sprint 6 / M7) — error-boundary страницы передачи. Падение загрузки/сохранения →
// читаемая причина + «Повторить» (reset). Без раскрытия трейсов/сырья.

import { ErrorBoundaryView } from "@/shell/error-boundary-view";

export default function HandoffError({ error, reset }: { error: Error; reset: () => void }) {
  return <ErrorBoundaryView error={error} reset={reset} context="загрузить передачу" />;
}
