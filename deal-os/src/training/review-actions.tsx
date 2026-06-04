"use client";

// S4-TRN-003 (Sprint 4 / M5, AC8) — клиентский остров: закрыть запланированное повторение.
// POST /api/training/reviews {op:"complete"} → router.refresh() перечитает очередь. Закрытие
// повторения — АКТИВНЫЙ шаг (не чтение). Внешних отправок нет.

import { useState } from "react";
import { useRouter } from "next/navigation";

type Phase = "idle" | "busy" | "error" | "done";

export function ReviewCompleteButton({ itemId }: { itemId: string }) {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>("idle");

  async function complete() {
    setPhase("busy");
    try {
      const res = await fetch("/api/training/reviews", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ op: "complete", itemId }),
      });
      const json = (await res.json()) as { ok: boolean };
      if (res.ok && json.ok) {
        setPhase("done");
        router.refresh();
      } else {
        setPhase("error");
      }
    } catch {
      setPhase("error");
    }
  }

  if (phase === "done") return <span className="text-[12px] text-accent-strong">✓ закрыто</span>;
  return (
    <button
      type="button"
      onClick={complete}
      disabled={phase === "busy"}
      className="rounded-md border border-line px-2.5 py-1 text-[12px] text-ink hover:bg-surface-muted disabled:opacity-50"
    >
      {phase === "busy" ? "…" : phase === "error" ? "Ошибка — повторить" : "Закрыть повторение"}
    </button>
  );
}
