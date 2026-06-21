"use client";

// S6-HARD-003 (Sprint 6 / M7) — error-boundary журнала аудита/ИИ. Падение загрузки → читаемая
// причина + «Повторить» (reset). Без раскрытия трейсов/сырья.

import { ErrorBoundaryView } from "@/shell/error-boundary-view";

export default function AuditError({ error, reset }: { error: Error; reset: () => void }) {
  return <ErrorBoundaryView error={error} reset={reset} context="загрузить журнал" />;
}
