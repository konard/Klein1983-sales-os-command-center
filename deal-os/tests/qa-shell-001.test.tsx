import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { AppShell } from "../src/shell/app-shell";
import { RailList } from "../src/shell/rail-list";
import { AiCoachContent } from "../src/shell/ai-coach-content";
import { buildRailItems } from "../src/shell/nav-model";
import { SAMPLE_ADVISOR } from "../src/shell/advisor-model";
import { routePermissionsFor } from "../src/auth/route-guard";
import type { CurrentUser } from "../src/auth/current-user";

// QA-SHELL-001 (Sprint 1, AC1) — role-aware App Shell рендерит четыре региона UX §3.1:
// левый rail · верхняя command/search · рабочая область (main) · правая панель «Советник».
// Советник — СИБЛИНГ main (не обёртка): не прячет рабочую область. Без hero/landing/LMS.
describe("QA-SHELL-001 — App Shell регионы (Sprint 1, AC1)", () => {
  const head: CurrentUser = { id: "user_head", name: "Head of Sales", role: "head_of_sales", onboardingCompleted: true };
  const items = buildRailItems(routePermissionsFor(head.role));

  const html = renderToStaticMarkup(
    <AppShell
      user={head}
      navSlot={<RailList items={items} activeKey="today" />}
      commandSlot={<div>Поиск сделок</div>}
      advisorSlot={
        <aside aria-label="Советник">
          <AiCoachContent items={SAMPLE_ADVISOR} />
        </aside>
      }
    >
      <section data-test="workspace">Рабочая область</section>
    </AppShell>,
  );

  it("рендерит левый rail (nav) со всеми 7 пунктами для Head", () => {
    expect(html).toContain('aria-label="Основная навигация"');
    for (const label of [
      "Сводка дня",
      "Сделки",
      "Студия КП",
      "База знаний",
      "Обучение",
      "Руководителю",
      "Настройки",
    ]) {
      expect(html).toContain(label);
    }
  });

  it("рендерит верхнюю command/search и рабочую область (main)", () => {
    expect(html).toContain("Поиск сделок");
    expect(html).toContain("<main");
    expect(html).toContain('data-test="workspace"');
  });

  it("рендерит правую панель «Советник» как отдельный регион", () => {
    expect(html).toContain('aria-label="Советник"');
  });

  it("Советник — сиблинг main, а не обёртка (main не вложен в панель)", () => {
    const advisorIdx = html.indexOf('aria-label="Советник"');
    const mainIdx = html.indexOf("<main");
    // main идёт раньше панели Советника в потоке → панель не оборачивает рабочую область
    expect(mainIdx).toBeGreaterThan(-1);
    expect(advisorIdx).toBeGreaterThan(mainIdx);
  });

  it("показывает текущего пользователя и его роль (server-side)", () => {
    expect(html).toContain("Head of Sales");
    expect(html).toContain("Руководитель продаж");
  });

  it("НЕ landing/hero/AI-magic/LMS-дрейф", () => {
    const banned = [
      "hero",
      "gradient",
      "ai magic",
      "магия ai",
      "учись бесплатно",
      "deploy",
      "vercel",
      "progress-bar",
      "completion badge",
    ];
    const lower = html.toLowerCase();
    for (const b of banned) expect(lower).not.toContain(b);
  });
});
