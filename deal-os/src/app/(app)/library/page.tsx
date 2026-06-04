// S1-DEAL-001 (Ф1) — База знаний. Вне объёма Sprint 1 (M5) → явный empty-state.
import { Sprint2EmptyState } from "@/shell/workspace-states";

export default function LibraryPage() {
  return (
    <Sprint2EmptyState
      eyebrow="База знаний"
      title="Подтверждённый источник правды"
      note="Просмотр одобренных материалов и предложенные обновления — модуль M5. Пункт виден в навигации; содержимое появится позже."
    />
  );
}
