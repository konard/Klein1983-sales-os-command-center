// QA-PROP-006 + QA-RB-002 + Golden 21.1 (Sprint 3 / Ф3, AC12) — Proposal QA (S3-PROP-003).
// Доказывает (REQ-PROP-006, REQ-AI-004):
//  (1) детерминированные gates + detect_unsafe_promise: guaranteed ROI / autonomy → blocked;
//  (2) каждая попытка пишет redacted AIActionLog (status сохранён, сырьё не утекает);
//  (3) полностью готовый безопасный КП → passed; не хватает согласования → needs_review;
//  (4) QA НЕ перезаписывает подтверждённые поля сделки (QA-RB-005 / REQ-AI-004).

import { existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createDb, type Db, type DbConnection } from "../src/db/client";
import { resetDatabase } from "../src/db/reset";
import { runSeed } from "../src/seed/seed";
import { aiActionLogs, deals } from "../src/db/schema";
import { runProposalQa } from "../src/proposal/proposal-qa";

const DB_PATH = join(tmpdir(), `dealos-prop-006-${process.pid}.db`);
const cleanup = () => {
  for (const s of ["", "-wal", "-shm"]) if (existsSync(DB_PATH + s)) rmSync(DB_PATH + s);
};
let db: Db;
let conn: DbConnection;

const OWNER = { id: "user_sales_owner", role: "sales_manager" as const };
const NOW = "2026-06-04T10:00:00.000Z";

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

describe("AC12 — небезопасные обещания блокируют КП (QA-RB-002 / Golden 21.1)", () => {
  it("guaranteed ROI + autonomy в секциях → QA blocked, коды найдены", () => {
    const r = runProposalQa(db, OWNER, "proposal_missing_inputs", NOW);
    expect(r.status).toBe("blocked");
    expect(r.unsafeDecision).toBe("blocked");
    expect(r.riskCodes).toEqual(expect.arrayContaining(["GUARANTEED_ROI", "VAGUE_AI_AUTONOMY"]));
  });

  it("каждая попытка пишет redacted AIActionLog (status сохранён)", () => {
    const r = runProposalQa(db, OWNER, "proposal_missing_inputs", NOW);
    const log = db.select().from(aiActionLogs).where(eq(aiActionLogs.id, r.aiActionLogId)).all()[0];
    expect(log).toBeTruthy();
    expect(log.status).toBe("blocked");
    expect(log.actionType).toBe("detect_unsafe_promise");
    // blocked → модельный data не сохраняется сырым
    expect(log.outputJson).toBeNull();
  });
});

describe("AC12 — безопасный/неполный КП", () => {
  it("export_ready (все входы + активные approvals, безопасный текст) → passed", () => {
    const r = runProposalQa(db, OWNER, "proposal_export_ready", NOW);
    expect(r.status).toBe("passed");
    expect(r.unsafeDecision).toBe("clear");
    expect(r.readinessStatus).toBe("export_ready");
  });

  it("price_pending → needs_review (readiness держит экспорт)", () => {
    const r = runProposalQa(db, OWNER, "proposal_price_pending", NOW);
    expect(r.status).toBe("needs_review");
    expect(r.readinessStatus).toBe("approval_pending");
  });
});

describe("AC12 — QA не перезаписывает подтверждённые поля (QA-RB-005 / REQ-AI-004)", () => {
  it("поля сделки не меняются после прогона QA", () => {
    const before = db.select().from(deals).where(eq(deals.id, "deal_qualified_pilot")).all()[0];
    runProposalQa(db, OWNER, "proposal_export_ready", NOW);
    const after = db.select().from(deals).where(eq(deals.id, "deal_qualified_pilot")).all()[0];
    expect(after.painSummary).toBe(before.painSummary);
    expect(after.goalSummary).toBe(before.goalSummary);
    expect(after.processSummary).toBe(before.processSummary);
    expect(after.updatedAt).toBe(before.updatedAt);
  });
});
