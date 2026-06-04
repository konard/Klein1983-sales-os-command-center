// S6-MGR-002/004 (Sprint 6 / M7) — UI недельного обзора: метрики со ссылками на действие,
// permission-limited для не-руководителя, пустое состояние, не-надзорный копирайт. SSR (static markup).

import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ManagerReviewView } from "../src/manager/manager-review-view";
import { framingIssues, type ManagerReview } from "../src/manager/manager-review-model";

function review(over: Partial<ManagerReview> = {}): ManagerReview {
  return {
    viewer: { name: "Head", role: "head_of_sales" },
    accessible: true,
    metrics: [
      {
        key: "stuck_deals",
        label: "Застрявшие сделки",
        count: 2,
        reason: "Сделки без движения — повод вместе разобрать следующий шаг.",
        action: { label: "Разобрать на ревью сделок", href: "/deals" },
        tone: "warn",
        sourceType: "deal",
      },
    ],
    totalActions: 2,
    emptyMessage: null,
    generatedAt: "2026-06-05",
    ...over,
  };
}

describe("S6-MGR — рендер недельного обзора", () => {
  it("метрика рендерится со ссылкой на действие", () => {
    const html = renderToStaticMarkup(<ManagerReviewView review={review()} />);
    expect(html).toContain("Застрявшие сделки");
    expect(html).toContain("Разобрать на ревью сделок");
    expect(html).toContain('href="/deals"');
  });

  it("не accessible → permission-limited сообщение", () => {
    const html = renderToStaticMarkup(
      <ManagerReviewView review={review({ accessible: false, metrics: [], emptyMessage: "Недельный обзор доступен руководителю отдела." })} />,
    );
    expect(html).toContain("доступен руководителю");
  });

  it("пустые данные → читаемое «нет действий»", () => {
    const html = renderToStaticMarkup(
      <ManagerReviewView review={review({ metrics: [], totalActions: 0, emptyMessage: "Сейчас нет действий — всё в порядке." })} />,
    );
    expect(html).toContain("нет действий");
  });

  it("копирайт заголовка не-надзорный", () => {
    const html = renderToStaticMarkup(<ManagerReviewView review={review()} />);
    // заголовок/подзаголовок не содержат надзорных формулировок
    expect(framingIssues(html.replace(/<[^>]+>/g, " "))).toEqual([]);
  });
});
