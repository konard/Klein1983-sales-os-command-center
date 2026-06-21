"use client";

// S6-HARD-002 (Sprint 6 / M7) — баннер восстановления несохранённого (REQ-SHELL-005, QA-SHELL-005).
// «Есть несохранённые изменения: Восстановить | Отменить». Восстановить — грузит черновик в форму
// (НЕ пишет в домен). Отменить — стирает черновик. Презентационный; логика — в use-unsaved-recovery.

export function UnsavedRecoveryBanner({
  onRestore,
  onDiscard,
}: {
  onRestore: () => void;
  onDiscard: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-3 rounded-md border border-accent-strong/40 bg-accent-strong/5 px-3 py-2"
    >
      <span className="text-[13px] text-ink">
        Есть несохранённые изменения с прошлого раза.
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onRestore}
          className="rounded-md bg-ink px-3 py-1 text-[12px] font-medium text-canvas outline-none focus-visible:ring-2 focus-visible:ring-accent-strong"
        >
          Восстановить
        </button>
        <button
          type="button"
          onClick={onDiscard}
          className="rounded-md border border-line px-3 py-1 text-[12px] font-medium text-ink outline-none focus-visible:ring-2 focus-visible:ring-accent-strong"
        >
          Отменить
        </button>
      </div>
    </div>
  );
}
