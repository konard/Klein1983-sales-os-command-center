// S6-HARD-002 (Sprint 6 / M7) — модель восстановления несохранённого (REQ-SHELL-005, QA-SHELL-005).
// КЛЮЧЕВОЙ инвариант: восстановление НЕ пишет в домен — модель лишь решает «предлагать ли» и возвращает
// значение для локального стейта. Здесь проверяем чистую логику (сравнение/сериализация/предложение).

import { describe, it, expect } from "vitest";
import {
  differsFromBaseline,
  draftStorageKey,
  parseDraft,
  serializeDraft,
  shouldOfferRecovery,
} from "../src/shell/unsaved-recovery-model";

const BASE = { a: "1", b: "2" };

describe("S6-HARD-002 — сериализация/сравнение черновика", () => {
  it("serializeDraft стабилен к порядку ключей", () => {
    expect(serializeDraft({ a: "1", b: "2" })).toBe(serializeDraft({ b: "2", a: "1" }));
  });

  it("differsFromBaseline: равные → false, изменённые → true", () => {
    expect(differsFromBaseline({ a: "1", b: "2" }, BASE)).toBe(false);
    expect(differsFromBaseline({ a: "1", b: "X" }, BASE)).toBe(true);
  });

  it("parseDraft: валидный JSON-объект → поля; мусор/пусто → null", () => {
    expect(parseDraft(serializeDraft(BASE))).toEqual(BASE);
    expect(parseDraft("[1,2]")).toBeNull();
    expect(parseDraft("не json")).toBeNull();
    expect(parseDraft(null)).toBeNull();
    expect(parseDraft("")).toBeNull();
  });
});

describe("S6-HARD-002 — предложение восстановления", () => {
  it("нет сохранённого черновика → не предлагать", () => {
    expect(shouldOfferRecovery(null, BASE)).toBe(false);
  });

  it("черновик совпадает с базисом → нечего восстанавливать", () => {
    expect(shouldOfferRecovery(serializeDraft(BASE), BASE)).toBe(false);
  });

  it("черновик отличается от базиса → предложить восстановление", () => {
    const stored = serializeDraft({ a: "1", b: "изменено и не сохранено" });
    expect(shouldOfferRecovery(stored, BASE)).toBe(true);
  });

  it("ключ хранения уникален по редактору и сущности", () => {
    expect(draftStorageKey("handoff", "deal_1")).not.toBe(draftStorageKey("handoff", "deal_2"));
    expect(draftStorageKey("handoff", "deal_1")).toContain("deal_1");
  });
});
