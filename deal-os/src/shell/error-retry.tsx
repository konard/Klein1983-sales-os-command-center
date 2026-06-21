// S6-HARD-003 (Sprint 6 / M7) — презентационный экран ошибки с повтором (backlog 16). Читаемая
// причина + кнопка «Повторить». БЕЗ стека/трейса/сырья (модель error-model уже это гарантирует).
// Серверо-совместимый компонент: используется и в SSR-вью, и в client error-boundary (через retrySlot).

import type { ReactNode } from "react";
import type { SafeError } from "./error-model";

export function ErrorRetryState({
  error,
  retrySlot,
}: {
  error: SafeError;
  /** Кнопка/ссылка повтора (client error.tsx передаёт reset(); SSR — ссылку на повторную загрузку). */
  retrySlot?: ReactNode;
}) {
  return (
    <section className="mx-auto max-w-xl px-4 py-12 text-center" aria-labelledby="err-title" role="alert">
      <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-risk">Ошибка</p>
      <h1 id="err-title" className="mt-2 font-serif text-2xl tracking-tight text-ink">
        {error.title}
      </h1>
      <p className="mt-3 text-[14px] leading-7 text-ink-secondary">{error.reason}</p>
      {retrySlot && <div className="mt-6 flex justify-center">{retrySlot}</div>}
    </section>
  );
}
