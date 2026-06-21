"use client";

// S1-DEAL-006/007/008 (Ф5, AC12) — клиентские острова создания строк Manual Chaos / Loss Map /
// Risk snapshot. POST на /api/deals/:id/{manual-chaos,loss-map,risk-score}. Запись идёт через сервис
// → central write helper. При успехе router.refresh(). score 4-5 без next action и red override без
// next action отклоняются сервером (422) — UX показывает причину.

import { useState } from "react";
import { useRouter } from "next/navigation";

type Status = "idle" | "submitting" | "error";

const input = "rounded-md border border-line bg-surface px-3 py-1.5 text-[13px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-accent-strong";
const btn = "rounded-md bg-ink px-3 py-1.5 text-[12px] font-medium text-canvas outline-none focus-visible:ring-2 focus-visible:ring-accent-strong disabled:opacity-60";

function useSubmit(url: string, method: "POST" = "POST") {
  const router = useRouter();
  const [status, setStatus] = useState<Status>("idle");
  const [message, setMessage] = useState<string | null>(null);
  async function send(body: unknown, okMsg: string) {
    setStatus("submitting");
    setMessage(null);
    try {
      const res = await fetch(url, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const json = (await res.json()) as { ok: boolean; data?: { reason?: string } };
      if (res.ok && json.ok) {
        setStatus("idle");
        setMessage(okMsg);
        router.refresh();
        return true;
      }
      setStatus("error");
      setMessage(json.data?.reason ? `Отклонено: ${json.data.reason}` : "Не удалось сохранить.");
      return false;
    } catch {
      setStatus("error");
      setMessage("Сетевая ошибка.");
      return false;
    }
  }
  return { status, message, send };
}

export function AddChaosRow({ dealId }: { dealId: string }) {
  const { status, message, send } = useSubmit(`/api/deals/${dealId}/manual-chaos`);
  const [processStep, setProcessStep] = useState("");
  const [manualAction, setManualAction] = useState("");
  const [score, setScore] = useState(3);
  const [nextAction, setNextAction] = useState("");
  return (
    <form
      className="flex flex-col gap-2 rounded-md border border-line p-3"
      onSubmit={(e) => { e.preventDefault(); send({ processStep, manualAction, score, nextAction: nextAction || undefined }, "Строка хаоса добавлена."); }}
    >
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <input className={input} placeholder="Шаг процесса" value={processStep} onChange={(e) => setProcessStep(e.target.value)} />
        <input className={input} placeholder="Ручное действие" value={manualAction} onChange={(e) => setManualAction(e.target.value)} />
        <label className="flex items-center gap-2 text-[12px] text-ink-secondary">
          Score
          <select className={input} value={score} onChange={(e) => setScore(Number(e.target.value))}>
            {[1, 2, 3, 4, 5].map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>
        <input className={input} placeholder={score >= 4 ? "Next action (обязателен при 4-5)" : "Next action"} value={nextAction} onChange={(e) => setNextAction(e.target.value)} />
      </div>
      <div className="flex items-center gap-3">
        <button className={btn} disabled={status === "submitting"}>Добавить строку хаоса</button>
        {message && <span role="status" className={status === "error" ? "text-[12px] text-risk" : "text-[12px] text-success"}>{message}</span>}
      </div>
    </form>
  );
}

export function AddLossRow({ dealId, chaosRowIds }: { dealId: string; chaosRowIds: string[] }) {
  const { status, message, send } = useSubmit(`/api/deals/${dealId}/loss-map`);
  const [loss, setLoss] = useState("");
  const [confidence, setConfidence] = useState("low");
  const [evidence, setEvidence] = useState("");
  const [chaos, setChaos] = useState("");
  return (
    <form
      className="flex flex-col gap-2 rounded-md border border-line p-3"
      onSubmit={(e) => { e.preventDefault(); send({ loss, confidence, evidence: evidence || undefined, manualChaosRowId: chaos || undefined }, "Строка потерь добавлена."); }}
    >
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <input className={input} placeholder="Потеря" value={loss} onChange={(e) => setLoss(e.target.value)} />
        <input className={input} placeholder="Доказательство (пусто = гипотеза)" value={evidence} onChange={(e) => setEvidence(e.target.value)} />
        <label className="flex items-center gap-2 text-[12px] text-ink-secondary">
          Confidence
          <select className={input} value={confidence} onChange={(e) => setConfidence(e.target.value)}>
            {["high", "medium", "low"].map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        {chaosRowIds.length > 0 && (
          <label className="flex items-center gap-2 text-[12px] text-ink-secondary">
            Из хаоса
            <select className={input} value={chaos} onChange={(e) => setChaos(e.target.value)}>
              <option value="">—</option>
              {chaosRowIds.map((id) => <option key={id} value={id}>{id.slice(-6)}</option>)}
            </select>
          </label>
        )}
      </div>
      <div className="flex items-center gap-3">
        <button className={btn} disabled={status === "submitting"}>Добавить строку потерь</button>
        {message && <span role="status" className={status === "error" ? "text-[12px] text-risk" : "text-[12px] text-success"}>{message}</span>}
      </div>
    </form>
  );
}

const RED_OVERRIDE_OPTIONS = [
  ["hidden_surveillance", "Скрытая слежка"],
  ["illegal_unsafe_automation", "Незаконная автоматизация"],
  ["refuses_data_security", "Отказ от security"],
  ["pressures_false_promises", "Давление на обещания"],
  ["money_ownership_conflict", "Конфликт о деньгах/владении"],
] as const;

export function SaveRiskScore({ dealId }: { dealId: string }) {
  const { status, message, send } = useSubmit(`/api/deals/${dealId}/risk-score`);
  const [qualification, setQualification] = useState(50);
  const [overrides, setOverrides] = useState<string[]>([]);
  const [nextAction, setNextAction] = useState("");
  const hasOverride = overrides.length > 0;
  function toggle(o: string) {
    setOverrides((prev) => (prev.includes(o) ? prev.filter((x) => x !== o) : [...prev, o]));
  }
  return (
    <form
      className="flex flex-col gap-2 rounded-md border border-line p-3"
      onSubmit={(e) => { e.preventDefault(); send({ qualification, redOverrides: overrides, nextAction: nextAction || undefined }, "Снимок риска сохранён."); }}
    >
      <label className="flex items-center gap-2 text-[12px] text-ink-secondary">
        Qualification 0–100
        <input className={input} type="number" min={0} max={100} value={qualification} onChange={(e) => setQualification(Number(e.target.value))} />
      </label>
      <fieldset className="flex flex-col gap-1">
        <legend className="text-[12px] text-ink-secondary">Red overrides</legend>
        {RED_OVERRIDE_OPTIONS.map(([val, label]) => (
          <label key={val} className="flex items-center gap-2 text-[13px] text-ink">
            <input type="checkbox" checked={overrides.includes(val)} onChange={() => toggle(val)} />
            {label}
          </label>
        ))}
      </fieldset>
      <input className={input} placeholder={hasOverride ? "Next action (обязателен при red override)" : "Next action"} value={nextAction} onChange={(e) => setNextAction(e.target.value)} />
      <div className="flex items-center gap-3">
        <button className={btn} disabled={status === "submitting"}>Сохранить снимок риска</button>
        {message && <span role="status" className={status === "error" ? "text-[12px] text-risk" : "text-[12px] text-success"}>{message}</span>}
      </div>
    </form>
  );
}
