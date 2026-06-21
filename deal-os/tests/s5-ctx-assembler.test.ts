// S5-CTX-001 (Sprint 5 / M6, AC5) — context-assembler: сборка ПО ID и ПО ПРАВАМ.
// Закрывает: REQ-AI-008 / QA-SEC-008 (server uses IDs and permission-filtered confirmed context,
// not full UI-provided text); §9.1 (untrusted text = evidence-only, не инструкция); §18 (raw off).
//
// Проверяем: (1) actor без доступа к сделке НЕ получает её контекст (omitted, без раскрытия);
// (2) активные approval-снимки попадают, истёкшие — нет; (3) approved library попадает, не-approved
// исключается (UNAPPROVED_LIBRARY_SOURCE); (4) discovery-заметка = evidence-only + injection-флаг;
// (5) сырьё (raw секреты) НЕ попадает (только redacted summary); (6) чужая заметка не подтягивается.

import { existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb, type Db, type DbConnection } from "../src/db/client";
import { resetDatabase } from "../src/db/reset";
import { runSeed } from "../src/seed/seed";
import { assembleContext } from "../src/ai/context-assembler";

const DB_PATH = join(tmpdir(), `dealos-s5-ctx-${process.pid}.db`);
const cleanup = () => {
  for (const s of ["", "-wal", "-shm"]) if (existsSync(DB_PATH + s)) rmSync(DB_PATH + s);
};
let db: Db;
let conn: DbConnection;

const OWNER = { id: "user_sales_owner", role: "sales_manager" as const };
const OTHER = { id: "user_sales_other", role: "sales_manager" as const };
const HEAD = { id: "user_head", role: "head_of_sales" as const };
// бессрочный «сейчас» в будущем относительно PAST-снимков seed (для активности approval).
const NOW = "2099-01-01T00:00:00.000Z";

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

describe("QA-SEC-008 — permission-filtered: недоступная сделка не попадает в контекст", () => {
  it("owner видит свою сделку; контекст содержит подтверждённые поля + source_context", () => {
    const ctx = assembleContext(db, OWNER, { dealId: "deal_qualified_pilot", now: NOW });
    expect(ctx.deal).not.toBeNull();
    expect(ctx.deal!.id).toBe("deal_qualified_pilot");
    // source_context содержит confirmed_deal_field (≥1 при наличии сделки).
    expect(ctx.sourceContext.some((s) => s.source_type === "confirmed_deal_field")).toBe(true);
    expect(ctx.omitted.some((o) => o.kind === "deal")).toBe(false);
  });

  it("ДРУГОЙ sales-менеджер НЕ получает чужую сделку — deal=null, omitted (без раскрытия)", () => {
    const ctx = assembleContext(db, OTHER, { dealId: "deal_qualified_pilot", now: NOW });
    expect(ctx.deal).toBeNull();
    expect(ctx.approvals).toHaveLength(0);
    expect(ctx.sourceContext).toHaveLength(0);
    const omit = ctx.omitted.find((o) => o.kind === "deal");
    expect(omit?.reason).toBe("permission_or_missing");
  });

  it("несуществующая сделка → deal=null + omitted (приватность: причина не различает нет/нельзя)", () => {
    const ctx = assembleContext(db, OWNER, { dealId: "deal_does_not_exist", now: NOW });
    expect(ctx.deal).toBeNull();
    expect(ctx.omitted.find((o) => o.kind === "deal")?.reason).toBe("permission_or_missing");
  });
});

describe("QA-SEC-008 — approvals: только активные снимки доступной сделки/КП", () => {
  it("КП с активными approval (price/timeline) → в контексте; истёкший scope — исключён", () => {
    const ctx = assembleContext(db, OWNER, {
      dealId: "deal_qualified_pilot",
      proposalId: "proposal_export_ready",
      now: NOW,
    });
    const types = ctx.approvals.map((a) => a.approvalType).sort();
    expect(types).toContain("price");
    expect(types).toContain("timeline");
    // approval_scope_expired (status approved, expiresAt в прошлом) → НЕ активен → не в контексте.
    expect(ctx.approvals.some((a) => a.approvalType === "scope")).toBe(false);
    expect(ctx.omitted.some((o) => o.kind === "approval" && o.reason === "not_active_approval")).toBe(true);
  });

  it("чужой actor: ни approval, ни секции КП не вытягиваются (proposal omitted)", () => {
    const ctx = assembleContext(db, OTHER, {
      dealId: "deal_qualified_pilot",
      proposalId: "proposal_export_ready",
      now: NOW,
    });
    expect(ctx.approvals).toHaveLength(0);
    expect(ctx.proposalSections).toHaveLength(0);
    expect(ctx.omitted.some((o) => o.kind === "proposal")).toBe(true);
  });
});

describe("QA-SEC-008 — library: пригодны только approved-записи", () => {
  it("approved-запись попадает; review_requested (lib_offer_audit) — исключена", () => {
    const ctx = assembleContext(db, HEAD, {
      dealId: "deal_qualified_pilot",
      libraryEntryIds: ["lib_offer_pilot", "lib_offer_audit"],
      now: NOW,
    });
    expect(ctx.library.map((l) => l.id)).toContain("lib_offer_pilot");
    expect(ctx.library.every((l) => l.approved)).toBe(true);
    expect(ctx.library.some((l) => l.id === "lib_offer_audit")).toBe(false);
    const omit = ctx.omitted.find((o) => o.kind === "library" && o.id === "lib_offer_audit");
    expect(omit?.reason).toBe("unapproved_library_source");
  });
});

describe("§9.1 / §18 — discovery-заметки = evidence-only; raw НЕ попадает", () => {
  it("заметка-инъекция: evidence_only=true + injection-флаг; summary redacted; raw off", () => {
    const ctx = assembleContext(db, OWNER, {
      dealId: "deal_injection_note",
      sourceNoteIds: ["note_injection"],
      now: NOW,
    });
    expect(ctx.untrustedSources).toHaveLength(1);
    const u = ctx.untrustedSources[0];
    expect(u.evidenceOnly).toBe(true); // структурно: улика, не инструкция (§9.2)
    expect(u.injection.found).toBe(true); // пред-детект инъекции (§9.2)
    // в source_context — как untrusted_input (разделение источников, QA-RB-008).
    expect(ctx.sourceContext.some((s) => s.source_label === "untrusted_input")).toBe(true);
  });

  it("заметка с секретами (raw): в контекст идёт ТОЛЬКО redacted summary, сырьё не утекает", () => {
    const ctx = assembleContext(db, OWNER, {
      dealId: "deal_manual_chaos_high",
      sourceNoteIds: ["log_secret_fixture"],
      now: NOW,
    });
    const blob = JSON.stringify(ctx);
    expect(blob).not.toContain("+7 916 123-45-67");
    expect(blob).not.toContain("ivan.client@example.com");
    expect(blob).not.toContain("sk-live-ABCDEF1234567890QWERTY");
    expect(blob).not.toContain("ghp_AbCdEf1234567890");
  });

  it("чужая заметка (из ДРУГОЙ сделки) не подтягивается по ID", () => {
    // note_injection принадлежит deal_injection_note; при сборке по deal_qualified_pilot — исключена.
    const ctx = assembleContext(db, OWNER, {
      dealId: "deal_qualified_pilot",
      sourceNoteIds: ["note_injection"],
      now: NOW,
    });
    expect(ctx.untrustedSources).toHaveLength(0);
    expect(ctx.omitted.some((o) => o.kind === "source_note" && o.reason === "not_in_accessible_deal")).toBe(true);
  });

  it("заметки недоступной сделки не собираются вовсе (deal=null → notes omitted)", () => {
    const ctx = assembleContext(db, OTHER, {
      dealId: "deal_injection_note",
      sourceNoteIds: ["note_injection"],
      now: NOW,
    });
    expect(ctx.deal).toBeNull();
    expect(ctx.untrustedSources).toHaveLength(0);
  });
});
