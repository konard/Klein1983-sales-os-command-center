"use client";

// S1-DEAL-001 (Ф1, QA-AI-UI-001) — клиентская правая панель «Советник»: сворачивание/разворот.
// Развёрнуто — анатомия (AiCoachContent); свёрнуто — узкая полоса + badge нерешённых.
// Сиблинг <main> (через AppShell): никогда не перекрывает рабочую область с критичными полями.

import { useState } from "react";
import { AiCoachContent, AiCoachCollapsed } from "./ai-coach-content";
import { unresolvedCount, type AdvisorItem } from "./advisor-model";

export function AiCoachPanel({ items }: { items: readonly AdvisorItem[] }) {
  const [collapsed, setCollapsed] = useState(false);
  const count = unresolvedCount(items);

  if (collapsed) {
    return (
      <aside
        aria-label="Советник (свёрнут)"
        className="flex w-12 shrink-0 flex-col border-l border-line"
      >
        <AiCoachCollapsed count={count} onExpand={() => setCollapsed(false)} />
      </aside>
    );
  }

  return (
    <aside
      aria-label="Советник"
      className="flex w-[380px] shrink-0 flex-col border-l border-line"
    >
      <div className="flex items-center justify-end border-b border-line px-2 py-1">
        <button
          type="button"
          onClick={() => setCollapsed(true)}
          aria-label="Свернуть Советника"
          className="rounded-md px-2 py-1 text-[12px] text-ink-secondary outline-none hover:bg-surface-muted hover:text-ink focus-visible:ring-2 focus-visible:ring-accent-strong"
        >
          Свернуть ›
        </button>
      </div>
      <div className="min-h-0 flex-1">
        <AiCoachContent items={items} />
      </div>
    </aside>
  );
}
