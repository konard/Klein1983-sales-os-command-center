// S0-FND-007 — redaction helper (реализация замороженного контракта contract.ts).
// Маскирует ДО логов (§18): email, телефоны (вкл. RU +7/8), API-ключи/токены/секреты,
// URL/системные пути, персональные ФИО в кириллице по метке, длинные сырые блоки.
//
// Принцип «Cyrillic-safe»: обычный русский текст (метки «Контакт клиента:», «почта»,
// «ключ интеграции») НЕ редактируется — маскируются только структурные PII/секреты,
// даже когда они окружены кириллицей (pre-mortem P4: русские PII не должны проскакивать).
//
// Хранится ТОЛЬКО счётчик по категории (RedactionFinding) — сырое значение никогда (§17).

import type {
  RedactionFinding,
  RedactionFindingType,
  RedactionResult,
} from "./contract";

/** Длиннее этого порога итоговый текст считается сырым блоком и усекается (§18). */
const MAX_SAFE_LENGTH = 500;
const RAW_BLOCK_KEEP = 200;

const MASK: Record<RedactionFindingType, string> = {
  email: "[email redacted]",
  phone: "[phone redacted]",
  secret: "[secret redacted]",
  url: "[url redacted]",
  path: "[path redacted]",
  cyrillic_name: "[имя redacted]",
  raw_block: "[raw block redacted]",
};

// Порядок ВАЖЕН: секреты/токены и email — раньше телефонов и общих токенов, чтобы их
// внутренние цифры не были перехвачены телефонным паттерном.
const RULES: { type: RedactionFindingType; re: RegExp }[] = [
  // --- секреты / ключи / токены ---
  // OpenAI-подобные (sk-..., sk-live-...), GitHub (ghp_/gho_/ghu_/ghs_/ghr_), AWS (AKIA…),
  { type: "secret", re: /\bsk-[A-Za-z0-9-]{8,}\b/g },
  { type: "secret", re: /\bgh[pousr]_[A-Za-z0-9]{16,}\b/g },
  { type: "secret", re: /\bAKIA[0-9A-Z]{16}\b/g },
  { type: "secret", re: /\bBearer\s+[A-Za-z0-9._-]{12,}\b/gi },
  // присваивание секрета по метке (key/token/secret/password/пароль): xxx = <value>
  {
    type: "secret",
    re: /\b(?:api[_-]?key|access[_-]?token|token|secret|password|пароль)\b\s*[:=]\s*[^\s,;]+/gi,
  },

  // --- email (до телефонов; локальная часть может быть в любом скрипте) ---
  { type: "email", re: /[^\s@<>"']+@[^\s@<>"']+\.[A-Za-z]{2,}/g },

  // --- URL / системные пути (до общего токена) ---
  { type: "url", re: /\bhttps?:\/\/[^\s<>"')]+/gi },
  { type: "path", re: /[A-Za-z]:\\[^\s<>"']+/g }, // windows
  { type: "path", re: /(?:^|\s)(\/[A-Za-z0-9._-]+){3,}\/?/g }, // unix абс. путь (≥3 сегмента)

  // --- телефоны ---
  // RU: +7 / 8, затем 10 цифр с любыми разделителями (пробел/дефис/скобки)
  {
    type: "phone",
    re: /(?:\+7|\b8)[\s\-]?\(?\d{3}\)?[\s\-]?\d{3}[\s\-]?\d{2}[\s\-]?\d{2}\b/g,
  },
  // прочие международные с ведущим +
  { type: "phone", re: /\+\d[\d\s\-()]{8,}\d/g },

  // --- общий высокоэнтропийный токен (буквы+цифры, ≥20) — остаточные ключи ---
  {
    type: "secret",
    re: /\b(?=[A-Za-z0-9_-]*[A-Za-z])(?=[A-Za-z0-9_-]*\d)[A-Za-z0-9_-]{20,}\b/g,
  },

  // --- ФИО в кириллице по метке (ФИО/Контакт/Клиент/Менеджер/Имя/Заказчик): «Имя Фамилия [Отчество]» ---
  // \b в JS — только ASCII, поэтому используем unicode-lookbehind, иначе метка из кириллицы не ловится.
  {
    type: "cyrillic_name",
    re: /(?<![А-Яа-яЁёA-Za-z])(?:ФИО|Ф\.?\s?И\.?\s?О|Контакт(?:\s+клиента)?|Клиент|Менеджер|Имя|Заказчик)\s*[:\-]?\s*[А-ЯЁ][а-яё]+(?:\s+[А-ЯЁ][а-яё]+){1,2}/g,
  },
];

/** Маскирует структурные PII/секреты в строке. См. contract.ts (Redactor). */
export function redact(input: string | null | undefined): RedactionResult {
  if (input == null || input === "") {
    return { text: input ?? "", findings: [], redacted: false };
  }

  const counts = new Map<RedactionFindingType, number>();
  let text = input;

  for (const { type, re } of RULES) {
    text = text.replace(re, (match) => {
      counts.set(type, (counts.get(type) ?? 0) + 1);
      // для cyrillic_name сохраняем метку перед двоеточием, маскируем только имя
      if (type === "cyrillic_name") {
        const sep = match.indexOf(":");
        if (sep !== -1) return match.slice(0, sep + 1) + " " + MASK.cyrillic_name;
      }
      // для unix-пути не съедаем ведущий пробел
      if (type === "path" && /^\s/.test(match)) return " " + MASK.path;
      return MASK[type];
    });
  }

  // Длинный сырой блок: усечь то, что осталось после маскировки PII (§18 long raw blocks).
  if (text.length > MAX_SAFE_LENGTH) {
    const dropped = text.length - RAW_BLOCK_KEEP;
    text = text.slice(0, RAW_BLOCK_KEEP) + ` … ${MASK.raw_block} (+${dropped} симв.)`;
    counts.set("raw_block", (counts.get("raw_block") ?? 0) + 1);
  }

  const findings: RedactionFinding[] = [...counts.entries()].map(([type, count]) => ({
    type,
    count,
  }));

  return { text, findings, redacted: findings.length > 0 };
}
