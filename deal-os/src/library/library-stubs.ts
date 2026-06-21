// S3-PROP-002 → S4-LIB (Sprint 4 / M5) — КАНОН одобренных формулировок (бывшие D-032 заглушки).
// Источник: Functional REQ-LIB-001/004. С M5 этот массив — НЕ рантайм-guard, а seed-baseline:
// fixtures.ts материализует его в таблицу `library_entries` (status='approved'), а проверку
// одобренности и текст заявления отдаёт `library/library-service.ts` (читает таблицу — единый
// источник правды, S4-DEC-001 / D-036). Здесь остаётся только КОНТЕНТ baseline + helpers для seed.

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
