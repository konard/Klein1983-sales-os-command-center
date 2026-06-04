"use client";

// S1-AI-003 (Ф4, AC11) — клиентские острова review-UI.
//  - ReviewExtractionActions: confirm / edit / reject одного извлечения → POST /api/ai/review/:id.
//    Запись confirmed-поля происходит ТОЛЬКО по нажатию (никакого авто-применения).
//  - RunReviewButton: запустить детерминированный review_call → POST /api/ai/review-call.
// При успехе — router.refresh() (сервер перечитает call_review/сделку).

import { useState } from "react";
import { useRouter } from "next/navigation";

type Status = "idle" | "submitting" | "done" | "error";

export function ReviewExtractionActions({
  reviewId,
  fieldKey,
  suggestedValue,
}: {
  reviewId: string;
  fieldKey: string;
  suggestedValue: string;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(suggestedValue);
  const [status, setStatus] = useState<Status>("idle");
  const [message, setMessage] = useState<string | null>(null);

  async function decide(decision: "confirm" | "edit" | "reject") {
    setStatus("submitting");
    setMessage(null);
    try {
      const res = await fetch(`/api/ai/review/${reviewId}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          fieldKey,
          decision,
          editedValue: decision === "edit" ? value : undefined,
        }),
      });
      const json = (await res.json()) as { ok: boolean };
      if (res.ok && json.ok) {
        setStatus("done");
        setMessage(
          decision === "reject"
            ? "Отклонено — поле сделки не изменено."
            : "Записано в сделку (по вашему решению).",
        );
        router.refresh();
      } else {
        setStatus("error");
        setMessage("Не удалось применить решение.");
      }
    } catch {
      setStatus("error");
      setMessage("Сетевая ошибка.");
    }
  }

  const busy = status === "submitting";

  return (
    <div className="flex flex-col gap-2" data-actions={fieldKey}>
      {editing && (
        <textarea
          value={value}
          onChange={(e) => setValue(e.target.value)}
          rows={2}
          className="rounded-md border border-line bg-surface px-3 py-1.5 text-[13px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-accent-strong"
        />
      )}
      <div className="flex flex-wrap items-center gap-2">
        {!editing ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => decide("confirm")}
            className="rounded-md bg-ink px-3 py-1.5 text-[12px] font-medium text-canvas outline-none focus-visible:ring-2 focus-visible:ring-accent-strong disabled:opacity-60"
          >
            Подтвердить
          </button>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() => decide("edit")}
            className="rounded-md bg-ink px-3 py-1.5 text-[12px] font-medium text-canvas outline-none focus-visible:ring-2 focus-visible:ring-accent-strong disabled:opacity-60"
          >
            Сохранить правку
          </button>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={() => setEditing((v) => !v)}
          className="rounded-md border border-line px-3 py-1.5 text-[12px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-accent-strong disabled:opacity-60"
        >
          {editing ? "Отмена" : "Изменить"}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => decide("reject")}
          className="rounded-md border border-line px-3 py-1.5 text-[12px] text-risk outline-none focus-visible:ring-2 focus-visible:ring-accent-strong disabled:opacity-60"
        >
          Отклонить
        </button>
        {message && (
          <span
            role="status"
            className={["text-[12px]", status === "error" ? "text-risk" : "text-success"].join(" ")}
          >
            {message}
          </span>
        )}
      </div>
    </div>
  );
}

export function RunReviewButton({
  dealId,
  discoveryNoteIds,
}: {
  dealId: string;
  discoveryNoteIds: string[];
}) {
  const router = useRouter();
  const [status, setStatus] = useState<Status>("idle");
  const [message, setMessage] = useState<string | null>(null);

  async function run() {
    setStatus("submitting");
    setMessage(null);
    try {
      const res = await fetch(`/api/ai/review-call`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ dealId, discoveryNoteIds }),
      });
      const json = (await res.json()) as { ok: boolean; data?: { status?: string } };
      if (res.ok && json.ok) {
        setStatus("done");
        setMessage(`review_call: ${json.data?.status ?? "готово"} — извлечения остаются suggested.`);
        router.refresh();
      } else {
        setStatus("error");
        setMessage("Не удалось запустить review_call.");
      }
    } catch {
      setStatus("error");
      setMessage("Сетевая ошибка.");
    }
  }

  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        disabled={status === "submitting" || discoveryNoteIds.length === 0}
        onClick={run}
        className="rounded-md border border-line px-4 py-2 text-[13px] font-medium text-ink outline-none focus-visible:ring-2 focus-visible:ring-accent-strong disabled:opacity-60"
      >
        {status === "submitting" ? "Анализируем…" : "Запустить AI-разбор (review_call)"}
      </button>
      {message && (
        <span role="status" className={["text-[12px]", status === "error" ? "text-risk" : "text-ink-secondary"].join(" ")}>
          {message}
        </span>
      )}
    </div>
  );
}
