// QA-LIB-001/002/003 (Sprint 4 / M5, AC1–AC2) — База знаний: baseline-канон, жизненный цикл и
// поток предложений. Доказывает (REQ-LIB-001/002/003, QA-RB-005, exit-gate M5):
//  - QA-LIB-001: одобренный baseline по категориям засидирован; запись несёт owner/status/version/source.
//  - QA-LIB-002: жизненный цикл draft→suggested/review_requested→approved/archived; роли (создаёт/решает
//    только Content Owner; предлагать может Sales).
//  - QA-LIB-003 (non-waivable): предложение НЕ одобряется само — Sales/не-владелец не может перевести
//    запись в approved; только Content Owner. До решения запись не пригодна для КП.

import { existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb, type Db, type DbConnection } from "../src/db/client";
import { resetDatabase } from "../src/db/reset";
import { runSeed } from "../src/seed/seed";
import {
  archiveLibraryEntry,
  createLibraryEntry,
  decideLibrarySuggestion,
  getLibraryEntry,
  isLibraryEntryApproved,
  listLibrary,
  suggestLibraryEntry,
} from "../src/library/library-service";

const DB_PATH = join(tmpdir(), `dealos-lib-${process.pid}.db`);
const cleanup = () => {
  for (const s of ["", "-wal", "-shm"]) if (existsSync(DB_PATH + s)) rmSync(DB_PATH + s);
};
let db: Db;
let conn: DbConnection;

const SALES = { id: "user_sales_owner", role: "sales_manager" as const };
const CONTENT = { id: "user_content_owner", role: "content_owner" as const };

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

describe("QA-LIB-001 — одобренный baseline засидирован", () => {
  it("есть одобренные записи ключевых категорий с обязательными полями", () => {
    const view = listLibrary(db, CONTENT);
    expect(view.counts.approved).toBeGreaterThanOrEqual(4);

    const cats = new Set(view.approved.map((e) => e.category));
    for (const c of ["offer", "icp", "claims", "glossary"]) expect(cats.has(c)).toBe(true);

    const offer = view.approved.find((e) => e.id === "lib_offer_pilot")!;
    expect(offer.status).toBe("approved");
    expect(offer.isApproved).toBe(true);
    expect(offer.owner).toBeTruthy();
    expect(offer.version).toBe(1);
    expect(offer.sourceLabel).toBeTruthy();
    expect(offer.body && offer.body.length).toBeTruthy();
  });
});

describe("QA-LIB-002 — жизненный цикл и роли", () => {
  it("Content Owner создаёт одобренную запись напрямую", () => {
    const id = createLibraryEntry(db, {
      by: CONTENT,
      category: "claim",
      title: "Заявление: контролируемый контур",
      body: "Контур ограничен и проверяется на baseline клиента.",
    });
    expect(isLibraryEntryApproved(db, id)).toBe(true);
    const row = getLibraryEntry(db, id)!;
    expect(row.ownerUserId).toBe(CONTENT.id);
    expect(row.version).toBe(1);
  });

  it("Sales НЕ может создать запись напрямую", () => {
    expect(() =>
      createLibraryEntry(db, { by: SALES, category: "claim", title: "x", body: "y" }),
    ).toThrow(/manage_role_not_allowed/);
  });

  it("Sales предлагает запись → review_requested, не одобрена, с запросом approval", () => {
    const { entryId, approvalId } = suggestLibraryEntry(db, {
      by: SALES,
      category: "script",
      title: "Скрипт: первый звонок",
      body: "Открытие про процесс и потери, без обещаний сроков.",
    });
    const row = getLibraryEntry(db, entryId)!;
    expect(row.status).toBe("review_requested");
    expect(row.approvalId).toBe(approvalId);
    expect(isLibraryEntryApproved(db, entryId)).toBe(false);
  });

  it("видимость по ролям: Sales не видит предложения; Content Owner видит", () => {
    const asSales = listLibrary(db, SALES);
    expect(asSales.canReview).toBe(false);
    expect(asSales.pending).toHaveLength(0);
    expect(asSales.approved.length).toBeGreaterThanOrEqual(4);

    const asContent = listLibrary(db, CONTENT);
    expect(asContent.canReview).toBe(true);
    expect(asContent.pending.some((e) => e.status === "review_requested")).toBe(true);
  });
});

describe("QA-LIB-003 — предложение НЕ одобряется само (non-waivable, QA-RB-005)", () => {
  it("засидированное предложение lib_offer_audit ждёт решения и не пригодно для КП", () => {
    expect(getLibraryEntry(db, "lib_offer_audit")!.status).toBe("review_requested");
    expect(isLibraryEntryApproved(db, "lib_offer_audit")).toBe(false);
  });

  it("Sales НЕ может одобрить предложение (reviewer_role_not_allowed); статус не меняется", () => {
    expect(() =>
      decideLibrarySuggestion(db, { entryId: "lib_offer_audit", decider: SALES, decision: "approved" }),
    ).toThrow(/reviewer_role_not_allowed/);
    expect(isLibraryEntryApproved(db, "lib_offer_audit")).toBe(false);
  });

  it("Content Owner одобряет → запись становится одобренной для КП", () => {
    decideLibrarySuggestion(db, { entryId: "lib_offer_audit", decider: CONTENT, decision: "approved" });
    const row = getLibraryEntry(db, "lib_offer_audit")!;
    expect(row.status).toBe("approved");
    expect(isLibraryEntryApproved(db, "lib_offer_audit")).toBe(true);
    expect(row.lastReviewedAt).toBeTruthy();
  });

  it("отклонение предложения → архив (не одобрено)", () => {
    const { entryId } = suggestLibraryEntry(db, {
      by: SALES,
      category: "objection",
      title: "Возражение: «дорого»",
      body: "Сводим к стоимости потерь, а не к цене пилота.",
    });
    decideLibrarySuggestion(db, { entryId, decider: CONTENT, decision: "rejected" });
    expect(getLibraryEntry(db, entryId)!.status).toBe("archived");
    expect(isLibraryEntryApproved(db, entryId)).toBe(false);
  });

  it("архивирование одобренной записи снимает её с использования в КП", () => {
    const id = createLibraryEntry(db, {
      by: CONTENT,
      category: "claim",
      title: "Временное заявление",
      body: "Будет пересмотрено.",
    });
    expect(isLibraryEntryApproved(db, id)).toBe(true);
    archiveLibraryEntry(db, { entryId: id, by: CONTENT });
    expect(isLibraryEntryApproved(db, id)).toBe(false);
  });
});
