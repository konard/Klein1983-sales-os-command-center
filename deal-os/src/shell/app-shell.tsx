// S1-DEAL-001 (Ф1, AC1 / QA-SHELL-001) — каркас приложения. БЕЗ hooks (slot-based).
//
// Регионы (UX §3.1): левый rail · верхняя command/search · рабочая область (main) · правая
// панель «Советник». Советник — СИБЛИНГ <main>, а не обёртка: он не может перекрыть рабочую
// область с критичными полями (AC1, pre-mortem P9). Без hero/landing (§12.1).
//
// Интерактивные регионы передаются слотами (клиентские компоненты в layout), поэтому сам
// AppShell остаётся презентационным и SSR-тестируемым.

import type { CurrentUser } from "@/auth/current-user";

export function AppShell({
  user,
  navSlot,
  commandSlot,
  advisorSlot,
  children,
}: {
  user: CurrentUser | null;
  navSlot: React.ReactNode;
  commandSlot: React.ReactNode;
  advisorSlot: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="flex h-dvh w-full overflow-hidden bg-canvas text-ink">
      {/* Левый rail */}
      <aside className="flex w-[232px] shrink-0 flex-col border-r border-line">
        <div className="px-5 py-4">
          <p className="font-serif text-[15px] leading-tight text-ink">Sales OS</p>
          <p className="text-[11px] text-ink-secondary">Deal OS</p>
        </div>
        {navSlot}
        <div className="mt-auto border-t border-line px-5 py-3 text-[12px] text-ink-secondary">
          {user ? (
            <>
              <span className="block text-ink">{user.name}</span>
              <span className="block">{roleLabel(user.role)}</span>
            </>
          ) : (
            <span>Пользователь не выбран</span>
          )}
        </div>
      </aside>

      {/* Центральная колонка: верхняя строка + рабочая область */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-3 border-b border-line px-5">
          {commandSlot}
        </header>
        <main className="min-h-0 flex-1 overflow-y-auto px-8 py-10">{children}</main>
      </div>

      {/* Правая панель «Советник» — сиблинг main, не обёртка */}
      {advisorSlot}
    </div>
  );
}

function roleLabel(role: CurrentUser["role"]): string {
  const map: Record<CurrentUser["role"], string> = {
    sales_manager: "Менеджер по продажам",
    experienced_sales_manager: "Опытный менеджер",
    head_of_sales: "Руководитель продаж",
    founder: "Основатель",
    delivery: "Команда внедрения",
    content_owner: "Владелец контента",
    admin: "Администратор",
  };
  return map[role];
}
