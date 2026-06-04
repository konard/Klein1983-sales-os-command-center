// S3-PROP-002 (Sprint 3 / M4, AC11) — одобренные library-ЗАГЛУШКИ (D-032). Источник: Functional
// REQ-LIB-004 («Proposal Studio may use only approved library entries for sensitive claims»),
// решение S3-DEC-001 / D-032 (засидировать минимум одобренных записей; полный модуль Knowledge
// Library = M5, БЕЗ CRUD/review-UI/suggestion-loop здесь).
//
// Каждая заглушка — одобренная формулировка категории offer/ICP/claims/glossary. «Одобренность»
// проверяется через ЕДИНЫЙ предикат approval (approval-status.ts): активный approval типа library
// на сущности library_entry с этим id (seed создаёт его в fixtures.ts). Так guard переиспользует ту
// же модель, что и остальные согласования — без отдельной таблицы (её заводит M5).

import type { Db } from "../db/client";
import { hasActiveApproval } from "../approvals/approval-status";

export type LibraryCategory = "offer" | "icp" | "claims" | "glossary";

export interface LibraryStub {
  /** id записи библиотеки = id её approval (см. seed). */
  id: string;
  category: LibraryCategory;
  title: string;
  /** Одобренная формулировка — единственный разрешённый текст чувствительного заявления. */
  approvedText: string;
}

/** Минимальный канон одобренных формулировок (заглушки, не редактируются из UI в Sprint 3). */
export const LIBRARY_STUBS: LibraryStub[] = [
  {
    id: "lib_offer_pilot",
    category: "offer",
    title: "Оффер: пилотный контур",
    approvedText:
      "Начинаем с ограниченного управляемого контура, который проверяет пользу без перестройки всей компании.",
  },
  {
    id: "lib_icp_smb_sales",
    category: "icp",
    title: "ICP: отделы продаж SMB с ручной рутиной",
    approvedText:
      "Подходит командам продаж, где заявки и статусы ведутся вручную и часть из них теряется.",
  },
  {
    id: "lib_claim_response_time",
    category: "claims",
    title: "Заявление: ускорение первого ответа",
    approvedText:
      "Единая точка входа и черновики ответа сокращают время первого ответа на заявку (эффект подтверждается на baseline клиента).",
  },
  {
    id: "lib_glossary_first_step",
    category: "glossary",
    title: "Глоссарий: «первый безопасный шаг»",
    approvedText:
      "Первый безопасный шаг — ограниченный по объёму этап с понятным результатом и проверкой пользы.",
  },
];

const BY_ID: Record<string, LibraryStub> = Object.fromEntries(LIBRARY_STUBS.map((s) => [s.id, s]));

/** id всех заглушек (для seed-генерации одобренных library-approval). */
export const LIBRARY_STUB_IDS: string[] = LIBRARY_STUBS.map((s) => s.id);

/** summary для seed proposedValueSummary (без сырого текста сверх формулировки). */
export const LIBRARY_STUB_SUMMARY: Record<string, string> = Object.fromEntries(
  LIBRARY_STUBS.map((s) => [s.id, `${s.title}: ${s.approvedText}`]),
);

export function getLibraryStub(id: string): LibraryStub | undefined {
  return BY_ID[id];
}

/**
 * Одобрена ли library-запись для использования в чувствительном заявлении КП (REQ-LIB-004).
 * true ТОЛЬКО при активном approval типа library на этой записи (approved И не истёк И не revoked).
 * Несуществующая запись или неактивный approval → false (→ UNAPPROVED_LIBRARY_SOURCE).
 */
export function isLibraryEntryApproved(db: Db, entryId: string, now: string): boolean {
  if (!BY_ID[entryId]) return false;
  return hasActiveApproval(db, [entryId], "library", now);
}
