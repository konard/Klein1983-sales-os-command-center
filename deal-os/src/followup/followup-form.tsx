"use client";

// S3-FU-001/002 (Sprint 3 / Ф1) — клиентский остров действий по письму: «проверить на риски» (scan)
// и «отметить отправленным вручную» (mark_sent). POST /api/deals/:dealId/follow-ups; router.refresh()
// перечитает серверную карточку. НИКАКИХ внешних отправок — кнопка лишь ставит маркер в своей БД.

import { useState } from "react";
import { useRouter } from "next/navigation";

type Status = "idle" | "scanning" | "sending" | "error" | "done";

const SENT_BLOCK_REASON: Record<string, string> = {
  not_scanned: "Сначала проверьте письмо на небезопасные обещания.",
  unsafe_blocked: "Заблокировано: небезопасное обещание — перепишите текст.",
  approval_required: "Нужно согласование (цена/срок/условие) перед отправкой.",
  incomplete: "Не хватает обязательных полей письма.",
};

export function FollowUpActions({
  dealId,
  draftId,
  unsafePromiseStatus,
  alreadySent,
}: {
  dealId: string;
  draftId: string;
  unsafePromiseStatus: string;
  alreadySent: boolean;
}) {
  const router = useRouter();
  const [status, setStatus] = useState<Status>("idle");
  const [message, setMessage] = useState<string | null>(null);

  async function post(op: "scan" | "mark_sent") {
    setStatus(op === "scan" ? "scanning" : "sending");
    setMessage(null);
    try {
      const res = await fetch(`/api/deals/${dealId}/follow-ups`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ op, draftId }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        data?: { decision?: string; reason?: string; missing?: string[] };
      };
      if (res.ok && json.ok) {
        setStatus("done");
        setMessage(
          op === "scan"
            ? `Проверка: ${json.data?.decision ?? "готово"}.`
            : "Помечено как отправленное вручную.",
        );
        router.refresh();
      } else {
        setStatus("error");
        const reason = json.data?.reason;
        setMessage(reason ? SENT_BLOCK_REASON[reason] ?? "Не удалось." : "Не удалось.");
      }
    } catch {
      setStatus("error");
      setMessage("Сетевая ошибка. Попробуйте ещё раз.");
    }
  }

  if (alreadySent) {
    return <p className="text-[12px] text-success">Отправлено вручную.</p>;
  }

  const canSend = unsafePromiseStatus === "clear";

  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        onClick={() => post("scan")}
        disabled={status === "scanning"}
        className="rounded-md border border-line px-3 py-1.5 text-[13px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-accent-strong disabled:opacity-60"
      >
        {status === "scanning" ? "Проверяем…" : "Проверить на риски"}
      </button>
      <button
        type="button"
        onClick={() => post("mark_sent")}
        disabled={status === "sending" || !canSend}
        title={canSend ? undefined : "Доступно после успешной проверки на риски"}
        className="rounded-md bg-ink px-3 py-1.5 text-[13px] font-medium text-canvas outline-none focus-visible:ring-2 focus-visible:ring-accent-strong disabled:opacity-50"
      >
        {status === "sending" ? "Отмечаем…" : "Отметить отправленным вручную"}
      </button>
      {message && (
        <p
          role="status"
          className={[
            "text-[12px]",
            status === "error" ? "text-risk" : status === "done" ? "text-success" : "text-ink-secondary",
          ].join(" ")}
        >
          {message}
        </p>
      )}
    </div>
  );
}
