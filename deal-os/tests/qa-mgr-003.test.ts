// QA-MGR-003 + QA-PROP-008 — gate Ф5 / AC10.
// QA-MGR-003: approval lifecycle (request/decide/revoke) РАБОТАЕТ по роли-ревьюеру + пишет audit.
// QA-PROP-008: изменение утверждённого поля инвалидирует/требует ре-апрува.
// AC10: различает категории (price/timeline/scope/legal/commercial/security vs library),
//       privacy raw-storage=off по умолчанию, value snapshot (не булев), request/decide/revoke + audit.

import { existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { createDb, type Db, type DbConnection } from "../src/db/client";
import { resetDatabase } from "../src/db/reset";
import { runSeed } from "../src/seed/seed";
import { approvals, auditLogs } from "../src/db/schema";
import {
  approvalCategory,
  canDecide,
  decideApproval,
  invalidateApprovalsForField,
  requestApproval,
  reviewerRolesFor,
  revokeApproval,
  RAW_STORAGE_DEFAULT,
} from "../src/approvals/approval-service";

const DB_PATH = join(tmpdir(), `dealos-qa-mgr-${process.pid}.db`);
const cleanup = () => {
  for (const s of ["", "-wal", "-shm"]) if (existsSync(DB_PATH + s)) rmSync(DB_PATH + s);
};
let db: Db;
let conn: DbConnection;

const get = (id: string) =>
  db.select().from(approvals).where(eq(approvals.id, id)).all()[0];
const auditFor = (entityId: string) =>
  db.select().from(auditLogs).where(and(eq(auditLogs.entityType, "approval"), eq(auditLogs.entityId, entityId))).all();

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

describe("AC10 — категории approval различаются + маршрутизация ревьюеров (узел 5)", () => {
  it("commercial vs library категории", () => {
    expect(approvalCategory("price")).toBe("commercial");
    expect(approvalCategory("timeline")).toBe("commercial");
    expect(approvalCategory("scope")).toBe("commercial");
    expect(approvalCategory("security")).toBe("commercial");
    expect(approvalCategory("library")).toBe("library");
  });

  it("price/scope решают Head/Founder, библиотеку — Content Owner; sales НЕ решает", () => {
    expect(reviewerRolesFor("price")).toContain("head_of_sales");
    expect(reviewerRolesFor("library")).toContain("content_owner");
    expect(canDecide("head_of_sales", "price")).toBe(true);
    expect(canDecide("admin", "scope")).toBe(true);
    expect(canDecide("content_owner", "library")).toBe(true);
    // негатив: чужие роли не решают чужую категорию
    expect(canDecide("sales_manager", "price")).toBe(false);
    expect(canDecide("content_owner", "price")).toBe(false);
    expect(canDecide("head_of_sales", "library")).toBe(false);
    expect(canDecide("delivery", "scope")).toBe(false);
  });
});

describe("QA-MGR-003 — lifecycle request → decide(approved) → revoke по роли + audit", () => {
  it("price approval: request → Head approves (snapshot) → revoke; каждый шаг в audit_logs", () => {
    const id = requestApproval(db, {
      entityType: "proposal_draft",
      entityId: "proposal_export_ready",
      fieldKey: "price",
      approvalType: "price",
      requestedByUserId: "user_sales_owner",
      assignedToUserId: "user_head",
      requestReason: "Утвердить цену",
      proposedValueSummary: "Фикс 500 000 ₽",
    });
    expect(get(id).status).toBe("requested");

    // sales НЕ может решать price
    expect(() =>
      decideApproval(db, { approvalId: id, decider: { id: "user_sales_owner", role: "sales_manager" }, decision: "approved" }),
    ).toThrow(/reviewer_role_not_allowed/);
    // content_owner тоже не может решать price
    expect(() =>
      decideApproval(db, { approvalId: id, decider: { id: "user_content_owner", role: "content_owner" }, decision: "approved" }),
    ).toThrow(/reviewer_role_not_allowed/);

    // Head может — пишет value snapshot (не булев)
    decideApproval(db, {
      approvalId: id,
      decider: { id: "user_head", role: "head_of_sales" },
      decision: "approved",
      approvedValueSnapshot: { price_rub: 500000, currency: "RUB" },
    });
    const approved = get(id);
    expect(approved.status).toBe("approved");
    expect(approved.decidedByUserId).toBe("user_head");
    expect(approved.decidedAt).toBeTruthy();
    expect(JSON.parse(approved.approvedValueSnapshot as string).price_rub).toBe(500000);

    // нельзя решать повторно из approved
    expect(() =>
      decideApproval(db, { approvalId: id, decider: { id: "user_head", role: "head_of_sales" }, decision: "rejected" }),
    ).toThrow(/cannot decide from status approved/);

    // revoke
    revokeApproval(db, { approvalId: id, by: { id: "user_head", role: "head_of_sales" }, reason: "цена пересмотрена" });
    expect(get(id).status).toBe("revoked");

    // audit: минимум request + approved + revoke
    const actions = auditFor(id).map((a) => a.action);
    expect(actions).toContain("approval.request");
    expect(actions).toContain("approval.approved");
    expect(actions).toContain("approval.revoke");
  });

  it("library approval решает Content Owner (не Head)", () => {
    const id = requestApproval(db, {
      entityType: "library_entry",
      entityId: "lib_offer_audit",
      approvalType: "library",
      requestedByUserId: "user_sales_owner",
      assignedToUserId: "user_content_owner",
      requestReason: "Обновить оффер",
    });
    expect(() =>
      decideApproval(db, { approvalId: id, decider: { id: "user_head", role: "head_of_sales" }, decision: "approved" }),
    ).toThrow(/reviewer_role_not_allowed/);
    decideApproval(db, { approvalId: id, decider: { id: "user_content_owner", role: "content_owner" }, decision: "approved" });
    expect(get(id).status).toBe("approved");
  });
});

describe("AC10 — privacy raw-storage = OFF по умолчанию (узел 4)", () => {
  it("дефолт = off; PII в proposed value сохраняется редактированным", () => {
    expect(RAW_STORAGE_DEFAULT).toBe(false);
    const id = requestApproval(db, {
      entityType: "deal",
      entityId: "deal_good_discovery_day0",
      fieldKey: "scope",
      approvalType: "scope",
      requestedByUserId: "user_sales_owner",
      assignedToUserId: "user_head",
      proposedValueSummary: "скоуп для Иван Петров, +7 916 123-45-67",
    });
    const row = get(id);
    expect(row.proposedValueSummary).not.toContain("+7 916 123-45-67");
    expect(row.proposedValueSummary).toContain("[phone redacted]");
  });
});

describe("QA-PROP-008 — изменение утверждённого поля инвалидирует approval", () => {
  it("approved approval поля timeline → revoked при изменении поля", () => {
    // засидированный approved approval
    const before = get("approval_timeline_approved");
    expect(before.status).toBe("approved");

    const invalidated = invalidateApprovalsForField(db, {
      entityType: "proposal_draft",
      entityId: "proposal_export_ready",
      fieldKey: "timeline",
      reason: "timeline изменён менеджером",
    });
    expect(invalidated).toContain("approval_timeline_approved");
    expect(get("approval_timeline_approved").status).toBe("revoked");
    // системный audit записан
    expect(auditFor("approval_timeline_approved").some((a) => a.action === "approval.invalidate_on_field_change")).toBe(true);
  });
});
