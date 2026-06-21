// S3-EXP-001 (Sprint 3 / M4, AC13) — выгрузка КП в ЛОКАЛЬНЫЙ файл (Markdown / HTML) + ExportLog.
// Источники: Functional REQ-PROP-002 (жёсткий блок экспорта без критичных входов), REQ-PROP-007
// (export Markdown/HTML + журнал), REQ-SEC-004/005 (redacted summary + content-hash, не сырьё),
// QA Test Plan QA-FLOW-006, QA-EXPORT-001..005, QA-RB-003 (без обязательных данных нет экспорта),
// QA-RB-004 (нет внешней отправки), AI Guardrails AIG-EVAL-006 / Golden 21.3, Roadmap §6 (форматы Must).
//
// Контракт (DEFENSE-IN-DEPTH):
//  - route НЕ доверяет UI-флагу «готово»: exportProposal САМ прогоняет gate (runProposalQa = readiness
//    Ф3 + полнота секций + detect_unsafe_promise) и пишет файл ТОЛЬКО при status === "passed";
//  - любой не-passed → НЕ пишем файл; пишем ExportLog status="blocked" с safe summary блокеров (аудит
//    попыток), возвращаем ok:false;
//  - запись ExportLog + AuditLog + AnalyticsEvent — ТОЛЬКО через commitWrite (validate→redact→tx),
//    в лог уходят content-hash + safe summary, НЕ сырьё (REQ-SEC-004/005, pre-mortem P8);
//  - НЕТ внешней отправки (QA-RB-004): пишем ТОЛЬКО локальный файл; клиенту отправляют вручную
//    (markProposalSentManually ставит маркер в своей БД, никаких транспортов);
//  - PDF отложен (Should): явный warning «PDF недоступен», файл/лог не создаём.

import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { and, eq } from "drizzle-orm";
import type { Db } from "../db/client";
import { canViewDeal, EntityAccessError, type CurrentUser } from "../auth/entity-guard";
import { loadVisibleDeal } from "../deals/deal-access";
import { commitWrite } from "../data/write-helper";
import { safeHash } from "../privacy";
import { exportLogs, proposalDrafts } from "../db/schema";
import { runProposalQa, type ProposalQaStatus } from "./proposal-qa";
import { buildProposalSections, type ProposalSectionView, type SourceLabel } from "./proposal-sections";

export type ExportFormat = "markdown" | "html" | "pdf";
type FileFormat = "markdown" | "html";

const nowIso = () => new Date().toISOString();

const EXT: Record<FileFormat, string> = { markdown: "md", html: "html" };

/** Человекочитаемые подписи источника секции (раздельная разметка, QA-RB-008). */
const LABEL_TEXT: Record<SourceLabel, string> = {
  source_fact: "Факт — подтверждённые данные",
  assumption: "Допущение — гипотеза, не гарантия",
  derived_recommendation: "Рекомендация",
};

const RENDERABLE = new Set(["ready", "assumption"]);

// ── Рендереры (чистые функции; вход — собранные секции S3-PROP-002) ───────────────────────────────

/** Markdown-документ КП: заголовок + легенда источников + секции с метками. */
export function renderProposalMarkdown(title: string, sections: ProposalSectionView[]): string {
  const lines: string[] = [
    `# ${title}`,
    "",
    "> Источники размечены: **Факт** — подтверждённые данные · **Допущение** — гипотеза · **Рекомендация** — вывод.",
    "> Документ сформирован локально. Внешней отправки нет — файл отправляется клиенту вручную (sent_manually).",
    "",
  ];
  for (const s of sections) {
    if (!RENDERABLE.has(s.status)) continue;
    lines.push(`## ${s.title}`);
    if (s.sourceLabel) lines.push(`_${LABEL_TEXT[s.sourceLabel]}_`);
    lines.push("");
    lines.push((s.contentMd ?? "").trim());
    lines.push("");
  }
  return lines.join("\n").trimEnd() + "\n";
}

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Минимальный семантический HTML-документ КП (тот же контент, экранированный). */
export function renderProposalHtml(title: string, sections: ProposalSectionView[]): string {
  const parts: string[] = [
    "<!doctype html>",
    `<html lang="ru"><head><meta charset="utf-8"><title>${esc(title)}</title></head><body>`,
    `<h1>${esc(title)}</h1>`,
    `<p><em>Источники: Факт — подтверждённые данные · Допущение — гипотеза · Рекомендация. Документ сформирован локально; внешней отправки нет.</em></p>`,
  ];
  for (const s of sections) {
    if (!RENDERABLE.has(s.status)) continue;
    parts.push(`<section><h2>${esc(s.title)}</h2>`);
    if (s.sourceLabel) parts.push(`<p class="source-label">${esc(LABEL_TEXT[s.sourceLabel])}</p>`);
    parts.push(`<div>${esc((s.contentMd ?? "").trim())}</div></section>`);
  }
  parts.push("</body></html>");
  return parts.join("\n") + "\n";
}

function render(format: FileFormat, title: string, sections: ProposalSectionView[]): string {
  return format === "markdown"
    ? renderProposalMarkdown(title, sections)
    : renderProposalHtml(title, sections);
}

// ── Доступ ────────────────────────────────────────────────────────────────────────────────────────

/** Загрузить КП с проверкой доступа к сделке (приватность §6). Бросает EntityAccessError. */
function loadProposalForUser(db: Db, user: CurrentUser, proposalId: string) {
  const proposal = db.select().from(proposalDrafts).where(eq(proposalDrafts.id, proposalId)).all()[0];
  if (!proposal) throw new EntityAccessError("proposal_draft", proposalId);
  const deal = loadVisibleDeal(db, user, proposal.dealId);
  if (!deal || !canViewDeal(user, { ownerUserId: deal.ownerUserId })) {
    throw new EntityAccessError("proposal_draft", proposalId);
  }
  return proposal;
}

// ── ExportLog (через commitWrite: content-hash + safe summary, без сырья) ────────────────────────────

interface ProposalRow {
  id: string;
  dealId: string;
  title: string;
}

function writeExportLog(
  db: Db,
  user: CurrentUser,
  proposal: ProposalRow,
  format: FileFormat,
  status: "succeeded" | "blocked",
  contentHash: string | null,
  summary: string,
  now: string,
): { logId: string; auditId: string } {
  const id = randomUUID();
  const hashTag = contentHash ? ` ${contentHash.slice(0, 19)}…` : "";
  const res = commitWrite(db, {
    validate: () => ({ id }),
    mutate: (tx) => {
      tx.insert(exportLogs)
        .values({
          id,
          proposalId: proposal.id,
          dealId: proposal.dealId,
          format,
          status,
          contentHash: contentHash ?? null,
          blockersSummary: summary || null,
          exportedByUserId: user.id,
          createdAt: now,
        })
        .run();
    },
    audit: {
      actorUserId: user.id,
      action: status === "succeeded" ? "proposal.export" : "proposal.export_blocked",
      entityType: "export_log",
      entityId: id,
      newValueSummary: `${format}:${status}${hashTag}`,
      reason:
        status === "succeeded"
          ? "Локальная выгрузка КП в файл (внешней отправки нет, QA-RB-004)"
          : `Экспорт заблокирован gate: ${summary}`,
    },
    analytics: {
      eventName: status === "succeeded" ? "proposal_exported" : "proposal_export_blocked",
      userId: user.id,
      dealId: proposal.dealId,
      entityType: "export_log",
      entityId: id,
      payload: { format, status, content_hash: contentHash ?? "", blockers: summary },
    },
  });
  return { logId: id, auditId: res.auditId };
}

// ── Экспорт ─────────────────────────────────────────────────────────────────────────────────────────

export interface ExportSuccess {
  ok: true;
  format: FileFormat;
  status: "succeeded";
  filePath: string;
  fileName: string;
  contentHash: string;
  /** Содержимое файла (для UI-предпросмотра/скачивания; наружу не уходит). */
  content: string;
  exportLogId: string;
  auditId: string;
}

export interface ExportBlocked {
  ok: false;
  reason: "readiness_blocked" | "pdf_unavailable";
  /** Подсказка пользователю (для PDF — «PDF недоступен»). */
  warning: string;
  qaStatus?: ProposalQaStatus;
  /** Safe-коды блокеров (без сырья): пропущенные секции / risk-коды / readiness. */
  blockers: string[];
  exportLogId?: string;
}

export type ExportResult = ExportSuccess | ExportBlocked;

export interface ExportOptions {
  /** Каталог для файла (по умолчанию <cwd>/data/exports). Тесты передают tmp-каталог. */
  exportDir?: string;
}

/**
 * Выгрузить КП в локальный файл. DEFENSE-IN-DEPTH: сам прогоняет gate (runProposalQa) и пишет файл
 * ТОЛЬКО при status === "passed". Иначе — ExportLog status="blocked", файла нет. Бросает
 * EntityAccessError, если КП не существует / нет доступа (приватность). Никаких внешних отправок.
 */
export function exportProposal(
  db: Db,
  user: CurrentUser,
  proposalId: string,
  format: ExportFormat,
  now: string = nowIso(),
  opts: ExportOptions = {},
): ExportResult {
  // PDF отложен (Should) — явный warning, файл/лог не создаём (Roadmap §6, non-goal).
  if (format === "pdf") {
    return {
      ok: false,
      reason: "pdf_unavailable",
      warning: "PDF недоступен — выгрузите Markdown или HTML.",
      blockers: ["pdf_unavailable"],
    };
  }

  // ENFORCE gate — не доверяем UI-флагу «готово». runProposalQa также гардит доступ (EntityAccessError).
  const qa = runProposalQa(db, user, proposalId, now);
  const proposal = loadProposalForUser(db, user, proposalId);

  if (qa.status !== "passed") {
    const blockers = [
      ...qa.missingRequired.map((k) => `missing_section:${k}`),
      ...qa.riskCodes,
      ...(qa.readinessStatus !== "export_ready" ? [`readiness_${qa.readinessStatus}`] : []),
    ];
    const summary = blockers.join(", ") || qa.reasons.join("; ");
    const { logId } = writeExportLog(db, user, proposal, format, "blocked", null, summary, now);
    return {
      ok: false,
      reason: "readiness_blocked",
      warning: "Экспорт заблокирован: КП не прошёл проверку готовности.",
      qaStatus: qa.status,
      blockers,
      exportLogId: logId,
    };
  }

  // passed → рендер из ПОДТВЕРЖДЁННЫХ секций, content-hash, локальный файл, succeeded-лог.
  const built = buildProposalSections(db, user, proposalId, now);
  const content = render(format, proposal.title, built.sections);
  const contentHash = safeHash(content);

  const dir = opts.exportDir ?? join(process.cwd(), "data", "exports");
  mkdirSync(dir, { recursive: true });
  const fileName = `${proposalId}-${contentHash.replace("sha256:", "").slice(0, 12)}.${EXT[format]}`;
  const filePath = join(dir, fileName);
  writeFileSync(filePath, content, "utf8");

  const { logId, auditId } = writeExportLog(db, user, proposal, format, "succeeded", contentHash, "", now);

  return {
    ok: true,
    format,
    status: "succeeded",
    filePath,
    fileName,
    contentHash,
    content,
    exportLogId: logId,
    auditId,
  };
}

// ── Маркер «отправлено вручную» (нет внешней отправки, QA-RB-004) ────────────────────────────────────

export type MarkProposalSentResult =
  | { ok: true; id: string; auditId: string }
  | { ok: false; reason: "not_exported" };

/**
 * Пометить КП «отправлено вручную». НЕ отправляет наружу — ставит маркер в своей БД. Разрешено только
 * если по КП есть успешная выгрузка (succeeded ExportLog): нельзя «отправить» неэкспортированное.
 */
export function markProposalSentManually(
  db: Db,
  user: CurrentUser,
  proposalId: string,
  now: string = nowIso(),
): MarkProposalSentResult {
  const proposal = loadProposalForUser(db, user, proposalId);

  const succeeded = db
    .select({ id: exportLogs.id })
    .from(exportLogs)
    .where(and(eq(exportLogs.proposalId, proposalId), eq(exportLogs.status, "succeeded")))
    .all();
  if (succeeded.length === 0) return { ok: false, reason: "not_exported" };

  const res = commitWrite(db, {
    validate: () => ({ proposalId }),
    mutate: (tx) => {
      tx.update(proposalDrafts)
        .set({ status: "sent_manually", updatedAt: now })
        .where(eq(proposalDrafts.id, proposalId))
        .run();
    },
    audit: {
      actorUserId: user.id,
      action: "proposal.mark_sent_manually",
      entityType: "proposal_draft",
      entityId: proposalId,
      oldValueSummary: proposal.status,
      newValueSummary: "sent_manually",
      reason: "Пользователь отправил КП клиенту вне приложения и поставил маркер (внешней отправки нет, QA-RB-004)",
    },
    analytics: {
      eventName: "proposal_marked_sent_manual",
      userId: user.id,
      dealId: proposal.dealId,
      entityType: "proposal_draft",
      entityId: proposalId,
    },
  });

  return { ok: true, id: proposalId, auditId: res.auditId };
}
