// QA-FLOW (Sprint 3 / Ф5, AC15) — accessibility/визуальный smoke новых экранов S3-QA-002.
// Структурная (SSR) проверка экранов письма/согласования/КП-сигнал: одна задача на экран, плотно,
// БЕЗ hero/landing/LMS-дрейфа; видимы blocked/needs_review/approval-состояния и раздельные источники;
// нет аффордансов внешней отправки (non-waivable «no external send», QA-RB-004 — на уровне разметки).
// Структурный гард импортов покрывает qa-no-external-send (весь src); здесь — на уровне новых вью.

import { existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createDb, type Db, type DbConnection } from "../src/db/client";
import { resetDatabase } from "../src/db/reset";
import { runSeed } from "../src/seed/seed";
import { createFollowUpDraft, listFollowUpDrafts, scanFollowUpDraft } from "../src/followup/followup-service";
import { buildFollowUpView } from "../src/followup/followup-view-model";
import { FollowUpView } from "../src/followup/followup-view";
import { listApprovalQueue } from "../src/approvals/approval-queue";
import { ApprovalQueueView } from "../src/approvals/approval-queue-view";
import { StateStrip } from "../src/deals/state-strip";
import { buildStateStrip, type ProposalReadinessSummary } from "../src/deals/state-strip-model";
import { nextStepHealth } from "../src/deals/next-step";
import type { DealRow } from "../src/deals/deal-model";

const DB_PATH = join(tmpdir(), `dealos-s3a11y-${process.pid}.db`);
const cleanup = () => {
  for (const s of ["", "-wal", "-shm"]) if (existsSync(DB_PATH + s)) rmSync(DB_PATH + s);
};
let db: Db;
let conn: DbConnection;

const OWNER = { id: "user_sales_owner", role: "sales_manager" as const };
const HEAD = { id: "user_head", role: "head_of_sales" as const };
const DEAL = "deal_qualified_pilot";
const NOW = "2026-06-04T10:00:00.000Z";

// Запрещённый маркетинг/LMS-дрейф (как в qa-cockpit-a11y) — экраны должны оставаться плотными.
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

let followUpMarkup: string;
let approvalMarkup: string;

beforeAll(() => {
  cleanup();
  resetDatabase(DB_PATH);
  const c = createDb(DB_PATH);
  db = c.db;
  conn = c.conn;
  runSeed(db);

  // безопасный + небезопасный (blocked) черновики → проверяем видимость blocked-состояния.
  createFollowUpDraft(
    db, OWNER, DEAL,
    { summary: "Фиксирую договорённости, предлагаю безопасный следующий шаг.", painsLosses: ["Заявки теряются"], nextStep: "Discovery-scoping", ownerName: "Sales Owner", dueDate: "2026-06-06", sendTiming: "day_0" },
    NOW,
  );
  const bad = createFollowUpDraft(
    db, OWNER, DEAL,
    { summary: "Гарантируем ROI 40% за месяц.", painsLosses: ["x"], nextStep: "y", ownerName: "Sales Owner", dueDate: "2026-06-06", sendTiming: "day_0" },
    NOW,
  );
  scanFollowUpDraft(db, OWNER, bad.id); // → blocked, риск-коды

  const followUpViews = listFollowUpDrafts(db, OWNER, DEAL).map(buildFollowUpView);
  followUpMarkup = renderToStaticMarkup(<FollowUpView drafts={followUpViews} />);

  const queue = listApprovalQueue(db, HEAD, NOW);
  approvalMarkup = renderToStaticMarkup(<ApprovalQueueView view={queue} />);
});
afterAll(() => {
  conn?.close();
  cleanup();
});

describe("AC15 — экран писем: плотно, blocked видно, нет внешней отправки", () => {
  it("заголовок + явная пометка «отправлено вручную» (нет send-маршрута)", () => {
    expect(followUpMarkup).toContain("Письма-напоминания");
    expect(followUpMarkup.toLowerCase()).toContain("отправляется вручную");
  });
  it("blocked-состояние видно: риск-коды небезопасного обещания отрендерены", () => {
    expect(followUpMarkup).toContain("data-risk-codes");
    expect(followUpMarkup).toContain("гарантия ROI");
    expect(followUpMarkup).toContain('data-unsafe-status="blocked"');
  });
  it("нет hero/landing/LMS-дрейфа и нет аффордансов внешней отправки", () => {
    assertNoDrift(followUpMarkup);
    assertNoExternalSend(followUpMarkup);
  });
});

describe("AC15 — экран согласований: одна задача, статусы видны, нет внешней отправки", () => {
  it("заголовок + явное «ничего не отправляет наружу»", () => {
    expect(approvalMarkup).toContain("Согласования");
    expect(approvalMarkup.toLowerCase()).toContain("наружу");
  });
  it("статусы решений видны (approve/expired/pending) + счётчики", () => {
    expect(approvalMarkup).toContain("data-approval-status");
    expect(approvalMarkup).toContain("data-count-pending");
    // среди seeded — истёкший approval (D-033) показывается как «одобрение истекло».
    expect(approvalMarkup).toContain('data-approval-expired="true"');
  });
  it("нет hero/landing/LMS-дрейфа и нет аффордансов внешней отправки", () => {
    assertNoDrift(approvalMarkup);
    assertNoExternalSend(approvalMarkup);
  });
});

describe("AC15 / REQ-GLOB-002 — state-strip отражает путь к КП", () => {
  const deal = {
    id: DEAL, ownerUserId: "user_sales_owner", title: "Пилот", companyName: "ООО Пилот",
    funnelStage: "proposal", status: "active", processSummary: "Процесс описан", ownerOfProcess: "РОП",
    qualificationScore: 72, riskLevel: "green", nextStep: null, nextStepOwner: null, nextStepDueAt: null,
    proposedFirstStep: null,
  } as unknown as DealRow;
  const baseInput = {
    deal, ownerName: "Sales Owner", chaosRows: [], lossRows: [], riskSnapshot: null,
    health: nextStepHealth(deal, new Date(NOW)),
  };

  it("export_ready → сигнал готовности «КП готов к выгрузке» (ok)", () => {
    const summary: ProposalReadinessSummary = { status: "export_ready", blockerCount: 0, topBlocker: null, nextAction: null };
    const strip = buildStateStrip({ ...baseInput, proposalReadiness: summary });
    const readiness = strip.find((s) => s.key === "readiness")!;
    expect(readiness.state).toContain("КП готов");
    expect(readiness.tone).toBe("ok");
    const markup = renderToStaticMarkup(<StateStrip signals={strip} />);
    expect(markup).toContain("КП готов к выгрузке");
    assertNoDrift(markup);
  });

  it("blocked → сигнал «КП заблокирован» (risk) + первый безопасный шаг = unblock-действие", () => {
    const summary: ProposalReadinessSummary = {
      status: "blocked", blockerCount: 3, topBlocker: "Не зафиксирована боль клиента",
      nextAction: "Заполнить боль в карточке сделки.",
    };
    const strip = buildStateStrip({ ...baseInput, proposalReadiness: summary });
    const readiness = strip.find((s) => s.key === "readiness")!;
    const firstStep = strip.find((s) => s.key === "first_safe_step")!;
    expect(readiness.state).toContain("КП заблокирован");
    expect(readiness.tone).toBe("risk");
    expect(firstStep.state).toBe("Шаг к КП");
    expect(firstStep.reason).toContain("Заполнить боль");
  });
});
