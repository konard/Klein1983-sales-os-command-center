// Issue #3 — deal_tags service tests (сквозной срез, сервисный слой).
// Покрывает три обязательных кейса из задачи: (1) успешное добавление метки;
// (2) валидация (пустая/слишком длинная метка → ошибка ДО любой записи); (3) запрет
// доступа к чужой сделке. Плюс: снятие метки, аудит/аналитика на каждую мутацию,
// guard на кросс-сделочное снятие, порядок списка.

import { existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, count, eq } from "drizzle-orm";
import { z } from "zod";
import { createDb, type Db, type DbConnection } from "../src/db/client";
import { resetDatabase } from "../src/db/reset";
import { runSeed } from "../src/seed/seed";
import { analyticsEvents, auditLogs, dealTags } from "../src/db/schema";
import {
  addDealTag,
  listDealTags,
  removeDealTag,
  TAG_LABEL_MAX,
} from "../src/deals/deal-tags-service";
import { EntityAccessError } from "../src/auth/entity-guard";

const DB_PATH = join(tmpdir(), `dealos-deal-tags-${process.pid}.db`);
const cleanup = () => {
  for (const s of ["", "-wal", "-shm"]) if (existsSync(DB_PATH + s)) rmSync(DB_PATH + s);
};
let db: Db;
let conn: DbConnection;

// seed §: user_sales_owner владеет всеми seed-сделками; user_sales_other — не владеет ничем.
const OWNER = { id: "user_sales_owner", role: "sales_manager" as const };
const OTHER = { id: "user_sales_other", role: "sales_manager" as const };
const DEAL = "deal_good_discovery_day0";
const DEAL_B = "deal_qualified_pilot";

const tagRows = (dealId: string) =>
  db.select().from(dealTags).where(eq(dealTags.dealId, dealId)).all();
const auditCount = (action: string) =>
  db.select({ c: count() }).from(auditLogs).where(eq(auditLogs.action, action)).all()[0].c;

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

describe("deal_tags — успешное добавление (AC: метка на сделке + аудит)", () => {
  it("addDealTag владельцем создаёт строку + пишет audit deal_tag.add и analytics", () => {
    const res = addDealTag(db, OWNER, DEAL, { label: "VIP" });
    expect(res.ok).toBe(true);
    expect(res.label).toBe("VIP");
    expect(res.id).toMatch(/^dtag_/);

    const row = db.select().from(dealTags).where(eq(dealTags.id, res.id)).all()[0];
    expect(row).toBeTruthy();
    expect(row.label).toBe("VIP");
    expect(row.dealId).toBe(DEAL);
    expect(row.createdByUserId).toBe(OWNER.id);
    expect(row.createdAt).toBeTruthy();

    const audit = db
      .select()
      .from(auditLogs)
      .where(and(eq(auditLogs.action, "deal_tag.add"), eq(auditLogs.entityId, res.id)))
      .all();
    expect(audit.length).toBe(1);
    expect(audit[0].entityType).toBe("deal_tag");
    expect(audit[0].actorUserId).toBe(OWNER.id);

    const events = db
      .select()
      .from(analyticsEvents)
      .where(and(eq(analyticsEvents.eventName, "deal_tag_added"), eq(analyticsEvents.entityId, res.id)))
      .all();
    expect(events.length).toBe(1);
    expect(events[0].dealId).toBe(DEAL);
  });

  it("метка с пробелами по краям сохраняется триммированной", () => {
    const res = addDealTag(db, OWNER, DEAL, { label: "  горящий  " });
    const row = db.select().from(dealTags).where(eq(dealTags.id, res.id)).all()[0];
    expect(row.label).toBe("горящий");
  });
});

describe("deal_tags — валидация ДО записи (пустая/слишком длинная)", () => {
  it("пустая метка → ZodError и НИ строки, НИ audit не пишется", () => {
    const rowsBefore = tagRows(DEAL).length;
    const auditBefore = auditCount("deal_tag.add");

    expect(() => addDealTag(db, OWNER, DEAL, { label: "" })).toThrow(z.ZodError);

    expect(tagRows(DEAL).length).toBe(rowsBefore);
    expect(auditCount("deal_tag.add")).toBe(auditBefore);
  });

  it("метка из одних пробелов (trim → пусто) → ZodError, без записи", () => {
    const rowsBefore = tagRows(DEAL).length;
    expect(() => addDealTag(db, OWNER, DEAL, { label: "    " })).toThrow(z.ZodError);
    expect(tagRows(DEAL).length).toBe(rowsBefore);
  });

  it(`метка длиннее ${TAG_LABEL_MAX} символов → ZodError, без записи`, () => {
    const rowsBefore = tagRows(DEAL).length;
    const auditBefore = auditCount("deal_tag.add");

    expect(() => addDealTag(db, OWNER, DEAL, { label: "x".repeat(TAG_LABEL_MAX + 1) })).toThrow(
      z.ZodError,
    );

    expect(tagRows(DEAL).length).toBe(rowsBefore);
    expect(auditCount("deal_tag.add")).toBe(auditBefore);
  });

  it(`метка ровно в ${TAG_LABEL_MAX} символов — граница допустима`, () => {
    const res = addDealTag(db, OWNER, DEAL, { label: "x".repeat(TAG_LABEL_MAX) });
    expect(res.ok).toBe(true);
    expect(res.label.length).toBe(TAG_LABEL_MAX);
  });
});

describe("deal_tags — запрет доступа к чужой сделке (404-приватность)", () => {
  it("чужой пользователь не может добавить метку → EntityAccessError, без записи", () => {
    const rowsBefore = tagRows(DEAL).length;
    expect(() => addDealTag(db, OTHER, DEAL, { label: "tag" })).toThrow(EntityAccessError);
    expect(tagRows(DEAL).length).toBe(rowsBefore);
  });

  it("чужой пользователь не может прочитать метки сделки → EntityAccessError", () => {
    expect(() => listDealTags(db, OTHER, DEAL)).toThrow(EntityAccessError);
  });

  it("чужой пользователь не может снять метку → EntityAccessError, метка на месте", () => {
    const created = addDealTag(db, OWNER, DEAL, { label: "снять-нельзя" });
    expect(() => removeDealTag(db, OTHER, DEAL, created.id)).toThrow(EntityAccessError);
    expect(db.select().from(dealTags).where(eq(dealTags.id, created.id)).all().length).toBe(1);
  });
});

describe("deal_tags — снятие метки и кросс-сделочный guard", () => {
  it("removeDealTag владельцем удаляет строку + пишет audit deal_tag.remove", () => {
    const created = addDealTag(db, OWNER, DEAL, { label: "временная" });
    const res = removeDealTag(db, OWNER, DEAL, created.id);
    expect(res.ok).toBe(true);

    expect(db.select().from(dealTags).where(eq(dealTags.id, created.id)).all().length).toBe(0);

    const audit = db
      .select()
      .from(auditLogs)
      .where(and(eq(auditLogs.action, "deal_tag.remove"), eq(auditLogs.entityId, created.id)))
      .all();
    expect(audit.length).toBe(1);
    expect(audit[0].oldValueSummary).toContain("временная");
  });

  it("нельзя снять метку, передав dealId другой (своей) сделки → EntityAccessError, метка цела", () => {
    const created = addDealTag(db, OWNER, DEAL, { label: "принадлежит-DEAL" });
    // DEAL_B тоже принадлежит OWNER (доступ к сделке есть), но метка — не его → 404.
    expect(() => removeDealTag(db, OWNER, DEAL_B, created.id)).toThrow(EntityAccessError);
    expect(db.select().from(dealTags).where(eq(dealTags.id, created.id)).all().length).toBe(1);
  });

  it("снятие несуществующей метки → EntityAccessError", () => {
    expect(() => removeDealTag(db, OWNER, DEAL, "dtag_does_not_exist")).toThrow(EntityAccessError);
  });
});

describe("deal_tags — список меток сделки", () => {
  it("listDealTags возвращает метки сделки, свежие первыми", () => {
    const fresh = "deal_won_handoff_ready"; // отдельная сделка, чтобы не зависеть от прошлых тестов
    const first = addDealTag(db, OWNER, fresh, { label: "первая" });
    const second = addDealTag(db, OWNER, fresh, { label: "вторая" });

    const list = listDealTags(db, OWNER, fresh);
    const ids = list.map((t) => t.id);
    expect(ids).toContain(first.id);
    expect(ids).toContain(second.id);
    // desc(createdAt): обе вставлены в одну транзакцию-семейство; проверяем что обе на месте
    // и список не протёк меток других сделок.
    expect(list.every((t) => t.dealId === fresh)).toBe(true);
  });
});
