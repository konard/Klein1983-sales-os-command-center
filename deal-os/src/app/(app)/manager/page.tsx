// S1-DEAL-001 (Ф1) — Руководителю. Вне объёма Sprint 1 (M7) → явный empty-state.
import { Sprint2EmptyState } from "@/shell/workspace-states";

export default function ManagerPage() {
  return (
    <Sprint2EmptyState
      eyebrow="Руководителю"
      title="Еженедельный обзор и коучинг"
      note="Manager Desk, коучинг и очередь согласований сверх scaffold Sprint 0 — модуль M7. Пункт виден в навигации; содержимое появится позже."
    />
  );
}
