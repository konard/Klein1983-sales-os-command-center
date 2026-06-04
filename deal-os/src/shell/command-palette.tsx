// S1-DEAL-001 (Ф1, QA-SHELL-003) — презентационная палитра команд. БЕЗ hooks.
// Результаты сгруппированы (Сделка/Действие/База знаний/КП), permission-filtered (commandsFor).

import { groupCommands, type CommandDef } from "./command-model";

export function CommandPaletteList({ commands }: { commands: CommandDef[] }) {
  const groups = groupCommands(commands);

  if (groups.length === 0) {
    return (
      <p className="px-4 py-6 text-[13px] text-ink-secondary">
        Нет доступных команд для вашей роли.
      </p>
    );
  }

  return (
    <div role="listbox" aria-label="Команды" className="max-h-80 overflow-y-auto py-1">
      {groups.map((g) => (
        <div key={g.group} className="px-1 py-1">
          <p className="px-3 py-1 text-[11px] font-medium uppercase tracking-[0.12em] text-ink-secondary">
            {g.label}
          </p>
          {g.items.map((c) => (
            <button
              key={c.id}
              type="button"
              role="option"
              aria-selected={false}
              className="flex w-full items-center rounded-md px-3 py-2 text-left text-[14px] text-ink outline-none hover:bg-surface-muted focus-visible:ring-2 focus-visible:ring-accent-strong"
            >
              {c.label}
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}
