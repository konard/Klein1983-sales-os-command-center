// S4-QA-002 (Sprint 4 / M5, AC15) — accessibility/визуальный smoke НОВЫХ экранов M5 (структурный, SSR).
// Источник: UX §10/§11, Roadmap §9 (M5 «no decorative/landing drift»), §11 non-waivable «no external send».
// Проверяет три экрана ежедневного слоя:
//  - Сводка дня: ПЛОТНАЯ доска приоритетов; каждая карточка несёт действие (нет vanity-карточек);
//    keyboard-путь (карточки/записи — фокусируемые <a>); БЕЗ hero/landing.
//  - База знаний: одобренные формулировки + статусы; БЕЗ LMS-дрейфа.
//  - Тренажёрный зал: АНТИ-LMS (плоский список, без progress-bar/бейджей/геймификации/спарринга).
// + структурно: ни в одном экране нет аффордансов внешней отправки (mailto:/http(s)://). Глобальный
//   гард импортов — qa-no-external-send (весь src, включая src/today); здесь — на уровне новых вью.

import { existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createDb, type Db, type DbConnection } from "../src/db/client";
import { resetDatabase } from "../src/db/reset";
import { runSeed } from "../src/seed/seed";
import { loadCurrentUser } from "../src/auth/current-user";
import { buildTodayBoard } from "../src/today/today-service";
import { TodayView } from "../src/today/today-view";
import { listLibrary } from "../src/library/library-service";
import { LibraryView } from "../src/library/library-view";
import { TrainingLabView } from "../src/training/training-lab-view";
import { getModuleProgress } from "../src/training/progress-service";
import { listReviews } from "../src/training/spaced-review";
import { buildReadinessReport } from "../src/training/readiness-history";
import { ROLEPLAY_SCENARIOS } from "../src/training/roleplay-content";

const DB_PATH = join(tmpdir(), `dealos-s4a11y-${process.pid}.db`);
const NOW = "2026-06-04T12:00:00.000Z";
const cleanup = () => {
  for (const s of ["", "-wal", "-shm"]) if (existsSync(DB_PATH + s)) rmSync(DB_PATH + s);
};
let db: Db;
let conn: DbConnection;

// Запрещённый маркетинг/LMS-дрейф (как qa-cockpit-a11y / qa-sprint3-a11y) — экраны остаются плотными.
const BANNED = [
  "hero", "Начать бесплатно", "Попробовать бесплатно", "Зарегистрироваться",
  "progress-bar", "completion-badge", "Уровень 1", "достижени", "геймификац", "спарринг", "landing",
];
function assertNoDrift(markup: string) {
  for (const w of BANNED) expect(markup.toLowerCase()).not.toContain(w.toLowerCase());
}
function assertNoExternalSend(markup: string) {
  expect(markup).not.toContain('href="mailto:');
  expect(markup).not.toMatch(/href="https?:\/\//);
}

let todayMarkup: string;
let libraryMarkup: string;
let trainingMarkup: string;

beforeAll(() => {
  cleanup();
  resetDatabase(DB_PATH);
  const c = createDb(DB_PATH);
  db = c.db;
  conn = c.conn;
  runSeed(db);

  const owner = loadCurrentUser(db, "user_sales_owner")!;
  const content = loadCurrentUser(db, "user_content_owner")!;

  todayMarkup = renderToStaticMarkup(<TodayView board={buildTodayBoard(db, owner, NOW)} />);
  // Content Owner видит и одобренные, и предложения (review_requested) — плотный список со статусами.
  libraryMarkup = renderToStaticMarkup(<LibraryView view={listLibrary(db, content)} actionSlotById={{}} />);
  trainingMarkup = renderToStaticMarkup(
    <TrainingLabView
      path={getModuleProgress(db, owner.id)}
      reviews={listReviews(db, owner.id, NOW)}
      readiness={buildReadinessReport(db, owner.id)}
      scenarios={ROLEPLAY_SCENARIOS.map((s) => ({ id: s.id, title: s.title, objection: s.objection, difficultyLevel: s.difficultyLevel }))}
    />,
  );
});
afterAll(() => {
  conn?.close();
  cleanup();
});

describe("AC15 — Сводка дня: плотная доска, каждая карточка ведёт к действию, keyboard-путь", () => {
  it("это доска приоритетов (data-today-board) с виджетами", () => {
    expect(todayMarkup).toContain("data-today-board");
    expect(todayMarkup).toContain("data-widget=");
    expect(todayMarkup).toContain("Что сегодня главное");
  });

  it("НЕТ vanity-карточки: число data-card == числу data-card-action (каждая несёт действие)", () => {
    const cards = (todayMarkup.match(/data-card=/g) ?? []).length;
    const actions = (todayMarkup.match(/data-card-action/g) ?? []).length;
    expect(cards).toBeGreaterThan(0);
    expect(actions).toBe(cards);
    // и причина, и ответственный, и срок присутствуют у карточек
    expect(todayMarkup).toContain("data-card-reason");
    expect(todayMarkup).toContain("data-card-owner");
    expect(todayMarkup).toContain("data-card-date");
  });

  it("keyboard-путь: карточки/записи очередей — фокусируемые ссылки <a href>", () => {
    expect(todayMarkup).toMatch(/<a href="\/deals\//); // карточка сделки — якорь
    expect(todayMarkup).toContain('data-queue="email"');
    expect(todayMarkup).toContain('data-queue="proposal"');
    expect(todayMarkup).toContain('data-queue="training"');
  });

  it("нет hero/landing/LMS-дрейфа и нет внешней отправки", () => {
    assertNoDrift(todayMarkup);
    assertNoExternalSend(todayMarkup);
  });
});

describe("AC15 — База знаний: одобренные формулировки + статусы, без LMS-дрейфа", () => {
  it("заголовок + видимые статусы записей (approved/предложения)", () => {
    expect(libraryMarkup).toContain("База знаний");
    expect(libraryMarkup).toContain("data-library-status");
    expect(libraryMarkup.toLowerCase()).toContain("одобрен");
  });
  it("нет hero/landing/LMS-дрейфа и нет внешней отправки", () => {
    assertNoDrift(libraryMarkup);
    assertNoExternalSend(libraryMarkup);
  });
});

describe("AC15 — Тренажёрный зал: анти-LMS (плоский список, без геймификации), без внешней отправки", () => {
  it("плоский путь + секции повторений/готовности (текстом, не progress-bar)", () => {
    expect(trainingMarkup).toContain('data-section="path"');
    expect(trainingMarkup).toContain('data-section="reviews"');
    expect(trainingMarkup).toContain('data-section="readiness-history"');
    expect(trainingMarkup).toContain("Модуль закрывается только активной проверкой");
  });
  it("нет hero/landing/LMS-дрейфа и нет внешней отправки", () => {
    assertNoDrift(trainingMarkup);
    assertNoExternalSend(trainingMarkup);
  });
});
