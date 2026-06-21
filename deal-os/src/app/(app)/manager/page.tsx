// S6-MGR-001..004 (Sprint 6 / M7) — Рабочее место руководителя: недельный обзор (метрики → действия,
// коучинг-не-слежка) + назначение коуч-задач + ссылка на очередь согласований. Server component:
// доступ по роли (buildManagerReview отдаёт accessible:false не-руководителю).

import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { inArray } from "drizzle-orm";
import { getDb } from "@/db/client";
import { users } from "@/db/schema";
import { loadCurrentUser, resolveCurrentUserId } from "@/auth/current-user";
import { buildManagerReview } from "@/manager/manager-review-service";
import { ManagerReviewView } from "@/manager/manager-review-view";
import { CoachingAssignForm } from "@/manager/coaching-assign-form";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function ManagerPage() {
  const db = getDb();
  const user = loadCurrentUser(db, resolveCurrentUserId(await headers()));
  if (!user) notFound();

  const review = buildManagerReview(db, user);
  const assignees = review.accessible
    ? db
        .select({ id: users.id, name: users.name })
        .from(users)
        .where(inArray(users.role, ["sales_manager", "experienced_sales_manager"]))
        .all()
    : [];

  return (
    <div className="mx-auto max-w-2xl">
      <ManagerReviewView
        review={review}
        coachingSlot={review.accessible && assignees.length > 0 ? <CoachingAssignForm assignees={assignees} /> : undefined}
      />

      {review.accessible && (
        <div className="mx-auto max-w-2xl px-4">
          <Link
            href="/manager/approvals"
            className="mt-2 block rounded-md border border-line p-4 outline-none transition-colors hover:bg-surface-muted focus-visible:ring-2 focus-visible:ring-accent-strong"
          >
            <span className="text-[14px] font-medium text-ink">Согласования →</span>
            <span className="mt-1 block text-[13px] text-ink-secondary">
              Запросы на цену, срок, объём и формулировки. Решение снимает блокировку письма/КП.
            </span>
          </Link>
        </div>
      )}
    </div>
  );
}
