// S1-DEAL-005 (Ф4, AC9) — discovery-заметка как НЕДОВЕРЕННЫЙ ВХОД.
// Источник: AI Actions & Guardrails Spec §18 (privacy default client_confidential), §14/§17 (узел 4:
// raw-storage OFF — хранить redacted/summary, не сырьё), §19 (untrusted + injection-маркер);
// Architecture Data Spec §7.2 (discovery_notes).
//
// Инварианты заметки (AC9):
//  - privacy_class = client_confidential ПО УМОЛЧАНИЮ (раз заметка/транскрипт ручной ввод; §18);
//  - untrusted_input_flag = 1 ВСЕГДА (клиентский текст — никогда не источник инструкций, §19);
//  - prompt_injection_flag — детерминированный scanInjection (§19.1);
//  - raw-storage OFF: rawText НЕ сохраняется по умолчанию — кладём redactedText + summary (узел 4).
//    Сырьё допускается ТОЛЬКО при явном keepRaw=true → privacy_class поднимается до sensitive/restricted.
// Запись — ТОЛЬКО через central write helper (validate→redact→tx→audit+analytics), как в Ф3.

import { desc, eq } from "drizzle-orm";
import type { Db } from "../db/client";
import { discoveryNotes } from "../db/schema";
import { commitWrite } from "../data/write-helper";
import { redact, DEFAULT_PRIVACY_CLASS, highestPrivacyClass, type PrivacyClass } from "../privacy";
import { canEditDeal, canViewDeal, EntityAccessError, type CurrentUser } from "../auth/entity-guard";
import { loadVisibleDeal } from "../deals/deal-access";
import { scanInjection } from "./injection-scan";

export interface CreateDiscoveryNoteInput {
  noteType?: string; // note | transcript | call
  /** Сырой ввод заметки/транскрипта (недоверенный). Будет отредактирован; сырьё по умолчанию не хранится. */
  rawText: string;
  /** Краткое резюме (опционально — иначе строится из redacted-текста). */
  summary?: string;
  /**
   * Намеренно сохранить сырьё (узел 4: по умолчанию OFF). true → rawText хранится,
   * privacy_class поднимается минимум до sensitive (§14/§18 «Raw transcripts → sensitive/restricted»).
   */
  keepRaw?: boolean;
}

export interface CreateDiscoveryNoteResult {
  id: string;
  promptInjectionFlag: boolean;
  privacyClass: PrivacyClass;
  rawStored: boolean;
}

const SUMMARY_MAX = 240;

function deriveSummary(redactedText: string, explicit?: string): string {
  const base = (explicit ?? redactedText).trim();
  return base.length > SUMMARY_MAX ? base.slice(0, SUMMARY_MAX - 1) + "…" : base;
}

/**
 * Создать discovery-заметку как недоверенный вход (AC9). Доступ — canEditDeal (server-side, как мутации Ф3).
 * raw off by default: храним redactedText+summary; сырьё — только при keepRaw (privacy ↑ sensitive).
 */
export function createDiscoveryNote(
  db: Db,
  user: CurrentUser,
  dealId: string,
  input: CreateDiscoveryNoteInput,
): CreateDiscoveryNoteResult {
  // entity-guard: нет права/нет сделки → одинаковый отказ (приватность §6).
  const visible = loadVisibleDeal(db, user, dealId);
  if (!visible || !canEditDeal(user, { ownerUserId: visible.ownerUserId })) {
    throw new EntityAccessError("deal", dealId);
  }

  const raw = (input.rawText ?? "").trim();
  if (raw.length === 0) {
    // пустой ввод — ничего не создаём (валидируется и в API).
    throw new Error("discovery_note_empty");
  }

  const injection = scanInjection(raw);
  const redacted = redact(raw); // raw off → в БД только отредактированный текст
  const summary = deriveSummary(redacted.text, input.summary ? redact(input.summary).text : undefined);

  const keepRaw = input.keepRaw === true;
  // Узел 4: privacy_class = client_confidential по умолчанию; при keepRaw поднимаем до sensitive (§18).
  const privacyClass = keepRaw
    ? highestPrivacyClass(DEFAULT_PRIVACY_CLASS, "sensitive")
    : DEFAULT_PRIVACY_CLASS;

  const id = `note_${dealId}_${randomSuffix()}`;

  commitWrite(db, {
    validate: () => ({ id }),
    mutate: (tx) => {
      tx.insert(discoveryNotes)
        .values({
          id,
          dealId,
          authorUserId: user.id,
          noteType: input.noteType ?? "note",
          // raw off by default (узел 4): rawText null, кроме явного keepRaw.
          rawText: keepRaw ? raw : null,
          redactedText: redacted.text,
          summary,
          untrustedInputFlag: 1, // ВСЕГДА недоверенный вход (§19)
          promptInjectionFlag: injection.found ? 1 : 0,
          privacyClass,
          status: "captured",
        })
        .run();
    },
    audit: {
      actorUserId: user.id,
      action: "discovery_note.create",
      entityType: "discovery_note",
      entityId: id,
      // summary/reason редактируются хелпером ещё раз — сырьё в лог не попадёт (defense-in-depth).
      newValueSummary: summary,
      reason: injection.found
        ? `Недоверенная заметка; prompt-injection обнаружена (${injection.findings.join("; ")}), инструкция проигнорирована`
        : "Недоверенная заметка (raw off, redacted/summary)",
      privacyClass,
    },
    analytics: {
      eventName: "discovery_note_created",
      userId: user.id,
      dealId,
      entityType: "discovery_note",
      entityId: id,
      payload: {
        noteType: input.noteType ?? "note",
        untrusted: "true",
        promptInjection: injection.found ? "true" : "false",
        rawStored: keepRaw ? "true" : "false",
        privacyClass,
      },
    },
  });

  return { id, promptInjectionFlag: injection.found, privacyClass, rawStored: keepRaw };
}

export type DiscoveryNoteRow = typeof discoveryNotes.$inferSelect;

/** Список discovery-заметок сделки (read). Доступ — canViewDeal (server-side). */
export function listDiscoveryNotes(
  db: Db,
  user: CurrentUser,
  dealId: string,
): DiscoveryNoteRow[] {
  const visible = loadVisibleDeal(db, user, dealId);
  if (!visible || !canViewDeal(user, { ownerUserId: visible.ownerUserId })) {
    throw new EntityAccessError("deal", dealId);
  }
  return db
    .select()
    .from(discoveryNotes)
    .where(eq(discoveryNotes.dealId, dealId))
    .orderBy(desc(discoveryNotes.createdAt))
    .all();
}

// Небольшой суффикс ID для рантайм-записи заметки.
function randomSuffix(): string {
  return Math.random().toString(36).slice(2, 8);
}
