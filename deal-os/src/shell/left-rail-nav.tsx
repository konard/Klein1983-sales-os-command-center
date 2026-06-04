"use client";

// S1-DEAL-001 (Ф1) — клиентский враппер rail: добавляет active-route через usePathname.
// Список пунктов вычислен server-side (buildRailItems) и передан пропсом — клиент НЕ решает доступ.

import { usePathname } from "next/navigation";
import { RailList } from "./rail-list";
import type { RailItem } from "./nav-model";

export function LeftRailNav({ items }: { items: RailItem[] }) {
  const pathname = usePathname();
  const active = items.find(
    (i) => pathname === i.href || pathname.startsWith(`${i.href}/`),
  );
  return <RailList items={items} activeKey={active?.key ?? null} />;
}
