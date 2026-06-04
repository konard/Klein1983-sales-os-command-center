// S6-HAND-002 (Sprint 6 / M7) — SSR-вью Handoff Builder. Презентационный: состояние (blocked/
// ready_to_mark/ready), completeness, читаемые блокеры (причина + путь разблокировки), поля передачи,
// сверка «обещано» с approval-снимками. Редактирование — клиентский остров (editorSlot).

import type { ReactNode } from "react";
import type { HandoffViewModel } from "./handoff-view-model";
import type { HandoffContext } from "./handoff-service";

const TONE_CLASS: Record<HandoffViewModel["tone"], string> = {
  risk: "text-risk",
  accent: "text-accent-strong",
  success: "text-success",
};

function parseList(json: string | null): string[] {
  if (!json) return [];
  try {
    const v = JSON.parse(json);
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function Field({ label, value }: { label: string; value: string | null }) {
  const filled = typeof value === "string" && value.trim().length > 0;
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-[12px] text-ink-secondary">{label}</span>
      <span className={filled ? "text-[14px] text-ink" : "text-[13px] italic text-ink-secondary"}>
        {filled ? value : "не заполнено"}
      </span>
    </div>
  );
}

export function HandoffBuilderView({
  context,
  vm,
  promisedApprovalHint,
  editorSlot,
  markReadySlot,
}: {
  context: HandoffContext;
  vm: HandoffViewModel;
  /** Сверка «обещано» с approval-снимками (REQ-HAND-002): человекочитаемая подсказка. */
  promisedApprovalHint?: string;
  editorSlot?: ReactNode;
  markReadySlot?: ReactNode;
}) {
  const h = context.handoff;
  const users = parseList(h.usersJson);
  const tools = parseList(h.toolsJson);
  const risks = parseList(h.risksUnknownsJson);
  const materials = parseList(h.materialsSentJson);

  return (
    <section className="mx-auto max-w-3xl px-4 py-8" aria-labelledby="handoff-title">
      <header className="flex flex-col gap-1">
        <p className="text-[12px] uppercase tracking-wide text-ink-secondary">Передача в Delivery</p>
        <h1 id="handoff-title" className="font-serif text-2xl tracking-tight text-ink">
          {context.deal.companyName}
        </h1>
        <div className="mt-1 flex items-center gap-3" role="status" aria-live="polite">
          <span className={["text-[14px] font-medium", TONE_CLASS[vm.tone]].join(" ")}>{vm.stateLabel}</span>
          <span className="text-[13px] text-ink-secondary">Полнота: {vm.score}%</span>
        </div>
      </header>

      {vm.stateKey === "blocked" && (
        <div className="mt-5 rounded-md border border-risk/40 bg-risk/5 p-4" aria-labelledby="handoff-blockers">
          <h2 id="handoff-blockers" className="text-[14px] font-medium text-risk">
            Чтобы пометить передачу готовой, заполните:
          </h2>
          <ul className="mt-2 flex flex-col gap-2">
            {vm.blockers.map((b) => (
              <li key={b.field} className="text-[13px]">
                <span className="font-medium text-ink">{b.label}</span>
                <span className="text-ink-secondary"> — {b.reason} </span>
                <span className="text-ink-secondary">→ {b.unblockPath}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {promisedApprovalHint && (
        <p className="mt-4 text-[13px] text-ink-secondary">{promisedApprovalHint}</p>
      )}

      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Бизнес-проблема" value={h.businessProblem} />
        <Field label="Желаемый результат" value={h.desiredResult} />
        <Field label="Процесс клиента" value={h.currentProcess} />
        <Field label="Где ломается" value={h.whereProcessBreaks} />
        <Field label="Пользователи" value={users.length ? users.join(", ") : null} />
        <Field label="Инструменты" value={tools.length ? tools.join(", ") : null} />
        <Field label="Интеграции" value={h.integrations} />
        <Field label="Данные" value={h.dataNotes} />
        <Field label="Безопасность / легал" value={h.securityLegalNotes} />
        <Field label="Сроки" value={h.timeline} />
        <Field label="Бюджет" value={h.budgetStatus} />
        <Field label="Что обещано" value={h.promised} />
        <Field label="Что НЕ обещано" value={h.mustNotBePromised} />
        <Field label="Риски и неизвестные" value={risks.length ? risks.join("; ") : null} />
        <Field label="Согласованный следующий шаг" value={h.agreedNextStep} />
        <Field label="Отправленные материалы" value={materials.length ? materials.join(", ") : null} />
      </div>

      {editorSlot && <div className="mt-8">{editorSlot}</div>}
      {markReadySlot && <div className="mt-4">{markReadySlot}</div>}
    </section>
  );
}
