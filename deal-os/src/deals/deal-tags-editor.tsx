"use client";

// Issue #3 — клиентский остров меток сделки. Показывает метки чипами; даёт добавить/снять.
// Мутации идут на POST /api/deals/:id/tags и DELETE /api/deals/:id/tags/:tagId; сервер валидирует
// (Zod) и проверяет доступ (entity-guard). Состояние списка — локальное: обновляется по ответу API
// (add вернул {id,label}; remove → убираем по id), без router.refresh() (самодостаточный блок).

import { useState } from "react";
import { TAG_LABEL_MAX } from "./deal-tags-shared";

type Tag = { id: string; label: string };
type Status = "idle" | "submitting" | "error";

export function DealTagsEditor({
  dealId,
  initialTags,
  canEdit,
}: {
  dealId: string;
  initialTags: Tag[];
  canEdit: boolean;
}) {
  const [tags, setTags] = useState<Tag[]>(initialTags);
  const [label, setLabel] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [message, setMessage] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = label.trim();
    if (!trimmed) {
      setStatus("error");
      setMessage("Метка не может быть пустой.");
      return;
    }
    setStatus("submitting");
    setMessage(null);
    try {
      const res = await fetch(`/api/deals/${dealId}/tags`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ label: trimmed }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        data?: { id: string; label: string };
        error?: { message: string };
      };
      if (res.ok && json.ok && json.data) {
        const created = json.data;
        setTags((prev) => [{ id: created.id, label: created.label }, ...prev]);
        setLabel("");
        setStatus("idle");
      } else {
        setStatus("error");
        setMessage(json.error?.message ?? "Не удалось добавить метку.");
      }
    } catch {
      setStatus("error");
      setMessage("Сетевая ошибка. Попробуй ещё раз.");
    }
  }

  async function remove(id: string) {
    setBusyId(id);
    setMessage(null);
    try {
      const res = await fetch(`/api/deals/${dealId}/tags/${id}`, { method: "DELETE" });
      const json = (await res.json()) as { ok: boolean; error?: { message: string } };
      if (res.ok && json.ok) {
        setTags((prev) => prev.filter((t) => t.id !== id));
        setStatus("idle");
      } else {
        setStatus("error");
        setMessage(json.error?.message ?? "Не удалось снять метку.");
      }
    } catch {
      setStatus("error");
      setMessage("Сетевая ошибка. Попробуй ещё раз.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {tags.length === 0 ? (
        <p className="text-[13px] text-ink-secondary">Меток пока нет.</p>
      ) : (
        <ul className="flex flex-wrap gap-2" data-testid="deal-tags">
          {tags.map((t) => (
            <li
              key={t.id}
              className="inline-flex items-center gap-1.5 rounded-md bg-surface-muted px-2 py-1 text-[12px] text-ink"
            >
              <span>{t.label}</span>
              {canEdit && (
                <button
                  type="button"
                  onClick={() => remove(t.id)}
                  disabled={busyId === t.id}
                  aria-label={`Снять метку ${t.label}`}
                  className="leading-none text-ink-secondary outline-none hover:text-risk focus-visible:ring-2 focus-visible:ring-accent-strong disabled:opacity-50"
                >
                  ×
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {canEdit && (
        <form onSubmit={add} className="flex flex-wrap items-center gap-2">
          <input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Новая метка"
            maxLength={TAG_LABEL_MAX}
            aria-label="Новая метка"
            className="rounded-md border border-line bg-surface px-3 py-1.5 text-[14px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-accent-strong"
          />
          <button
            type="submit"
            disabled={status === "submitting"}
            className="rounded-md bg-ink px-4 py-2 text-[13px] font-medium text-canvas outline-none focus-visible:ring-2 focus-visible:ring-accent-strong disabled:opacity-60"
          >
            {status === "submitting" ? "Добавляем…" : "Добавить"}
          </button>
          {message && (
            <p className="text-[13px] text-risk" role="status">
              {message}
            </p>
          )}
        </form>
      )}
    </div>
  );
}
