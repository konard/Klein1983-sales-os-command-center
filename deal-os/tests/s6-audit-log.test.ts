// S6-HARD-001 (Sprint 6 / M7) — журнал аудита/ИИ: права доступа (REQ-SEC-006), отредактированные
// сводки (QA-AUDIT-006, QA-RB-006), реальные записи Ф1/Ф2 (handoff.mark_ready, coaching_task.assign),
// Delivery → приватные логи закрыты. Источник: Functional REQ-SEC-006, QA Test Plan QA-AUDIT-006/QA-RB-006.

import { existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createDb, type Db, type DbConnection } from "../src/db/client";
import { resetDatabase } from "../src/db/reset";
import { runSeed } from "../src/seed/seed";
import { auditLogs, aiActionLogs } from "../src/db/schema";
import { buildAuditLogView } from "../src/audit/audit-log-service";
import { auditScopeFor, toSafeAiEntry, toSafeAuditEntry } from "../src/audit/audit-log-model";
import { managerAssignCoaching } from "../src/coaching/coaching-service";
import { ensureHandoff, markHandoffReady, updateHandoff } from "../src/handoff/handoff-service";

const DB_PATH = join(tmpdir(), `dealos-s6audit-${process.pid}.db`);
const cleanup = () => {
  for (const s of ["", "-wal", "-shm"]) if (existsSync(DB_PATH + s)) rmSync(DB_PATH + s);
};
let db: Db;
let conn: DbConnection;

const HEAD = { id: "user_head", name: "Head", role: "head_of_sales" as const, onboardingCompleted: true };
const OWNER = { id: "user_sales_owner", name: "Owner", role: "sales_manager" as const, onboardingCompleted: true };
const DELIVERY = { id: "user_delivery", name: "Delivery", role: "delivery" as const, onboardingCompleted: true };
const CONTENT = { id: "user_content_owner", name: "Content", role: "content_owner" as const, onboardingCompleted: true };
const ADMIN = { id: "user_admin", name: "Admin", role: "admin" as const, onboardingCompleted: true };

const EMPTY = "deal_empty_ai_request"; // владелец user_sales_owner, передачи нет

const COMPLETE = {
  businessProblem: "Заявки теряются",
  desiredResult: "Не терять заявки",
  currentProcess: "WhatsApp → Excel вручную",
  whereProcessBreaks: "Ручной перенос",
  usersJson: JSON.stringify(["Менеджеры"]),
  toolsJson: JSON.stringify(["WhatsApp"]),
  integrations: "Нет",
  dataNotes: "Контакты клиентов",
  securityLegalNotes: "PII не уходит вовне",
  timeline: "4 недели",
  budgetStatus: "Подтверждён",
  promised: "Сбор заявок",
  mustNotBePromised: "Не обещаем автоотправку",
  risksUnknownsJson: JSON.stringify(["Объём в пике"]),
  agreedNextStep: "Kick-off",
  materialsSentJson: JSON.stringify(["КП"]),
};

/** Засеять реальные записи Ф1/Ф2 через сервисы (commitWrite → audit). */
function seedRealLogs() {
  // Ф2: коуч-задача от руководителя (actor = user_head) → action coaching_task.assign.
  managerAssignCoaching(db, HEAD, {
    assignedToUserId: "user_sales_owner",
    taskType: "deal_risk",
    title: "Отработать квалификацию",
    reviewId: EMPTY,
  });
  // Ф1: передача → ready (actor = user_sales_owner) → action handoff.mark_ready.
  ensureHandoff(db, OWNER, EMPTY);
  updateHandoff(db, OWNER, EMPTY, COMPLETE);
  markHandoffReady(db, OWNER, EMPTY);
}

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

describe("S6-HARD-001 — объём по правам (REQ-SEC-006)", () => {
  it("auditScopeFor: leadership/admin=all, sales=own, content=library, delivery=none", () => {
    expect(auditScopeFor("head_of_sales")).toBe("all");
    expect(auditScopeFor("founder")).toBe("all");
    expect(auditScopeFor("admin")).toBe("all");
    expect(auditScopeFor("sales_manager")).toBe("own");
    expect(auditScopeFor("experienced_sales_manager")).toBe("own");
    expect(auditScopeFor("content_owner")).toBe("library");
    expect(auditScopeFor("delivery")).toBe("none");
  });

  it("Delivery → приватные логи закрыты (accessible:false, нет записей) — QA-RB-006", () => {
    seedRealLogs();
    const view = buildAuditLogView(db, DELIVERY);
    expect(view.accessible).toBe(false);
    expect(view.auditEntries).toHaveLength(0);
    expect(view.aiEntries).toHaveLength(0);
    expect(view.message).toBeTruthy();
  });

  it("head (all) видит реальные записи Ф1/Ф2: handoff.mark_ready + coaching_task.assign", () => {
    seedRealLogs();
    const view = buildAuditLogView(db, HEAD);
    expect(view.accessible).toBe(true);
    const actions = view.auditEntries.map((e) => e.action);
    expect(actions).toContain("handoff.mark_ready");
    expect(actions).toContain("coaching_task.assign");
  });

  it("admin (all) тоже видит обе реальные записи", () => {
    seedRealLogs();
    const actions = buildAuditLogView(db, ADMIN).auditEntries.map((e) => e.action);
    expect(actions).toContain("handoff.mark_ready");
    expect(actions).toContain("coaching_task.assign");
  });

  it("sales (own) видит СВОИ записи (handoff владельца), НЕ чужие (coaching руководителя)", () => {
    seedRealLogs();
    const view = buildAuditLogView(db, OWNER);
    expect(view.accessible).toBe(true);
    const actions = view.auditEntries.map((e) => e.action);
    expect(actions).toContain("handoff.mark_ready"); // actor = owner
    expect(actions).not.toContain("coaching_task.assign"); // actor = head
  });

  it("content_owner (library) НЕ видит handoff/coaching (не Базы знаний)", () => {
    seedRealLogs();
    const actions = buildAuditLogView(db, CONTENT).auditEntries.map((e) => e.action);
    expect(actions).not.toContain("handoff.mark_ready");
    expect(actions).not.toContain("coaching_task.assign");
  });
});

describe("S6-HARD-001 — редакция в UI-проекции (QA-AUDIT-006, QA-RB-006)", () => {
  it("сырой секрет в audit-строке маскируется в проекции (defense-in-depth)", () => {
    const id = randomUUID();
    db.insert(auditLogs)
      .values({
        id,
        actorUserId: "user_head",
        actorType: "user",
        action: "test.raw",
        entityType: "deal",
        entityId: "deal_x",
        newValueSummary: "ключ sk-ABCDEF0123456789 и почта boss@acme.com",
        privacyClass: "client_confidential",
      })
      .run();
    const view = buildAuditLogView(db, HEAD);
    const row = view.auditEntries.find((e) => e.id === id)!;
    expect(row.newValueSummary).not.toContain("sk-ABCDEF0123456789");
    expect(row.newValueSummary).not.toContain("boss@acme.com");
    expect(row.newValueSummary).toContain("redacted");
  });

  it("ai-проекция НЕ содержит поля сырого ввода (только outputSummary/статус/риск/сущность)", () => {
    const id = randomUUID();
    db.insert(aiActionLogs)
      .values({
        id,
        actionType: "review_call",
        userId: "user_head",
        entityType: "deal",
        entityId: "deal_x",
        status: "blocked",
        inputSummary: "сырой промпт с секретом sk-SECRET999999999999",
        outputSummary: "вывод с почтой boss@acme.com",
        blockedReason: "unsafe",
        confidence: 80,
        riskFlagsJson: JSON.stringify([{ code: "x" }, { code: "y" }]),
        humanReviewRequired: 1,
      })
      .run();
    const entry = toSafeAiEntry({
      id,
      createdAt: "2026-06-05",
      actionType: "review_call",
      status: "blocked",
      entityType: "deal",
      entityId: "deal_x",
      outputSummary: "вывод с почтой boss@acme.com",
      blockedReason: "unsafe",
      confidence: 80,
      riskFlagsJson: JSON.stringify([{ code: "x" }, { code: "y" }]),
      humanReviewRequired: 1,
    });
    // тип SafeAiEntry не содержит поля inputSummary/inputHash вообще
    expect(Object.keys(entry)).not.toContain("inputSummary");
    expect(entry.outputSummary).not.toContain("boss@acme.com");
    expect(entry.riskFlagCount).toBe(2);

    const view = buildAuditLogView(db, HEAD);
    const ai = view.aiEntries.find((e) => e.id === id)!;
    expect(JSON.stringify(ai)).not.toContain("sk-SECRET999999999999");
    expect(JSON.stringify(ai)).not.toContain("boss@acme.com");
  });

  it("toSafeAuditEntry не переносит сырьё (структурно: только безопасные поля)", () => {
    const entry = toSafeAuditEntry({
      id: "a1",
      createdAt: "2026-06-05",
      actorType: "user",
      actorUserId: "user_head",
      action: "handoff.mark_ready",
      entityType: "handoff",
      entityId: "h1",
      oldValueSummary: null,
      newValueSummary: "статус → ready",
      reason: null,
      privacyClass: "client_confidential",
    });
    expect(Object.keys(entry)).not.toContain("requestId");
    expect(Object.keys(entry)).not.toContain("inputHash");
  });
});
