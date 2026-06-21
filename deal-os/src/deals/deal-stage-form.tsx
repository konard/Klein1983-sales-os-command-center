"use client";

// S1-DEAL-003 (Ф3, AC8) — клиентский остров: смена стадии воронки и операционного статуса.
// PATCH /api/deals/[id] {op:"change_stage"}. Forward-переход с невыполненными blockers → сервер
// возвращает gate.blockers, остров показывает их (blocked transition, §6.2) и НЕ меняет данные.
// Warnings — переход проходит, показываем предупреждение. Успех → router.refresh().

import { useState } from "react";
import { useRouter } from "next/navigation";

interface GateItem {
  key: string;
  label: string;
}

export function DealStageForm({
  dealId,
  currentStage,
  currentStatus,
  stageOptions,
  statusOptions,
}: {
  dealId: string;
  currentStage: string;
  currentStatus: string;
  stageOptions: { value: string; label: string }[];
  statusOptions: { value: string; label: string }[];
}) {
  const router = useRouter();
  const [stage, setStage] = useState(currentStage);
  const [status, setStatus] = useState(currentStatus);
  const [submitting, setSubmitting] = useState(false);
  const [blockers, setBlockers] = useState<GateItem[]>([]);
  const [warnings, setWarnings] = useState<GateItem[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [tone, setTone] = useState<"ok" | "err" | "warn">("ok");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setBlockers([]);
    setWarnings([]);
    setMessage(null);
    try {
      const res = await fetch(`/api/deals/${dealId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ op: "change_stage", toStage: stage, toStatus: status }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        data?: { reason?: string; gate?: { blockers?: GateItem[]; warnings?: GateItem[] } };
      };
      if (res.ok && json.ok) {
        const w = json.data?.gate?.warnings ?? [];
        setWarnings(w);
        setTone(w.length ? "warn" : "ok");
        setMessage(w.length ? "Сохранено с предупреждениями." : "Стадия/статус обновлены.");
        router.refresh();
      } else if (json.data?.reason === "blocked_by_gate") {
        setBlockers(json.data.gate?.blockers ?? []);
        setTone("err");
        setMessage("Переход заблокирован — закройте требования стадии:");
      } else if (json.data?.reason === "no_change") {
        setTone("err");
        setMessage("Нет изменений.");
      } else {
        setTone("err");
        setMessage("Не удалось обновить.");
      }
    } catch {
      setTone("err");
      setMessage("Сетевая ошибка. Попробуй ещё раз.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 rounded-md border border-line p-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1">
          <span className="text-[12px] text-ink-secondary">Стадия воронки</span>
          <select
            value={stage}
            onChange={(e) => setStage(e.target.value)}
            className="rounded-md border border-line bg-surface px-3 py-1.5 text-[14px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-accent-strong"
          >
            {stageOptions.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[12px] text-ink-secondary">Операционный статус</span>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="rounded-md border border-line bg-surface px-3 py-1.5 text-[14px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-accent-strong"
          >
            {statusOptions.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={submitting}
          className="rounded-md bg-ink px-4 py-2 text-[13px] font-medium text-canvas outline-none focus-visible:ring-2 focus-visible:ring-accent-strong disabled:opacity-60"
        >
          {submitting ? "Сохраняем…" : "Обновить стадию/статус"}
        </button>
        {message && (
          <p
            className={["text-[13px]", tone === "ok" ? "text-success" : tone === "warn" ? "text-warning" : "text-risk"].join(" ")}
            role="status"
          >
            {message}
          </p>
        )}
      </div>

      {blockers.length > 0 && (
        <ul className="flex flex-col gap-1" data-testid="gate-blockers">
          {blockers.map((b) => (
            <li key={b.key} className="flex items-center gap-2 text-[13px] text-risk">
              <span aria-hidden>✕</span>
              {b.label}
            </li>
          ))}
        </ul>
      )}
      {warnings.length > 0 && (
        <ul className="flex flex-col gap-1">
          {warnings.map((w) => (
            <li key={w.key} className="flex items-center gap-2 text-[13px] text-warning">
              <span aria-hidden>!</span>
              {w.label}
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}
