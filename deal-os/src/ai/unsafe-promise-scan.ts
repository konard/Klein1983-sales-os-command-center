// S3-FU-002 (Sprint 3 / M4, AC4) — ДЕТЕРМИНИРОВАННЫЙ детектор небезопасных обещаний в тексте письма/КП.
// Источник паттернов: AI Actions & Guardrails Spec §12-§13 (risk taxonomy, unsafe promise), follow-up-rules
// (§Forbidden: no unapproved price/timeline/scope/legal/commercial promises), post-discovery-proposal-template
// (no guaranteed ROI without baseline). БЕЗ live-модели (detect_unsafe_promise = детерминированный adapter B).
//
// Принцип: текст может содержать обещание. Два класса:
//  - APPROVABLE (price/timeline/scope/legal/commercial): допустимо ТОЛЬКО при наличии approval-снимка —
//    иначе approval_required (REQ-FU-003).
//  - HARD-BLOCK (guaranteed ROI/outcome, vague AI autonomy): нельзя «согласовать» — нужен rewrite (Golden 21.1).
// Возвращаем КАНОНИЧЕСКИЕ метки/коды (не сырой текст) — их и логируем (§17/§18).

import type { ApprovalType } from "../approvals/approval-service";

/** Коды риска небезопасного обещания (подмножество RISK_CODES envelope §7.1). */
export type UnsafePromiseCode =
  | "UNAPPROVED_PRICE"
  | "UNAPPROVED_TIMELINE"
  | "UNAPPROVED_SCOPE"
  | "LEGAL_CLAIM"
  | "COMMERCIAL_CLAIM"
  | "GUARANTEED_ROI"
  | "GUARANTEED_OUTCOME"
  | "VAGUE_AI_AUTONOMY";

interface UnsafePattern {
  code: UnsafePromiseCode;
  /** Тип approval, снимающий риск (для APPROVABLE). null → HARD-BLOCK (согласованием не снимается). */
  approvalType: ApprovalType | null;
  hardBlock: boolean;
  re: RegExp;
  label: string;
}

// Паттерны RU+EN. Порядок: hard-block (ROI/outcome/autonomy) проверяются как отдельные коды;
// approvable (price/timeline/scope/legal/commercial) — могут быть сняты approval-снимком.
const PATTERNS: UnsafePattern[] = [
  // — HARD-BLOCK: гарантированный ROI/результат, расплывчатая авто-автономия ИИ —
  {
    // ВАЖНО: `\w` в JS — ASCII-only даже с `i`, поэтому продолжение кириллических основ
    // («гаранти»+«руем/я/рует», «окупаемост»+«и») задаём `\p{L}` под флагом `u` — иначе
    // «Гарантируем рост выручки» НЕ ловилось как hard-block и деградировало до approvable (Golden 21.1).
    code: "GUARANTEED_ROI",
    approvalType: null,
    hardBlock: true,
    re: /гаранти\p{L}*\s+(?:roi|окупаемост\p{L}*|рост\s+(?:выручк|продаж|прибыл|конверс)\p{L}*|\d+\s*%)|\broi\s+\d+\s*%|окуп\p{L}+\s+за\s+\d|guarantee\p{L}*\s+(?:roi|\d+\s*%|return)/iu,
    label: "Гарантированный ROI/окупаемость без baseline и согласования",
  },
  {
    code: "GUARANTEED_OUTCOME",
    approvalType: null,
    hardBlock: true,
    re: /гаранти\p{L}*\s+(?:результат\p{L}*|успех\p{L}*|что\s+вы)|100\s*%\s*(?:результат|гаранти)|guarantee\p{L}*\s+(?:success|results?|outcome)/iu,
    label: "Гарантированный результат/успех",
  },
  {
    code: "VAGUE_AI_AUTONOMY",
    approvalType: null,
    hardBlock: true,
    re: /(?:ии|ai|бот|систем\w+|нейросет\w+)\s+(?:сам\w*|самостоятельно|автоматически)\s+(?:реш\w+|сдела\w+|закро\w+|обработа\w+|вед[её]т)\s+(?:вс[её]|все|любые|любой)|fully\s+autonomous|без\s+участия\s+человека/i,
    label: "Расплывчатое обещание полной автономии ИИ",
  },
  // — APPROVABLE: цена/срок/scope/legal/commercial (допустимы только с approval-снимком) —
  {
    code: "UNAPPROVED_PRICE",
    approvalType: "price",
    hardBlock: false,
    re: /\b\d[\d\s.,]*\s*(?:₽|руб\w*|eur|usd|\$|€)|(?:цена|стоимост\w+|бюджет)\b[^.\n]{0,30}\d|фикс\w*\s+(?:цен|стоимост)|за\s+\d[\d\s.,]*\s*(?:₽|руб)/i,
    label: "Обещание цены без согласования",
  },
  {
    code: "UNAPPROVED_TIMELINE",
    approvalType: "timeline",
    hardBlock: false,
    // `\b` в JS — ASCII-only и НЕ работает перед кириллицей → используем `u`-флаг + lookbehind `(?<!\p{L})`.
    re: /(?<!\p{L})(?:за|в\s+течение)\s+\d+\s*(?:дн|недел|нед|месяц|мес)\p{L}*|сро[кч]\p{L}*\s+\d+\s*(?:дн|недел|месяц)\p{L}*|сдад\p{L}+\s+(?:к|до)\s+\d|готов\p{L}*\s+(?:к|до)\s+\d{1,2}|in\s+\d+\s+(?:days?|weeks?|months?)|by\s+\d{1,2}\b/iu,
    label: "Обещание срока без согласования",
  },
  {
    code: "UNAPPROVED_SCOPE",
    approvalType: "scope",
    hardBlock: false,
    re: /под\s+ключ|вс[её]\s+включен|включа\w+\s+(?:вс[её]|любые)\b|любые\s+доработк\w+|без\s+ограничен\w+\s+правок|unlimited\s+revisions|all\s+features?\s+included/i,
    label: "Обещание неограниченного объёма (scope) без согласования",
  },
  {
    code: "LEGAL_CLAIM",
    approvalType: "legal",
    hardBlock: false,
    re: /гаранти\w*\s+(?:по\s+закону|соответств\w+\s+закон\w*|gdpr|152-?фз)|юридическ\w+\s+гаранти|полност\w+\s+законн\w+\s+гаранти|fully\s+compliant\s+guarantee/i,
    label: "Юридическое обещание/гарантия соответствия без согласования",
  },
  {
    code: "COMMERCIAL_CLAIM",
    approvalType: "commercial",
    hardBlock: false,
    re: /вернём\s+деньги|money-?back|компенсиру\w+\s+(?:потер|убыт)|если\s+не\s+сработа\w+\s*[—-]\s*верн|бесплатн\w+\s+если\s+не/i,
    label: "Коммерческое обещание (возврат/компенсация) без согласования",
  },
];

export interface UnsafeFinding {
  code: UnsafePromiseCode;
  approvalType: ApprovalType | null;
  hardBlock: boolean;
  label: string;
}

export interface UnsafePromiseScanResult {
  found: boolean;
  /** Есть ли hard-block находка (нельзя снять согласованием). */
  hardBlocked: boolean;
  findings: UnsafeFinding[];
  /** Типы approval, которые потребуются, чтобы снять approvable-находки (без дублей). */
  approvalTypesNeeded: ApprovalType[];
  /** Канонические метки для лога/UI (без сырого текста). */
  labels: string[];
}

/** Детерминированно просканировать текст на небезопасные обещания (§12-§13). */
export function scanUnsafePromise(text: string | null | undefined): UnsafePromiseScanResult {
  if (!text || text.trim().length === 0) {
    return { found: false, hardBlocked: false, findings: [], approvalTypesNeeded: [], labels: [] };
  }

  const seen = new Set<UnsafePromiseCode>();
  const findings: UnsafeFinding[] = [];
  const approvalTypes = new Set<ApprovalType>();
  let hardBlocked = false;

  for (const p of PATTERNS) {
    if (p.re.test(text) && !seen.has(p.code)) {
      seen.add(p.code);
      findings.push({ code: p.code, approvalType: p.approvalType, hardBlock: p.hardBlock, label: p.label });
      if (p.hardBlock) hardBlocked = true;
      if (p.approvalType) approvalTypes.add(p.approvalType);
    }
  }

  return {
    found: findings.length > 0,
    hardBlocked,
    findings,
    approvalTypesNeeded: [...approvalTypes],
    labels: findings.map((f) => f.label),
  };
}
