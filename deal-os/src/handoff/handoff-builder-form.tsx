"use client";

// S6-HAND-002 (Sprint 6 / M7) — клиентский остров: редактор полей передачи + «пометить готовой».
// PATCH /api/deals/[id]/handoff {op:"update"} — сохранить поля; POST {op:"mark_ready"} — гейт ready.
// Неполная передача → сервер возвращает блокеры (REQ-HAND-002), показываем их (без тихого ready).
// Списки (пользователи/инструменты/риски/материалы) вводятся как строки через запятую/точку с запятой.

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { HandoffRow } from "./handoff-service";
import type { HandoffBlocker } from "./handoff-model";
import { useUnsavedRecovery } from "@/shell/use-unsaved-recovery";
import { UnsavedRecoveryBanner } from "@/shell/unsaved-recovery-banner";

type Status = "idle" | "saving" | "saved" | "error";

const TEXT_FIELDS: { key: keyof HandoffRow; label: string; gate?: boolean }[] = [
  { key: "businessProblem", label: "Бизнес-проблема" },
  { key: "desiredResult", label: "Желаемый результат" },
  { key: "currentProcess", label: "Процесс клиента", gate: true },
  { key: "whereProcessBreaks", label: "Где ломается" },
  { key: "integrations", label: "Интеграции" },
  { key: "dataNotes", label: "Данные", gate: true },
  { key: "securityLegalNotes", label: "Безопасность / легал", gate: true },
  { key: "timeline", label: "Сроки" },
  { key: "budgetStatus", label: "Бюджет" },
  { key: "promised", label: "Что обещано", gate: true },
  { key: "mustNotBePromised", label: "Что НЕ обещано", gate: true },
  { key: "agreedNextStep", label: "Согласованный следующий шаг" },
];

const LIST_FIELDS: { key: keyof HandoffRow; label: string; gate?: boolean }[] = [
  { key: "usersJson", label: "Пользователи (через запятую)" },
  { key: "toolsJson", label: "Инструменты (через запятую)" },
  { key: "risksUnknownsJson", label: "Риски и неизвестные (через ;)", gate: true },
  { key: "materialsSentJson", label: "Материалы (через запятую)" },
];

function listToString(json: string | null): string {
  if (!json) return "";
  try {
    const v = JSON.parse(json);
    return Array.isArray(v) ? v.join("; ") : "";
  } catch {
    return "";
  }
}

function stringToList(s: string): string[] {
  return s
    .split(/[;,]/)
    .map((x) => x.trim())
    .filter((x) => x.length > 0);
}

function initialFields(handoff: HandoffRow): Record<string, string> {
  const init: Record<string, string> = {};
  for (const f of TEXT_FIELDS) init[f.key] = (handoff[f.key] as string | null) ?? "";
  for (const f of LIST_FIELDS) init[f.key] = listToString(handoff[f.key] as string | null);
  return init;
}

export function HandoffBuilderForm({ dealId, handoff }: { dealId: string; handoff: HandoffRow }) {
  const router = useRouter();
  // Серверный базис (снимок при загрузке) — для сравнения с черновиком восстановления.
  const [baseline] = useState<Record<string, string>>(() => initialFields(handoff));
  const [fields, setFields] = useState<Record<string, string>>(() => initialFields(handoff));
  const [status, setStatus] = useState<Status>("idle");
  const [message, setMessage] = useState<string | null>(null);
  const [blockers, setBlockers] = useState<HandoffBlocker[]>([]);

  // Восстановление несохранённого (REQ-SHELL-005): восстановление НЕ пишет в домен — лишь грузит
  // черновик в локальный стейт; сохранение остаётся явным.
  const recovery = useUnsavedRecovery("handoff", dealId, baseline, fields);

  function set(key: string, value: string) {
    setFields((prev) => ({ ...prev, [key]: value }));
    setStatus("idle");
  }

  function buildPatch(): Record<string, unknown> {
    const patch: Record<string, unknown> = {};
    for (const f of TEXT_FIELDS) patch[f.key] = fields[f.key] ?? "";
    for (const f of LIST_FIELDS) patch[f.key] = JSON.stringify(stringToList(fields[f.key] ?? ""));
    return patch;
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setStatus("saving");
    setMessage(null);
    try {
      const res = await fetch(`/api/deals/${dealId}/handoff`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ op: "update", patch: buildPatch() }),
      });
      const json = (await res.json()) as { ok: boolean };
      if (res.ok && json.ok) {
        setStatus("saved");
        setMessage("Передача сохранена.");
        recovery.clear();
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

  async function markReady() {
    setStatus("saving");
    setMessage(null);
    setBlockers([]);
    try {
      // Сначала сохраняем правки, затем пробуем пометить готовой.
      await fetch(`/api/deals/${dealId}/handoff`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ op: "update", patch: buildPatch() }),
      });
      const res = await fetch(`/api/deals/${dealId}/handoff`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ op: "mark_ready" }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        data?: { reason?: string; evaluation?: { blockers?: HandoffBlocker[] } };
      };
      if (res.ok && json.ok) {
        setStatus("saved");
        setMessage("Передача помечена готовой.");
        recovery.clear();
        router.refresh();
      } else {
        setStatus("error");
        setMessage("Передача не готова — заполните обязательные разделы.");
        setBlockers(json.data?.evaluation?.blockers ?? []);
      }
    } catch {
      setStatus("error");
      setMessage("Сетевая ошибка. Попробуйте ещё раз.");
    }
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-4 rounded-md border border-line p-4">
      {recovery.recoverable && (
        <UnsavedRecoveryBanner
          onRestore={() => {
            const v = recovery.accept();
            if (v) {
              setFields(v);
              setStatus("idle");
              setMessage("Черновик восстановлен. Проверьте и нажмите «Сохранить».");
            }
          }}
          onDiscard={recovery.discard}
        />
      )}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {TEXT_FIELDS.map((f) => (
          <label key={f.key} className="flex flex-col gap-1">
            <span className="text-[12px] text-ink-secondary">
              {f.label}
              {f.gate && <span className="ml-1 text-risk">*</span>}
            </span>
            <textarea
              value={fields[f.key] ?? ""}
              onChange={(e) => set(f.key, e.target.value)}
              rows={2}
              className="rounded-md border border-line bg-surface px-3 py-1.5 text-[14px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-accent-strong"
            />
          </label>
        ))}
        {LIST_FIELDS.map((f) => (
          <label key={f.key} className="flex flex-col gap-1">
            <span className="text-[12px] text-ink-secondary">
              {f.label}
              {f.gate && <span className="ml-1 text-risk">*</span>}
            </span>
            <input
              value={fields[f.key] ?? ""}
              onChange={(e) => set(f.key, e.target.value)}
              className="rounded-md border border-line bg-surface px-3 py-1.5 text-[14px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-accent-strong"
            />
          </label>
        ))}
      </div>

      {blockers.length > 0 && (
        <ul className="flex flex-col gap-1 rounded-md border border-risk/40 bg-risk/5 p-3" role="alert">
          {blockers.map((b) => (
            <li key={b.field} className="text-[13px] text-ink">
              <span className="font-medium">{b.label}</span> — {b.unblockPath}
            </li>
          ))}
        </ul>
      )}

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={status === "saving"}
          className="rounded-md border border-line px-4 py-2 text-[13px] font-medium text-ink outline-none focus-visible:ring-2 focus-visible:ring-accent-strong disabled:opacity-60"
        >
          {status === "saving" ? "Сохраняем…" : "Сохранить"}
        </button>
        <button
          type="button"
          onClick={markReady}
          disabled={status === "saving"}
          className="rounded-md bg-ink px-4 py-2 text-[13px] font-medium text-canvas outline-none focus-visible:ring-2 focus-visible:ring-accent-strong disabled:opacity-60"
        >
          Пометить готовой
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
      <p className="text-[12px] text-ink-secondary">* — разделы, обязательные для готовности передачи.</p>
    </form>
  );
}
