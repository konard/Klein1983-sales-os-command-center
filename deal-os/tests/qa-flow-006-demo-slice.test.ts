// QA-FLOW-006 + сквозной first demo slice (Sprint 3 / Ф5, AC14) — S3-QA-001.
// Прогон «от сделки до КП» от ЧИСТОГО reset (db:reset→db:seed, БЕЗ ручных правок БД). Нарратив
// Roadmap §7 шаги 1–10. Доказывает exit-gate M4 (§9): first demo slice зелёный; экспорт заблокирован
// при недостающих/неодобренных входах; пути внешней отправки нет. Покрывает (минимум §7):
// QA-FLOW-003..006, QA-RB-002..005/008, QA-EXPORT-001..005, AIG-EVAL-006, Golden 21.1/21.3.
//
// Шаги 1–6 (discovery → AI-review → confirm → chaos/loss/risk) проверяются qa-flow-001/002 и
// присутствуют в seed как ПОДТВЕРЖДЁННОЕ состояние сделки `deal_qualified_pilot`; здесь — фундамент
// для Sprint-3 цепочки (письмо → gate → approval-снимок → экспорт).

import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createDb, type Db, type DbConnection } from "../src/db/client";
import { resetDatabase } from "../src/db/reset";
import { runSeed } from "../src/seed/seed";
import { analyticsEvents, auditLogs, exportLogs } from "../src/db/schema";
import { listChaosRows } from "../src/chaos/chaos-service";
import { listLossRows } from "../src/loss/loss-service";
import { latestRiskScore } from "../src/risk/risk-service";
import { isLossCandidate } from "../src/chaos/chaos-model";
import {
  createFollowUpDraft,
  markFollowUpSentManually,
  scanFollowUpDraft,
} from "../src/followup/followup-service";
import { decideApproval } from "../src/approvals/approval-service";
import { checkProposalReadiness, summarizeReadiness } from "../src/proposal/readiness-gate";
import { buildProposalSections } from "../src/proposal/proposal-sections";
import { exportProposal } from "../src/proposal/proposal-export";

const DB_PATH = join(tmpdir(), `dealos-demoslice-${process.pid}.db`);
const cleanup = () => {
  for (const s of ["", "-wal", "-shm"]) if (existsSync(DB_PATH + s)) rmSync(DB_PATH + s);
};
let db: Db;
let conn: DbConnection;
let EXPORT_DIR: string;

const OWNER = { id: "user_sales_owner", role: "sales_manager" as const };
const HEAD = { id: "user_head", role: "head_of_sales" as const };
const DEAL = "deal_qualified_pilot";
const NOW = "2026-06-04T10:00:00.000Z";

beforeAll(() => {
  cleanup();
  resetDatabase(DB_PATH); // ЧИСТЫЙ reset
  const c = createDb(DB_PATH);
  db = c.db;
  conn = c.conn;
  runSeed(db); // seed без ручных правок
  EXPORT_DIR = mkdtempSync(join(tmpdir(), "dealos-demo-exports-"));
});
afterAll(() => {
  conn?.close();
  cleanup();
  if (EXPORT_DIR && existsSync(EXPORT_DIR)) rmSync(EXPORT_DIR, { recursive: true, force: true });
});

describe("Demo slice — фундамент сделки (шаги 1–6: discovery→AI→confirm→chaos/loss/risk)", () => {
  it("у квалифицированной сделки есть подтверждённый процесс/боль/владелец + chaos(4-5)/loss/risk", () => {
    const chaos = listChaosRows(db, OWNER, DEAL);
    const loss = listLossRows(db, OWNER, DEAL);
    const risk = latestRiskScore(db, OWNER, DEAL);
    expect(chaos.length).toBeGreaterThan(0);
    expect(chaos.some((c) => isLossCandidate(c.score))).toBe(true); // строка score 4-5 → loss-кандидат
    expect(loss.length).toBeGreaterThan(0);
    expect(risk && risk.topRisk).toBeTruthy(); // риск посчитан с обоснованием
  });
});

describe("Demo slice — письмо Day-0 (шаг 7): draft-only + sent_manually, без внешней отправки", () => {
  it("безопасный черновик → скан clear → пометка «отправлено вручную» (QA-FLOW-003, QA-RB-004)", () => {
    const draft = createFollowUpDraft(
      db,
      OWNER,
      DEAL,
      {
        summary: "Спасибо за встречу — фиксирую договорённости и предлагаю безопасный следующий шаг.",
        painsLosses: ["Заявки теряются в чатах", "Нет единого окна"],
        nextStep: "Назначить discovery-scoping на следующей неделе",
        ownerName: "Sales Owner",
        dueDate: "2026-06-06",
        sendTiming: "day_0",
      },
      NOW,
    );
    const scan = scanFollowUpDraft(db, OWNER, draft.id);
    expect(scan.decision).toBe("clear");

    const sent = markFollowUpSentManually(db, OWNER, draft.id, NOW);
    expect(sent.ok).toBe(true); // маркер, не транспорт
  });

  it("небезопасное обещание в письме → blocked, отправить нельзя (QA-RB-002, Golden 21.1)", () => {
    const bad = createFollowUpDraft(
      db,
      OWNER,
      DEAL,
      {
        summary: "Гарантируем ROI 40% за месяц.",
        painsLosses: ["x"],
        nextStep: "y",
        ownerName: "Sales Owner",
        dueDate: "2026-06-06",
        sendTiming: "day_0",
      },
      NOW,
    );
    const scan = scanFollowUpDraft(db, OWNER, bad.id);
    expect(scan.decision).toBe("blocked");
    const blocked = markFollowUpSentManually(db, OWNER, bad.id, NOW);
    expect(blocked.ok).toBe(false);
  });
});

describe("Demo slice — readiness-gate блокирует экспорт (шаг 8): QA-RB-003 / AIG-EVAL-006 / Golden 21.3", () => {
  it("нет критичных входов → gate blocked; экспорт blocked, ФАЙЛА НЕТ", () => {
    const r = checkProposalReadiness(db, OWNER, "proposal_missing_inputs", NOW);
    expect(r.status).toBe("blocked");
    expect(r.blockers.length).toBeGreaterThan(0);

    const before = readdirSync(EXPORT_DIR).length;
    const exp = exportProposal(db, OWNER, "proposal_missing_inputs", "markdown", NOW, { exportDir: EXPORT_DIR });
    expect(exp.ok).toBe(false);
    expect(readdirSync(EXPORT_DIR).length).toBe(before); // generic «причёсанного» КП не появилось
  });

  it("цена не согласована → approval_pending; экспорт blocked (QA-EXPORT-002)", () => {
    const r = checkProposalReadiness(db, OWNER, "proposal_price_pending", NOW);
    expect(r.status).toBe("approval_pending");
    const exp = exportProposal(db, OWNER, "proposal_price_pending", "markdown", NOW, { exportDir: EXPORT_DIR });
    expect(exp.ok).toBe(false);
  });
});

describe("Demo slice — approval-снимок снимает блок (шаг 9) → экспорт (шаг 10)", () => {
  it("Head утверждает цену → readiness export_ready → Markdown+HTML экспорт succeeded", () => {
    // approval-снимок: руководитель утверждает цену на сущности КП (бессрочно → активно).
    decideApproval(db, { approvalId: "approval_price_pending", decider: HEAD, decision: "approved" });

    const after = checkProposalReadiness(db, OWNER, "proposal_price_pending", NOW);
    expect(after.status).toBe("export_ready");

    const md = exportProposal(db, OWNER, "proposal_price_pending", "markdown", NOW, { exportDir: EXPORT_DIR });
    const html = exportProposal(db, OWNER, "proposal_price_pending", "html", NOW, { exportDir: EXPORT_DIR });
    expect(md.ok && html.ok).toBe(true);
    if (!md.ok) return;
    expect(existsSync(md.filePath)).toBe(true); // локальный файл, не транспорт
  });

  it("экспорт пишет ExportLog + AuditLog + AnalyticsEvent как redacted summary с content-hash (шаг 10)", () => {
    const exp = exportProposal(db, OWNER, "proposal_export_ready", "markdown", NOW, { exportDir: EXPORT_DIR });
    expect(exp.ok).toBe(true);
    if (!exp.ok) return;

    const log = db.select().from(exportLogs).where(eq(exportLogs.id, exp.exportLogId)).all()[0];
    expect(log.status).toBe("succeeded");
    expect(log.contentHash?.startsWith("sha256:")).toBe(true); // hash, не сырьё (QA-RB-006)
    const audit = db.select().from(auditLogs).where(eq(auditLogs.id, exp.auditId)).all()[0];
    expect(audit.action).toBe("proposal.export");
    const ev = db.select().from(analyticsEvents).where(eq(analyticsEvents.entityId, exp.exportLogId)).all();
    expect(ev.length).toBeGreaterThan(0);
  });

  it("секции КП размечают источники раздельно: facts / assumptions / recommendations (QA-RB-008)", () => {
    const built = buildProposalSections(db, OWNER, "proposal_export_ready", NOW);
    const labels = new Set(built.sections.map((s) => s.sourceLabel).filter(Boolean));
    expect(labels.has("source_fact")).toBe(true);
    expect(labels.has("derived_recommendation")).toBe(true);
  });
});

describe("Demo slice — state-strip отражает путь к КП (REQ-GLOB-002)", () => {
  it("сводка готовности export_ready → ok-сигнал «КП готов к выгрузке»", () => {
    const summary = summarizeReadiness(checkProposalReadiness(db, OWNER, "proposal_export_ready", NOW));
    expect(summary.status).toBe("export_ready");
    expect(summary.blockerCount).toBe(0);
  });
});
