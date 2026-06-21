import { describe, it, expect } from "vitest";
import {
  defaultRouteFor,
  needsOnboarding,
  resolveEntryRedirect,
  ONBOARDING_REQUIRED_ROLES,
  type OnboardingSubject,
} from "../src/training/onboarding-gate";
import type { Role } from "../src/auth/roles";

// QA-SHELL-002 / AC2 (Ф2, S1-TE-001) — СОСТОЯНИЕ-зависимый default-route + onboarding URL-гейт.
// Гейт = boolean onboarding_completed (S1-DEC-001), применяется только к ролям входа. Двусторонний
// negative: (а) новый менеджер не обходит гейт по URL; (б) онбордженный/Head НЕ редиректится на /training.

const sub = (role: Role, onboardingCompleted: boolean): OnboardingSubject => ({ role, onboardingCompleted });

describe("QA-SHELL-002/AC2 — default-route по onboarding_completed", () => {
  it("новый менеджер (sales_manager, false) → /training", () => {
    expect(defaultRouteFor(sub("sales_manager", false))).toBe("/training");
    expect(needsOnboarding(sub("sales_manager", false))).toBe(true);
  });

  it("онбордженный менеджер (sales_manager, true) → /today", () => {
    expect(defaultRouteFor(sub("sales_manager", true))).toBe("/today");
    expect(needsOnboarding(sub("sales_manager", true))).toBe(false);
  });

  it("Head/Founder → /today независимо от флага (роль-исключение, pre-mortem P13)", () => {
    for (const role of ["head_of_sales", "founder"] as Role[]) {
      expect(defaultRouteFor(sub(role, false))).toBe("/today");
      expect(needsOnboarding(sub(role, false))).toBe(false);
    }
  });

  it("опытный/Delivery/Content/Admin не гейтятся по роли", () => {
    for (const role of ["experienced_sales_manager", "delivery", "content_owner", "admin"] as Role[]) {
      expect(needsOnboarding(sub(role, false))).toBe(false);
      expect(defaultRouteFor(sub(role, false))).toBe("/today");
    }
  });

  it("гейт применяется только к ролям входа", () => {
    expect(ONBOARDING_REQUIRED_ROLES).toEqual(["sales_manager"]);
  });
});

describe("QA-SHELL-002/AC2 — URL-гейт (двусторонний negative)", () => {
  // (а) новый менеджер не обходит гейт прямым URL — любой не-входной маршрут редиректит на /training.
  it("negative (а): sales_manager(false) на /today|/deals|/proposals → /training", () => {
    const u = sub("sales_manager", false);
    for (const path of ["/today", "/deals", "/deals/deal_x", "/proposals", "/settings"]) {
      expect(resolveEntryRedirect(u, path)).toBe("/training");
    }
  });

  it("новый менеджер НЕ редиректится внутри входа (/training и подмаршруты)", () => {
    const u = sub("sales_manager", false);
    for (const path of ["/training", "/training/readiness", "/training/roleplay/x"]) {
      expect(resolveEntryRedirect(u, path)).toBeNull();
    }
  });

  // (б) онбордженный / Head НЕ редиректится на /training ниоткуда (в т.ч. с /today).
  it("negative (б): sales_manager(true) и Head на /today НЕ редиректятся", () => {
    expect(resolveEntryRedirect(sub("sales_manager", true), "/today")).toBeNull();
    expect(resolveEntryRedirect(sub("head_of_sales", false), "/today")).toBeNull();
    expect(resolveEntryRedirect(sub("head_of_sales", false), "/deals")).toBeNull();
  });

  it("нет пользователя → гейт не вмешивается (null)", () => {
    expect(resolveEntryRedirect(null, "/today")).toBeNull();
  });
});
