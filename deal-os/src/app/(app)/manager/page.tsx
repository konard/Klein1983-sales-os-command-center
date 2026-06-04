// S1-DEAL-001 (Ф1) — Руководителю. Полный Manager Desk (коучинг/недельный обзор) = M7 → empty-state.
// S3-APR-001 (Ф2): доступен СРЕЗ — очередь согласований (/manager/approvals). Ссылку показываем здесь.
import Link from "next/link";
import { WorkspaceHeader } from "@/shell/workspace-states";

export default function ManagerPage() {
  return (
    <section className="mx-auto max-w-2xl">
      <WorkspaceHeader eyebrow="Руководителю" title="Рабочее место руководителя" />

      <Link
        href="/manager/approvals"
        className="mt-6 block rounded-md border border-line p-4 outline-none transition-colors hover:bg-surface-muted focus-visible:ring-2 focus-visible:ring-accent-strong"
      >
        <span className="text-[14px] font-medium text-ink">Согласования →</span>
        <span className="mt-1 block text-[13px] text-ink-secondary">
          Запросы на цену, срок, объём и формулировки. Решение снимает блокировку письма/КП.
        </span>
      </Link>

      <hr className="mt-8 border-0 border-t border-line" />
      <p className="mt-6 inline-flex items-center gap-2 rounded-md bg-surface-muted px-3 py-1.5 text-[13px] text-ink-secondary">
        <span aria-hidden>◷</span>
        <span>Доступно позже</span>
      </p>
      <p className="mt-4 max-w-[64ch] text-[14px] leading-7 text-ink-secondary">
        Еженедельный обзор и коучинг (Manager Desk сверх очереди согласований) — модуль M7. Пункт виден в
        навигации; содержимое появится позже.
      </p>
    </section>
  );
}
