import { describe, it, expect } from "vitest";
import { buildRailItems, type RailKey } from "../src/shell/nav-model";
import { routePermissionsFor } from "../src/auth/route-guard";
import type { Role } from "../src/auth/roles";

// QA-SHELL-002 (Sprint 1, AC1) — route permission matrix: видимые пункты rail совпадают с
// правилами роли. Фильтрация — server-side (routePermissionsFor из Sprint 0); скрытые пункты
// действительно ОТСУТСТВУЮТ, а не прячутся на клиенте.
describe("QA-SHELL-002 — role-видимость rail (server-side)", () => {
  function railKeys(role: Role): RailKey[] {
    return buildRailItems(routePermissionsFor(role)).map((i) => i.key);
  }

  const cases: { role: Role; expected: RailKey[] }[] = [
    {
      role: "sales_manager",
      expected: ["today", "deals", "proposals", "library", "training", "settings"], // нет manager
    },
    {
      role: "head_of_sales",
      expected: ["today", "deals", "proposals", "library", "training", "manager", "settings"],
    },
    { role: "delivery", expected: ["deals", "library"] }, // Delivery limited
    {
      role: "content_owner",
      expected: ["today", "library", "training", "manager", "settings"],
    },
    {
      role: "admin",
      expected: ["today", "deals", "proposals", "library", "training", "manager", "settings"],
    },
  ];

  for (const { role, expected } of cases) {
    it(`${role}: rail = [${expected.join(", ")}]`, () => {
      expect(railKeys(role)).toEqual(expected);
    });
  }

  it("Sales НЕ видит «Руководителю» (negative)", () => {
    expect(railKeys("sales_manager")).not.toContain("manager");
  });

  it("Delivery видит только Сделки и Базу знаний (negative — нет today/proposals/training/settings)", () => {
    const keys = railKeys("delivery");
    for (const hidden of ["today", "proposals", "training", "settings", "manager"] as RailKey[]) {
      expect(keys).not.toContain(hidden);
    }
  });

  it("нет текущего пользователя → пустой rail", () => {
    expect(buildRailItems(null)).toEqual([]);
  });

  it("маршруты вне Sprint 1 помечены недоступными (Sprint-2 empty-state, не «зелёный клик»)", () => {
    const items = buildRailItems(routePermissionsFor("admin"));
    const byKey = Object.fromEntries(items.map((i) => [i.key, i.available]));
    // в объёме Sprint 1 (ветвь А)
    expect(byKey.today).toBe(true);
    expect(byKey.deals).toBe(true);
    expect(byKey.training).toBe(true);
    // вне объёма
    expect(byKey.proposals).toBe(false);
    expect(byKey.library).toBe(false);
    expect(byKey.manager).toBe(false);
    expect(byKey.settings).toBe(false);
  });
});
