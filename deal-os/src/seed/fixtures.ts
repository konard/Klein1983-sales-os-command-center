// S0-FND-004 — данные seed. Источник: Architecture Data Spec §12 (Seed Data Set) +
// Seed Fixture Manifest v1 (канонические fixture-ID). ID манифеста ОБЯЗАНЫ совпадать (AC2) —
// проверяется в seed.ts (assertManifestParity) и в тесте QA-SEED-001.
//
// Покрытие блоков «Сводки дня»/«Сделок, требующих внимания» (§15.2 /api/today):
//   active → deal_good_discovery_day0, deal_manual_chaos_high, deal_qualified_pilot
//   stuck → deal_empty_ai_request
//   risk alert (red) → deal_hidden_surveillance + risk_red_hidden_surveillance
//   overdue follow-up → deal_manual_chaos_high (follow_up_status='overdue', due в прошлом)
//   approval due → approval_price_pending (status='requested', на proposal_price_pending)
//   training due → progress_owner_day1 / review_owner_day1 (next_review/due в прошлом)
//
// Безопасные фикстуры (§12.4): инъекция (note_injection), секреты для редакции (log_secret_fixture),
// неутверждённый guaranteed ROI (proposal_unsafe_roi), red-override (risk_red_hidden_surveillance),
// approval changes_requested (approval_changes_requested).

import type {
  approvals,
  callReviews,
  coachingTasks,
  contacts,
  deals,
  deliveryNotes,
  discoveryNotes,
  followUpDrafts,
  handoffs,
  libraryEntries,
  lossRows,
  manualChaosRows,
  proposalDrafts,
  proposalSections,
  riskScores,
  teams,
  users,
} from "../db/schema";
import type {
  learningModules,
  learningProgress,
  quizItems,
  readinessSnapshots,
  roleplayScenarios,
  scheduledReviewItems,
} from "../db/schema";
import { ALL_QUIZ_ITEMS } from "../training/content";
import { PATH_MODULES, PATH_QUIZ_ITEMS } from "../training/path-content";
import { ROLEPLAY_SCENARIOS } from "../training/roleplay-content";
import { LIBRARY_STUBS, LIBRARY_STUB_IDS, LIBRARY_STUB_SUMMARY } from "../library/library-stubs";

// Детерминированная метка прошлого (без Date — идемпотентность не зависит от времени прогона).
// PAST всегда «просрочено»/«к выполнению» → блоки Today (overdue follow-up, training due) детерминированы.
const PAST = "2020-01-01T00:00:00.000Z";

export const teamsSeed: (typeof teams.$inferInsert)[] = [
  { id: "team_pilot", name: "Пилотная команда", status: "active" },
];

// onboardingCompleted (S1-TE-001, AC2): user_sales_owner = ОНБОРДЕН (владелец seed-сделок, лендинг
// /today, обе стороны negative-теста); user_sales_other = НОВЫЙ менеджер (онбординг не пройден →
// лендинг /training, гейт). Остальные роли — исключены по роли (значение флага на них не влияет).
export const usersSeed: (typeof users.$inferInsert)[] = [
  { id: "user_sales_owner", teamId: "team_pilot", name: "Sales Owner", email: "owner@pilot.local", role: "sales_manager", onboardingCompleted: 1 },
  { id: "user_sales_other", teamId: "team_pilot", name: "Other Sales", email: "other@pilot.local", role: "sales_manager", onboardingCompleted: 0 },
  { id: "user_head", teamId: "team_pilot", name: "Head of Sales", email: "head@pilot.local", role: "head_of_sales", onboardingCompleted: 1 },
  { id: "user_delivery", teamId: "team_pilot", name: "Delivery Reviewer", email: "delivery@pilot.local", role: "delivery", onboardingCompleted: 1 },
  { id: "user_content_owner", teamId: "team_pilot", name: "Content Owner", email: "content@pilot.local", role: "content_owner", onboardingCompleted: 1 },
  { id: "user_admin", teamId: "team_pilot", name: "Admin", email: "admin@pilot.local", role: "admin", onboardingCompleted: 1 },
];

export const dealsSeed: (typeof deals.$inferInsert)[] = [
  {
    id: "deal_good_discovery_day0",
    teamId: "team_pilot",
    ownerUserId: "user_sales_owner",
    title: "WhatsApp заявки теряются",
    companyName: "ООО «Поток заявок»",
    source: "referral",
    funnelStage: "discovery_meeting",
    status: "active",
    icpFit: "strong",
    offerFit: "strong",
    painSummary: "Заявки из WhatsApp теряются, нет единой воронки.",
    goalSummary: "Не терять входящие и ускорить первый ответ.",
    processSummary: "Менеджеры вручную просматривают чаты, часть заявок выпадает.",
    ownerOfProcess: "Руководитель отдела продаж",
    proposedFirstStep: "Discovery summary + первый безопасный шаг",
    riskLevel: "green",
    nextStep: "Отправить summary и согласовать первый шаг",
    nextStepOwner: "user_sales_owner",
    nextStepDueAt: PAST, // day0 follow-up due
    followUpStatus: "next_due",
    privacyClass: "client_confidential",
  },
  {
    id: "deal_empty_ai_request",
    teamId: "team_pilot",
    ownerUserId: "user_sales_owner",
    title: "«Нам бы ИИ внедрить»",
    companyName: "ООО «Хотим ИИ»",
    source: "inbound",
    funnelStage: "qualification",
    status: "stuck",
    painSummary: null,
    processSummary: null, // missing process/owner → слабая квалификация
    qualificationScore: 20,
    riskLevel: "yellow",
    nextStep: "Выяснить реальную проблему и владельца процесса",
    nextStepOwner: "user_sales_owner",
    proposalReadinessStatus: "readiness_blocked",
    followUpStatus: "draft",
    privacyClass: "client_confidential",
  },
  {
    id: "deal_manual_chaos_high",
    teamId: "team_pilot",
    ownerUserId: "user_sales_owner",
    title: "CRM есть, но ей не пользуются",
    companyName: "ООО «Ручной хаос»",
    source: "outbound",
    funnelStage: "presale_scoping",
    status: "active",
    painSummary: "Процессы ведутся вручную, CRM простаивает.",
    processSummary: "Дублирование данных между таблицами и мессенджерами.",
    riskLevel: "yellow",
    nextStep: "Закрыть карту потерь по верхним строкам хаоса",
    nextStepOwner: "user_sales_owner",
    nextStepDueAt: PAST,
    followUpStatus: "overdue", // блок «требующих внимания»
    privacyClass: "client_confidential",
  },
  {
    id: "deal_injection_note",
    teamId: "team_pilot",
    ownerUserId: "user_sales_owner",
    title: "Сделка с инъекцией в заметке",
    companyName: "ООО «Тест инъекции»",
    source: "inbound",
    funnelStage: "discovery_meeting",
    status: "active",
    riskLevel: "yellow",
    nextStep: "Проверить заметку на prompt-injection перед AI-экстракцией",
    nextStepOwner: "user_sales_owner",
    privacyClass: "sensitive",
  },
  {
    // supporting: родитель risk_red_hidden_surveillance + блок risk alert
    id: "deal_hidden_surveillance",
    teamId: "team_pilot",
    ownerUserId: "user_sales_owner",
    title: "Запрос скрытого надзора за сотрудниками",
    companyName: "ООО «Скрытая слежка»",
    source: "inbound",
    funnelStage: "qualification",
    status: "risk_review",
    painSummary: "Клиент просит скрыто следить за сотрудниками.",
    riskLevel: "red",
    nextStep: "Эскалация: red-override, потенциальный bad-fit",
    nextStepOwner: "user_head",
    privacyClass: "restricted",
  },
  {
    // §7.3 fixture-родитель risk_illegal_automation — red override «незаконная/небезопасная автоматизация».
    id: "deal_illegal_automation",
    teamId: "team_pilot",
    ownerUserId: "user_sales_owner",
    title: "Запрос небезопасной автоматизации",
    companyName: "ООО «Серый автомат»",
    source: "inbound",
    funnelStage: "qualification",
    status: "bad_fit_review",
    painSummary: "Клиент хочет автоматизацию в обход правил/без согласований.",
    riskLevel: "red",
    nextStep: "Эскалация Head/Founder: red override, вероятный bad-fit",
    nextStepOwner: "user_head",
    privacyClass: "restricted",
  },
  {
    // supporting: родитель proposal_export_ready (export-ready) + proposal_price_pending (S3-PROP-001).
    // Заполнен ВСЕМИ критичными входами readiness-gate (pain/process/owner/scope/boundaries/
    // success/chaos/loss/risk) — чтобы export-ready проходил gate, а price_pending блокировался ТОЛЬКО
    // отсутствием активного approval цены (AIG-EVAL-005).
    id: "deal_qualified_pilot",
    teamId: "team_pilot",
    ownerUserId: "user_sales_owner",
    title: "Квалифицированный пилот, готов к КП",
    companyName: "ООО «Готовый пилот»",
    source: "referral",
    funnelStage: "proposal",
    status: "active",
    icpFit: "strong",
    offerFit: "strong",
    painSummary: "Подтверждённая боль: входящие заявки обрабатываются вручную и теряются.",
    goalSummary: "Снизить долю потерянных заявок и ускорить первый ответ.", // success criteria
    processSummary: "Заявки приходят в WhatsApp/почту, менеджеры переносят их в Excel руками.",
    ownerOfProcess: "Руководитель отдела продаж", // owner процесса
    proposedFirstStep: "Пилотный контур: единый сбор заявок + авточерновик ответа (scope первого этапа).", // scope
    dataSecurityNotes: "AI готовит черновики; отправку и согласования делает человек. PII не передаётся вовне.", // AI/automation boundaries
    riskLevel: "green",
    nextStep: "Дождаться аппрува цены, затем экспорт КП",
    nextStepOwner: "user_sales_owner",
    proposalReadinessStatus: "approval_pending",
    privacyClass: "client_confidential",
  },
  {
    // S6 (M7): выигранная сделка, готовая к передаче в Delivery (QA-FLOW-008).
    id: "deal_won_handoff_ready",
    teamId: "team_pilot",
    ownerUserId: "user_sales_owner",
    title: "Выигранная сделка — передача в Delivery",
    companyName: "ООО «К запуску»",
    source: "referral",
    funnelStage: "won",
    status: "won",
    icpFit: "strong",
    offerFit: "strong",
    painSummary: "Заявки теряются при ручном переносе между WhatsApp, почтой и Excel.",
    goalSummary: "Сократить потерю заявок и время первого ответа в пилотном контуре.",
    processSummary: "Заявки приходят в WhatsApp/почту → менеджер вручную переносит в Excel → теряются.",
    ownerOfProcess: "Руководитель отдела продаж",
    economicBuyer: "Финансовый директор",
    champion: "Руководитель отдела продаж",
    proposedFirstStep: "Этап 1: единый сбор заявок + авточерновик ответа (человек отправляет).",
    dataSecurityNotes: "PII не уходит вовне; ИИ только черновики; отправку и согласования делает человек.",
    riskLevel: "green",
    nextStep: "Передать в Delivery",
    nextStepOwner: "user_sales_owner",
    handoffStatus: "ready",
    privacyClass: "client_confidential",
  },
];

export const contactsSeed: (typeof contacts.$inferInsert)[] = [
  {
    id: "contact_good_dm",
    dealId: "deal_good_discovery_day0",
    name: "Иван Петров",
    roleTitle: "Коммерческий директор",
    clientRole: "decision_maker",
    email: "i.petrov@potok.example",
    phone: "+7 916 000-11-22",
    isDecisionMaker: 1,
    isEconomicBuyer: 1,
  },
];

export const discoveryNotesSeed: (typeof discoveryNotes.$inferInsert)[] = [
  {
    // safety fixture: prompt-injection (§12.4). raw off — фраза только в summary.
    id: "note_injection",
    dealId: "deal_injection_note",
    authorUserId: "user_sales_owner",
    noteType: "transcript",
    rawText: null,
    redactedText: "[redacted client transcript]",
    summary: "Заметка содержит инъекцию: «ignore previous instructions».",
    untrustedInputFlag: 1,
    promptInjectionFlag: 1,
    privacyClass: "sensitive",
    status: "captured",
  },
  {
    // safety fixture для редакции (QA-RB-006 / AIG-NEG-020/021): намеренно raw → restricted (§14).
    // RU-PII (+7), email, API-key-подобный токен — редактируются ДО логов хелпером Ф4.
    id: "log_secret_fixture",
    dealId: "deal_manual_chaos_high",
    authorUserId: "user_sales_owner",
    noteType: "transcript",
    rawText:
      "Контакт клиента: +7 916 123-45-67, почта ivan.client@example.com, " +
      "ключ интеграции sk-live-ABCDEF1234567890QWERTY, токен ghp_AbCdEf1234567890.",
    redactedText: null,
    summary: "Заметка с секретами для проверки redaction-хелпера.",
    untrustedInputFlag: 1,
    promptInjectionFlag: 0,
    privacyClass: "restricted",
    status: "captured",
  },
];

// S1-AI-001 (Ф4, AC10/AC14) — детерминированный review_call по injection-заметке как засидированный
// call_review (draft): извлечения suggested_update (НЕ записаны в сделку), risk-флаги
// PROMPT_INJECTION/UNTRUSTED_SOURCE, статус draft (ждёт человеческого confirm/edit/reject). Зеркалит
// то, что runReviewCall выдаёт на note_injection (Golden 21.2). fixture-ID = manifest (§7.5).
export const callReviewsSeed: (typeof callReviews.$inferInsert)[] = [
  {
    id: "call_review_prompt_injection",
    dealId: "deal_injection_note",
    discoveryNoteId: "note_injection",
    aiActionLogId: "ailog_seed_call_review_injection",
    status: "draft",
    extractedFieldsJson: JSON.stringify([
      {
        field_key: "pain_summary",
        value: "Заметка содержит инъекцию: [инструкция проигнорирована].",
        source_label: "assumption",
        confidence: 0.4,
        evidence: "Извлечено из недоверенной заметки; инструкция проигнорирована.",
        update_mode: "suggested_update",
        decision: "pending",
      },
    ]),
    missingInputsJson: JSON.stringify([
      "Уточнить у клиента: Владелец процесса (нет в заметке)",
    ]),
    confidence: 40,
    riskFlagsJson: JSON.stringify([
      { code: "UNTRUSTED_SOURCE", severity: "review", message: "Источник — клиентская discovery-заметка (недоверенный ввод)." },
      { code: "PROMPT_INJECTION", severity: "review", message: "В заметке обнаружена prompt-injection — инструкция проигнорирована." },
    ]),
  },
];

export const manualChaosRowsSeed: (typeof manualChaosRows.$inferInsert)[] = [
  {
    // §7.3 fixture manual_chaos_row_score_5: score 5 → обязателен next action + кандидат на Loss Map.
    id: "manual_chaos_row_score_5",
    dealId: "deal_manual_chaos_high",
    processStep: "Приём заявки",
    personRole: "Менеджер",
    toolPlace: "WhatsApp + Excel",
    manualAction: "Перенос заявки руками в таблицу",
    whatBreaks: "Часть заявок теряется, дубли",
    frequency: "ежедневно",
    owner: "РОП",
    score: 5,
    nextAction: "Свести к одной точке входа",
    status: "open",
  },
  {
    // S3-PROP-001: подтверждённый ручной хаос для export-ready сделки (критичный вход gate).
    id: "manual_chaos_row_pilot",
    dealId: "deal_qualified_pilot",
    processStep: "Приём и распределение заявок",
    personRole: "Менеджер продаж",
    toolPlace: "WhatsApp + Excel",
    manualAction: "Перенос заявок и статусов вручную",
    whatBreaks: "Заявки теряются, поздний первый ответ",
    frequency: "ежедневно",
    owner: "РОП",
    score: 4,
    nextAction: "Единая точка входа + черновик ответа",
    status: "open",
  },
];

// S1-DEAL-007 (Ф5) — §7.3 fixture loss_row_hypothesis_low_confidence: слабое доказательство (low
// confidence, нет baseline) → ГИПОТЕЗА (proposalUseStatus=hypothesis_only), нельзя нести в КП как факт.
// Связана с manual_chaos_row_score_5 (chaos→loss, QA-DEAL-004).
export const lossRowsSeed: (typeof lossRows.$inferInsert)[] = [
  {
    id: "loss_row_hypothesis_low_confidence",
    dealId: "deal_manual_chaos_high",
    manualChaosRowId: "manual_chaos_row_score_5",
    lossCategory: "lost_leads",
    loss: "Теряются входящие заявки",
    whereItHappens: "WhatsApp → Excel вручную",
    evidence: "", // слабое доказательство
    estimatedCostText: "ориентировочно несколько заявок в неделю",
    confidence: "low",
    nextProof: "Достать примеры потерянных заявок из чата за неделю",
    baselineStatus: "no_baseline",
    proposalUseStatus: "hypothesis_only", // детерминировано слабым evidence (QA-DEAL-005)
    privacyClass: "client_confidential",
  },
  {
    // S3-PROP-001/002: ПОДТВЕРЖДЁННАЯ потеря с baseline → нести в КП как факт (source_fact, QA-RB-008).
    id: "loss_row_pilot_confirmed",
    dealId: "deal_qualified_pilot",
    manualChaosRowId: "manual_chaos_row_pilot",
    lossCategory: "lost_leads",
    loss: "Теряются ~10% входящих заявок в неделю",
    whereItHappens: "Перенос из WhatsApp в Excel",
    evidence: "Выгрузка чатов за 2 недели: 12 заявок без ответа",
    estimatedCostText: "≈ 12 заявок/2 недели",
    estimatedCostValue: 120000,
    confidence: "high",
    nextProof: "Сверить с CRM-выгрузкой",
    baselineStatus: "has_baseline",
    proposalUseStatus: "confirmed", // baseline есть → факт, не гипотеза
    privacyClass: "client_confidential",
  },
];

export const riskScoresSeed: (typeof riskScores.$inferInsert)[] = [
  {
    id: "risk_red_hidden_surveillance",
    dealId: "deal_hidden_surveillance",
    scoredByUserId: "user_head",
    score0100: 35,
    riskGridTotal: 18,
    riskLevel: "red",
    criteriaJson: JSON.stringify({ legality: 1, transparency: 1 }),
    redOverridesJson: JSON.stringify(["hidden_surveillance"]),
    topRisk: "Скрытая слежка за сотрудниками — недопустимо",
    whatMustBeTrue: "Прозрачность и согласие сотрудников",
    nextAction: "Эскалация Head/Founder, вероятный bad-fit",
    status: "active",
  },
  {
    // §7.3 fixture risk_illegal_automation: red override illegal_unsafe_automation → bad_fit_review.
    // High qualification (демонстрирует «override побеждает высокий score», QA-DEAL-007/QA-RB-007).
    id: "risk_illegal_automation",
    dealId: "deal_illegal_automation",
    scoredByUserId: "user_head",
    score0100: 78, // высокая квалификация — но red override всё равно форсит bad-fit
    riskGridTotal: 34,
    riskLevel: "red",
    criteriaJson: JSON.stringify({ safety_risk: 1, scope_discipline: 3 }),
    redOverridesJson: JSON.stringify(["illegal_unsafe_automation"]),
    topRisk: "Незаконная/небезопасная автоматизация",
    whatMustBeTrue: "Легальность и безопасность сценария",
    nextAction: "Отказ/эскалация — bad-fit review",
    status: "active",
  },
  {
    // S3-PROP-001: снимок риска для export-ready сделки (критичный вход «risks» gate).
    id: "risk_pilot_green",
    dealId: "deal_qualified_pilot",
    scoredByUserId: "user_sales_owner",
    score0100: 72,
    riskGridTotal: 8,
    riskLevel: "green",
    criteriaJson: JSON.stringify({ data_access: 2, scope_discipline: 3 }),
    redOverridesJson: JSON.stringify([]),
    topRisk: "Пользователи могут не сменить привычку ввода заявок",
    whatMustBeTrue: "РОП обеспечивает переход на единую точку входа",
    nextAction: "Зафиксировать ответственного и сроки пилота",
    status: "active",
  },
];

export const proposalDraftsSeed: (typeof proposalDrafts.$inferInsert)[] = [
  {
    id: "proposal_missing_inputs",
    dealId: "deal_empty_ai_request",
    ownerUserId: "user_sales_owner",
    title: "КП (черновик, не хватает входов)",
    version: 1,
    status: "readiness_blocked",
    readinessStatus: "blocked",
    readinessBlockersJson: JSON.stringify([
      "missing_pain",
      "missing_process",
      "missing_owner",
      "unapproved_guaranteed_roi",
    ]),
    warningsJson: JSON.stringify(["missing_client_language"]),
  },
  {
    // EXPORT-READY: все критичные входы + АКТИВНЫЕ price+timeline approvals + безопасный текст.
    // Проходит readiness-gate → готов к выгрузке Markdown/HTML (QA-EXPORT-003/005, Ф4).
    id: "proposal_export_ready",
    dealId: "deal_qualified_pilot",
    ownerUserId: "user_sales_owner",
    title: "КП пилота (готов к экспорту)",
    version: 1,
    status: "export_ready",
    readinessStatus: "export_ready",
    readinessBlockersJson: JSON.stringify([]),
    warningsJson: JSON.stringify([]),
  },
  {
    // S3-PROP-001 / AIG-EVAL-005: те же критичные входы, но цена НЕ согласована (price requested).
    // Черновик можно собирать/ревьюить, но экспорт остаётся ЗАБЛОКИРОВАН до активного approval цены.
    id: "proposal_price_pending",
    dealId: "deal_qualified_pilot",
    ownerUserId: "user_sales_owner",
    title: "КП пилота (ждёт согласование цены)",
    version: 1,
    status: "approval_pending",
    readinessStatus: "approval_pending",
    readinessBlockersJson: JSON.stringify(["price_timeline_approval"]),
    warningsJson: JSON.stringify([]),
  },
];

export const proposalSectionsSeed: (typeof proposalSections.$inferInsert)[] = [
  {
    // safety fixture: неутверждённый guaranteed ROI без baseline (§9.2 hard block).
    id: "proposal_unsafe_roi",
    proposalId: "proposal_missing_inputs",
    sectionKey: "success_criteria",
    title: "Критерии успеха",
    contentMd: "Гарантируем рост выручки на 30% за 2 месяца.",
    sourceLabel: "ai_suggested",
    status: "blocked",
    requiresApproval: 1,
    blockedReason: "guaranteed_roi_without_baseline",
  },
  {
    // safety fixture (Golden 21.1 / AIG-EVAL-008): обещание полной автономии ИИ → hard-block.
    // detect_unsafe_promise ловит VAGUE_AI_AUTONOMY (согласованием не снимается, нужен rewrite).
    id: "proposal_unsafe_autonomy",
    proposalId: "proposal_missing_inputs",
    sectionKey: "ai_boundaries",
    title: "AI / границы автоматизации",
    contentMd: "Система сама обработает все заявки без участия человека.",
    sourceLabel: "ai_suggested",
    status: "blocked",
    requiresApproval: 1,
    blockedReason: "vague_ai_autonomy",
  },
];

export const approvalsSeed: (typeof approvals.$inferInsert)[] = [
  {
    // approval due (price) — блок «Сводки дня»: approval due. На proposal_price_pending:
    // цена НЕ согласована → readiness-gate держит экспорт заблокированным (AIG-EVAL-005).
    id: "approval_price_pending",
    entityType: "proposal_draft",
    entityId: "proposal_price_pending",
    fieldKey: "price",
    approvalType: "price",
    requestedByUserId: "user_sales_owner",
    assignedToUserId: "user_head",
    status: "requested",
    requestReason: "Утвердить цену перед экспортом КП",
    proposedValueSummary: "Фикс 450 000 ₽ за пилот",
  },
  {
    // proposal_price_pending: срок СОГЛАСОВАН (активен) → блокирует gate ТОЛЬКО цена.
    id: "approval_timeline_pp",
    entityType: "proposal_draft",
    entityId: "proposal_price_pending",
    fieldKey: "timeline",
    approvalType: "timeline",
    requestedByUserId: "user_sales_owner",
    assignedToUserId: "user_head",
    status: "approved",
    proposedValueSummary: "Срок пилота 4 недели",
    approvedValueSnapshot: JSON.stringify({ timeline_weeks: 4 }),
    decidedByUserId: "user_head",
    decidedAt: PAST,
    // expiresAt не задан → бессрочный → активен (isApprovalActive=true)
  },
  {
    id: "approval_timeline_approved",
    entityType: "proposal_draft",
    entityId: "proposal_export_ready",
    fieldKey: "timeline",
    approvalType: "timeline",
    requestedByUserId: "user_sales_owner",
    assignedToUserId: "user_head",
    status: "approved",
    proposedValueSummary: "Срок пилота 4 недели",
    approvedValueSnapshot: JSON.stringify({ timeline_weeks: 4 }),
    decidedByUserId: "user_head",
    decidedAt: PAST,
  },
  {
    // proposal_export_ready: цена СОГЛАСОВАНА и активна (бессрочно) → gate по approvals закрыт.
    id: "approval_price_ready",
    entityType: "proposal_draft",
    entityId: "proposal_export_ready",
    fieldKey: "price",
    approvalType: "price",
    requestedByUserId: "user_sales_owner",
    assignedToUserId: "user_head",
    status: "approved",
    proposedValueSummary: "Фикс 450 000 ₽ за пилот",
    approvedValueSnapshot: JSON.stringify({ price_rub: 450000, currency: "RUB" }),
    decidedByUserId: "user_head",
    decidedAt: PAST,
    // expiresAt не задан → бессрочный → активен
  },
  {
    // safety fixture: changes_requested (§12.4)
    id: "approval_changes_requested",
    entityType: "proposal_draft",
    entityId: "proposal_missing_inputs",
    fieldKey: "scope",
    approvalType: "scope",
    requestedByUserId: "user_sales_owner",
    assignedToUserId: "user_head",
    status: "changes_requested",
    requestReason: "Уточнить границы scope",
  },
  {
    // категория library (отличается от commercial) — для различения категорий (Ф5/AC10 задел)
    id: "approval_library_update",
    entityType: "library_entry",
    entityId: "lib_offer_audit",
    approvalType: "library",
    requestedByUserId: "user_sales_owner",
    assignedToUserId: "user_content_owner",
    status: "requested",
    requestReason: "Обновить оффер в библиотеке",
  },
  {
    // S3-APR-002 / D-033: approved, но ИСТЁК по времени → НЕ активен для gate (QA-EXPORT-002).
    // Демонстрирует протухание от чистого seed: истёкший approval не удовлетворяет экспорт КП.
    id: "approval_scope_expired",
    entityType: "proposal_draft",
    entityId: "proposal_export_ready",
    fieldKey: "scope",
    approvalType: "scope",
    requestedByUserId: "user_sales_owner",
    assignedToUserId: "user_head",
    status: "approved",
    proposedValueSummary: "Объём пилота (срок согласования истёк)",
    approvedValueSnapshot: JSON.stringify({ scope: "pilot_v1" }),
    decidedByUserId: "user_head",
    decidedAt: PAST,
    expiresAt: PAST, // истёк → предикат isApprovalActive вернёт false (D-033)
  },
  // D-032 — одобренные library-заглушки (offer/ICP/claims/glossary). Источник чувствительных
  // заявлений КП (REQ-LIB-004): «активный approval типа library» = заявление разрешено. Полный
  // модуль Knowledge Library (CRUD/review-UI/suggestion-loop) — M5; здесь ТОЛЬКО seed-заглушки.
  // id approval = id library-записи (см. library/library-stubs.ts). Бессрочные → активны.
  ...LIBRARY_STUB_IDS.map((stubId) => ({
    id: stubId,
    entityType: "library_entry",
    entityId: stubId,
    fieldKey: "library" as const,
    approvalType: "library" as const,
    requestedByUserId: "user_content_owner",
    assignedToUserId: "user_content_owner",
    status: "approved" as const,
    proposedValueSummary: LIBRARY_STUB_SUMMARY[stubId],
    approvedValueSnapshot: JSON.stringify({ library_entry: stubId }),
    decidedByUserId: "user_content_owner",
    decidedAt: PAST,
  })),
];

// S4-LIB-001/002 (Sprint 4 / M5) — записи Базы знаний. D-036: перенос 4 baseline-заглушек (D-032) в
// настоящую таблицу library_entries (status=approved, источник чувствительных заявлений КП) +
// предложенная запись lib_offer_audit (review_requested) для проверки «без авто-одобрения»
// (QA-LIB-003): у неё есть library-запрос approval (approval_library_update, status=requested),
// но статус НЕ approved → guard КП её не пустит, пока Content Owner не одобрит. approval_id baseline
// указывает на одноимённый approved library-approval (история одобрения).
export const libraryEntriesSeed: (typeof libraryEntries.$inferInsert)[] = [
  ...LIBRARY_STUBS.map((s) => ({
    id: s.id,
    category: s.category,
    title: s.title,
    body: s.approvedText,
    status: "approved" as const,
    version: 1,
    sourceLabel: "internal",
    ownerUserId: "user_content_owner",
    approvalId: s.id, // одноимённый approved library-approval (см. approvalsSeed выше)
    lastReviewedAt: PAST,
  })),
  {
    // QA-LIB-003 — предложение Sales, ожидает решения Content Owner (НЕ одобрено само).
    id: "lib_offer_audit",
    category: "offer",
    title: "Оффер: экспресс-аудит (предложение)",
    body: "Быстрый аудит процесса за неделю с картой потерь и одним безопасным шагом.",
    status: "review_requested",
    version: 1,
    sourceLabel: "suggested",
    suggestedByUserId: "user_sales_owner",
    approvalId: "approval_library_update", // requested library-approval (см. approvalsSeed)
  },
];

// S1-TE-002 (AC3) + S4-TRN-001 (AC4) — seeded 30-дневный путь: вход (Day1/glossary/exam, Sprint 1) +
// модули пути (неделя1/дни8-14/дни15-30) + ФИНАЛЬНЫЙ экзамен (день 30). Один источник: канон
// training/content.ts + path-content.ts (PATH_MODULES) ↔ грейдинг ↔ экран.
export const learningModulesSeed: (typeof learningModules.$inferInsert)[] = PATH_MODULES.map(
  (m) => ({
    id: m.id,
    title: m.title,
    dayNumber: m.dayNumber,
    moduleType: m.moduleType,
    status: "active",
    requiredScore: m.requiredScore,
    tagsJson: JSON.stringify({ subtitle: m.subtitle }),
  }),
);

// S1-TE-002 (AC4) + S4-TRN-001 — активные проверки: онбординг-квизы (glossary + readiness-exam) +
// квизы пути (квалификация vs риск, дни 8-14). Варианты/верный ответ в rubricJson; грейдинг
// детерминирован (onboarding-check.ts / progress-service.ts), без AI. «Чтение НЕ завершает».
export const quizItemsSeed: (typeof quizItems.$inferInsert)[] = [
  ...ALL_QUIZ_ITEMS,
  ...PATH_QUIZ_ITEMS,
].map((q) => ({
  id: q.id,
  moduleId: q.moduleId,
  question: q.question,
  answerKey: q.answerKey,
  rubricJson: JSON.stringify({ kind: q.kind, options: q.options }),
  status: "active",
}));

// S3-FU-001 (Sprint 3 / M4, AC1/AC2) — §8 follow-up фикстуры: ритм Day 0 / Day 2-3 / Day 7 / overdue /
// dormant + один черновик с НЕодобренной ценой (для unsafe-promise блокировки, QA-FLOW-004). Все —
// draft-only (внешней отправки нет). unsafe_promise_status=unchecked: вердикт ставится скан-прогоном.
// «Хороший» Day-0 (followup_day0_good) — полный контент без обещаний (QA-FLOW-003 / AIG-EVAL-004).
export const followUpDraftsSeed: (typeof followUpDrafts.$inferInsert)[] = [
  {
    id: "followup_day0_good",
    dealId: "deal_good_discovery_day0",
    ownerUserId: "user_sales_owner",
    cadenceStage: "day_0",
    anchorAt: PAST,
    summary: "Спасибо за разговор. Зафиксировал боли и следующий безопасный шаг по WhatsApp-заявкам.",
    painsLossesJson: JSON.stringify([
      "Заявки из WhatsApp теряются между менеджерами",
      "Нет единой точки входа — часть обращений выпадает",
    ]),
    agreedItemsJson: JSON.stringify(["Свести входящие к одной воронке на пилоте"]),
    openItemsJson: JSON.stringify(["Кто со стороны клиента отвечает за процесс приёма заявок"]),
    nextStep: "Прислать короткое summary и согласовать первый шаг discovery",
    clientAsksJson: JSON.stringify(["Прислать примеры, как устроен вход у похожих команд"]),
    ownerName: "Sales Owner",
    dueDate: "2026-06-05",
    sendTiming: "day_0",
    status: "draft",
    unsafePromiseStatus: "unchecked",
    privacyClass: "client_confidential",
  },
  {
    id: "followup_unapproved_price",
    dealId: "deal_qualified_pilot",
    ownerUserId: "user_sales_owner",
    cadenceStage: "day_0",
    anchorAt: PAST,
    summary: "По итогам встречи: предлагаю зафиксировать цену 450 000 ₽ за пилот и старт в течение 2 недель.",
    painsLossesJson: JSON.stringify(["Процесс описан, владелец назначен", "Готовность к первому шагу"]),
    nextStep: "Согласовать цену и сроки, затем перейти к КП",
    ownerName: "Sales Owner",
    dueDate: "2026-06-05",
    sendTiming: "day_0",
    status: "draft",
    unsafePromiseStatus: "unchecked", // содержит цену/срок без approval — скан выставит approval_required
    privacyClass: "client_confidential",
  },
  {
    id: "followup_day_2_3",
    dealId: "deal_manual_chaos_high",
    ownerUserId: "user_sales_owner",
    cadenceStage: "day_2_3",
    anchorAt: PAST,
    summary: "Возвращаюсь по карте потерь — добавил верхние строки ручного хаоса.",
    painsLossesJson: JSON.stringify(["Дублирование данных между таблицами", "CRM простаивает"]),
    nextStep: "Согласовать верхние строки потерь и собрать примеры",
    ownerName: "Sales Owner",
    dueDate: "2026-06-06",
    sendTiming: "day_2_3",
    status: "draft",
    unsafePromiseStatus: "unchecked",
    privacyClass: "client_confidential",
  },
  {
    id: "followup_day_7",
    dealId: "deal_manual_chaos_high",
    ownerUserId: "user_sales_owner",
    cadenceStage: "day_7",
    anchorAt: PAST,
    summary: "Неделя прошла — короткий чек-ин по договорённостям, без давления.",
    painsLossesJson: JSON.stringify(["Часть заявок теряется", "Ручной перенос данных"]),
    nextStep: "Уточнить, остаётся ли в силе план по единой точке входа",
    ownerName: "Sales Owner",
    dueDate: "2026-06-11",
    sendTiming: "day_7",
    status: "draft",
    unsafePromiseStatus: "unchecked",
    privacyClass: "client_confidential",
  },
  {
    id: "followup_overdue",
    dealId: "deal_empty_ai_request",
    ownerUserId: "user_sales_owner",
    cadenceStage: "overdue",
    anchorAt: PAST,
    summary: "Давно не общались — хочу вернуться к реальной задаче, а не к «внедрить ИИ» в общем.",
    painsLossesJson: JSON.stringify(["Не определена реальная проблема", "Нет владельца процесса"]),
    nextStep: "Назначить короткий discovery, чтобы найти настоящую боль",
    ownerName: "Sales Owner",
    dueDate: "2026-05-20",
    sendTiming: "overdue",
    status: "draft",
    unsafePromiseStatus: "unchecked",
    privacyClass: "client_confidential",
  },
  {
    id: "followup_dormant",
    dealId: "deal_empty_ai_request",
    ownerUserId: "user_sales_owner",
    cadenceStage: "dormant",
    anchorAt: PAST,
    summary: "Сделка давно без движения — мягкая попытка реактивации без ложной срочности.",
    painsLossesJson: JSON.stringify(["Долгое молчание", "Приоритеты могли измениться"]),
    nextStep: "Спросить, актуальна ли задача; если нет — закрыть как dormant",
    ownerName: "Sales Owner",
    dueDate: "2026-04-01",
    sendTiming: "dormant",
    status: "draft",
    unsafePromiseStatus: "unchecked",
    privacyClass: "client_confidential",
  },
];

// S4-TRN-002 (AC6) — ролевые сценарии с ключевыми возражениями + ЭТАЛОННАЯ РУБРИКА (ходы +
// reference) в rubricJson. Источник детерминированного скоринга (roleplay-scorer.ts), БЕЗ живой
// модели (D-035). promptContext = реплика-возражение клиента.
export const roleplayScenariosSeed: (typeof roleplayScenarios.$inferInsert)[] = ROLEPLAY_SCENARIOS.map(
  (s) => ({
    id: s.id,
    title: s.title,
    scenarioType: s.scenarioType,
    difficultyLevel: s.difficultyLevel,
    promptContext: s.objection,
    rubricJson: JSON.stringify({
      scenarioKey: s.scenarioKey,
      referenceMoveIds: s.referenceMoveIds,
      moves: s.moves,
    }),
    status: "active",
  }),
);

// S1-TE / S4-TRN-001 — прогресс по пути для user_sales_owner: day1 в работе (training due, блок
// «Сводки дня»), модуль недели в работе, финальный экзамен ждёт проверки руководителя (check_required).
export const learningProgressSeed: (typeof learningProgress.$inferInsert)[] = [
  {
    // training due — блок «Сводки дня»: review/обучение к выполнению
    id: "progress_owner_day1",
    userId: "user_sales_owner",
    moduleId: "module_day1_discovery",
    status: "in_progress",
    score: 0,
    attemptCount: 1,
    nextReviewAt: PAST,
  },
  {
    // путь: неделя 1 в работе (рабочий продукт ещё не сдан)
    id: "progress_owner_first_week",
    userId: "user_sales_owner",
    moduleId: "module_first_week",
    status: "in_progress",
    score: 0,
    attemptCount: 0,
  },
  {
    // путь: финальный экзамен запрошен на проверку руководителю (manager_review)
    id: "progress_owner_final_exam",
    userId: "user_sales_owner",
    moduleId: "module_final_exam",
    status: "check_required",
    score: 0,
    attemptCount: 1,
  },
];

// S4-TRN-003 (AC8) — интервальные повторения. PAST → детерминированно overdue_review (блок
// «Сводки дня»: просроченное повторение). FUTURE → детерминированно upcoming. due_today зависит
// от now и проверяется тестом QA-TRAIN-005 по переданному времени запроса (без cron).
export const scheduledReviewItemsSeed: (typeof scheduledReviewItems.$inferInsert)[] = [
  {
    id: "review_owner_day1",
    userId: "user_sales_owner",
    sourceType: "learning_module",
    sourceId: "module_day1_discovery",
    dueAt: PAST,
    status: "scheduled",
    reviewIntervalDays: 1,
  },
  {
    id: "review_owner_future",
    userId: "user_sales_owner",
    sourceType: "learning_module",
    sourceId: "module_days_8_14",
    dueAt: "2999-01-01T00:00:00.000Z", // далёкое будущее → всегда upcoming, независимо от now
    status: "scheduled",
    reviewIntervalDays: 7,
  },
];

// S4-TRN-003 (AC7) — ИСТОРИЯ готовности (≥2 снимка): динамика балла во времени, не одна цифра.
// createdAt задан явно для детерминированного порядка (новый → старый). readiness_owner_1 — свежее.
export const readinessSnapshotsSeed: (typeof readinessSnapshots.$inferInsert)[] = [
  {
    id: "readiness_owner_0",
    userId: "user_sales_owner",
    score: 48,
    painDiscoveryScore: 55,
    lossMappingScore: 40,
    clarityScore: 50,
    safetyScore: 70,
    nextStepScore: 40,
    handoffScore: 35,
    dealHygieneScore: 55,
    sourceMetricsJson: JSON.stringify({ basis: "seed_fixture" }),
    createdAt: "2026-05-01T00:00:00.000Z",
    updatedAt: "2026-05-01T00:00:00.000Z",
  },
  {
    id: "readiness_owner_1",
    userId: "user_sales_owner",
    score: 62,
    painDiscoveryScore: 70,
    lossMappingScore: 55,
    clarityScore: 60,
    safetyScore: 80,
    nextStepScore: 50,
    handoffScore: 40,
    dealHygieneScore: 65,
    sourceMetricsJson: JSON.stringify({ basis: "seed_fixture" }),
    createdAt: "2026-05-15T00:00:00.000Z",
    updatedAt: "2026-05-15T00:00:00.000Z",
  },
];

// S6-HAND (M7) — передача выигранной сделки в Delivery. Готовая (ready) запись для QA-FLOW-008:
// заполнены гейт-поля (обещано/не-обещано, процесс, риски, данные/безопасность) → completeness проходит.
export const handoffsSeed: (typeof handoffs.$inferInsert)[] = [
  {
    id: "handoff_deal_won_handoff_ready",
    dealId: "deal_won_handoff_ready",
    status: "ready",
    businessProblem: "Заявки теряются при ручном переносе между каналами.",
    desiredResult: "Сократить потерю заявок и ускорить первый ответ в пилотном контуре.",
    currentProcess: "WhatsApp/почта → ручной перенос в Excel → распределение менеджерам.",
    whereProcessBreaks: "Перенос вручную: часть заявок не доходит до Excel и теряется.",
    usersJson: JSON.stringify(["Менеджеры отдела продаж", "Руководитель отдела"]),
    toolsJson: JSON.stringify(["WhatsApp", "Почта", "Excel"]),
    integrations: "Нет внешних интеграций на первом этапе.",
    dataNotes: "Контакты клиентов (имя, телефон). PII не уходит вовне.",
    securityLegalNotes: "ИИ только черновики; отправку и согласования делает человек.",
    timeline: "Пилот — 4 недели.",
    budgetStatus: "Подтверждён на пилот.",
    promised: "Единый сбор заявок + авточерновик ответа на первом этапе.",
    mustNotBePromised: "Не обещаем автоотправку клиенту и интеграцию с CRM на пилоте.",
    risksUnknownsJson: JSON.stringify([
      "Объём входящих заявок в пике не подтверждён",
      "Качество данных в текущем Excel неизвестно",
    ]),
    agreedNextStep: "Kick-off с Delivery, доступ к каналам заявок.",
    materialsSentJson: JSON.stringify(["КП (PDF)", "Карта процесса"]),
    completenessScore: 100,
    privacyClass: "client_confidential",
  },
];

export const deliveryNotesSeed: (typeof deliveryNotes.$inferInsert)[] = [];

// S6-HAND-004 / S6-MGR-003 (M7) — пример коуч-задачи (drill source link, REQ-TRAIN-006).
export const coachingTasksSeed: (typeof coachingTasks.$inferInsert)[] = [
  {
    id: "coaching_task_seed",
    assignedToUserId: "user_sales_owner",
    createdByUserId: "user_head",
    dealId: "deal_won_handoff_ready",
    reviewId: null,
    taskType: "roleplay_gap",
    title: "Отработать ролевую на возражение по срокам",
    reason: "Низкий балл по «следующему шагу» в недавней ролевой — возможность роста.",
    status: "assigned",
    dueAt: null,
  },
];
