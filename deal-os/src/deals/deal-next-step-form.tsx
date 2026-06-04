"use client";

// S1-DEAL-003 (Ф3, AC8) — клиентский остров: задать обязательный next step (действие+owner+дата).
// PATCH /api/deals/[id] {op:"set_next_step"}; при успехе router.refresh() — серверная карточка
// перечитает поля и снимет алерт. Неполный ввод отклоняется и сервером (REQ-DEAL-009), и здесь (UX).

import { useState } from "react";
import { useRouter } from "next/navigation";

type Status = "idle" | "submitting" | "saved" | "error";

export function DealNextStepForm({
  dealId,
  initialAction,
  initialOwner,
  initialDueAt,
}: {
  dealId: string;
  initialAction: string;
  initialOwner: string;
  initialDueAt: string;
}) {
  const router = useRouter();
  const [action, setAction] = useState(initialAction);
  const [owner, setOwner] = useState(initialOwner);
  const [dueAt, setDueAt] = useState(initialDueAt);
  const [status, setStatus] = useState<Status>("idle");
  const [message, setMessage] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setStatus("submitting");
    setMessage(null);
    try {
      const res = await fetch(`/api/deals/${dealId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ op: "set_next_step", action, owner, dueAt }),
      });
      const json = (await res.json()) as { ok: boolean; data?: { missing?: string[] } };
      if (res.ok && json.ok) {
        setStatus("saved");
        setMessage("Next step сохранён.");
        router.refresh();
      } else {
        setStatus("error");
        setMessage(
          json.data?.missing?.length
            ? `Заполни: ${json.data.missing.join(", ")}`
            : "Не удалось сохранить.",
        );
      }
    } catch {
      setStatus("error");
      setMessage("Сетевая ошибка. Попробуй ещё раз.");
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 rounded-md border border-line p-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <label className="flex flex-col gap-1 sm:col-span-3">
          <span className="text-[12px] text-ink-secondary">Действие</span>
          <input
            value={action}
            onChange={(e) => setAction(e.target.value)}
            placeholder="Что конкретно сделать"
            className="rounded-md border border-line bg-surface px-3 py-1.5 text-[14px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-accent-strong"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[12px] text-ink-secondary">Owner</span>
          <input
            value={owner}
            onChange={(e) => setOwner(e.target.value)}
            placeholder="Кто отвечает"
            className="rounded-md border border-line bg-surface px-3 py-1.5 text-[14px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-accent-strong"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[12px] text-ink-secondary">Срок</span>
          <input
            type="date"
            value={dueAt}
            onChange={(e) => setDueAt(e.target.value)}
            className="rounded-md border border-line bg-surface px-3 py-1.5 text-[14px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-accent-strong"
          />
        </label>
      </div>
      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={status === "submitting"}
          className="rounded-md bg-ink px-4 py-2 text-[13px] font-medium text-canvas outline-none focus-visible:ring-2 focus-visible:ring-accent-strong disabled:opacity-60"
        >
          {status === "submitting" ? "Сохраняем…" : "Сохранить next step"}
        </button>
        {message && (
          <p
            className={["text-[13px]", status === "saved" ? "text-success" : status === "error" ? "text-risk" : "text-ink-secondary"].join(" ")}
            role="status"
          >
            {message}
          </p>
        )}
      </div>
    </form>
  );
}
