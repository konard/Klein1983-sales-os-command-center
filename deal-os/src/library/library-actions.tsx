"use client";

// S4-LIB-002 (Sprint 4 / M5, AC2) — клиентский остров решения по предложению в Базу знаний.
// POST /api/library/:entryId/approval с op=approve|reject|request_changes; router.refresh() перечитает
// серверный список. Право решать проверяет сервис (canDecide('library') → только Content Owner/Admin):
// предложение НЕ одобряется само (QA-LIB-003 / QA-RB-005). Внешних отправок нет.

import { useState } from "react";
import { useRouter } from "next/navigation";

type LibraryOp = "approve" | "reject" | "request_changes";
type Phase = "idle" | "busy" | "error" | "done";

const ERROR_LABELS: Record<string, string> = {
  reviewer_role_not_allowed: "Одобрять записи Базы знаний может только владелец контента.",
  entry_not_found: "Запись не найдена.",
  entry_has_no_approval: "У записи нет запроса на согласование.",
  cannot_decide: "Это предложение уже решено.",
};

export function LibraryEntryActions({ entryId }: { entryId: string }) {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>("idle");
  const [message, setMessage] = useState<string | null>(null);
  const [reason, setReason] = useState("");

  async function act(op: LibraryOp) {
    setPhase("busy");
    setMessage(null);
    try {
      const res = await fetch(`/api/library/${entryId}/approval`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ op, reason: reason.trim() || undefined }),
      });
      const json = (await res.json()) as { ok: boolean; error?: { code?: string; message?: string } };
      if (res.ok && json.ok) {
        setPhase("done");
        setMessage("Готово.");
        router.refresh();
      } else {
        setPhase("error");
        const code = json.error?.code ?? "";
        setMessage(ERROR_LABELS[code] ?? json.error?.message ?? "Не удалось выполнить решение.");
      }
    } catch {
      setPhase("error");
      setMessage("Сетевая ошибка. Попробуйте ещё раз.");
    }
  }

  const busy = phase === "busy";
  const btn =
    "rounded-md border border-line px-3 py-1.5 text-[13px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-accent-strong disabled:opacity-60";

  return (
    <div className="flex flex-col gap-2">
      <label className="flex flex-col gap-1 text-[12px] text-ink-secondary">
        Комментарий (необязательно)
        <input
          type="text"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          className="rounded-md border border-line bg-canvas px-2 py-1 text-[13px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-accent-strong"
        />
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => act("approve")}
          disabled={busy}
          className="rounded-md bg-ink px-3 py-1.5 text-[13px] font-medium text-canvas outline-none focus-visible:ring-2 focus-visible:ring-accent-strong disabled:opacity-50"
        >
          Одобрить
        </button>
        <button type="button" onClick={() => act("request_changes")} disabled={busy} className={btn}>
          Запросить правки
        </button>
        <button type="button" onClick={() => act("reject")} disabled={busy} className={btn}>
          Отклонить
        </button>
        {message && (
          <p
            role="status"
            className={[
              "text-[12px]",
              phase === "error" ? "text-risk" : phase === "done" ? "text-success" : "text-ink-secondary",
            ].join(" ")}
          >
            {message}
          </p>
        )}
      </div>
    </div>
  );
}
