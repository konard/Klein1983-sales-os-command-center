// QA-PROP-004 + QA-PROP-005 + QA-RB-008 (Sprint 3 / Ф3, AC10) — сборка секций КП (S3-PROP-002).
// Доказывает (REQ-PROP-004/005):
//  (1) секции собираются из ПОДТВЕРЖДЁННЫХ данных, размечены source_fact/assumption/derived_recommendation;
//  (2) confirmed values win: потеря с baseline → source_fact; гипотеза без baseline → assumption (QA-RB-008);
//  (3) обязательные секции пост-discovery шаблона присутствуют (export_ready) либо блокируют (missing_inputs);
//  (4) цена/срок без активного approved-снимка → секция blocked.

import { existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb, type Db, type DbConnection } from "../src/db/client";
import { resetDatabase } from "../src/db/reset";
import { runSeed } from "../src/seed/seed";
import { proposalDrafts } from "../src/db/schema";
import { buildProposalSections, REQUIRED_SECTION_KEYS } from "../src/proposal/proposal-sections";

const DB_PATH = join(tmpdir(), `dealos-prop-0045-${process.pid}.db`);
const cleanup = () => {
  for (const s of ["", "-wal", "-shm"]) if (existsSync(DB_PATH + s)) rmSync(DB_PATH + s);
};
let db: Db;
let conn: DbConnection;

const OWNER = { id: "user_sales_owner", role: "sales_manager" as const };
const NOW = "2026-06-04T10:00:00.000Z";

const sec = (r: ReturnType<typeof buildProposalSections>, key: string) =>
  r.sections.find((s) => s.sectionKey === key)!;

beforeAll(() => {
  cleanup();
  resetDatabase(DB_PATH);
  const c = createDb(DB_PATH);
  db = c.db;
  conn = c.conn;
  runSeed(db);
  // транзиентный КП на сделке с ГИПОТЕЗНОЙ потерей (loss_row_hypothesis_low_confidence) —
  // для проверки метки assumption.
  db.insert(proposalDrafts)
    .values({ id: "proposal_hypothesis_loss", dealId: "deal_manual_chaos_high", title: "КП (гипотеза потерь)", status: "draft" })
    .run();
});
afterAll(() => {
  conn?.close();
  cleanup();
});

describe("AC10 — обязательные секции (REQ-PROP-005, QA-PROP-005)", () => {
  it("export_ready: все обязательные секции присутствуют, ничего не заблокировано", () => {
    const r = buildProposalSections(db, OWNER, "proposal_export_ready", NOW);
    const keys = new Set(r.sections.map((s) => s.sectionKey));
    for (const k of REQUIRED_SECTION_KEYS) expect(keys.has(k)).toBe(true);
    expect(r.missingRequired).toEqual([]);
    expect(r.blocked).toEqual([]);
    expect(r.ok).toBe(true);
  });

  it("missing_inputs: обязательные секции отсутствуют → блокируют (ok=false)", () => {
    const r = buildProposalSections(db, OWNER, "proposal_missing_inputs", NOW);
    expect(r.ok).toBe(false);
    expect(r.missingRequired).toEqual(
      expect.arrayContaining(["situation", "business_problem", "manual_chaos", "loss", "first_step", "success_criteria"]),
    );
  });
});

describe("AC10 — раздельные source-метки (QA-PROP-004 / QA-RB-008)", () => {
  it("подтверждённая потеря (baseline) → source_fact; цель → source_fact; допущения → derived_recommendation", () => {
    const r = buildProposalSections(db, OWNER, "proposal_export_ready", NOW);
    expect(sec(r, "loss").sourceLabel).toBe("source_fact");
    expect(sec(r, "loss").status).toBe("ready");
    expect(sec(r, "success_criteria").sourceLabel).toBe("source_fact");
    expect(sec(r, "assumptions").sourceLabel).toBe("derived_recommendation");
    expect(sec(r, "business_problem").sourceLabel).toBe("source_fact");
  });

  it("гипотезная потеря без baseline → assumption (не выдаётся за факт)", () => {
    const r = buildProposalSections(db, OWNER, "proposal_hypothesis_loss", NOW);
    expect(sec(r, "loss").sourceLabel).toBe("assumption");
    expect(sec(r, "loss").status).toBe("assumption");
  });
});

describe("AC10 — цена/срок без активного approved-снимка → blocked", () => {
  it("price_pending: секция price_timeline заблокирована (нет активного approval цены)", () => {
    const r = buildProposalSections(db, OWNER, "proposal_price_pending", NOW);
    expect(sec(r, "price_timeline").status).toBe("blocked");
    expect(sec(r, "price_timeline").blockedReason).toBe("price_timeline_unapproved");
    expect(r.ok).toBe(false);
  });
});
