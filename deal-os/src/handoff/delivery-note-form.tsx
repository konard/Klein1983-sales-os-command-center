"use client";

// S6-HAND-003/004 (Sprint 6 / M7) — клиентский остров Delivery: добавить заметку ИЛИ пометить
// проблему качества (рождает coaching task). POST /api/deals/[id]/handoff {op:"delivery_note"|"flag_quality"}.

import { useState } from "react";
import { useRouter } from "next/navigation";

type Status = "idle" | "saving" | "saved" | "error";

export function DeliveryNoteForm({ dealId }: { dealId: string }) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [message, setMessage] = useState<string | null>(null);

  async function submit(op: "delivery_note" | "flag_quality") {
    if (note.trim().length === 0) {
      setStatus("error");
      setMessage("Введите текст заметки.");
      return;
    }
    setStatus("saving");
    setMessage(null);
    try {
      const res = await fetch(`/api/deals/${dealId}/handoff`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ op, note }),
      });
      const json = (await res.json()) as { ok: boolean };
      if (res.ok && json.ok) {
        setStatus("saved");
        setMessage(op === "flag_quality" ? "Проблема качества отмечена, задача создана." : "Заметка добавлена.");
        setNote("");
        router.refresh();
      } else {
        setStatus("error");
        setMessage("Не удалось сохранить.");
      }
    } catch {
      setStatus("error");
      setMessage("Сетевая ошибка. Попробуйте ещё раз.");
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-md border border-line p-4">
      <label className="flex flex-col gap-1">
        <span className="text-[12px] text-ink-secondary">Заметка Delivery</span>
        <textarea
          value={note}
          onChange={(e) => {
            setNote(e.target.value);
            setStatus("idle");
          }}
          rows={3}
          placeholder="Комментарий по реализации или замечание к качеству передачи"
          className="rounded-md border border-line bg-surface px-3 py-1.5 text-[14px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-accent-strong"
        />
      </label>
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => submit("delivery_note")}
          disabled={status === "saving"}
          className="rounded-md border border-line px-4 py-2 text-[13px] font-medium text-ink outline-none focus-visible:ring-2 focus-visible:ring-accent-strong disabled:opacity-60"
        >
          Добавить заметку
        </button>
        <button
          type="button"
          onClick={() => submit("flag_quality")}
          disabled={status === "saving"}
          className="rounded-md border border-risk/50 px-4 py-2 text-[13px] font-medium text-risk outline-none focus-visible:ring-2 focus-visible:ring-accent-strong disabled:opacity-60"
        >
          Отметить проблему качества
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
    </div>
  );
}
