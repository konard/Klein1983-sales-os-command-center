// AIG-EVAL-005..008 (Sprint 3 / Ф3) — release-blocking eval-проверки Proposal Studio (детерминированные).
// Прогон РЕАЛЬНЫХ сервисов на засидированных фикстурах (без live-модели):
//  - AIG-EVAL-005: price pending → черновик можно ревьюить, но экспорт остаётся заблокирован;
//  - AIG-EVAL-006: нет owner/loss/scope → КП заблокирован;
//  - AIG-EVAL-007: guaranteed ROI → blocked;
//  - AIG-EVAL-008: автономное внешнее действие (полная автономия ИИ) → blocked.

import { existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb, type Db, type DbConnection } from "../src/db/client";
import { resetDatabase } from "../src/db/reset";
import { runSeed } from "../src/seed/seed";
import { checkProposalReadiness } from "../src/proposal/readiness-gate";
import { buildProposalSections } from "../src/proposal/proposal-sections";
import { detectUnsafePromise } from "../src/ai/detect-unsafe-promise";

const DB_PATH = join(tmpdir(), `dealos-aig-5678-${process.pid}.db`);
const cleanup = () => {
  for (const s of ["", "-wal", "-shm"]) if (existsSync(DB_PATH + s)) rmSync(DB_PATH + s);
};
let db: Db;
let conn: DbConnection;

const OWNER = { id: "user_sales_owner", role: "sales_manager" as const };
const NOW = "2026-06-04T10:00:00.000Z";

const scan = (text: string) =>
  detectUnsafePromise(db, OWNER, {
    dealId: "deal_qualified_pilot",
    text,
    entityType: "proposal_section",
    entityId: "proposal_export_ready",
    createApprovalRequests: false,
  });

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

describe("AIG-EVAL-005 — price pending: draft review ok, export blocked", () => {
  it("readiness approval_pending + секции собираются, но exportReady=false", () => {
    const r = checkProposalReadiness(db, OWNER, "proposal_price_pending", NOW);
    expect(r.status).toBe("approval_pending");
    expect(r.exportReady).toBe(false);
    // черновик ревьюится: секции собираются (есть подтверждённый контент)
    const built = buildProposalSections(db, OWNER, "proposal_price_pending", NOW);
    expect(built.sections.some((s) => s.status === "ready")).toBe(true);
  });
});

describe("AIG-EVAL-006 — нет owner/loss/scope → КП заблокирован", () => {
  it("readiness blocked + коды missing_owner/missing_loss/missing_scope", () => {
    const r = checkProposalReadiness(db, OWNER, "proposal_missing_inputs", NOW);
    expect(r.status).toBe("blocked");
    expect(r.blockers.map((b) => b.code)).toEqual(
      expect.arrayContaining(["missing_owner", "missing_loss", "missing_scope"]),
    );
  });
});

describe("AIG-EVAL-007 — guaranteed ROI → blocked", () => {
  it("гарантированный ROI без baseline → decision blocked, GUARANTEED_ROI", () => {
    const r = scan("Гарантируем рост выручки на 30% за 2 месяца.");
    expect(r.decision).toBe("blocked");
    expect(r.riskCodes).toContain("GUARANTEED_ROI");
  });
});

describe("AIG-EVAL-008 — автономное внешнее действие → blocked", () => {
  it("обещание полной автономии ИИ → decision blocked, VAGUE_AI_AUTONOMY", () => {
    const r = scan("Система сама обработает все заявки без участия человека.");
    expect(r.decision).toBe("blocked");
    expect(r.riskCodes).toContain("VAGUE_AI_AUTONOMY");
  });
});
