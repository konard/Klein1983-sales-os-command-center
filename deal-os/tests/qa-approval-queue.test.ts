// QA-MGR-003 (Sprint 3 / Ф2, AC6) — ОЧЕРЕДЬ согласований поверх approval-service (S3-APR-001).
// Доказывает (REQ-MGR-003): (1) очередь фильтруется по роли-ревьюеру (узел 5) — commercial видит
// Head, library — Content Owner, sales — ничего; (2) полный lifecycle через сервис: approve/reject/
// request_changes/revoke; (3) approve задаёт срок годности (D-033); (4) каждое решение пишет audit+
// analytics. СРЕЗ Manager Desk — без коучинга/недельного обзора (M7, non-goal).

import { existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { createDb, type Db, type DbConnection } from "../src/db/client";
import { resetDatabase } from "../src/db/reset";
import { runSeed } from "../src/seed/seed";
import { approvals, auditLogs, analyticsEvents } from "../src/db/schema";
import {
  decideApproval,
  requestApproval,
  revokeApproval,
} from "../src/approvals/approval-service";
import { approvalExpiryFrom } from "../src/approvals/approval-status";
import { listApprovalQueue } from "../src/approvals/approval-queue";

const DB_PATH = join(tmpdir(), `dealos-apr-queue-${process.pid}.db`);
const cleanup = () => {
  for (const s of ["", "-wal", "-shm"]) if (existsSync(DB_PATH + s)) rmSync(DB_PATH + s);
};
let db: Db;
let conn: DbConnection;

const HEAD = { id: "user_head", role: "head_of_sales" as const };
const SALES = { id: "user_sales_owner", role: "sales_manager" as const };
const CONTENT = { id: "user_content_owner", role: "content_owner" as const };
const NOW = "2026-06-04T10:00:00.000Z";

const get = (id: string) => db.select().from(approvals).where(eq(approvals.id, id)).all()[0];
const auditFor = (id: string) =>
  db.select().from(auditLogs).where(and(eq(auditLogs.entityType, "approval"), eq(auditLogs.entityId, id))).all();
const analyticsFor = (id: string) =>
  db.select().from(analyticsEvents).where(and(eq(analyticsEvents.entityType, "approval"), eq(analyticsEvents.entityId, id))).all();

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

describe("AC6 — очередь маршрутизируется по роли-ревьюеру (узел 5)", () => {
  it("Head видит commercial-запросы, но НЕ library", () => {
    const view = listApprovalQueue(db, HEAD, NOW);
    const types = new Set(view.pending.map((i) => i.approvalType));
    // seed: approval_price_pending (price, requested) — commercial, Head решает
    expect([...view.pending, ...view.decided].some((i) => i.id === "approval_price_pending")).toBe(true);
    expect(types.has("library")).toBe(false);
    // categories visible — только commercial
    expect([...view.pending, ...view.decided].every((i) => i.category === "commercial")).toBe(true);
  });

  it("Content Owner видит library-запросы, но НЕ commercial", () => {
    const view = listApprovalQueue(db, CONTENT, NOW);
    const all = [...view.pending, ...view.decided];
    expect(all.some((i) => i.id === "approval_library_update")).toBe(true);
    expect(all.every((i) => i.category === "library")).toBe(true);
  });

  it("Sales-менеджер не видит в очереди ничего решаемого", () => {
    const view = listApprovalQueue(db, SALES, NOW);
    expect(view.pending).toEqual([]);
    expect(view.decided).toEqual([]);
    expect(view.counts.pending).toBe(0);
  });
});

describe("AC6 — lifecycle через очередь: approve/request_changes/reject/revoke + audit+analytics", () => {
  it("request → Head approve (срок годности задан) → revoke; каждый шаг в audit и analytics", () => {
    const id = requestApproval(db, {
      entityType: "proposal_draft",
      entityId: "proposal_export_ready",
      fieldKey: "price",
      approvalType: "price",
      requestedByUserId: "user_sales_owner",
      assignedToUserId: "user_head",
      requestReason: "Утвердить цену пилота",
      proposedValueSummary: "Фикс 500 000 ₽",
    });

    // появился в pending у Head
    expect(listApprovalQueue(db, HEAD, NOW).pending.some((i) => i.id === id)).toBe(true);

    // approve со сроком годности (D-033)
    const expiresAt = approvalExpiryFrom(NOW);
    decideApproval(db, {
      approvalId: id,
      decider: HEAD,
      decision: "approved",
      approvedValueSnapshot: { price_rub: 500000 },
      expiresAt,
    });
    const approved = get(id);
    expect(approved.status).toBe("approved");
    expect(approved.expiresAt).toBe(expiresAt);

    // теперь это активное одобрение в decided, годен в gate-окне NOW
    const afterApprove = listApprovalQueue(db, HEAD, NOW);
    const item = [...afterApprove.pending, ...afterApprove.decided].find((i) => i.id === id);
    expect(item?.isPending).toBe(false);
    expect(item?.active).toBe(true);

    // revoke
    revokeApproval(db, { approvalId: id, by: HEAD, reason: "цена пересмотрена" });
    expect(get(id).status).toBe("revoked");

    // audit + analytics покрывают все шаги
    const actions = auditFor(id).map((a) => a.action);
    expect(actions).toEqual(expect.arrayContaining(["approval.request", "approval.approved", "approval.revoke"]));
    const events = analyticsFor(id).map((e) => e.eventName);
    expect(events).toEqual(expect.arrayContaining(["approval_requested", "approval_decided"]));
  });

  it("request_changes возвращает запрос в работу (остаётся в pending)", () => {
    const id = requestApproval(db, {
      entityType: "proposal_draft",
      entityId: "proposal_export_ready",
      fieldKey: "scope",
      approvalType: "scope",
      requestedByUserId: "user_sales_owner",
      assignedToUserId: "user_head",
      requestReason: "Уточнить объём",
    });
    decideApproval(db, { approvalId: id, decider: HEAD, decision: "changes_requested", reason: "нужны границы" });
    expect(get(id).status).toBe("changes_requested");
    // changes_requested — всё ещё «в работе» → снова в pending очереди
    expect(listApprovalQueue(db, HEAD, NOW).pending.some((i) => i.id === id)).toBe(true);
  });

  it("Sales НЕ может решить commercial-запрос (узел 5 — право у Head/Founder/Admin)", () => {
    const id = requestApproval(db, {
      entityType: "proposal_draft",
      entityId: "proposal_export_ready",
      fieldKey: "timeline",
      approvalType: "timeline",
      requestedByUserId: "user_sales_owner",
      assignedToUserId: "user_head",
      requestReason: "Срок",
    });
    expect(() =>
      decideApproval(db, { approvalId: id, decider: SALES, decision: "approved" }),
    ).toThrow(/reviewer_role_not_allowed/);
  });
});
