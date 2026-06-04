// S1-DEAL-001 (Ф1) — Сводка дня (landing для опытного/Head, Ф2). Полные дневные агрегаты — Sprint 2.
import { PhasePlaceholder } from "@/shell/workspace-states";

export default function TodayPage() {
  return (
    <PhasePlaceholder
      eyebrow="Сводка дня"
      title="Что сегодня главное"
      phase="Точка входа · полные агрегаты в Sprint 2"
      note="Здесь появятся повестка дня, сделки под риском, здоровье портфеля, готовность КП и обучение дня. В Sprint 1 это рабочий каркас входа — наполнение приходит в Sprint 2."
    />
  );
}
