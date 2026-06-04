import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { buildReadinessView } from "../src/training/readiness-model";
import { READINESS_COMPONENTS, SEEDED_MODULES } from "../src/training/content";
import { TrainingView, type PathNodeView } from "../src/training/training-view";
import { needsOnboarding } from "../src/training/onboarding-gate";

// QA-TRAIN-003 (Ф2, AC5) — readiness объясним по 6 компонентам (коучинговый сигнал, не блокировка);
// мягкий гейт = boolean; экран «Обучение» = Editorial Growth OS БЕЗ LMS-дрейфа (negative-критерии).

const SNAPSHOT = {
  score: 62,
  painDiscoveryScore: 70,
  lossMappingScore: 55,
  clarityScore: 60,
  safetyScore: 80,
  nextStepScore: 50,
  handoffScore: 40,
};

const pathNodes: PathNodeView[] = SEEDED_MODULES.map((m) => ({
  id: m.id,
  title: m.title,
  subtitle: m.subtitle,
  dayNumber: m.dayNumber,
  isEntry: m.dayNumber === 1,
}));

function render(onboardingCompleted: boolean, snapshot = SNAPSHOT) {
  return renderToStaticMarkup(
    <TrainingView
      onboardingCompleted={onboardingCompleted}
      pathNodes={pathNodes}
      readiness={buildReadinessView(snapshot)}
      checkSlot={<div data-testid="check-slot">проверка</div>}
    />,
  );
}

describe("QA-TRAIN-003 — readiness объясним по компонентам (AC5)", () => {
  it("buildReadinessView отдаёт все 6 компонентов как advisory-сигнал", () => {
    const v = buildReadinessView(SNAPSHOT);
    expect(v.advisory).toBe(true);
    expect(v.components.map((c) => c.key)).toEqual(
      READINESS_COMPONENTS.map((c) => c.key),
    );
    expect(v.components.find((c) => c.key === "handoff")?.score).toBe(40);
    expect(v.overall).toBe(62);
  });

  it("нет снимка → sparse (не «один непрозрачный балл»)", () => {
    const v = buildReadinessView(null);
    expect(v.sparse).toBe(true);
    expect(v.overall).toBeNull();
  });

  it("экран показывает все 6 компонентных меток + рамку «не блокирует»", () => {
    const html = render(false);
    for (const c of READINESS_COMPONENTS) expect(html).toContain(c.label);
    expect(html).toMatch(/коучинговый сигнал/i);
    expect(html).toMatch(/не блокирует/i);
  });
});

describe("QA-TRAIN-003 — мягкий onboarding-гейт = boolean (AC5)", () => {
  it("после прохождения (true) needsOnboarding=false — повторно НЕ блокирует", () => {
    expect(needsOnboarding({ role: "sales_manager", onboardingCompleted: true })).toBe(false);
    expect(needsOnboarding({ role: "sales_manager", onboardingCompleted: false })).toBe(true);
  });

  it("онбордженный видит подтверждение входа, а не повторную проверку", () => {
    const html = render(true);
    expect(html).toMatch(/Вход пройден/);
    expect(html).not.toContain('data-testid="check-slot"');
  });
});

describe("QA-TRAIN-003 — no LMS drift (negative-критерии AC5)", () => {
  const html = render(false);

  it("editorial-токены: serif-заголовок дня присутствует", () => {
    expect(html).toContain("font-serif");
    expect(html).toMatch(/День 1: вход и онбординг/);
  });

  it("нет progress-bar / completion-percent индикаторов", () => {
    expect(html).not.toMatch(/role="progressbar"/);
    expect(html).not.toMatch(/aria-valuenow/);
    expect(html).not.toMatch(/<progress\b/);
    expect(html).not.toMatch(/progress-bar/);
  });

  it("нет геймификации / completion-badge / игровой лексики", () => {
    expect(html).not.toMatch(/геймификац|бейдж|значок|награда|стрик|спарринг|уровень \d|очк[иово]/i);
  });

  it("30-day path = ПЛОСКИЙ список, без модульного дерева (нет вложенных списков)", () => {
    expect(html).toMatch(/data-path="30day"/);
    // ни один <li> не содержит вложенный <ul>/<ol> (дерево).
    expect(html).not.toMatch(/<li[^>]*>[\s\S]*?<(ul|ol)\b/);
  });

  it("одна задача на экран: ровно один <h1>", () => {
    const h1count = (html.match(/<h1\b/g) ?? []).length;
    expect(h1count).toBe(1);
  });
});
