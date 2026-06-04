// S1-DEAL-001 (Ф1, AC1) — модель верхней command/search (QA-SHELL-003). ЧИСТАЯ.
//
// Skeleton: Cmd/Ctrl+K открывает палитру; результаты сгруппированы Сделка / Действие /
// База знаний / КП (UX §3.3). Полный live-поиск по данным — позже; здесь детерминированный
// набор команд, ОТФИЛЬТРОВАННЫЙ по route-permissions (server-side, тот же слой, что rail).

import type { RouteKey } from "@/auth/roles";

export type CommandGroup = "deal" | "action" | "library" | "proposal";

export interface CommandDef {
  id: string;
  group: CommandGroup;
  label: string;
  /** Маршрут, доступ к которому требуется, чтобы команда была видна. */
  requires: RouteKey;
}

export const COMMAND_GROUP_LABEL: Record<CommandGroup, string> = {
  deal: "Сделка",
  action: "Действие",
  library: "База знаний",
  proposal: "КП",
};

/** Базовый набор команд палитры (UX §3.3). «Советник» доступен как команда (AC1). */
export const COMMANDS: readonly CommandDef[] = [
  { id: "open-deal", group: "deal", label: "Открыть сделку", requires: "deals" },
  { id: "create-deal", group: "deal", label: "Создать сделку", requires: "deals/new" },
  { id: "add-note", group: "action", label: "Добавить заметку discovery", requires: "deals/:id/discovery" },
  { id: "open-advisor", group: "action", label: "Открыть Советника", requires: "today" },
  { id: "start-training", group: "action", label: "Начать тренировку", requires: "training" },
  { id: "open-approvals", group: "action", label: "Очередь согласований", requires: "manager/approvals" },
  { id: "open-library", group: "library", label: "Открыть базу знаний", requires: "library" },
  { id: "prepare-proposal", group: "proposal", label: "Подготовить КП", requires: "proposals" },
] as const;

/** Команды, доступные роли (permission-filtered, server-side). */
export function commandsFor(
  perms: Partial<Record<RouteKey, boolean>> | null | undefined,
): CommandDef[] {
  if (!perms) return [];
  return COMMANDS.filter((c) => perms[c.requires] === true);
}

/** Команды, сгруппированные по разделам (для рендера палитры). Пустые группы опускаются. */
export function groupCommands(
  commands: CommandDef[],
): { group: CommandGroup; label: string; items: CommandDef[] }[] {
  const order: CommandGroup[] = ["deal", "action", "library", "proposal"];
  return order
    .map((group) => ({
      group,
      label: COMMAND_GROUP_LABEL[group],
      items: commands.filter((c) => c.group === group),
    }))
    .filter((g) => g.items.length > 0);
}
