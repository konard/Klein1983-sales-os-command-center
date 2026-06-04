"use client";

// S6-HARD-003 (Sprint 6 / M7) — error-boundary недельного обзора руководителя. Падение загрузки →
// читаемая причина + «Повторить» (reset). Без раскрытия трейсов/сырья (ErrorBoundaryView/toSafeError).

import { ErrorBoundaryView } from "@/shell/error-boundary-view";

export default function ManagerError({ error, reset }: { error: Error; reset: () => void }) {
  return <ErrorBoundaryView error={error} reset={reset} context="загрузить недельный обзор" />;
}
