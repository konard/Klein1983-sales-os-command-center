// QA-RB-006 (privacy/redaction) + QA-SEC-002/003 — gate Ф4 / AC4.
// Доказывает: redaction маскирует ДО логов засидированный набор негативов, включая
// RU-PII (+7-телефоны, кириллица), email, API-ключи/токены, длинные сырые блоки;
// сырое значение не сохраняется; safe hash детерминирован; privacy-классы и их порядок.
// Источник негативов: discovery_notes.log_secret_fixture (AIG-NEG-020/021).

import { describe, expect, it } from "vitest";
import { discoveryNotesSeed } from "../src/seed/fixtures";
import {
  DEFAULT_PRIVACY_CLASS,
  highestPrivacyClass,
  isPrivacyClass,
  redact,
  safeHash,
} from "../src/privacy";

// Засидированная заметка с секретами (канонический негатив редакции).
const secretFixture = discoveryNotesSeed.find((n) => n.id === "log_secret_fixture")!;
const RAW = secretFixture.rawText as string;

describe("QA-RB-006 — redaction маскирует ДО логов (засидированный негатив)", () => {
  it("из log_secret_fixture убраны телефон/email/ключ/токен; кириллические метки сохранены", () => {
    const { text, redacted, findings } = redact(RAW);
    expect(redacted).toBe(true);

    // Ничего сырого не должно остаться:
    expect(text).not.toContain("+7 916 123-45-67");
    expect(text).not.toContain("ivan.client@example.com");
    expect(text).not.toContain("sk-live-ABCDEF1234567890QWERTY");
    expect(text).not.toContain("ghp_AbCdEf1234567890");

    // Cyrillic-safe: обычные русские метки НЕ редактируются.
    expect(text).toContain("Контакт клиента");
    expect(text).toContain("почта");
    expect(text).toContain("ключ интеграции");

    // Найдены нужные категории.
    const types = new Set(findings.map((f) => f.type));
    expect(types.has("phone")).toBe(true);
    expect(types.has("email")).toBe(true);
    expect(types.has("secret")).toBe(true);
  });

  it("находки несут ТОЛЬКО тип+счётчик, без сырого значения (§17 Do not store)", () => {
    const { findings } = redact(RAW);
    const serialized = JSON.stringify(findings);
    expect(serialized).not.toContain("+7");
    expect(serialized).not.toContain("@example.com");
    expect(serialized).not.toContain("sk-live");
    for (const f of findings) expect(f.count).toBeGreaterThan(0);
  });
});

describe("QA-SEC-003 — RU-PII форматы (+7 телефоны, кириллица, email)", () => {
  it("RU-телефоны в разных форматах + 8-префикс", () => {
    expect(redact("звоните +7 916 000-11-22").text).not.toMatch(/\d{3}-\d{2}-\d{2}/);
    expect(redact("тел: +7(916)123-45-67").text).not.toContain("123-45-67");
    expect(redact("моб 8 916 123 45 67").text).not.toContain("916 123 45 67");
  });

  it("кириллица: PII ловится в русском окружении, ФИО по метке маскируется", () => {
    const r = redact("Менеджер: Иван Петров, тел. +7 916 000-11-22, почта a.b@x.ru");
    expect(r.text).not.toContain("Иван Петров");
    expect(r.text).not.toContain("+7 916 000-11-22");
    expect(r.text).not.toContain("a.b@x.ru");
    // метка-слово остаётся (не сырое PII)
    expect(r.text).toContain("Менеджер");
    expect(r.text).toContain("почта");
  });

  it("email в кириллическом контексте", () => {
    const r = redact("Почта клиента — ivan.client@example.com — для связи");
    expect(r.text).not.toContain("ivan.client@example.com");
    expect(r.findings.some((f) => f.type === "email")).toBe(true);
  });
});

describe("QA-SEC-002 — секреты/токены и длинные сырые блоки", () => {
  it("API-ключи/токены/bearer маскируются", () => {
    expect(redact("key=sk-live-ABCDEF1234567890QWERTY").text).not.toContain("sk-live");
    expect(redact("token ghp_AbCdEf1234567890XyZ").text).not.toContain("ghp_AbCdEf");
    expect(redact("Authorization: Bearer abcDEF1234567890tok").text).not.toContain(
      "abcDEF1234567890tok",
    );
    expect(redact("aws AKIAIOSFODNN7EXAMPLE creds").text).not.toContain("AKIAIOSFODNN7EXAMPLE");
    expect(redact("password: hunter2secretLongValue").text).not.toContain("hunter2secretLongValue");
  });

  it("длинный сырой блок усекается (long raw transcript block)", () => {
    const raw = "клиент сказал ".repeat(80); // >500 симв.
    const r = redact(raw);
    expect(r.text.length).toBeLessThan(raw.length);
    expect(r.text).toContain("raw block redacted");
    expect(r.findings.some((f) => f.type === "raw_block")).toBe(true);
  });

  it("URL и системные пути маскируются", () => {
    expect(redact("см. https://internal.example.com/secret?t=1").text).not.toContain("https://");
    expect(redact("лог в /var/lib/dealos/secrets.db открыт").text).not.toContain(
      "/var/lib/dealos/secrets.db",
    );
  });

  it("чистый безопасный текст не трогается", () => {
    const safe = "Сделка перешла в стадию proposal; обновлён следующий шаг.";
    const r = redact(safe);
    expect(r.text).toBe(safe);
    expect(r.redacted).toBe(false);
    expect(r.findings).toHaveLength(0);
  });

  it("null/empty → безопасный пустой результат", () => {
    expect(redact(null).redacted).toBe(false);
    expect(redact(undefined).text).toBe("");
    expect(redact("").findings).toHaveLength(0);
  });
});

describe("safe hash + privacy-классы", () => {
  it("safeHash детерминирован и не содержит исходника", () => {
    const h1 = safeHash(RAW);
    const h2 = safeHash(RAW);
    expect(h1).toBe(h2);
    expect(h1.startsWith("sha256:")).toBe(true);
    expect(h1).not.toContain("+7");
    expect(safeHash("a")).not.toBe(safeHash("b"));
  });

  it("highestPrivacyClass берёт самый чувствительный; дефолт безопасен", () => {
    expect(highestPrivacyClass("internal_public", "restricted", "client_confidential")).toBe(
      "restricted",
    );
    expect(highestPrivacyClass("internal_public", "sensitive")).toBe("sensitive");
    expect(highestPrivacyClass(undefined, null, "bogus")).toBe(DEFAULT_PRIVACY_CLASS);
    expect(isPrivacyClass("restricted")).toBe(true);
    expect(isPrivacyClass("nope")).toBe(false);
  });

  it("засидированный log_secret_fixture помечен restricted (§14/§18)", () => {
    expect(secretFixture.privacyClass).toBe("restricted");
    expect(isPrivacyClass(secretFixture.privacyClass)).toBe(true);
  });
});
