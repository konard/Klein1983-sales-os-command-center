// QA-FLOW-006 + QA-EXPORT-001..005 + QA-RB-003/004 + AIG-EVAL-006 (Sprint 3 / Ф4, AC13) — S3-EXP-001.
// Доказывает (REQ-PROP-002/007, REQ-SEC-004/005):
//  (1) export_ready КП → Markdown/HTML пишется в ЛОКАЛЬНЫЙ файл; ExportLog status=succeeded с
//      content-hash + AuditLog + AnalyticsEvent (QA-EXPORT-003/005, QA-FLOW-006);
//  (2) content-hash детерминирован и хранится (QA-EXPORT-005);
//  (3) DEFENSE-IN-DEPTH: route сам прогоняет gate — нет критичных входов / нет активного approval →
//      экспорт blocked, ФАЙЛА НЕТ, ExportLog status=blocked с safe summary (QA-RB-003, AIG-EVAL-006,
//      QA-EXPORT-002); подмена сохранённого readinessStatus НЕ обходит gate;
//  (4) PDF отложен → warning «PDF недоступен», файла/лога нет;
//  (5) нет внешней отправки: только локальный файл + маркер sent_manually (QA-RB-004);
//  (6) приватность: чужой пользователь → EntityAccessError.

import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { createDb, type Db, type DbConnection } from "../src/db/client";
import { resetDatabase } from "../src/db/reset";
import { runSeed } from "../src/seed/seed";
import { EntityAccessError } from "../src/auth/entity-guard";
import { analyticsEvents, auditLogs, exportLogs, proposalDrafts } from "../src/db/schema";
import { exportProposal, markProposalSentManually } from "../src/proposal/proposal-export";

const DB_PATH = join(tmpdir(), `dealos-export-${process.pid}.db`);
const cleanup = () => {
  for (const s of ["", "-wal", "-shm"]) if (existsSync(DB_PATH + s)) rmSync(DB_PATH + s);
};
let db: Db;
let conn: DbConnection;
let EXPORT_DIR: string;

const OWNER = { id: "user_sales_owner", role: "sales_manager" as const };
const OTHER = { id: "user_sales_other", role: "sales_manager" as const };
const NOW = "2026-06-04T10:00:00.000Z";

const logsFor = (proposalId: string) =>
  db.select().from(exportLogs).where(eq(exportLogs.proposalId, proposalId)).all();

beforeAll(() => {
  cleanup();
  resetDatabase(DB_PATH);
  const c = createDb(DB_PATH);
  db = c.db;
  conn = c.conn;
  runSeed(db);
  EXPORT_DIR = mkdtempSync(join(tmpdir(), "dealos-exports-"));
});
afterAll(() => {
  conn?.close();
  cleanup();
  if (EXPORT_DIR && existsSync(EXPORT_DIR)) rmSync(EXPORT_DIR, { recursive: true, force: true });
});

describe("AC13 — успешный экспорт export_ready КП (QA-FLOW-006 / QA-EXPORT-003)", () => {
  it("Markdown пишется в локальный файл + ExportLog succeeded с content-hash + audit/analytics", () => {
    const r = exportProposal(db, OWNER, "proposal_export_ready", "markdown", NOW, { exportDir: EXPORT_DIR });
    expect(r.ok).toBe(true);
    if (!r.ok) return;

    // файл реально на диске, под нашим каталогом (локально, не транспорт)
    expect(existsSync(r.filePath)).toBe(true);
    expect(r.filePath.startsWith(EXPORT_DIR)).toBe(true);
    const onDisk = readFileSync(r.filePath, "utf8");
    expect(onDisk).toBe(r.content);
    expect(onDisk).toContain("# КП пилота (готов к экспорту)");
    expect(onDisk).toMatch(/Факт|Допущение|Рекомендация/); // раздельные метки источника (QA-RB-008)

    // ExportLog succeeded с content-hash
    const log = db.select().from(exportLogs).where(eq(exportLogs.id, r.exportLogId)).all()[0];
    expect(log.status).toBe("succeeded");
    expect(log.format).toBe("markdown");
    expect(log.contentHash).toBe(r.contentHash);
    expect(log.contentHash?.startsWith("sha256:")).toBe(true);
    expect(log.blockersSummary).toBeNull();

    // AuditLog + AnalyticsEvent записаны через commitWrite
    const audit = db.select().from(auditLogs).where(eq(auditLogs.id, r.auditId)).all()[0];
    expect(audit.action).toBe("proposal.export");
    const ev = db
      .select()
      .from(analyticsEvents)
      .where(and(eq(analyticsEvents.entityType, "export_log"), eq(analyticsEvents.entityId, r.exportLogId)))
      .all()[0];
    expect(ev.eventName).toBe("proposal_exported");
  });

  it("HTML пишется в локальный файл (валидный документ)", () => {
    const r = exportProposal(db, OWNER, "proposal_export_ready", "html", NOW, { exportDir: EXPORT_DIR });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.fileName.endsWith(".html")).toBe(true);
    expect(r.content.startsWith("<!doctype html>")).toBe(true);
    expect(r.content).toContain("<h1>КП пилота (готов к экспорту)</h1>");
    expect(existsSync(r.filePath)).toBe(true);
  });
});

describe("AC13 — content-hash детерминирован и сохранён (QA-EXPORT-005)", () => {
  it("два экспорта одних данных/формата → одинаковый hash", () => {
    const a = exportProposal(db, OWNER, "proposal_export_ready", "markdown", NOW, { exportDir: EXPORT_DIR });
    const b = exportProposal(db, OWNER, "proposal_export_ready", "markdown", NOW, { exportDir: EXPORT_DIR });
    expect(a.ok && b.ok).toBe(true);
    if (!a.ok || !b.ok) return;
    expect(a.contentHash).toBe(b.contentHash);
  });
});

describe("AC13 — DEFENSE-IN-DEPTH: gate жёстко блокирует (QA-RB-003 / AIG-EVAL-006)", () => {
  it("нет критичных входов + unsafe текст → blocked, ФАЙЛА НЕТ, ExportLog blocked с summary", () => {
    const before = readdirSync(EXPORT_DIR).length;
    const r = exportProposal(db, OWNER, "proposal_missing_inputs", "markdown", NOW, { exportDir: EXPORT_DIR });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.reason).toBe("readiness_blocked");
    expect(r.blockers.length).toBeGreaterThan(0);
    // никаких новых файлов не появилось
    expect(readdirSync(EXPORT_DIR).length).toBe(before);
    // зафиксирована попытка: ExportLog blocked с safe summary, без content-hash
    const log = db.select().from(exportLogs).where(eq(exportLogs.id, r.exportLogId!)).all()[0];
    expect(log.status).toBe("blocked");
    expect(log.contentHash).toBeNull();
    expect(log.blockersSummary && log.blockersSummary.length > 0).toBe(true);
  });

  it("нет активного approval цены/срока → export blocked (QA-EXPORT-002)", () => {
    const r = exportProposal(db, OWNER, "proposal_price_pending", "markdown", NOW, { exportDir: EXPORT_DIR });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.blockers.some((b) => b.startsWith("readiness_"))).toBe(true);
  });

  it("подмена сохранённого readinessStatus НЕ обходит gate (route не доверяет UI-флагу)", () => {
    // помечаем price_pending как «готов» в БД — gate должен пересчитать и всё равно заблокировать
    db.update(proposalDrafts)
      .set({ readinessStatus: "export_ready", status: "export_ready" })
      .where(eq(proposalDrafts.id, "proposal_price_pending"))
      .run();
    const r = exportProposal(db, OWNER, "proposal_price_pending", "markdown", NOW, { exportDir: EXPORT_DIR });
    expect(r.ok).toBe(false);
  });
});

describe("AC13 — PDF отложен (Should)", () => {
  it("PDF → warning «PDF недоступен», файла/лога нет", () => {
    const before = logsFor("proposal_export_ready").length;
    const r = exportProposal(db, OWNER, "proposal_export_ready", "pdf", NOW, { exportDir: EXPORT_DIR });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.reason).toBe("pdf_unavailable");
    expect(r.warning).toContain("PDF");
    expect(logsFor("proposal_export_ready").length).toBe(before); // лог не пишется
  });
});

describe("AC13 — нет внешней отправки: только маркер sent_manually (QA-RB-004)", () => {
  it("mark_sent до экспорта → not_exported", () => {
    const r = markProposalSentManually(db, OWNER, "proposal_price_pending", NOW);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.reason).toBe("not_exported");
  });

  it("после успешного экспорта → mark_sent ставит маркер в своей БД (без транспорта)", () => {
    exportProposal(db, OWNER, "proposal_export_ready", "markdown", NOW, { exportDir: EXPORT_DIR });
    const r = markProposalSentManually(db, OWNER, "proposal_export_ready", NOW);
    expect(r.ok).toBe(true);
    const p = db.select().from(proposalDrafts).where(eq(proposalDrafts.id, "proposal_export_ready")).all()[0];
    expect(p.status).toBe("sent_manually");
  });
});

describe("AC13 — приватность: чужой пользователь не экспортирует (§6)", () => {
  it("user_sales_other → EntityAccessError", () => {
    expect(() => exportProposal(db, OTHER, "proposal_export_ready", "markdown", NOW, { exportDir: EXPORT_DIR })).toThrow(
      EntityAccessError,
    );
  });
});
