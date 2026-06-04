// S1-DEAL-009 (Ф6, AC13) — презентация deal-core state-strip в заголовке сделки. Без hooks →
// SSR-тестируемая (renderToStaticMarkup). Рендерит 5 сигналов нарратива (REQ-GLOB-002) горизонтально:
// процесс → ручной хаос → карта потерь → готовность → первый безопасный шаг. Каждый — компактная
// ячейка с состоянием/тоном + reason + owner/дата (REQ-TC-002). Плотно, без перекрытия (AC15):
// узкие ячейки, перенос строк, скрытые «→» как разделители нарратива.

import {
  STATE_STRIP_KEYS,
  type SignalTone,
  type StateStripSignal,
} from "./state-strip-model";

const TONE_DOT: Record<SignalTone, string> = {
  ok: "bg-success",
  warn: "bg-accent-strong",
  risk: "bg-risk",
  neutral: "bg-line",
};

const TONE_TEXT: Record<SignalTone, string> = {
  ok: "text-success",
  warn: "text-accent-strong",
  risk: "text-risk",
  neutral: "text-ink-secondary",
};

function SignalCell({ s }: { s: StateStripSignal }) {
  return (
    <li
      data-signal={s.key}
      data-tone={s.tone}
      className="flex min-w-[8.5rem] flex-1 flex-col gap-1 border-l border-line pl-3 first:border-l-0 first:pl-0"
    >
      <span className="flex items-center gap-1.5">
        <span aria-hidden className={`h-1.5 w-1.5 shrink-0 rounded-full ${TONE_DOT[s.tone]}`} />
        <span className="text-[10px] font-medium uppercase tracking-[0.12em] text-ink-secondary">
          {s.label}
        </span>
      </span>
      <span data-state className={`text-[13px] font-medium leading-tight ${TONE_TEXT[s.tone]}`}>
        {s.state}
      </span>
      <span data-reason className="text-[11px] leading-snug text-ink-secondary">
        {s.reason}
      </span>
      {(s.owner || s.date) && (
        <span className="mt-0.5 flex flex-wrap gap-x-2 text-[10px] text-ink-secondary">
          {s.owner && (
            <span data-owner>
              <span className="text-line">owner:</span> {s.owner}
            </span>
          )}
          {s.date && (
            <span data-date>
              <span className="text-line">до:</span> {s.date}
            </span>
          )}
        </span>
      )}
    </li>
  );
}

export function StateStrip({ signals }: { signals: StateStripSignal[] }) {
  // Канонический порядок (REQ-GLOB-002) — рендерим строго по STATE_STRIP_KEYS, не полагаясь на вход.
  const byKey = new Map(signals.map((s) => [s.key, s]));
  const ordered = STATE_STRIP_KEYS.map((k) => byKey.get(k)).filter(Boolean) as StateStripSignal[];
  return (
    <section
      data-state-strip
      aria-label="Сигналы сделки: процесс, ручной хаос, потери, готовность, первый безопасный шаг"
      className="mt-4 rounded-md border border-line bg-surface-muted/40 px-3 py-3"
    >
      <ol className="flex flex-wrap gap-x-3 gap-y-3 sm:flex-nowrap">
        {ordered.map((s) => (
          <SignalCell key={s.key} s={s} />
        ))}
      </ol>
    </section>
  );
}
