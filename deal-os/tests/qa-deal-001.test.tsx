// QA-DEAL-001 — gate Ф3 / AC6 + AC7.
// Доказывает: (1) server-side фильтрация списка сделок через entity-guard — Sales видит свои,
// Head — все, Delivery/Content — permission-limited (пусто); (2) loadVisibleDeal уважает доступ
// (чужая сделка → null, приватность); (3) карточка содержит ядро полей (owner/economic buyer/
// champion/ICP/source/stage/status/score-плейсхолдеры/readiness); (4) view рендерит список и
// permission-limited state (renderToStaticMarkup, без утечки контента).

import { existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { eq } from "drizzle-orm";
import { createDb, type Db, type DbConnection } from "../src/db/client";
import { resetDatabase } from "../src/db/reset";
import { runSeed } from "../src/seed/seed";
import { users } from "../src/db/schema";
import type { CurrentUser } from "../src/auth/entity-guard";
import {
  hasDealListAccess,
  listVisibleDeals,
  loadDealContacts,
  loadVisibleDeal,
} from "../src/deals/deal-access";
import { DealsListView, DealsPermissionLimited } from "../src/deals/deals-list-view";

const DB_PATH = join(tmpdir(), `dealos-qa-deal001-${process.pid}.db`);
const cleanup = () => {
  for (const s of ["", "-wal", "-shm"]) if (existsSync(DB_PATH + s)) rmSync(DB_PATH + s);
};

let db: Db;
let conn: DbConnection;

function u(id: string): CurrentUser {
  const row = db.select({ id: users.id, role: users.role }).from(users).where(eq(users.id, id)).all()[0];
  return { id: row.id, role: row.role as CurrentUser["role"] };
}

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

describe("QA-DEAL-001 — server-side видимость списка (AC6)", () => {
  it("Sales видит ТОЛЬКО свои сделки", () => {
    const owner = listVisibleDeals(db, u("user_sales_owner"));
    expect(owner.length).toBeGreaterThan(0);
    expect(owner.every((d) => d.ownerUserId === "user_sales_owner")).toBe(true);

    // Другой Sales не владеет seed-сделками → пустой список (не видит чужие).
    const other = listVisibleDeals(db, u("user_sales_other"));
    expect(other.every((d) => d.ownerUserId === "user_sales_other")).toBe(true);
    expect(other.some((d) => d.ownerUserId === "user_sales_owner")).toBe(false);
  });

  it("Head и Admin видят ВСЕ сделки", () => {
    const head = listVisibleDeals(db, u("user_head"));
    const admin = listVisibleDeals(db, u("user_admin"));
    const owners = new Set(head.map((d) => d.ownerUserId));
    expect(head.length).toBeGreaterThanOrEqual(6); // все seed-сделки
    expect(owners.has("user_sales_owner")).toBe(true);
    expect(admin.length).toBe(head.length);
  });

  it("Delivery и Content — permission-limited (пустой список, нет handoff в Sprint 0)", () => {
    expect(hasDealListAccess(u("user_delivery"))).toBe(false);
    expect(hasDealListAccess(u("user_content_owner"))).toBe(false);
    expect(listVisibleDeals(db, u("user_delivery"))).toHaveLength(0);
    expect(listVisibleDeals(db, u("user_content_owner"))).toHaveLength(0);
  });
});

describe("QA-DEAL-001 — деталь сделки уважает entity-guard + ядро полей (AC6/AC7)", () => {
  it("чужой Sales НЕ загружает приватную сделку (null, приватность)", () => {
    expect(loadVisibleDeal(db, u("user_sales_other"), "deal_good_discovery_day0")).toBeNull();
    expect(loadVisibleDeal(db, u("user_delivery"), "deal_good_discovery_day0")).toBeNull();
    // несуществующая → тоже null (не раскрываем разницу)
    expect(loadVisibleDeal(db, u("user_head"), "deal_does_not_exist")).toBeNull();
  });

  it("владелец/Head загружают сделку с ядром полей карточки (AC7)", () => {
    const deal = loadVisibleDeal(db, u("user_sales_owner"), "deal_good_discovery_day0");
    expect(deal).not.toBeNull();
    // ядро полей §5.2/§7.2
    expect(deal!.ownerUserId).toBe("user_sales_owner");
    expect(deal!.companyName).toBeTruthy();
    expect(deal!.source).toBe("referral");
    expect(deal!.funnelStage).toBe("discovery_meeting");
    expect(deal!.status).toBe("active");
    expect(deal!.icpFit).toBe("strong");
    // score-плейсхолдеры + readiness присутствуют как поля (могут быть null)
    expect("qualificationScore" in deal!).toBe(true);
    expect("riskLevel" in deal!).toBe(true);
    expect("proposalReadinessStatus" in deal!).toBe(true);

    const contacts = loadDealContacts(db, "deal_good_discovery_day0");
    expect(contacts.length).toBeGreaterThan(0);
    expect(contacts[0].isEconomicBuyer).toBe(1);
  });
});

describe("QA-DEAL-001 — view рендер (SSR snapshot)", () => {
  it("список рендерит компании, стадии и алерт next step (overdue seed)", () => {
    const items = listVisibleDeals(db, u("user_sales_owner"));
    const html = renderToStaticMarkup(<DealsListView items={items} nowIso="2026-06-04T00:00:00.000Z" />);
    expect(html).toContain("Досье сделок");
    expect(html).toContain("ООО «Поток заявок»");
    expect(html).toContain("Discovery-встреча");
    // deal_good_discovery_day0 имеет nextStepDueAt в прошлом (PAST) → overdue-алерт виден
    expect(html).toContain('data-alert="next-step"');
  });

  it("permission-limited state объясняет границу без утечки контента", () => {
    const html = renderToStaticMarkup(<DealsPermissionLimited />);
    expect(html).toContain("Доступ ограничен");
    expect(html).not.toContain("ООО «Поток заявок»"); // не раскрываем чужие сделки
  });
});
