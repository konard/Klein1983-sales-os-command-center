// QA-PROP-LIB-004 (Sprint 3 / Ф3 → Sprint 4 / M5) — approved-source guard для чувствительных заявлений КП.
// Доказывает (REQ-LIB-004): чувствительное заявление КП берётся ТОЛЬКО из записи library_entries
// со status='approved'. Неодобренный/несуществующий/архивный источник → секция blocked с причиной
// UNAPPROVED_LIBRARY_SOURCE. С M5 источник одобренности — таблица library_entries (S4-LIB-003),
// а не прежние заглушки; снятие одобрения — архивирование записи владельцем контента.

import { existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb, type Db, type DbConnection } from "../src/db/client";
import { resetDatabase } from "../src/db/reset";
import { runSeed } from "../src/seed/seed";
import { archiveLibraryEntry, isLibraryEntryApproved } from "../src/library/library-service";
import {
  buildProposalSections,
  checkLibrarySources,
  UNAPPROVED_LIBRARY_SOURCE,
} from "../src/proposal/proposal-sections";

const DB_PATH = join(tmpdir(), `dealos-prop-lib-${process.pid}.db`);
const cleanup = () => {
  for (const s of ["", "-wal", "-shm"]) if (existsSync(DB_PATH + s)) rmSync(DB_PATH + s);
};
let db: Db;
let conn: DbConnection;

const OWNER = { id: "user_sales_owner", role: "sales_manager" as const };
const CONTENT = { id: "user_content_owner", role: "content_owner" as const };
const NOW = "2026-06-04T10:00:00.000Z";

const firstStep = (pid: string) =>
  buildProposalSections(db, OWNER, pid, NOW).sections.find((s) => s.sectionKey === "first_step")!;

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

describe("AC11 — предикат одобренности library-записи", () => {
  it("засидированная одобренная запись одобрена; несуществующая — нет", () => {
    expect(isLibraryEntryApproved(db, "lib_offer_pilot")).toBe(true);
    expect(isLibraryEntryApproved(db, "lib_does_not_exist")).toBe(false);
  });

  it("предложенная (review_requested) запись НЕ одобрена для КП", () => {
    expect(isLibraryEntryApproved(db, "lib_offer_audit")).toBe(false);
  });

  it("checkLibrarySources: смешанный список → перечисляет НЕодобренные", () => {
    const r = checkLibrarySources(db, ["lib_offer_pilot", "lib_unknown"]);
    expect(r.ok).toBe(false);
    expect(r.unapproved).toEqual(["lib_unknown"]);
  });
});

describe("AC11 — секция с чувствительным заявлением", () => {
  it("одобренный offer-источник → секция first_step готова", () => {
    const s = firstStep("proposal_export_ready");
    expect(s.status).toBe("ready");
    expect(s.libraryRefs).toContain("lib_offer_pilot");
  });

  it("архивировали запись библиотеки → секция blocked с UNAPPROVED_LIBRARY_SOURCE", () => {
    // Content Owner снимает одобрение записи оффера (архив → status != approved).
    archiveLibraryEntry(db, { entryId: "lib_offer_pilot", by: CONTENT, reason: "пересмотр формулировки" });
    expect(isLibraryEntryApproved(db, "lib_offer_pilot")).toBe(false);

    const s = firstStep("proposal_export_ready");
    expect(s.status).toBe("blocked");
    expect(s.blockedReason).toBe(UNAPPROVED_LIBRARY_SOURCE);
  });
});
