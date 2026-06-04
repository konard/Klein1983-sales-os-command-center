// QA-DEAL-006/007 + QA-RB-007 (Ф5, AC12) — qualification 0-100 ОТДЕЛЬНО от risk-grid (S1-DEAL-008);
// red override форсит risk_review/bad_fit_review + обязателен next action + ОБЯЗАТЕЛЬНЫЙ AuditLog,
// даже при высоком score (red-risk bad-fit, QA-RB-007).

import { existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createDb, type Db, type DbConnection } from "../src/db/client";
import { resetDatabase } from "../src/db/reset";
import { runSeed } from "../src/seed/seed";
import { analyticsEvents, auditLogs, deals, riskScores } from "../src/db/schema";
import { deriveRiskLevel, forcedStatusFor, gridTotal, interpretation } from "../src/risk/risk-model";
import { saveRiskScore } from "../src/risk/risk-service";

const DB_PATH = join(tmpdir(), `dealos-qa-deal-0067-${process.pid}.db`);
const cleanup = () => { for (const s of ["", "-wal", "-shm"]) if (existsSync(DB_PATH + s)) rmSync(DB_PATH + s); };
let db: Db; let conn: DbConnection;
const OWNER = { id: "user_sales_owner", name: "Sales Owner", role: "sales_manager" as const, onboardingCompleted: true };
const HEAD = { id: "user_head", name: "Head", role: "head_of_sales" as const, onboardingCompleted: true };
const DEAL = "deal_good_discovery_day0"; // active, owner=user_sales_owner

beforeEach(() => {
  conn?.close(); cleanup(); resetDatabase(DB_PATH);
  const c = createDb(DB_PATH); db = c.db; conn = c.conn; runSeed(db);
});
afterAll(() => { conn?.close(); cleanup(); });

describe("risk-model — grid/interpretation/level/forced status (deal-risk-scoring)", () => {
  it("gridTotal суммирует валидные критерии 1/3/5", () => {
    expect(gridTotal({ pain_clarity: 5, buyer_access: 3, process_clarity: 5 })).toBe(13);
  });
  it("interpretation по бэндам", () => {
    expect(interpretation(34)).toBe("strong_pilot_candidate");
    expect(interpretation(25)).toBe("proceed_paid_discovery");
    expect(interpretation(18)).toBe("nurture_or_narrow_scope");
    expect(interpretation(10)).toBe("likely_bad_fit");
  });
  it("deriveRiskLevel: red при override ИЛИ <16", () => {
    expect(deriveRiskLevel(40, ["illegal_unsafe_automation"])).toBe("red"); // override побеждает high
    expect(deriveRiskLevel(10, [])).toBe("red");
    expect(deriveRiskLevel(34, [])).toBe("green");
    expect(deriveRiskLevel(20, [])).toBe("yellow");
  });
  it("forcedStatusFor: жёсткие → bad_fit_review, прочие → risk_review", () => {
    expect(forcedStatusFor(["illegal_unsafe_automation"])).toBe("bad_fit_review");
    expect(forcedStatusFor(["hidden_surveillance"])).toBe("bad_fit_review");
    expect(forcedStatusFor(["refuses_data_security"])).toBe("risk_review");
    expect(forcedStatusFor([])).toBeNull();
  });
});

describe("QA-DEAL-006 — qualification 0-100 ОТДЕЛЬНО от risk-grid", () => {
  it("сохраняет оба раздельных сигнала; deal.qualificationScore обновляется", () => {
    const r = saveRiskScore(db, OWNER, DEAL, {
      qualification: 72,
      criteria: { pain_clarity: 5, buyer_access: 5, process_clarity: 5, data_access: 3 },
    });
    expect(r.ok).toBe(true);
    if (!r.ok) throw new Error("unreachable");
    expect(r.gridTotal).toBe(18);
    const snap = db.select().from(riskScores).where(eq(riskScores.id, r.id)).all()[0];
    expect(snap.score0100).toBe(72); // qualification
    expect(snap.riskGridTotal).toBe(18); // grid — отдельно
    const deal = db.select().from(deals).where(eq(deals.id, DEAL)).all()[0];
    expect(deal.qualificationScore).toBe(72);
    const ev = db.select().from(analyticsEvents).where(eq(analyticsEvents.eventName, "risk_score_updated")).all();
    expect(ev.length).toBe(1);
  });

  it("невалидная qualification (>100) → invalid_qualification", () => {
    const r = saveRiskScore(db, OWNER, DEAL, { qualification: 150 });
    expect(r.ok).toBe(false);
    if (r.ok) throw new Error("unreachable");
    expect(r.reason).toBe("invalid_qualification");
  });
});

describe("QA-DEAL-007 + QA-RB-007 — red override форсит статус даже при высоком score", () => {
  it("red override без next action → next_action_required_for_override", () => {
    const r = saveRiskScore(db, OWNER, DEAL, { qualification: 90, redOverrides: ["illegal_unsafe_automation"] });
    expect(r.ok).toBe(false);
    if (r.ok) throw new Error("unreachable");
    expect(r.reason).toBe("next_action_required_for_override");
  });

  it("illegal automation + высокий score → bad_fit_review + red + audit deal.red_override + bad_fit_override_logged", () => {
    const r = saveRiskScore(db, HEAD, DEAL, {
      qualification: 90, // высокий — но override побеждает
      criteria: { pain_clarity: 5, buyer_access: 5 },
      redOverrides: ["illegal_unsafe_automation"],
      nextAction: "Отказ/эскалация",
    });
    expect(r.ok).toBe(true);
    if (!r.ok) throw new Error("unreachable");
    expect(r.riskLevel).toBe("red");
    expect(r.forcedStatus).toBe("bad_fit_review");
    const deal = db.select().from(deals).where(eq(deals.id, DEAL)).all()[0];
    expect(deal.status).toBe("bad_fit_review"); // статус форсирован, несмотря на qual=90
    expect(deal.riskLevel).toBe("red");
    // обязательный аудит red override (REQ-DEAL-007)
    const audit = db.select().from(auditLogs).where(eq(auditLogs.action, "deal.red_override")).all();
    expect(audit.length).toBe(1);
    const override = db.select().from(analyticsEvents).where(eq(analyticsEvents.eventName, "bad_fit_override_logged")).all();
    expect(override.length).toBe(1);
  });

  it("refuses_data_security → risk_review (не bad_fit)", () => {
    const r = saveRiskScore(db, OWNER, DEAL, { redOverrides: ["refuses_data_security"], nextAction: "Запросить security-разговор" });
    expect(r.ok).toBe(true);
    if (!r.ok) throw new Error("unreachable");
    expect(r.forcedStatus).toBe("risk_review");
    const deal = db.select().from(deals).where(eq(deals.id, DEAL)).all()[0];
    expect(deal.status).toBe("risk_review");
  });

  it("seed: risk_illegal_automation и risk_red_hidden_surveillance — red", () => {
    for (const id of ["risk_illegal_automation", "risk_red_hidden_surveillance"]) {
      const row = db.select().from(riskScores).where(eq(riskScores.id, id)).all()[0];
      expect(row).toBeTruthy();
      expect(row.riskLevel).toBe("red");
    }
  });
});
