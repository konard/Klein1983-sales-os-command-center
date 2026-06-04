"use client";

// S3-APR-001 (Sprint 3 / Ф2, AC6) — клиентский остров решений по согласованию. POST /api/approvals/:id
// с op=approve|reject|request_changes|revoke; router.refresh() перечитает серверную очередь. НИКАКИХ
// внешних отправок — решение лишь меняет статус в своей БД и пишет audit+analytics (через сервис).

import { useState } from "react";
import { useRouter } from "next/navigation";

type ApprovalOp = "approve" | "reject" | "request_changes" | "revoke";
type Phase = "idle" | "busy" | "error" | "done";

const ERROR_LABELS: Record<string, string> = {
  reviewer_role_not_allowed: "У вашей роли нет права решать этот тип согласования.",
  approval_not_found: "Запрос не найден.",
  cannot_decide: "Этот запрос уже решён — повторное решение недоступно.",
};

export function ApprovalActions({
  approvalId,
  mode,
}: {
  approvalId: string;
  /** decide — для ожидающих (approve/reject/request_changes); revoke — для активных одобрений. */
  mode: "decide" | "revoke";
}) {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>("idle");
  const [message, setMessage] = useState<string | null>(null);
  const [reason, setReason] = useState("");

  async function act(op: ApprovalOp) {
    setPhase("busy");
    setMessage(null);
    try {
      const res = await fetch(`/api/approvals/${approvalId}`, {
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
      {mode === "decide" && (
        <label className="flex flex-col gap-1 text-[12px] text-ink-secondary">
          Комментарий (для отклонения / правок — необязательно)
          <input
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="rounded-md border border-line bg-canvas px-2 py-1 text-[13px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-accent-strong"
          />
        </label>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {mode === "decide" ? (
          <>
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
          </>
        ) : (
          <button type="button" onClick={() => act("revoke")} disabled={busy} className={btn}>
            Отозвать одобрение
          </button>
        )}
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
