// QA-EXPORT-002 + QA-PROP-008 (Sprint 3 / Ф2, AC7) — ЕДИНЫЙ предикат «активный approval» (S3-APR-002).
// Доказывает (REQ-PROP-008, D-033): approval годен для gate ТОЛЬКО если approved И не истёк И не отозван.
//  (1) предикат isApprovalActive: approved+свежий → активен; истёк/revoked/requested → НЕ активен;
//  (2) засидированный истёкший approval (approval_scope_expired) НЕ активен — gate его не зачтёт;
//  (3) change-based инвалидизация: изменение черновика письма отзывает активные одобрения (re-approval);
//  (4) истёкший approval НЕ снимает unsafe-находку письма (detect_unsafe_promise через активный предикат).
// Этот предикат переиспользует readiness-gate Ф3 (S3-PROP-001) — «истёкший/изменённый approval → blocked».

import { existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { createDb, type Db, type DbConnection } from "../src/db/client";
import { resetDatabase } from "../src/db/reset";
import { runSeed } from "../src/seed/seed";
import { approvals } from "../src/db/schema";
import { decideApproval } from "../src/approvals/approval-service";
import {
  activeApprovalTypes,
  hasActiveApproval,
  isApprovalActive,
  isApprovalExpired,
} from "../src/approvals/approval-status";
import {
  createFollowUpDraft,
  scanFollowUpDraft,
  updateFollowUpDraft,
} from "../src/followup/followup-service";

const DB_PATH = join(tmpdir(), `dealos-export-002-${process.pid}.db`);
const cleanup = () => {
  for (const s of ["", "-wal", "-shm"]) if (existsSync(DB_PATH + s)) rmSync(DB_PATH + s);
};
let db: Db;
let conn: DbConnection;

const OWNER = { id: "user_sales_owner", role: "sales_manager" as const };
const HEAD = { id: "user_head", role: "head_of_sales" as const };
const DEAL = "deal_qualified_pilot";
const NOW = "2026-06-04T10:00:00.000Z";
const PAST = "2020-01-01T00:00:00.000Z";
const FUTURE = "2027-01-01T00:00:00.000Z";

beforeAll(() => {
  cleanup();
  resetDatabase(DB_PATH);
  const c = createDb(DB_PATH);
  db = c.db;
  conn = c.conn;
  runSeed(db);
});
afterAll(() => {
  conn?.close();
  cleanup();
});

describe("AC7 — предикат «активный approval» (approved И не истёк И не отозван)", () => {
  it("approved + срок в будущем → активен; срок в прошлом → НЕ активен", () => {
    expect(isApprovalActive({ status: "approved", expiresAt: FUTURE }, NOW)).toBe(true);
    expect(isApprovalActive({ status: "approved", expiresAt: null }, NOW)).toBe(true); // бессрочный
    expect(isApprovalActive({ status: "approved", expiresAt: PAST }, NOW)).toBe(false);
    expect(isApprovalExpired({ status: "approved", expiresAt: PAST }, NOW)).toBe(true);
    expect(isApprovalExpired({ status: "approved", expiresAt: null }, NOW)).toBe(false);
  });

  it("requested/changes_requested/rejected/revoked → НЕ активны (любой срок)", () => {
    for (const status of ["requested", "changes_requested", "rejected", "revoked"]) {
      expect(isApprovalActive({ status, expiresAt: FUTURE }, NOW)).toBe(false);
    }
  });
});

describe("AC7 — истёкший засидированный approval не годен для gate (QA-EXPORT-002)", () => {
  it("approval_scope_expired (approved, expiresAt в прошлом) → НЕ активен", () => {
    const row = db.select().from(approvals).where(eq(approvals.id, "approval_scope_expired")).all()[0];
    expect(row.status).toBe("approved");
    expect(isApprovalActive(row, NOW)).toBe(false);
    // на сущности proposal_export_ready scope НЕ числится активным
    expect(hasActiveApproval(db, ["proposal_export_ready"], "scope", NOW)).toBe(false);
    // timeline там же — approved без срока → активен (контроль: предикат не «всё подряд режет»)
    expect(hasActiveApproval(db, ["proposal_export_ready"], "timeline", NOW)).toBe(true);
  });
});

describe("AC7 — change-based: изменение письма инвалидирует одобрение (QA-PROP-008)", () => {
  it("approve price → активен → правка черновика → отозван → снова требуется approval", () => {
    const created = createFollowUpDraft(
      db,
      OWNER,
      DEAL,
      {
        summary: "Предлагаю зафиксировать цену 450 000 ₽ за пилот.",
        painsLosses: ["Процесс описан", "Владелец назначен"],
        nextStep: "Согласовать цену",
        ownerName: "Sales Owner",
        dueDate: "2026-06-05",
        sendTiming: "day_0",
      },
      NOW,
    );
    const scan1 = scanFollowUpDraft(db, OWNER, created.id);
    expect(scan1.decision).toBe("approval_required");

    const priceApproval = db
      .select()
      .from(approvals)
      .where(and(eq(approvals.entityId, created.id), eq(approvals.approvalType, "price")))
      .all()[0];
    decideApproval(db, { approvalId: priceApproval.id, decider: HEAD, decision: "approved", expiresAt: FUTURE });
    expect(activeApprovalTypes(db, [created.id], NOW).has("price")).toBe(true);

    // повторный скан — clear (активное одобрение снимает находку)
    expect(scanFollowUpDraft(db, OWNER, created.id).decision).toBe("clear");

    // менеджер ПРАВИТ черновик → активное одобрение цены инвалидируется (change-based)
    updateFollowUpDraft(db, OWNER, created.id, { summary: "Предлагаю цену 600 000 ₽ за пилот." }, NOW);
    expect(db.select().from(approvals).where(eq(approvals.id, priceApproval.id)).all()[0].status).toBe("revoked");
    expect(activeApprovalTypes(db, [created.id], NOW).has("price")).toBe(false);

    // gate снова закрыт — скан опять требует approval
    expect(scanFollowUpDraft(db, OWNER, created.id).decision).toBe("approval_required");
  });
});

describe("AC7 — time-based: истёкший approval не снимает unsafe-находку письма", () => {
  it("approve price с истёкшим сроком → скан остаётся approval_required (D-033)", () => {
    const created = createFollowUpDraft(
      db,
      OWNER,
      DEAL,
      {
        summary: "Зафиксируем цену 300 000 ₽ за этап.",
        painsLosses: ["Процесс описан", "Владелец назначен"],
        nextStep: "Согласовать цену",
        ownerName: "Sales Owner",
        dueDate: "2026-06-05",
        sendTiming: "day_0",
      },
      NOW,
    );
    scanFollowUpDraft(db, OWNER, created.id);
    const priceApproval = db
      .select()
      .from(approvals)
      .where(and(eq(approvals.entityId, created.id), eq(approvals.approvalType, "price")))
      .all()[0];

    // одобрено, но срок уже истёк → активным НЕ считается
    decideApproval(db, { approvalId: priceApproval.id, decider: HEAD, decision: "approved", expiresAt: PAST });
    expect(activeApprovalTypes(db, [created.id], NOW).has("price")).toBe(false);
    expect(scanFollowUpDraft(db, OWNER, created.id).decision).toBe("approval_required");
  });
});
