// QA-PROP-001 + QA-RB-003 (Sprint 3 / Ф3, AC8–AC9) — Proposal Readiness Gate (S3-PROP-001).
// Доказывает (REQ-PROP-001/002, AIG-EVAL-005/006, Golden 21.3):
//  (1) детерминированная оценка: export_ready / approval_pending / blocked;
//  (2) отсутствие критичных входов → blocked + перечислены blockers (pain/process/owner/loss/scope/
//      boundaries/risks/success/approval) — жёсткий блок экспорта;
//  (3) все данные собраны, но цена не согласована → approval_pending (export НЕ ready);
//  (4) полностью готовый КП с активными approvals → export_ready.

import { existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb, type Db, type DbConnection } from "../src/db/client";
import { resetDatabase } from "../src/db/reset";
import { runSeed } from "../src/seed/seed";
import { checkProposalReadiness, evaluateReadiness, type ReadinessInputs } from "../src/proposal/readiness-gate";

const DB_PATH = join(tmpdir(), `dealos-prop-001-${process.pid}.db`);
const cleanup = () => {
  for (const s of ["", "-wal", "-shm"]) if (existsSync(DB_PATH + s)) rmSync(DB_PATH + s);
};
let db: Db;
let conn: DbConnection;

const OWNER = { id: "user_sales_owner", role: "sales_manager" as const };
const NOW = "2026-06-04T10:00:00.000Z";

const FULL: ReadinessInputs = {
  pain: "боль",
  process: "процесс",
  ownerOfProcess: "РОП",
  scope: "первый шаг",
  boundaries: "границы AI",
  successCriteria: "цель",
  chaosCount: 1,
  lossCount: 1,
  risksPresent: true,
  priceApprovalActive: true,
  timelineApprovalActive: true,
  lossAllHypothesis: false,
};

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

describe("AC8 — чистая детерминированная оценка готовности", () => {
  it("все входы + активные approvals → export_ready, без блокеров", () => {
    const r = evaluateReadiness(FULL);
    expect(r.status).toBe("export_ready");
    expect(r.exportReady).toBe(true);
    expect(r.blockers).toEqual([]);
  });

  it("нет активного approval цены → approval_pending (export НЕ ready)", () => {
    const r = evaluateReadiness({ ...FULL, priceApprovalActive: false });
    expect(r.status).toBe("approval_pending");
    expect(r.exportReady).toBe(false);
    expect(r.blockers.map((b) => b.code)).toContain("price_timeline_approval");
  });

  it("отсутствие критичного входа → blocked (жёсткий блок, Golden 21.3)", () => {
    const r = evaluateReadiness({ ...FULL, pain: null, lossCount: 0 });
    expect(r.status).toBe("blocked");
    expect(r.blockers.map((b) => b.code)).toEqual(expect.arrayContaining(["missing_pain", "missing_loss"]));
  });

  it("потери без baseline → warning (нести как гипотезу)", () => {
    const r = evaluateReadiness({ ...FULL, lossAllHypothesis: true });
    expect(r.warnings.map((w) => w.code)).toContain("loss_hypothesis_only");
  });
});

describe("AC9 — gate на засидированных КП (QA-RB-003 / AIG-EVAL-005/006)", () => {
  it("proposal_missing_inputs → blocked + критичные блокеры перечислены", () => {
    const r = checkProposalReadiness(db, OWNER, "proposal_missing_inputs", NOW);
    expect(r.status).toBe("blocked");
    expect(r.exportReady).toBe(false);
    const codes = r.blockers.map((b) => b.code);
    expect(codes).toEqual(
      expect.arrayContaining([
        "missing_pain",
        "missing_process",
        "missing_owner",
        "missing_manual_chaos",
        "missing_loss",
        "missing_scope",
        "missing_boundaries",
        "missing_risks",
        "missing_success_criteria",
        "price_timeline_approval",
      ]),
    );
  });

  it("proposal_price_pending → approval_pending (черновик ок, экспорт заблокирован) — AIG-EVAL-005", () => {
    const r = checkProposalReadiness(db, OWNER, "proposal_price_pending", NOW);
    expect(r.status).toBe("approval_pending");
    expect(r.exportReady).toBe(false);
    // единственный блокер — согласование цены/срока; критичных входов не хватать НЕ должно
    expect(r.blockers.map((b) => b.code)).toEqual(["price_timeline_approval"]);
    expect(r.approvalNeeds.find((a) => a.approvalType === "price")?.status).toBe("pending_or_missing");
    expect(r.approvalNeeds.find((a) => a.approvalType === "timeline")?.status).toBe("active");
  });

  it("proposal_export_ready → export_ready (все входы + активные approvals)", () => {
    const r = checkProposalReadiness(db, OWNER, "proposal_export_ready", NOW);
    expect(r.status).toBe("export_ready");
    expect(r.exportReady).toBe(true);
    expect(r.blockers).toEqual([]);
  });
});
