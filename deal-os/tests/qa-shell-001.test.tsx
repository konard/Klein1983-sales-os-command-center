import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import Home from "../src/app/page";

// QA-SHELL-001 (Sprint 0, AC1) — editorial-shell грузится, на бренд-токенах,
// без landing/hero/AI-magic. Полный role-aware app shell — Sprint 1.
describe("QA-SHELL-001 — editorial-shell (Sprint 0, AC1)", () => {
  const html = renderToStaticMarkup(<Home />);

  it("грузится и показывает masthead продукта", () => {
    expect(html).toContain("Sales OS Command");
    expect(html).toContain("Внутренний Deal OS");
  });

  it("несёт фундаментный (не маркетинговый) контент", () => {
    expect(html).toContain("Технический фундамент");
    expect(html).toContain("v0.1.0");
  });

  it("палитра статусов несёт текст, а не только цвет (a11y)", () => {
    for (const label of [
      "В норме",
      "Требует внимания",
      "Под риском",
      "Критично",
      "Заблокировано",
    ]) {
      expect(html).toContain(label);
    }
  });

  it("использует serif-дисплей и токен-утилиты дизайн-системы", () => {
    expect(html).toContain("font-serif");
    expect(html).toMatch(/text-ink|text-accent-strong/);
  });

  it("НЕ landing/hero/AI-magic и без остатков scaffold", () => {
    const banned = [
      "deploy",
      "vercel",
      "to get started",
      "gradient",
      "ai magic",
      "магия ai",
      "next.js logo",
      "учись бесплатно",
    ];
    const lower = html.toLowerCase();
    for (const b of banned) expect(lower).not.toContain(b);
  });
});
