"use client";

// S1-DEAL-001 (Ф1, QA-SHELL-003) — верхняя command/search (skeleton). Клиентский.
// Cmd/Ctrl+K открывает палитру; Escape закрывает (UX §10). Команды permission-filtered приходят
// пропсом (server-side commandsFor) — клиент не решает доступ. Без keyboard-trap (UX §10/§11).

import { useEffect, useState } from "react";
import { CommandPaletteList } from "./command-palette";
import type { CommandDef } from "./command-model";

export function CommandBar({ commands }: { commands: CommandDef[] }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
      } else if (e.key === "Escape") {
        setOpen(false);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-9 w-full max-w-md items-center gap-2 rounded-md border border-line px-3 text-left text-[13px] text-ink-secondary outline-none hover:bg-surface-muted focus-visible:ring-2 focus-visible:ring-accent-strong"
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        <span aria-hidden>⌕</span>
        <span className="flex-1">Поиск сделок, действий, базы знаний…</span>
        <kbd className="rounded border border-line px-1.5 py-0.5 text-[11px] text-ink-secondary">
          ⌘K
        </kbd>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-ink/20 px-4 pt-[12vh]"
          onClick={() => setOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Команды и поиск"
            className="w-full max-w-xl rounded-lg border border-line bg-surface shadow-[var(--shadow-2)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="border-b border-line px-3 py-2.5">
              <input
                autoFocus
                type="text"
                placeholder="Введите команду или поиск…"
                aria-label="Команда или поиск"
                className="w-full bg-transparent text-[14px] text-ink outline-none placeholder:text-ink-secondary"
              />
            </div>
            <CommandPaletteList commands={commands} />
          </div>
        </div>
      )}
    </>
  );
}
