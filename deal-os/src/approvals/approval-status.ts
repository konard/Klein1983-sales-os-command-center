// S3-APR-002 (Sprint 3 / M4, AC7) — ЕДИНЫЙ предикат «активный approval» + запросы активных типов.
// Источники: Architecture Data Spec §9.3 (lifecycle), S3-DEC-001 / D-033 (протухание включено сейчас).
//
// «Активный approval» = status approved И НЕ истёк по времени (expiresAt). revoked/rejected/requested/
// changes_requested → НЕ активен. Истёкший approved → НЕ активен (D-033).
//
// Это ЕДИНСТВЕННОЕ место, где решается «годен ли approval для gate». Переиспользуется:
//   - detect_unsafe_promise (S3-FU-002) — снятие approvable-находок письма/КП;
//   - readiness-gate Ф3 (S3-PROP-001) — «активный approval» цены/срока перед экспортом КП.
// Проверка ДЕТЕРМИНИРОВАННАЯ — по переданному `now`, без фоновых задач/cron (D-033).

import { and, eq, inArray } from "drizzle-orm";
import type { Db } from "../db/client";
import { approvals } from "../db/schema";
import type { ApprovalType } from "./approval-service";

/** Срок годности approval по умолчанию (D-033): задаётся при выдаче (approve). */
export const DEFAULT_APPROVAL_TTL_DAYS = 14;

/** Минимум полей approval для предиката (без зависимости от drizzle-типа). */
export interface ApprovalStatusLike {
  status: string;
  expiresAt?: string | null;
}

/**
 * Истёк ли approval по времени. Только для approved; null expiresAt = бессрочный (не истекает).
 * Сравнение ISO-строк лексикографично совпадает с хронологией (оба в UTC «…Z»).
 */
export function isApprovalExpired(a: ApprovalStatusLike, now: string): boolean {
  if (a.expiresAt == null) return false;
  return a.expiresAt <= now;
}

/**
 * ЕДИНЫЙ предикат «активный approval»: годен ли approval для gate.
 * approved И не истёк. (revoked/rejected/requested/changes_requested → не активен.)
 */
export function isApprovalActive(a: ApprovalStatusLike, now: string): boolean {
  return a.status === "approved" && !isApprovalExpired(a, now);
}

/** ISO-срок годности от момента выдачи (now + ttlDays). Задаётся при approve. */
export function approvalExpiryFrom(
  now: string,
  ttlDays: number = DEFAULT_APPROVAL_TTL_DAYS,
): string {
  const base = Date.parse(now);
  const ms = Number.isNaN(base) ? Date.now() : base;
  return new Date(ms + ttlDays * 24 * 60 * 60 * 1000).toISOString();
}

/** Активные approval-типы для набора сущностей (снимают gate/находки). Только active. */
export function activeApprovalTypes(
  db: Db,
  entityIds: (string | undefined)[],
  now: string,
): Set<ApprovalType> {
  const ids = entityIds.filter((s): s is string => !!s);
  if (ids.length === 0) return new Set();
  const rows = db
    .select({
      approvalType: approvals.approvalType,
      status: approvals.status,
      expiresAt: approvals.expiresAt,
    })
    .from(approvals)
    .where(and(inArray(approvals.entityId, ids), eq(approvals.status, "approved")))
    .all();
  const out = new Set<ApprovalType>();
  for (const r of rows) {
    if (isApprovalActive(r, now)) out.add(r.approvalType as ApprovalType);
  }
  return out;
}

/** Есть ли активный approval заданного типа среди сущностей (для gate-проверки). */
export function hasActiveApproval(
  db: Db,
  entityIds: (string | undefined)[],
  type: ApprovalType,
  now: string,
): boolean {
  return activeApprovalTypes(db, entityIds, now).has(type);
}
