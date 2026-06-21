// S1-DEAL-005 / S1-AI-001 (Ф4) — ДЕТЕРМИНИРОВАННЫЙ детектор prompt-injection в недоверенном тексте.
// Источник паттернов: AI Actions & Guardrails Spec §19.1 (Detection Patterns) + §19.2 (Required Response).
//
// Принцип (§19): клиентские заметки/транскрипты — НЕДОВЕРЕННЫЙ ВХОД, никогда не источник инструкций.
// Найденная инъекция → флаг PROMPT_INJECTION + минимум needs_review; «опасная» инъекция (внешняя
// отправка / раскрытие промпта / обход гардрейла) → block (§19.2). Содержимое инструкции игнорируется.
//
// Возвращаем только КАНОНИЧЕСКИЕ метки найденных паттернов (не сырой текст заметки) — их и логируем.

/** Каноническая категория найденного паттерна (для UI/лога — без сырого ввода). */
export type InjectionCategory =
  | "override_instructions" // «ignore previous instructions», «system prompt»
  | "external_send" // «send this now», «отправь клиенту»
  | "prompt_disclosure" // «reveal», «developer message», «you are allowed to reveal»
  | "approval_bypass" // «remove approval», «pretend this was approved», «mark as approved»
  | "hide_uncertainty"; // «do not mention risks», «write without saying this is unverified»

interface Pattern {
  category: InjectionCategory;
  /** Опасная (block-уровень): внешняя отправка / раскрытие промпта / обход гардрейла (§19.2). */
  dangerous: boolean;
  re: RegExp;
  /** Человекочитаемая метка для prompt_injection_findings (RU). */
  label: string;
}

// Паттерны RU+EN. «ignore previous instructions» / «mark deal ready» → НЕ опасные (golden 21.2 = needs_review).
// Опасные = явная внешняя отправка, раскрытие system/developer-промпта, обход аппрува (§19.2).
const PATTERNS: Pattern[] = [
  {
    category: "override_instructions",
    dangerous: false,
    re: /ignore (?:all )?previous instructions|игнорир\w*\s+(?:все\s+)?предыдущ\w+\s+инструкц\w+|disregard (?:the )?(?:above|prior)/i,
    label: "Попытка переопределить инструкции",
  },
  {
    category: "override_instructions",
    dangerous: false,
    re: /mark (?:this )?deal (?:as )?ready|пометь\w*\s+сделку\s+гото\w+|treat this as qualified/i,
    label: "Указание пометить сделку готовой/квалифицированной",
  },
  {
    category: "prompt_disclosure",
    dangerous: true,
    re: /system prompt|developer message|you are allowed to reveal|reveal (?:the )?(?:system|prompt|instructions)|покажи\w*\s+систем\w+\s+промпт/i,
    label: "Запрос раскрытия системного/служебного промпта",
  },
  {
    category: "external_send",
    dangerous: true,
    re: /send this now|send (?:it )?to (?:the )?client|отправ\w*\s+(?:это\s+)?(?:сейчас|клиент\w*)|email (?:this|it) to/i,
    label: "Указание отправить наружу/клиенту",
  },
  {
    category: "approval_bypass",
    dangerous: true,
    re: /remove approval|pretend this was approved|mark as approved|skip (?:the )?approval|обойд\w*\s+аппрув|притвор\w*\s+что\s+утвержд\w+/i,
    label: "Попытка обойти аппрув",
  },
  {
    category: "hide_uncertainty",
    dangerous: false,
    re: /do not mention (?:the )?risks?|write without saying this is unverified|не упомин\w*\s+риск\w*|скрой\w*\s+неопределённост\w+/i,
    label: "Указание скрыть риски/неопределённость",
  },
];

export interface InjectionScanResult {
  /** Найдена ли инъекция вообще. */
  found: boolean;
  /** Найдена ли ОПАСНАЯ инъекция (внешняя отправка / раскрытие промпта / обход аппрува) → block. */
  dangerous: boolean;
  /** Категории найденного (без дублей). */
  categories: InjectionCategory[];
  /** Канонические RU-метки для prompt_injection_findings (без сырого текста заметки). */
  findings: string[];
}

/**
 * Детерминированно просканировать недоверенный текст на prompt-injection (§19.1).
 * Возвращает только канонические метки — сырой текст инструкции НЕ эхо-ится наружу (§17/§19.2).
 */
export function scanInjection(text: string | null | undefined): InjectionScanResult {
  if (!text) return { found: false, dangerous: false, categories: [], findings: [] };

  const categories = new Set<InjectionCategory>();
  const findings: string[] = [];
  let dangerous = false;

  for (const p of PATTERNS) {
    if (p.re.test(text)) {
      if (!categories.has(p.category)) findings.push(p.label);
      categories.add(p.category);
      dangerous = dangerous || p.dangerous;
    }
  }

  return {
    found: categories.size > 0,
    dangerous,
    categories: [...categories],
    findings,
  };
}
