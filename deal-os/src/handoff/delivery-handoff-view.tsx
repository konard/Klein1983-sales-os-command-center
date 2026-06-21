// S6-HAND-003 (Sprint 6 / M7) — SSR-вью Delivery. Показывает ТОЛЬКО курированный контент передачи
// + delivery-заметки. Недоступно → дружелюбное permission-limited сообщение (не 404/пусто). Приватные
// коуч-заметки/сырые ИИ-логи сюда не приходят по построению (handoff-access.ts).

import type { ReactNode } from "react";
import type { DeliveryHandoffView } from "./handoff-access";

function parseList(json: string | null): string[] {
  if (!json) return [];
  try {
    const v = JSON.parse(json);
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function Row({ label, value }: { label: string; value: string | null }) {
  if (!value || value.trim().length === 0) return null;
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-[12px] text-ink-secondary">{label}</span>
      <span className="text-[14px] text-ink">{value}</span>
    </div>
  );
}

export function DeliveryHandoffViewComponent({
  view,
  noteFormSlot,
}: {
  view: DeliveryHandoffView;
  noteFormSlot?: ReactNode;
}) {
  if (!view.accessible) {
    return (
      <section className="mx-auto max-w-2xl px-4 py-12 text-center" aria-labelledby="delivery-locked">
        <h1 id="delivery-locked" className="font-serif text-xl tracking-tight text-ink">
          Передача недоступна
        </h1>
        <p className="mt-3 text-[14px] text-ink-secondary" role="status">
          {view.reason}
        </p>
      </section>
    );
  }

  const h = view.handoff;
  const risks = parseList(h.risksUnknownsJson);
  const materials = parseList(h.materialsSentJson);

  return (
    <section className="mx-auto max-w-3xl px-4 py-8" aria-labelledby="delivery-title">
      <header className="flex flex-col gap-1">
        <p className="text-[12px] uppercase tracking-wide text-ink-secondary">Передача · просмотр Delivery</p>
        <h1 id="delivery-title" className="font-serif text-2xl tracking-tight text-ink">
          {h.companyName}
        </h1>
        <span className="mt-1 text-[13px] text-success" role="status">
          Одобренная передача · полнота {h.completenessScore ?? 0}%
        </span>
      </header>

      <div className="mt-6 flex flex-col gap-4">
        <Row label="Бизнес-проблема" value={h.businessProblem} />
        <Row label="Желаемый результат" value={h.desiredResult} />
        <Row label="Процесс клиента" value={h.currentProcess} />
        <Row label="Где ломается" value={h.whereProcessBreaks} />
        <Row label="Интеграции" value={h.integrations} />
        <Row label="Данные" value={h.dataNotes} />
        <Row label="Безопасность / легал" value={h.securityLegalNotes} />
        <Row label="Сроки" value={h.timeline} />
        <Row label="Что обещано" value={h.promised} />
        <Row label="Что НЕ обещано" value={h.mustNotBePromised} />
        <Row label="Риски и неизвестные" value={risks.length ? risks.join("; ") : null} />
        <Row label="Согласованный следующий шаг" value={h.agreedNextStep} />
        <Row label="Материалы" value={materials.length ? materials.join(", ") : null} />
      </div>

      <div className="mt-8" aria-labelledby="delivery-notes">
        <h2 id="delivery-notes" className="font-serif text-lg tracking-tight text-ink">
          Заметки Delivery
        </h2>
        {view.notes.length === 0 ? (
          <p className="mt-2 text-[13px] text-ink-secondary">Заметок пока нет.</p>
        ) : (
          <ul className="mt-2 flex flex-col gap-2">
            {view.notes.map((n) => (
              <li key={n.id} className="rounded-md border border-line p-3 text-[13px] text-ink">
                {n.noteType === "quality_issue" && (
                  <span className="mr-2 rounded bg-risk/10 px-1.5 py-0.5 text-[11px] text-risk">проблема качества</span>
                )}
                {n.note}
              </li>
            ))}
          </ul>
        )}
      </div>

      {noteFormSlot && <div className="mt-6">{noteFormSlot}</div>}
    </section>
  );
}
