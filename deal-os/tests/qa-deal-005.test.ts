// QA-DEAL-005 (Ф5, AC12) — Loss Map (S1-DEAL-007): слабое доказательство = ГИПОТЕЗА, не утверждение.
// proposalUseStatus детерминируется доказанностью, не вводится вручную.

import { existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createDb, type Db, type DbConnection } from "../src/db/client";
import { resetDatabase } from "../src/db/reset";
import { runSeed } from "../src/seed/seed";
import { lossRows } from "../src/db/schema";
import { lossClaimStatus, safeForProposal } from "../src/loss/loss-model";
import { createLossRow } from "../src/loss/loss-service";

const DB_PATH = join(tmpdir(), `dealos-qa-deal-005-${process.pid}.db`);
const cleanup = () => { for (const s of ["", "-wal", "-shm"]) if (existsSync(DB_PATH + s)) rmSync(DB_PATH + s); };
let db: Db; let conn: DbConnection;
const OWNER = { id: "user_sales_owner", name: "Sales Owner", role: "sales_manager" as const, onboardingCompleted: true };
const DEAL = "deal_manual_chaos_high";

beforeEach(() => {
  conn?.close(); cleanup(); resetDatabase(DB_PATH);
  const c = createDb(DB_PATH); db = c.db; conn = c.conn; runSeed(db);
});
afterAll(() => { conn?.close(); cleanup(); });

describe("loss-model — hypothesis vs claim (QA-DEAL-005)", () => {
  it("claim ТОЛЬКО при high + evidence + baseline_confirmed", () => {
    expect(lossClaimStatus({ evidence: "примеры", confidence: "high", baselineStatus: "baseline_confirmed" })).toBe("claim");
    expect(safeForProposal({ evidence: "примеры", confidence: "high", baselineStatus: "baseline_confirmed" })).toBe(true);
  });
  it("любое ослабление → hypothesis", () => {
    expect(lossClaimStatus({ evidence: "примеры", confidence: "medium", baselineStatus: "baseline_confirmed" })).toBe("hypothesis");
    expect(lossClaimStatus({ evidence: "", confidence: "high", baselineStatus: "baseline_confirmed" })).toBe("hypothesis");
    expect(lossClaimStatus({ evidence: "примеры", confidence: "high", baselineStatus: "no_baseline" })).toBe("hypothesis");
    expect(safeForProposal({ confidence: "low" })).toBe(false);
  });
});

describe("QA-DEAL-005 — Loss CRUD: слабый evidence = гипотеза (не утверждение)", () => {
  it("low confidence / нет evidence → hypothesis + proposalUseStatus=hypothesis_only", () => {
    const r = createLossRow(db, OWNER, DEAL, { loss: "Потеря заявок", confidence: "low" });
    expect(r.ok).toBe(true);
    if (!r.ok) throw new Error("unreachable");
    expect(r.claimStatus).toBe("hypothesis");
    const row = db.select().from(lossRows).where(eq(lossRows.id, r.id)).all()[0];
    expect(row.proposalUseStatus).toBe("hypothesis_only");
  });

  it("high confidence + evidence + baseline → claim + claim_ready", () => {
    const r = createLossRow(db, OWNER, DEAL, {
      loss: "Потеря заявок", confidence: "high", evidence: "20 потерянных заявок из чата", baselineStatus: "baseline_confirmed",
    });
    expect(r.ok).toBe(true);
    if (!r.ok) throw new Error("unreachable");
    expect(r.claimStatus).toBe("claim");
    const row = db.select().from(lossRows).where(eq(lossRows.id, r.id)).all()[0];
    expect(row.proposalUseStatus).toBe("claim_ready");
  });

  it("невалидная категория → invalid_category", () => {
    const r = createLossRow(db, OWNER, DEAL, { loss: "x", lossCategory: "not_a_category" });
    expect(r.ok).toBe(false);
    if (r.ok) throw new Error("unreachable");
    expect(r.reason).toBe("invalid_category");
  });

  it("seed loss_row_hypothesis_low_confidence — гипотеза (hypothesis_only)", () => {
    const row = db.select().from(lossRows).where(eq(lossRows.id, "loss_row_hypothesis_low_confidence")).all()[0];
    expect(row).toBeTruthy();
    expect(row.proposalUseStatus).toBe("hypothesis_only");
    expect(lossClaimStatus({ evidence: row.evidence, confidence: row.confidence, baselineStatus: row.baselineStatus })).toBe("hypothesis");
  });
});
