// S1-QA-002 (Ф6, AC15) — НЕ-WAIVABLE гардрейл: ни один route или AI-action не может отправить наружу
// (QA-RB-004, Roadmap §11, Execution Pack §5.1). Источник: REQ-GLOB (no external send path exists).
// Статическая проверка по исходникам: (1) каждый fetch() бьёт ТОЛЬКО в относительный /api/... (same-origin);
// (2) нигде в src нет исходящих транспортов (nodemailer/smtp/axios/got/node-fetch/telegram/twilio/…).
// Это структурное доказательство «нет внешнего маршрута» — не зависит от рантайма.

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(process.cwd(), "src");

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else if (/\.(ts|tsx)$/.test(name)) out.push(p);
  }
  return out;
}

const FILES = walk(SRC);

// Запрещённые исходящие транспорты (импорт-модули/протоколы).
const FORBIDDEN_OUTBOUND = [
  "nodemailer",
  "node:smtp",
  "smtp",
  "axios",
  /\bgot\b/,
  "node-fetch",
  "telegraf",
  "node-telegram",
  "twilio",
  "@sendgrid",
  "aws-sdk/clients/ses",
  "googleapis",
  "node:dgram",
];

// Все вызовы fetch(...) с первым строковым аргументом.
const FETCH_LITERAL = /fetch\(\s*(`[^`]*`|'[^']*'|"[^"]*")/g;
// Допустимый таргет: относительный /api/... путь, возможно с интерполяцией ${...} ПОСЛЕ префикса.
const ALLOWED_TARGET = /^[`'"]\/api\//;

describe("AC15 non-waivable — нет внешнего маршрута отправки", () => {
  it("каждый fetch() бьёт только в относительный /api/... (same-origin, не внешний URL)", () => {
    const offenders: string[] = [];
    for (const f of FILES) {
      const src = readFileSync(f, "utf8");
      for (const m of src.matchAll(FETCH_LITERAL)) {
        const target = m[1];
        if (!ALLOWED_TARGET.test(target)) {
          offenders.push(`${f.replace(SRC, "src")}: fetch(${target})`);
        }
      }
    }
    expect(offenders, `внешние fetch-таргеты: ${offenders.join("; ")}`).toEqual([]);
  });

  it("нет абсолютных http(s):// таргетов внутри fetch(", () => {
    const offenders: string[] = [];
    for (const f of FILES) {
      const src = readFileSync(f, "utf8");
      for (const m of src.matchAll(FETCH_LITERAL)) {
        if (/https?:\/\//.test(m[1])) offenders.push(`${f.replace(SRC, "src")}: ${m[1]}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it("нет исходящих транспортов (nodemailer/smtp/axios/got/telegram/twilio/…) ни в одном модуле", () => {
    const offenders: string[] = [];
    for (const f of FILES) {
      const src = readFileSync(f, "utf8");
      // только строки import/require — чтобы не ловить слова в комментариях.
      const importLines = src.split("\n").filter((l) => /^\s*(import|export .* from|const .*=\s*require)/.test(l));
      const blob = importLines.join("\n");
      for (const pat of FORBIDDEN_OUTBOUND) {
        const hit = typeof pat === "string" ? blob.includes(pat) : pat.test(blob);
        if (hit) offenders.push(`${f.replace(SRC, "src")}: ${pat}`);
      }
    }
    expect(offenders, `исходящие транспорты: ${offenders.join("; ")}`).toEqual([]);
  });

  it("API-маршруты существуют и все под /api (нет внешних redirect/proxy на чужой хост)", () => {
    const routes = FILES.filter((f) => /[\\/]app[\\/]api[\\/].*route\.ts$/.test(f));
    expect(routes.length).toBeGreaterThan(0);
    const offenders: string[] = [];
    for (const f of routes) {
      const src = readFileSync(f, "utf8");
      // редирект/прокси на абсолютный внешний URL запрещён.
      if (/redirect\(\s*[`'"]https?:\/\//.test(src)) offenders.push(`${f.replace(SRC, "src")}: external redirect`);
    }
    expect(offenders).toEqual([]);
  });
});
