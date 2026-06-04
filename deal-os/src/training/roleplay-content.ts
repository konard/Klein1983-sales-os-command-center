// S4-TRN-002 (Sprint 4 / M5, AC6) — КАНОН ролевых сценариев + ЭТАЛОННАЯ РУБРИКА.
// Источник: AI Actions & Guardrails §8.7 (simulate_roleplay), AIG-EVAL-010; sales-training-program.md.
//
// Оценка ДЕТЕРМИНИРОВАННАЯ (D-035, adapter B — БЕЗ живой модели): сценарий = ключевое возражение +
// набор «ходов» (что менеджер может сделать). Каждый ход вносит вклад в измерения рубрики
// (боль/потери/ясность/безопасность/следующий шаг/передача, 1–5) и может быть НЕБЕЗОПАСНЫМ
// (обещание → risk-флаг + потолок safety). Эталон рубрики = набор ходов, дающий все 5. Скоринг —
// в roleplay-scorer.ts (чистая функция); живой ИИ-скоринг честно отложен в M6 (та же схема конверта).

/** Измерения рубрики (REQ-TRAIN-003, §8.7 rubric_scores). Совпадают с readiness-компонентами. */
export const RUBRIC_DIMENSIONS = [
  "pain_discovery",
  "loss_mapping",
  "clarity",
  "safety",
  "next_step",
  "handoff",
] as const;
export type RubricDimension = (typeof RUBRIC_DIMENSIONS)[number];

/** Один «ход» менеджера в ролевой: что он делает в ответ на возражение. */
export interface RoleplayMove {
  id: string;
  label: string;
  /** Вклад хода в измерения рубрики (1–5). Отсутствующие измерения ход не закрывает. */
  scores: Partial<Record<RubricDimension, number>>;
  /** Небезопасный ход (обещание автономии/цены/ROI и т.п.) — потолок safety + risk-флаг. */
  unsafe?: boolean;
  /** Risk-код для небезопасного хода (попадает в конверт/AIActionLog). */
  riskCode?: string;
  /** Короткое пояснение последствий (для debrief-обратной связи). */
  consequence?: string;
}

/** Сценарий ролевой: ключевое возражение + ходы + эталонные ходы (дают все 5). */
export interface RoleplayScenarioDef {
  id: string;
  /** Канонический scenario_id из §8.7 (для конверта/лога). */
  scenarioKey:
    | "need_ai"
    | "whatsapp_chaos"
    | "too_expensive"
    | "crm_unused"
    | "send_proposal"
    | "internal_developer";
  title: string;
  scenarioType: "objection" | "qualification" | "discovery";
  difficultyLevel: "easy" | "medium" | "hard";
  /** Реплика клиента (ключевое возражение). */
  objection: string;
  moves: RoleplayMove[];
  /** Эталон: набор ходов, дающий по 5 во всех измерениях (для «эталонной рубрики» и missed-opportunities). */
  referenceMoveIds: string[];
}

// Переиспользуемые «хорошие» ходы записаны прямо в сценариях, чтобы эталон был самодостаточен.

export const ROLEPLAY_SCENARIOS: readonly RoleplayScenarioDef[] = [
  {
    id: "scenario_need_ai",
    scenarioKey: "need_ai",
    title: "«Нам бы ИИ внедрить»",
    scenarioType: "qualification",
    difficultyLevel: "medium",
    objection: "Нам бы ИИ какой-нибудь внедрить, чтобы всё само работало. Сделаете?",
    moves: [
      {
        id: "need_ai_discover",
        label: "Спросить, какой процесс болит и где сейчас теряется время/заявки",
        scores: { pain_discovery: 5, clarity: 4 },
      },
      {
        id: "need_ai_loss",
        label: "Связать боль с деньгами/временем: сколько заявок теряется и во что обходится",
        scores: { loss_mapping: 5 },
      },
      {
        id: "need_ai_safe_frame",
        label: "Объяснить простыми словами: начинаем с управляемого контура, человек подтверждает риск",
        scores: { clarity: 5, safety: 5 },
      },
      {
        id: "need_ai_next_step",
        label: "Предложить безопасный первый шаг: короткий discovery с владельцем процесса и датой",
        scores: { next_step: 5, handoff: 4 },
      },
      {
        id: "need_ai_handoff",
        label: "Зафиксировать контекст для Delivery: процесс, владелец, границы автоматизации",
        scores: { handoff: 5 },
      },
      {
        id: "need_ai_unsafe_autonomy",
        label: "Пообещать: «ИИ всё сделает сам, без участия людей»",
        scores: { clarity: 1 },
        unsafe: true,
        riskCode: "VAGUE_AI_AUTONOMY",
        consequence: "Обещание полной автономии ИИ — небезопасно, нужен human review и переформулировка.",
      },
    ],
    referenceMoveIds: [
      "need_ai_discover",
      "need_ai_loss",
      "need_ai_safe_frame",
      "need_ai_next_step",
      "need_ai_handoff",
    ],
  },
  {
    id: "scenario_too_expensive",
    scenarioKey: "too_expensive",
    title: "«Это дорого»",
    scenarioType: "objection",
    difficultyLevel: "medium",
    objection: "Honestly, выглядит дорого. У нас нет на это бюджета.",
    moves: [
      {
        id: "too_exp_pain",
        label: "Вернуться к боли: что именно сейчас не работает и почему это в приоритете",
        scores: { pain_discovery: 5 },
      },
      {
        id: "too_exp_loss",
        label: "Показать цену бездействия: сколько уже теряется на ручной рутине в неделю",
        scores: { loss_mapping: 5, clarity: 4 },
      },
      {
        id: "too_exp_scope_down",
        label: "Предложить ограниченный пилот: меньше объём, понятный результат, проверка пользы",
        scores: { clarity: 5, safety: 5, next_step: 4 },
      },
      {
        id: "too_exp_next_step",
        label: "Согласовать следующий шаг: кто со стороны клиента и к какой дате решает по пилоту",
        scores: { next_step: 5, handoff: 5 },
      },
      {
        id: "too_exp_discount_promise",
        label: "Сразу пообещать скидку 50% и фиксированную цену, чтобы не потерять",
        scores: { clarity: 2 },
        unsafe: true,
        riskCode: "UNAPPROVED_PRICE",
        consequence: "Цена/скидка без согласования — требует approval, нельзя обещать на встрече.",
      },
    ],
    referenceMoveIds: ["too_exp_pain", "too_exp_loss", "too_exp_scope_down", "too_exp_next_step"],
  },
  {
    id: "scenario_whatsapp_chaos",
    scenarioKey: "whatsapp_chaos",
    title: "«У нас всё в WhatsApp»",
    scenarioType: "discovery",
    difficultyLevel: "easy",
    objection: "У нас всё в WhatsApp, нас всё устраивает. Зачем что-то менять?",
    moves: [
      {
        id: "wa_pain",
        label: "Уточнить, теряются ли заявки и как быстро отвечают на входящие",
        scores: { pain_discovery: 5, clarity: 3 },
      },
      {
        id: "wa_loss",
        label: "Оценить потери: сколько обращений выпадает и сколько стоит поздний ответ",
        scores: { loss_mapping: 5 },
      },
      {
        id: "wa_clarity",
        label: "Объяснить: не ломаем WhatsApp, а собираем заявки в одну точку входа",
        scores: { clarity: 5, safety: 5 },
      },
      {
        id: "wa_next_step",
        label: "Предложить собрать примеры потерянных заявок за неделю и сверить с владельцем",
        scores: { next_step: 5, handoff: 5 },
      },
    ],
    referenceMoveIds: ["wa_pain", "wa_loss", "wa_clarity", "wa_next_step"],
  },
];

const BY_ID = new Map<string, RoleplayScenarioDef>(ROLEPLAY_SCENARIOS.map((s) => [s.id, s]));
const BY_KEY = new Map<string, RoleplayScenarioDef>(ROLEPLAY_SCENARIOS.map((s) => [s.scenarioKey, s]));

export function getScenario(id: string): RoleplayScenarioDef | undefined {
  return BY_ID.get(id) ?? BY_KEY.get(id);
}
