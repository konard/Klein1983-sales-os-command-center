// S6-HAND-001/002 (Sprint 6 / M7) — Handoff модель + сервис: completeness, гейт ready (REQ-HAND-002),
// мутации через commitWrite (audit+analytics). Источник: Functional REQ-HAND-001/002, QA-HAND-001/002, R-014.

import { existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { createDb, type Db, type DbConnection } from "../src/db/client";
import { resetDatabase } from "../src/db/reset";
import { runSeed } from "../src/seed/seed";
import { auditLogs, analyticsEvents } from "../src/db/schema";
import {
  completenessScore,
  evaluateHandoff,
  gateBlockers,
  type HandoffFields,
} from "../src/handoff/handoff-model";
import {
  buildHandoffContext,
  ensureHandoff,
  markHandoffReady,
  updateHandoff,
} from "../src/handoff/handoff-service";

const DB_PATH = join(tmpdir(), `dealos-s6handoff-${process.pid}.db`);
const cleanup = () => {
  for (const s of ["", "-wal", "-shm"]) if (existsSync(DB_PATH + s)) rmSync(DB_PATH + s);
};
let db: Db;
let conn: DbConnection;

const OWNER = { id: "user_sales_owner", role: "sales_manager" as const };
const HEAD = { id: "user_head", role: "head_of_sales" as const };
const OTHER = { id: "user_sales_other", role: "sales_manager" as const };
const WON = "deal_won_handoff_ready";
const EMPTY = "deal_empty_ai_request"; // владелец тот же (user_sales_owner), передачи нет

function fresh() {
  conn?.close();
  cleanup();
  resetDatabase(DB_PATH);
  const c = createDb(DB_PATH);
  db = c.db;
  conn = c.conn;
  runSeed(db);
}

beforeAll(fresh);
beforeEach(fresh);
afterAll(() => {
  conn?.close();
  cleanup();
});

function auditCount(action: string, entityId: string) {
  return db.select().from(auditLogs).where(and(eq(auditLogs.action, action), eq(auditLogs.entityId, entityId))).all().length;
}
function eventCount(name: string) {
  return db.select().from(analyticsEvents).where(eq(analyticsEvents.eventName, name)).all().length;
}

const COMPLETE: HandoffFields = {
  businessProblem: "Заявки теряются",
  desiredResult: "Не терять заявки",
  currentProcess: "WhatsApp → Excel вручную",
  whereProcessBreaks: "Ручной перенос",
  usersJson: JSON.stringify(["Менеджеры"]),
  toolsJson: JSON.stringify(["WhatsApp", "Excel"]),
  integrations: "Нет",
  dataNotes: "Контакты клиентов",
  securityLegalNotes: "PII не уходит вовне",
  timeline: "4 недели",
  budgetStatus: "Подтверждён",
  promised: "Сбор заявок + черновик ответа",
  mustNotBePromised: "Не обещаем автоотправку",
  risksUnknownsJson: JSON.stringify(["Объём в пике"]),
  agreedNextStep: "Kick-off",
  materialsSentJson: JSON.stringify(["КП"]),
};

describe("S6-HAND-001 — модель: completeness + гейт", () => {
  it("полная передача → 100% и нет блокеров (можно ready)", () => {
    const ev = evaluateHandoff(COMPLETE);
    expect(ev.score).toBe(100);
    expect(ev.canMarkReady).toBe(true);
    expect(ev.blockers).toHaveLength(0);
  });

  it("пустая передача → блокеры по всем гейт-разделам (R-014)", () => {
    const ev = evaluateHandoff({});
    expect(ev.canMarkReady).toBe(false);
    const fields = ev.blockers.map((b) => b.field);
    expect(fields).toEqual(
      expect.arrayContaining(["promised", "mustNotBePromised", "currentProcess", "risksUnknownsJson", "dataSecurity"]),
    );
  });

  it("блокер несёт читаемую причину и путь разблокировки (UX)", () => {
    const b = gateBlockers({}).find((x) => x.field === "promised")!;
    expect(b.label).toMatch(/обещан/i);
    expect(b.reason.length).toBeGreaterThan(0);
    expect(b.unblockPath.length).toBeGreaterThan(0);
  });

  it("гейт проверяет НЕТРИВИАЛЬНОСТЬ, не только присутствие (пустая строка не считается)", () => {
    const ev = evaluateHandoff({ ...COMPLETE, promised: "  " });
    expect(ev.canMarkReady).toBe(false);
    expect(ev.blockers.map((b) => b.field)).toContain("promised");
  });

  it("риски: пустой массив не проходит, непустой проходит", () => {
    expect(gateBlockers({ ...COMPLETE, risksUnknownsJson: "[]" }).map((b) => b.field)).toContain("risksUnknownsJson");
    expect(gateBlockers({ ...COMPLETE, risksUnknownsJson: '["риск"]' }).map((b) => b.field)).not.toContain("risksUnknownsJson");
  });

  it("data/security: нужны ОБА (только данные без безопасности — блок)", () => {
    expect(gateBlockers({ ...COMPLETE, securityLegalNotes: "" }).map((b) => b.field)).toContain("dataSecurity");
  });

  it("частичное заполнение → промежуточный score < 100", () => {
    const score = completenessScore({ businessProblem: "Проблема", desiredResult: "Результат" });
    expect(score).toBeGreaterThan(0);
    expect(score).toBeLessThan(100);
  });
});

describe("S6-HAND-001/002 — сервис: гейт ready + аудит", () => {
  it("seed: deal_won_handoff_ready уже ready (полная передача из фикстуры)", () => {
    const ctx = buildHandoffContext(db, OWNER, WON);
    expect(ctx.handoff.status).toBe("ready");
    expect(ctx.evaluation.canMarkReady).toBe(true);
  });

  it("ensureHandoff создаёт draft для сделки без передачи (+audit)", () => {
    const h = ensureHandoff(db, OWNER, EMPTY);
    expect(h.status).toBe("draft");
    expect(auditCount("handoff.create", h.id)).toBe(1);
  });

  it("markReady на ПУСТОЙ передаче → blocked + ready НЕ ставится (R-014)", () => {
    ensureHandoff(db, OWNER, EMPTY);
    const res = markHandoffReady(db, OWNER, EMPTY);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.evaluation.blockers.length).toBeGreaterThan(0);
    // событие handoff_marked_ready НЕ записано
    expect(eventCount("handoff_marked_ready")).toBe(0);
  });

  it("заполнили все гейт-поля → markReady проходит (+событие handoff_marked_ready)", () => {
    updateHandoff(db, OWNER, EMPTY, COMPLETE);
    const res = markHandoffReady(db, OWNER, EMPTY);
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.status).toBe("ready");
    expect(eventCount("handoff_marked_ready")).toBe(1);
  });

  it("правка ready-передачи откатывает её в draft (явно, не тихо)", () => {
    // WON стартует ready; стираем гейт-поле → статус должен уйти в draft
    const res = updateHandoff(db, OWNER, WON, { promised: "" });
    expect(res.status).toBe("draft");
    expect(res.evaluation.canMarkReady).toBe(false);
  });

  it("leadership (head) тоже может редактировать передачу чужой сделки", () => {
    const h = ensureHandoff(db, HEAD, EMPTY);
    expect(h.status).toBe("draft");
  });

  it("чужой sales (не владелец) → отказ доступа", () => {
    expect(() => ensureHandoff(db, OTHER, WON)).toThrow();
  });
});
