// S1-DEAL-001 (Ф1) — Настройки. Вне объёма Sprint 1 → явный empty-state.
import { Sprint2EmptyState } from "@/shell/workspace-states";

export default function SettingsPage() {
  return (
    <Sprint2EmptyState
      eyebrow="Настройки"
      title="Роли, данные, доступ к аудиту"
      note="Базовые настройки, seed-данные и доступ к журналам аудита — позже. Пункт виден в навигации; содержимое появится в следующих спринтах."
    />
  );
}
