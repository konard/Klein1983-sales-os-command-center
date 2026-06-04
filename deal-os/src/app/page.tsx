// S1-DEAL-001 (Ф1) — корневой вход. Пока — простой редирект в каркас на /today.
// В Фазе 2 (S1-TE-001) станет СОСТОЯНИЕ-зависимым по флагу onboarding_completed
// (новый менеджер → /training; опытный/Head → /today). Здесь намеренно НЕ кодируем gate.
import { redirect } from "next/navigation";

export default function RootPage() {
  redirect("/today");
}
