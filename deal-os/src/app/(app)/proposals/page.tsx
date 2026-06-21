// S1-DEAL-001 (Ф1) — Студия КП. Вне объёма Sprint 1 (M4) → явный empty-state.
import { Sprint2EmptyState } from "@/shell/workspace-states";

export default function ProposalsPage() {
  return (
    <Sprint2EmptyState
      eyebrow="Студия КП"
      title="Подготовка коммерческих предложений"
      note="Очередь КП, Студия и экспорт с гейтом готовности — модуль M4. Пункт виден в навигации, чтобы карта продукта была честной, но содержимое появится позже."
    />
  );
}
