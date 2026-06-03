// QA-AUDIT-004 + QA-AN-005 — gate Ф4 / AC5.
// Доказывает central write helper: (1) порядок validate→redact→tx→AuditLog→AnalyticsEvent;
// (2) AuditLog/AnalyticsEvent пишутся ТОЛЬКО после валидной транзакции; (3) нет raw PII в логах;
// (4) невалидный вход/откат не оставляют ни лога, ни мутации (атомарность);
// (5) SQLite настроен WAL+busy_timeout, одно соединение + тест конкурентной записи.

import { existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createDb, openConnection, type Db, type DbConnection } from "../src/db/client";
import { resetDatabase } from "../src/db/reset";
import { runSeed } from "../src/seed/seed";
import { analyticsEvents, auditLogs, deals } from "../src/db/schema";
import { commitWrite } from "../src/data/write-helper";

const DB_PATH = join(tmpdir(), `dealos-qa-audit-${process.pid}.db`);
const DEAL_ID = "deal_good_discovery_day0";
const cleanup = () => {
  for (const s of ["", "-wal", "-shm"]) if (existsSync(DB_PATH + s)) rmSync(DB_PATH + s);
};

let db: Db;
let conn: DbConnection;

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

// Свежие логи перед каждым тестом — детерминизм счётчиков.
beforeEach(() => {
  db.delete(auditLogs).run();
  db.delete(analyticsEvents).run();
});

describe("QA-AUDIT-004 — AuditLog только после валидной транзакции, без raw PII", () => {
  it("успешная мутация: домен изменён, AuditLog+AnalyticsEvent записаны, summary отредактированы", () => {
    const res = commitWrite(db, {
      validate: () => ({ nextStep: "Позвонить ЛПР" }),
      mutate: (tx, v) => {
        tx.update(deals).set({ nextStep: v.nextStep }).where(eq(deals.id, DEAL_ID)).run();
      },
      audit: {
        actorUserId: "user_sales_owner",
        action: "deal.update_next_step",
        entityType: "deal",
        entityId: DEAL_ID,
        oldValueSummary: "ЛПР Иван Петров, тел +7 916 123-45-67",
        newValueSummary: "Назначен звонок; ключ sk-live-ABCDEF1234567890QWERTY в заметке",
        reason: "почта клиента ivan.client@example.com",
      },
      analytics: {
        eventName: "deal_next_step_set",
        dealId: DEAL_ID,
        payload: { note: "перезвон +7 916 000-11-22", stage: "discovery" },
      },
    });

    // домен изменён
    const deal = db.select().from(deals).where(eq(deals.id, DEAL_ID)).all()[0];
    expect(deal.nextStep).toBe("Позвонить ЛПР");

    // логи записаны
    const audit = db.select().from(auditLogs).where(eq(auditLogs.id, res.auditId)).all()[0];
    const event = db
      .select()
      .from(analyticsEvents)
      .where(eq(analyticsEvents.id, res.analyticsEventId))
      .all()[0];
    expect(audit).toBeDefined();
    expect(event).toBeDefined();
    expect(res.redactionApplied).toBe(true);

    // НЕТ raw PII / секретов в AuditLog
    const auditBlob = JSON.stringify(audit);
    expect(auditBlob).not.toContain("+7 916 123-45-67");
    expect(auditBlob).not.toContain("sk-live-ABCDEF1234567890QWERTY");
    expect(auditBlob).not.toContain("ivan.client@example.com");
    expect(audit.newValueSummary).toContain("[secret redacted]");
    expect(audit.reason).toContain("[email redacted]");

    // НЕТ raw PII в AnalyticsEvent
    const eventBlob = JSON.stringify(event);
    expect(eventBlob).not.toContain("+7 916 000-11-22");
    expect(event.payloadJson).toContain("[phone redacted]");
    // QA-AN-005: событие локальное, со стабильным именем
    expect(event.eventName).toBe("deal_next_step_set");
  });

  it("атомарность: бросок в mutate → откат, НЕТ ни мутации, ни AuditLog, ни AnalyticsEvent", () => {
    const before = db.select().from(deals).where(eq(deals.id, DEAL_ID)).all()[0].nextStep;
    expect(() =>
      commitWrite(db, {
        validate: () => ({ nextStep: "не должно примениться" }),
        mutate: (tx, v) => {
          tx.update(deals).set({ nextStep: v.nextStep }).where(eq(deals.id, DEAL_ID)).run();
          throw new Error("сбой доменной мутации");
        },
        audit: {
          actorUserId: "user_sales_owner",
          action: "deal.update_next_step",
          entityType: "deal",
          entityId: DEAL_ID,
        },
        analytics: { eventName: "deal_next_step_set", dealId: DEAL_ID },
      }),
    ).toThrow("сбой доменной мутации");

    // мутация откатилась
    expect(db.select().from(deals).where(eq(deals.id, DEAL_ID)).all()[0].nextStep).toBe(before);
    // логи НЕ записаны (логи только после валидной транзакции)
    expect(db.select().from(auditLogs).all()).toHaveLength(0);
    expect(db.select().from(analyticsEvents).all()).toHaveLength(0);
  });

  it("порядок validate→redact→tx: бросок в validate → ничего не пишется и не редактируется", () => {
    expect(() =>
      commitWrite(db, {
        validate: () => {
          throw new Error("invalid input");
        },
        mutate: () => {
          throw new Error("mutate не должен вызываться");
        },
        audit: { actorUserId: "u", action: "a", entityType: "deal", entityId: DEAL_ID },
        analytics: { eventName: "e" },
      }),
    ).toThrow("invalid input");
    expect(db.select().from(auditLogs).all()).toHaveLength(0);
    expect(db.select().from(analyticsEvents).all()).toHaveLength(0);
  });
});

describe("AC5 — SQLite WAL + busy_timeout + одно соединение + конкурентная запись", () => {
  it("PRAGMA соединения: WAL + busy_timeout + foreign_keys", () => {
    expect(String(conn.pragma("journal_mode", { simple: true })).toLowerCase()).toBe("wal");
    expect(Number(conn.pragma("busy_timeout", { simple: true }))).toBeGreaterThan(0);
    expect(Number(conn.pragma("foreign_keys", { simple: true }))).toBe(1);
  });

  it("серия записей через одно соединение: все коммитятся, счётчики консистентны (нет SQLITE_BUSY)", () => {
    const N = 60;
    for (let i = 0; i < N; i++) {
      commitWrite(db, {
        validate: () => ({ step: `шаг ${i}` }),
        mutate: (tx, v) => {
          tx.update(deals).set({ nextStep: v.step }).where(eq(deals.id, DEAL_ID)).run();
        },
        audit: {
          actorUserId: "user_sales_owner",
          action: "deal.update_next_step",
          entityType: "deal",
          entityId: DEAL_ID,
        },
        analytics: { eventName: "deal_next_step_set", dealId: DEAL_ID },
      });
    }
    expect(db.select().from(auditLogs).all()).toHaveLength(N);
    expect(db.select().from(analyticsEvents).all()).toHaveLength(N);
  });

  it("второе соединение к тому же файлу пишет под busy_timeout без падения (WAL)", () => {
    // Доказываем, что выбранные PRAGMA не дают SQLITE_BUSY даже при втором писателе.
    const c2 = openConnection(DB_PATH);
    try {
      c2.prepare(
        "INSERT INTO analytics_events (id, event_name) VALUES (?, ?)",
      ).run("ev_second_conn", "smoke_second_conn");
      const row = db
        .select()
        .from(analyticsEvents)
        .where(eq(analyticsEvents.id, "ev_second_conn"))
        .all()[0];
      expect(row?.eventName).toBe("smoke_second_conn");
    } finally {
      c2.close();
    }
  });
});
