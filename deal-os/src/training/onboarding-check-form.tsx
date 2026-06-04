"use client";

// S1-TE-002 (Ф2, AC4) — клиентский остров активной проверки Day-1 (glossary + readiness-exam).
// POST /api/training/complete-onboarding с выбранными ответами; при зачёте — router.refresh(), чтобы
// серверный layout перечитал onboarding_completed=true и снял гейт. «Чтение» само по себе НЕ отправляет —
// завершение только по явной отправке ответов (REQ-TRAIN-002). Editorial, без геймификации/прогресс-баров.

import { useState } from "react";
import { useRouter } from "next/navigation";
import { EXAM_ITEMS, GLOSSARY_ITEMS, type SeededQuizItem } from "./content";

const SECTIONS: { key: string; legend: string; items: readonly SeededQuizItem[] }[] = [
  { key: "glossary", legend: "Термины простыми словами", items: GLOSSARY_ITEMS },
  { key: "exam", legend: "Безопасность и следующий шаг", items: EXAM_ITEMS },
];

type Status = "idle" | "submitting" | "passed" | "failed" | "error";

export function OnboardingCheckForm() {
  const router = useRouter();
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<Status>("idle");
  const [message, setMessage] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setStatus("submitting");
    setMessage(null);
    try {
      const res = await fetch("/api/training/complete-onboarding", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ answers }),
      });
      const json = (await res.json()) as { ok: boolean; data?: { check?: { reason?: string | null } } };
      if (res.ok && json.ok) {
        setStatus("passed");
        setMessage("Вход пройден. Открываем дневную работу…");
        router.refresh();
      } else {
        setStatus("failed");
        setMessage(
          json.data?.check?.reason === "passive_completion_forbidden"
            ? "Чтения недостаточно — ответь на проверочные вопросы."
            : "Не все ответы верны. Перепроверь термины и безопасные практики.",
        );
      }
    } catch {
      setStatus("error");
      setMessage("Не удалось отправить. Попробуй ещё раз.");
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-6">
      {SECTIONS.map((section) => (
        <fieldset key={section.key} className="flex flex-col gap-4">
          <legend className="text-[12px] font-medium uppercase tracking-[0.16em] text-accent-strong">
            {section.legend}
          </legend>
          {section.items.map((item) => (
            <div key={item.id} className="flex flex-col gap-1.5">
              <p className="text-[14px] text-ink">{item.question}</p>
              <div className="flex flex-col gap-1">
                {item.options.map((opt) => (
                  <label
                    key={opt.id}
                    className="flex items-start gap-2 text-[13px] leading-6 text-ink-secondary"
                  >
                    <input
                      type="radio"
                      name={item.id}
                      value={opt.id}
                      checked={answers[item.id] === opt.id}
                      onChange={() => setAnswers((a) => ({ ...a, [item.id]: opt.id }))}
                      className="mt-1 accent-[var(--accent-strong)]"
                    />
                    <span>{opt.label}</span>
                  </label>
                ))}
              </div>
            </div>
          ))}
        </fieldset>
      ))}

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={status === "submitting"}
          className="rounded-md bg-ink px-4 py-2 text-[13px] font-medium text-canvas outline-none focus-visible:ring-2 focus-visible:ring-accent-strong disabled:opacity-60"
        >
          {status === "submitting" ? "Проверяем…" : "Завершить вход"}
        </button>
        {message && (
          <p
            className={[
              "text-[13px]",
              status === "passed" ? "text-success" : status === "failed" || status === "error" ? "text-risk" : "text-ink-secondary",
            ].join(" ")}
            role="status"
          >
            {message}
          </p>
        )}
      </div>
    </form>
  );
}
