"use client";

// S6-MGR-003 (Sprint 6 / M7) — клиентский остров: менеджер назначает коуч-задачу из источника.
// POST /api/manager/coaching-tasks. Источник (тип) фиксирует drill source link (REQ-TRAIN-006).

import { useState } from "react";
import { useRouter } from "next/navigation";

type Status = "idle" | "saving" | "saved" | "error";

const TASK_TYPES = [
  { value: "deal_risk", label: "Риск сделки" },
  { value: "roleplay_gap", label: "Пробел ролевых" },
  { value: "follow_up_issue", label: "Проблема касания" },
  { value: "handoff_quality", label: "Качество передачи" },
];

export function CoachingAssignForm({ assignees }: { assignees: { id: string; name: string }[] }) {
  const router = useRouter();
  const [assignedToUserId, setAssignee] = useState(assignees[0]?.id ?? "");
  const [taskType, setTaskType] = useState(TASK_TYPES[0].value);
  const [title, setTitle] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [message, setMessage] = useState<string | null>(null);

  async function submit(e?: React.FormEvent) {
    e?.preventDefault();
    if (!title.trim()) {
      setStatus("error");
      setMessage("Укажите, что отработать.");
      return;
    }
    setStatus("saving");
    setMessage(null);
    try {
      const res = await fetch("/api/manager/coaching-tasks", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ assignedToUserId, taskType, title }),
      });
      const json = (await res.json()) as { ok: boolean };
      if (res.ok && json.ok) {
        setStatus("saved");
        setMessage("Коуч-задача назначена.");
        setTitle("");
        router.refresh();
      } else {
        setStatus("error");
        setMessage("Не удалось назначить задачу.");
      }
    } catch {
      setStatus("error");
      setMessage("Сетевая ошибка. Попробуйте ещё раз.");
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 rounded-md border border-line p-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1">
          <span className="text-[12px] text-ink-secondary">Кому</span>
          <select
            value={assignedToUserId}
            onChange={(e) => setAssignee(e.target.value)}
            className="rounded-md border border-line bg-surface px-3 py-1.5 text-[14px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-accent-strong"
          >
            {assignees.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[12px] text-ink-secondary">Источник</span>
          <select
            value={taskType}
            onChange={(e) => setTaskType(e.target.value)}
            className="rounded-md border border-line bg-surface px-3 py-1.5 text-[14px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-accent-strong"
          >
            {TASK_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="flex flex-col gap-1">
        <span className="text-[12px] text-ink-secondary">Что отработать</span>
        <input
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            setStatus("idle");
          }}
          placeholder="Например: ролевая на возражение по срокам"
          className="rounded-md border border-line bg-surface px-3 py-1.5 text-[14px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-accent-strong"
        />
      </label>
      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={status === "saving"}
          className="rounded-md bg-ink px-4 py-2 text-[13px] font-medium text-canvas outline-none focus-visible:ring-2 focus-visible:ring-accent-strong disabled:opacity-60"
        >
          {status === "saving" ? "Назначаем…" : "Назначить"}
        </button>
        {message && (
          <p
            className={["text-[13px]", status === "saved" ? "text-success" : status === "error" ? "text-risk" : "text-ink-secondary"].join(" ")}
            role={status === "error" ? "alert" : "status"}
          >
            {message}
          </p>
        )}
        {status === "error" && (
          <button
            type="button"
            onClick={() => submit()}
            className="rounded-md border border-line px-3 py-2 text-[13px] font-medium text-ink outline-none focus-visible:ring-2 focus-visible:ring-accent-strong"
          >
            Повторить
          </button>
        )}
      </div>
    </form>
  );
}
