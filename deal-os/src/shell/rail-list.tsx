// S1-DEAL-001 (Ф1) — презентационный левый rail. БЕЗ hooks (тестируется renderToStaticMarkup).
// Активный пункт: нейтральный фон + тонкая золотая линия слева (Design Tokens v1 §Layout,
// «1px gold, не side-stripe-плашка»). Active-route вычисляет клиентский враппер (left-rail-nav).

import type { RailItem } from "./nav-model";

export function RailList({
  items,
  activeKey,
}: {
  items: RailItem[];
  activeKey: string | null;
}) {
  return (
    <nav aria-label="Основная навигация" className="flex flex-col gap-0.5 px-3 py-4">
      {items.map((item) => {
        const active = item.key === activeKey;
        return (
          <a
            key={item.key}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={[
              "group relative flex items-center gap-3 rounded-md px-3 py-2 text-[14px]",
              "outline-none focus-visible:ring-2 focus-visible:ring-accent-strong",
              active
                ? "bg-surface-muted font-medium text-ink"
                : "text-ink-secondary hover:bg-surface-muted hover:text-ink",
            ].join(" ")}
          >
            {/* 1px золотая линия слева у активного — не плашка-бордюр */}
            <span
              aria-hidden
              className={[
                "absolute left-0 top-1.5 bottom-1.5 w-px",
                active ? "bg-accent" : "bg-transparent",
              ].join(" ")}
            />
            <span aria-hidden className="w-4 text-center text-ink-secondary">
              {item.glyph}
            </span>
            <span className="flex-1">{item.label}</span>
            {!item.available && (
              <span className="rounded-full bg-surface-muted px-1.5 text-[10px] uppercase tracking-wide text-ink-secondary">
                Sprint 2
              </span>
            )}
          </a>
        );
      })}
    </nav>
  );
}
