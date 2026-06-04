// QA-PROP-LIB-004 (Sprint 3 / Ф3, AC11) — approved-source guard для чувствительных заявлений КП.
// Доказывает (REQ-LIB-004, D-032): чувствительное заявление КП берётся ТОЛЬКО из АКТИВНОЙ approved
// library-записи. Неодобренный/несуществующий/отозванный источник → секция blocked с причиной
// UNAPPROVED_LIBRARY_SOURCE. Полный модуль Knowledge Library = M5 (здесь — seeded заглушки).

import { existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb, type Db, type DbConnection } from "../src/db/client";
import { resetDatabase } from "../src/db/reset";
import { runSeed } from "../src/seed/seed";
import { revokeApproval } from "../src/approvals/approval-service";
import { isLibraryEntryApproved } from "../src/library/library-stubs";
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
  it("засидированная заглушка одобрена; несуществующая — нет", () => {
    expect(isLibraryEntryApproved(db, "lib_offer_pilot", NOW)).toBe(true);
    expect(isLibraryEntryApproved(db, "lib_does_not_exist", NOW)).toBe(false);
  });

  it("checkLibrarySources: смешанный список → перечисляет НЕодобренные", () => {
    const r = checkLibrarySources(db, ["lib_offer_pilot", "lib_unknown"], NOW);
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

  it("отозвали approval библиотеки → секция blocked с UNAPPROVED_LIBRARY_SOURCE", () => {
    // Content Owner отзывает одобрение заглушки оффера (станет неактивной для guard).
    revokeApproval(db, { approvalId: "lib_offer_pilot", by: CONTENT, reason: "пересмотр формулировки" });
    expect(isLibraryEntryApproved(db, "lib_offer_pilot", NOW)).toBe(false);

    const s = firstStep("proposal_export_ready");
    expect(s.status).toBe("blocked");
    expect(s.blockedReason).toBe(UNAPPROVED_LIBRARY_SOURCE);
  });
});
