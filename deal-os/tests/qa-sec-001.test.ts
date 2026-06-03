// QA-SEC-001 (route guards) + QA-SEC-004 в части ownership — gate Ф3 / AC3.
// Доказывает: (1) route-guard и entity-guard РАЗДЕЛЕНЫ архитектурно; (2) negative-фикстура —
// чужой sales НЕ видит приватную сделку другого менеджера; (3) auth-stub резолвит текущего
// пользователя (header > env) и грузит роль из БД для /api/me.

import { existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createDb, type Db, type DbConnection } from "../src/db/client";
import { resetDatabase } from "../src/db/reset";
import { runSeed } from "../src/seed/seed";
import { deals, users } from "../src/db/schema";
import {
  CURRENT_USER_HEADER,
  loadCurrentUser,
  resolveCurrentUserId,
} from "../src/auth/current-user";
import { canAccessRoute, routePermissionsFor } from "../src/auth/route-guard";
import { canEditDeal, canViewDeal, type CurrentUser } from "../src/auth/entity-guard";
import { ROUTE_KEYS } from "../src/auth/roles";

const DB_PATH = join(tmpdir(), `dealos-qa-sec-${process.pid}.db`);

let db: Db;
let conn: DbConnection;

function user(id: string): CurrentUser {
  const row = db
    .select({ id: users.id, role: users.role })
    .from(users)
    .where(eq(users.id, id))
    .all()[0];
  return { id: row.id, role: row.role as CurrentUser["role"] };
}

beforeAll(() => {
  for (const s of ["", "-wal", "-shm"]) if (existsSync(DB_PATH + s)) rmSync(DB_PATH + s);
  resetDatabase(DB_PATH);
  const c = createDb(DB_PATH);
  db = c.db;
  conn = c.conn;
  runSeed(db);
});

afterAll(() => {
  conn?.close();
  for (const s of ["", "-wal", "-shm"]) if (existsSync(DB_PATH + s)) rmSync(DB_PATH + s);
});

describe("QA-SEC-001 — route guard (route-level access)", () => {
  it("роли получают доступ к экранам по §5", () => {
    expect(canAccessRoute("sales_manager", "today")).toBe(true);
    expect(canAccessRoute("sales_manager", "deals")).toBe(true);
    // Manager Desk — только лидерство/контент/админ, НЕ обычный sales
    expect(canAccessRoute("sales_manager", "manager")).toBe(false);
    expect(canAccessRoute("head_of_sales", "manager")).toBe(true);
    expect(canAccessRoute("admin", "manager")).toBe(true);
    // delivery не открывает today/training; library — открывает
    expect(canAccessRoute("delivery", "today")).toBe(false);
    expect(canAccessRoute("delivery", "training")).toBe(false);
    expect(canAccessRoute("delivery", "library")).toBe(true);
    // content_owner: library/manager да, deals/new нет
    expect(canAccessRoute("content_owner", "library")).toBe(true);
    expect(canAccessRoute("content_owner", "deals/new")).toBe(false);
  });

  it("routePermissionsFor покрывает все маршруты и админ открывает всё", () => {
    const perms = routePermissionsFor("admin");
    expect(Object.keys(perms).length).toBe(ROUTE_KEYS.length);
    expect(Object.values(perms).every(Boolean)).toBe(true);
    // у sales часть маршрутов закрыта (manager)
    const salesPerms = routePermissionsFor("sales_manager");
    expect(salesPerms["manager"]).toBe(false);
    expect(salesPerms["today"]).toBe(true);
  });
});

describe("QA-SEC-004 (ownership) — entity guard на приватной сделке", () => {
  it("чужой sales НЕ видит приватную сделку другого менеджера (negative-фикстура)", () => {
    const deal = db
      .select({ ownerUserId: deals.ownerUserId, id: deals.id, privacyClass: deals.privacyClass })
      .from(deals)
      .where(eq(deals.id, "deal_good_discovery_day0"))
      .all()[0];
    expect(deal.ownerUserId).toBe("user_sales_owner");
    expect(deal.privacyClass).toBe("client_confidential");

    const owner = user("user_sales_owner");
    const other = user("user_sales_other");
    const head = user("user_head");
    const admin = user("user_admin");
    const delivery = user("user_delivery");
    const content = user("user_content_owner");

    // КРИТИЧНО: чужой sales не видит и не редактирует приватную сделку
    expect(canViewDeal(other, deal)).toBe(false);
    expect(canEditDeal(other, deal)).toBe(false);
    // владелец, лидерство, админ — видят
    expect(canViewDeal(owner, deal)).toBe(true);
    expect(canEditDeal(owner, deal)).toBe(true);
    expect(canViewDeal(head, deal)).toBe(true);
    expect(canViewDeal(admin, deal)).toBe(true);
    // delivery (нет handoff в Sprint 0) и content_owner — не видят сделку
    expect(canViewDeal(delivery, deal)).toBe(false);
    expect(canViewDeal(content, deal)).toBe(false);
  });

  it("route-guard и entity-guard РАЗДЕЛЕНЫ: открытый экран ≠ доступ к чужой сделке (AC3)", () => {
    const other = user("user_sales_other");
    const deal = db
      .select({ ownerUserId: deals.ownerUserId, id: deals.id })
      .from(deals)
      .where(eq(deals.id, "deal_good_discovery_day0"))
      .all()[0];
    // other-sales МОЖЕТ открыть список/детали сделок (route-level)…
    expect(canAccessRoute(other.role, "deals")).toBe(true);
    expect(canAccessRoute(other.role, "deals/:id")).toBe(true);
    // …но НЕ видит конкретную чужую сделку (entity-level). Два слоя — независимы.
    expect(canViewDeal(other, deal)).toBe(false);
  });
});

describe("S0-FND-005 — auth-stub резолвит текущего пользователя", () => {
  it("заголовок имеет приоритет над env; роль грузится из БД", () => {
    const headers = new Headers({ [CURRENT_USER_HEADER]: "user_head" });
    const id = resolveCurrentUserId(headers);
    expect(id).toBe("user_head");
    const cu = loadCurrentUser(db, id);
    expect(cu).not.toBeNull();
    expect(cu!.role).toBe("head_of_sales");
    expect(cu!.name).toBe("Head of Sales");
  });

  it("неизвестный/пустой пользователь → null (роут вернёт 401)", () => {
    expect(loadCurrentUser(db, null)).toBeNull();
    expect(loadCurrentUser(db, "user_does_not_exist")).toBeNull();
    const empty = resolveCurrentUserId(new Headers());
    // env DEAL_OS_USER_ID в тесте не задан → null
    expect(empty).toBeNull();
  });
});
