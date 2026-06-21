// S6-HARD-002 (Sprint 6 / M7) — модель восстановления несохранённого (REQ-SHELL-005, QA-SHELL-005).
// ЧИСТАЯ (без React/DOM): сериализация черновика, сравнение с серверным базисом, решение «предлагать
// ли восстановление». КЛЮЧЕВОЙ инвариант: восстановление НЕ пишет в домен — модель лишь решает, что
// показать и какое значение вернуть форме в локальный стейт. Запись остаётся явным действием «Сохранить».

/** Поля много-польного редактора (строковые значения по ключу). */
export type DraftFields = Record<string, string>;

/** Стабильная сериализация черновика (порядок ключей не важен) для хранения/сравнения. */
export function serializeDraft(fields: DraftFields): string {
  const keys = Object.keys(fields).sort();
  const norm: DraftFields = {};
  for (const k of keys) norm[k] = fields[k] ?? "";
  return JSON.stringify(norm);
}

/** Разобрать сохранённый черновик; null при пустом/битом значении. */
export function parseDraft(raw: string | null | undefined): DraftFields | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw);
    if (v && typeof v === "object" && !Array.isArray(v)) {
      const out: DraftFields = {};
      for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
        out[k] = typeof val === "string" ? val : String(val ?? "");
      }
      return out;
    }
    return null;
  } catch {
    return null;
  }
}

/** Отличается ли текущее/сохранённое от серверного базиса (есть ли несохранённая работа). */
export function differsFromBaseline(fields: DraftFields, baseline: DraftFields): boolean {
  return serializeDraft(fields) !== serializeDraft(baseline);
}

/**
 * Решение о восстановлении: предлагать, когда есть сохранённый черновик, он валиден И отличается
 * от серверного базиса. Если черновик совпадает с базисом — восстанавливать нечего.
 */
export function shouldOfferRecovery(
  storedRaw: string | null | undefined,
  baseline: DraftFields,
): boolean {
  const stored = parseDraft(storedRaw);
  if (!stored) return false;
  return differsFromBaseline(stored, baseline);
}

/** Ключ хранения черновика для конкретного редактора/сущности. */
export function draftStorageKey(editor: string, entityId: string): string {
  return `dealos:unsaved:${editor}:${entityId}`;
}
