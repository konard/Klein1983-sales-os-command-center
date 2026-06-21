// S1-DEAL-001 (Ф1) — состояния рабочей области. БЕЗ hooks.
// Маршруты вне MVP-объёма (ветвь А) → явный empty-state «Доступно в Sprint 2» (AC1: не «зелёный»
// пустой клик). Маршруты, реализуемые в этом спринте позже (Ф2/Ф3) → honest placeholder с фазой.
// Без hero/landing/LMS-вёрстки (§12.1): одна задача на экран, editorial.

/** Заголовок рабочей области — одна задача на экран, без hero. */
export function WorkspaceHeader({
  eyebrow,
  title,
}: {
  eyebrow: string;
  title: string;
}) {
  return (
    <header>
      <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-accent-strong">
        {eyebrow}
      </p>
      <h1 className="mt-2 font-serif text-3xl leading-tight tracking-tight text-ink">{title}</h1>
    </header>
  );
}

/** Маршрут вне объёма Sprint 1 (ветвь А): честный empty-state, без фейкового контента. */
export function Sprint2EmptyState({
  eyebrow,
  title,
  note,
}: {
  eyebrow: string;
  title: string;
  note: string;
}) {
  return (
    <section className="mx-auto max-w-2xl">
      <WorkspaceHeader eyebrow={eyebrow} title={title} />
      <hr className="mt-6 border-0 border-t border-line" />
      <p className="mt-6 inline-flex items-center gap-2 rounded-md bg-surface-muted px-3 py-1.5 text-[13px] text-ink-secondary">
        <span aria-hidden>◷</span>
        <span>Доступно в Sprint 2</span>
      </p>
      <p className="mt-4 max-w-[64ch] text-[14px] leading-7 text-ink-secondary">{note}</p>
    </section>
  );
}

/** Маршрут этого спринта, реализуемый в следующей фазе: honest placeholder. */
export function PhasePlaceholder({
  eyebrow,
  title,
  phase,
  note,
}: {
  eyebrow: string;
  title: string;
  phase: string;
  note: string;
}) {
  return (
    <section className="mx-auto max-w-2xl">
      <WorkspaceHeader eyebrow={eyebrow} title={title} />
      <hr className="mt-6 border-0 border-t border-line" />
      <p className="mt-6 inline-flex items-center gap-2 rounded-md bg-surface-muted px-3 py-1.5 text-[13px] text-ink-secondary">
        <span aria-hidden>▸</span>
        <span>{phase}</span>
      </p>
      <p className="mt-4 max-w-[64ch] text-[14px] leading-7 text-ink-secondary">{note}</p>
    </section>
  );
}
