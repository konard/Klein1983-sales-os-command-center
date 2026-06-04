// S4-LIB-001/002/003 (Sprint 4 / M5, AC1–AC3) — База знаний: модель записей + жизненный цикл +
// поток предложений ПОВЕРХ approval-service. Источники: Functional REQ-LIB-001/002/003/004,
// QA-LIB-001/002/003, QA-PROP-LIB-004, QA-RB-005; решение S4-DEC-001 / D-036.
//
// Единый источник правды «одобрено для КП» = library_entries.status === 'approved'. Перевод в
// 'approved' возможен ТОЛЬКО через Content Owner (canDecide('library') в approval-service) —
// non-waivable: предложение Sales/AI остаётся suggested/review_requested до решения владельца
// контента (QA-LIB-003 / QA-RB-005, авто-одобрения нет). Все мутации идут через commitWrite
// (validate→redact→tx→audit→analytics); раздача наружу отсутствует.

import { randomUUID } from "node:crypto";
import { desc, eq } from "drizzle-orm";
import { libraryEntries, users } from "../db/schema";
import { commitWrite } from "../data/write-helper";
import { decideApproval, requestApproval, revokeApproval, type ApprovalDecision } from "../approvals/approval-service";
import type { Db } from "../db/client";
import type { Role } from "../auth/roles";

/** Категории канона (REQ-LIB-001). */
export const LIBRARY_CATEGORIES = [
  "offer",
  "icp",
  "positioning",
  "objection",
  "script",
  "client_language",
  "glossary",
  "template",
  "claim",
] as const;
export type LibraryCategory = (typeof LIBRARY_CATEGORIES)[number];

/** Жизненный цикл записи (REQ-LIB-002). */
export const LIBRARY_STATUSES = [
  "draft",
  "suggested",
  "review_requested",
  "approved",
  "archived",
] as const;
export type LibraryStatus = (typeof LIBRARY_STATUSES)[number];

export function isLibraryCategory(v: string): v is LibraryCategory {
  return (LIBRARY_CATEGORIES as readonly string[]).includes(v);
}

/** Кто вправе СОЗДАВАТЬ/АРХИВИРОВАТЬ записи напрямую (Content Owner — владелец канона, узел 5). */
export function canManageLibrary(role: Role): boolean {
  return role === "content_owner" || role === "admin";
}

/** Кто видит НЕодобренные записи (предложения/черновики) — ревьюеры (REQ-LIB-006). */
export function canReviewLibrary(role: Role): boolean {
  return role === "content_owner" || role === "admin";
}

export class LibraryError extends Error {
  constructor(public readonly code: string) {
    super(code);
    this.name = "LibraryError";
  }
}

function nowIso(): string {
  return new Date().toISOString();
}

// ── Чтение / предикат одобренности (S4-LIB-003 — источник guard КП) ───────────────────────────

export function getLibraryEntry(db: Db, id: string): typeof libraryEntries.$inferSelect | undefined {
  return db.select().from(libraryEntries).where(eq(libraryEntries.id, id)).all()[0];
}

/**
 * Одобрена ли запись для использования в чувствительном заявлении КП (REQ-LIB-004).
 * true ТОЛЬКО при существующей записи со status='approved'. Несуществующая / suggested /
 * review_requested / draft / archived → false (→ UNAPPROVED_LIBRARY_SOURCE).
 */
export function isLibraryEntryApproved(db: Db, id: string): boolean {
  const row = getLibraryEntry(db, id);
  return !!row && row.status === "approved";
}

/** Одобренный текст формулировки (для сборки секции КП). undefined — если запись не одобрена. */
export function getApprovedLibraryText(db: Db, id: string): string | undefined {
  const row = getLibraryEntry(db, id);
  if (!row || row.status !== "approved") return undefined;
  return row.body ?? undefined;
}

// ── Список по ролям (REQ-LIB-001/006) ─────────────────────────────────────────────────────────

export interface LibraryEntryView {
  id: string;
  category: string;
  title: string;
  body: string | null;
  status: string;
  version: number;
  sourceLabel: string | null;
  owner: string | null;
  suggestedBy: string | null;
  lastReviewedAt: string | null;
  approvalId: string | null;
  isApproved: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface LibraryView {
  /** Видит ли текущая роль неодобренные записи (предложения/черновики). */
  canReview: boolean;
  /** Может ли текущая роль создавать/решать записи (Content Owner). */
  canManage: boolean;
  approved: LibraryEntryView[];
  /** Только для ревьюеров: suggested/review_requested/draft в ожидании. */
  pending: LibraryEntryView[];
  archived: LibraryEntryView[];
  counts: { approved: number; pending: number };
}

const PENDING_STATUSES = new Set(["suggested", "review_requested", "draft"]);

function toView(r: typeof libraryEntries.$inferSelect, nameOf: Map<string, string>): LibraryEntryView {
  return {
    id: r.id,
    category: r.category,
    title: r.title,
    body: r.body,
    status: r.status,
    version: r.version,
    sourceLabel: r.sourceLabel,
    owner: r.ownerUserId ? nameOf.get(r.ownerUserId) ?? r.ownerUserId : null,
    suggestedBy: r.suggestedByUserId ? nameOf.get(r.suggestedByUserId) ?? r.suggestedByUserId : null,
    lastReviewedAt: r.lastReviewedAt,
    approvalId: r.approvalId,
    isApproved: r.status === "approved",
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
}

/**
 * Список записей для текущей роли. Все роли читают approved; ревьюеры (Content Owner/Admin)
 * дополнительно видят предложения/черновики/архив — гард не обходится в UI (фильтр SERVER-SIDE).
 */
export function listLibrary(db: Db, user: { role: Role }): LibraryView {
  const rows = db.select().from(libraryEntries).orderBy(desc(libraryEntries.updatedAt)).all();
  const nameOf = new Map(db.select({ id: users.id, name: users.name }).from(users).all().map((u) => [u.id, u.name]));
  const review = canReviewLibrary(user.role);

  const all = rows.map((r) => toView(r, nameOf));
  const approved = all.filter((e) => e.status === "approved");
  const pending = review ? all.filter((e) => PENDING_STATUSES.has(e.status)) : [];
  const archived = review ? all.filter((e) => e.status === "archived") : [];

  return {
    canReview: review,
    canManage: canManageLibrary(user.role),
    approved,
    pending,
    archived,
    counts: { approved: approved.length, pending: pending.length },
  };
}

// ── Мутации жизненного цикла ───────────────────────────────────────────────────────────────────

export interface CreateLibraryEntryInput {
  by: { id: string; role: Role };
  category: string;
  title: string;
  body: string;
  sourceLabel?: string | null;
  /** Content Owner вправе создать baseline сразу approved; иначе draft. */
  status?: Extract<LibraryStatus, "draft" | "approved">;
  id?: string;
}

/** Создать запись напрямую (Content Owner/Admin). Источник baseline-канона. */
export function createLibraryEntry(db: Db, input: CreateLibraryEntryInput): string {
  const id = input.id ?? randomUUID();
  const status: LibraryStatus = input.status ?? "approved";
  commitWrite(db, {
    validate: () => {
      if (!canManageLibrary(input.by.role)) throw new LibraryError("manage_role_not_allowed");
      if (!isLibraryCategory(input.category)) throw new LibraryError("unknown_category");
      if (!input.title.trim() || !input.body.trim()) throw new LibraryError("empty_entry");
      return input;
    },
    mutate: (tx) => {
      tx.insert(libraryEntries)
        .values({
          id,
          category: input.category,
          title: input.title.trim(),
          body: input.body.trim(),
          status,
          version: 1,
          sourceLabel: input.sourceLabel ?? "internal",
          ownerUserId: input.by.id,
          lastReviewedAt: status === "approved" ? nowIso() : null,
        })
        .run();
    },
    audit: {
      actorUserId: input.by.id,
      action: "library.create",
      entityType: "library_entry",
      entityId: id,
      newValueSummary: `${input.category}: ${input.title}`,
    },
    analytics: {
      eventName: status === "approved" ? "library_entry_approved" : "library_entry_created",
      userId: input.by.id,
      entityType: "library_entry",
      entityId: id,
      payload: { category: input.category, status },
    },
  });
  return id;
}

export interface SuggestLibraryEntryInput {
  by: { id: string };
  category: string;
  title: string;
  body: string;
  sourceLabel?: string | null;
  assignedToUserId?: string | null;
}

/**
 * Предложить запись/обновление (любая роль с доступом, в т.ч. AI). Запись создаётся как
 * review_requested + создаётся library-запрос approval. НЕ становится approved (QA-LIB-003/QA-RB-005):
 * одобрение — отдельным решением Content Owner (decideLibrarySuggestion).
 */
export function suggestLibraryEntry(db: Db, input: SuggestLibraryEntryInput): { entryId: string; approvalId: string } {
  if (!isLibraryCategory(input.category)) throw new LibraryError("unknown_category");
  if (!input.title.trim() || !input.body.trim()) throw new LibraryError("empty_entry");

  const entryId = randomUUID();
  // Запрос approval (status=requested) на сущности library_entry — поверх готового approval-service.
  const approvalId = requestApproval(db, {
    entityType: "library_entry",
    entityId: entryId,
    fieldKey: "library",
    approvalType: "library",
    requestedByUserId: input.by.id,
    assignedToUserId: input.assignedToUserId ?? null,
    requestReason: `Предложение в Базу знаний: ${input.title.trim()}`,
    proposedValueSummary: `${input.category}: ${input.title.trim()} — ${input.body.trim()}`,
  });

  commitWrite(db, {
    validate: () => input,
    mutate: (tx) => {
      tx.insert(libraryEntries)
        .values({
          id: entryId,
          category: input.category,
          title: input.title.trim(),
          body: input.body.trim(),
          status: "review_requested",
          version: 1,
          sourceLabel: input.sourceLabel ?? "suggested",
          suggestedByUserId: input.by.id,
          approvalId,
        })
        .run();
    },
    audit: {
      actorUserId: input.by.id,
      action: "library.suggest",
      entityType: "library_entry",
      entityId: entryId,
      newValueSummary: `${input.category}: ${input.title.trim()}`,
    },
    analytics: {
      eventName: "library_entry_suggested",
      userId: input.by.id,
      entityType: "library_entry",
      entityId: entryId,
      payload: { category: input.category, status: "review_requested" },
    },
  });

  return { entryId, approvalId };
}

export interface DecideLibrarySuggestionInput {
  entryId: string;
  decider: { id: string; role: Role };
  decision: ApprovalDecision;
  reason?: string | null;
  /** Срок переутверждения (по умолчанию бессрочно — канон не «протухает», freshness через last_reviewed). */
  expiresAt?: string | null;
}

/**
 * Решить предложение (только Content Owner/Admin — право проверяет decideApproval по canDecide('library')).
 * approved → запись становится approved (и пригодна для КП); rejected → archived; changes_requested → draft.
 * Не-ревьюерская роль (Sales/AI) получает reviewer_role_not_allowed из approval-service (no auto-approve).
 */
export function decideLibrarySuggestion(db: Db, input: DecideLibrarySuggestionInput): void {
  const entry = getLibraryEntry(db, input.entryId);
  if (!entry) throw new LibraryError("entry_not_found");
  if (!entry.approvalId) throw new LibraryError("entry_has_no_approval");

  // Право решать + переход approval — через approval-service (бросит reviewer_role_not_allowed).
  decideApproval(db, {
    approvalId: entry.approvalId,
    decider: input.decider,
    decision: input.decision,
    reason: input.reason ?? null,
    approvedValueSnapshot: { library_entry: input.entryId, title: entry.title },
    expiresAt: input.decision === "approved" ? (input.expiresAt ?? null) : null,
  });

  const nextStatus: LibraryStatus =
    input.decision === "approved" ? "approved" : input.decision === "rejected" ? "archived" : "draft";

  commitWrite(db, {
    validate: () => entry,
    mutate: (tx) => {
      tx.update(libraryEntries)
        .set({
          status: nextStatus,
          lastReviewedAt: nowIso(),
          updatedAt: nowIso(),
        })
        .where(eq(libraryEntries.id, input.entryId))
        .run();
    },
    audit: {
      actorUserId: input.decider.id,
      action: `library.${input.decision}`,
      entityType: "library_entry",
      entityId: input.entryId,
      oldValueSummary: entry.status,
      newValueSummary: nextStatus,
      reason: input.reason ?? null,
    },
    analytics: {
      eventName: input.decision === "approved" ? "library_entry_approved" : "library_entry_decided",
      userId: input.decider.id,
      entityType: "library_entry",
      entityId: input.entryId,
      payload: { decision: input.decision, status: nextStatus },
    },
  });
}

export interface ArchiveLibraryEntryInput {
  entryId: string;
  by: { id: string; role: Role };
  reason?: string | null;
}

/** Архивировать запись (Content Owner/Admin) — снимает её с использования в КП. */
export function archiveLibraryEntry(db: Db, input: ArchiveLibraryEntryInput): void {
  const entry = getLibraryEntry(db, input.entryId);
  if (!entry) throw new LibraryError("entry_not_found");
  if (!canManageLibrary(input.by.role)) throw new LibraryError("manage_role_not_allowed");

  // Если запись опиралась на активный approval — отзываем его тоже (консистентность).
  if (entry.approvalId) {
    try {
      revokeApproval(db, { approvalId: entry.approvalId, by: input.by, reason: input.reason ?? "library entry archived" });
    } catch {
      // approval уже не активен/нерешаем — архив записи всё равно валиден.
    }
  }

  commitWrite(db, {
    validate: () => entry,
    mutate: (tx) => {
      tx.update(libraryEntries)
        .set({ status: "archived", updatedAt: nowIso() })
        .where(eq(libraryEntries.id, input.entryId))
        .run();
    },
    audit: {
      actorUserId: input.by.id,
      action: "library.archive",
      entityType: "library_entry",
      entityId: input.entryId,
      oldValueSummary: entry.status,
      newValueSummary: "archived",
      reason: input.reason ?? null,
    },
    analytics: {
      eventName: "library_entry_decided",
      userId: input.by.id,
      entityType: "library_entry",
      entityId: input.entryId,
      payload: { decision: "archived", status: "archived" },
    },
  });
}
