// S0-FND-007 — safe hash helper (реализация контракта SafeHash).
// Необратимый sha256-hex для воспроизводимости/дебага (§17 «Store: hashes»).
// НЕ для хранения секретов в покое — это маркер сопоставления, не защита: сырое значение
// в лог не пишется вовсе (за это отвечает redaction).

import { createHash } from "node:crypto";

/** Детерминированный (без соли) sha256, чтобы один и тот же вход давал один hash. */
export function safeHash(value: string): string {
  return "sha256:" + createHash("sha256").update(value, "utf8").digest("hex");
}
