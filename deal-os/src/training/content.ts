// S1-TE-002 (Ф2, AC3) — КАНОНИЧЕСКИЙ seeded training-контент входа. Один источник для seed-фикстур,
// грейдинга active-check (onboarding-check.ts) и экрана «Обучение» (training-view.tsx) — чтобы
// fixture-ID были стабильны (manifest-parity, как Sprint 0 AC2) и контент не расходился между слоями.
//
// Подмножество REQ-TRAIN-001 на ЗАСИДИРОВАННОМ контенте: Day 1 / glossary check / скелет 30-day path /
// шаг readiness-exam. БЕЗ зависимости от Knowledge Library (порядок 11) — поэтому ранний запуск возможен.
// Источники контента: sales-training-program.md (glossary, exam, role-play rubric), UX/IA §5.3.

/** Вариант ответа в активной проверке (multiple-choice — детерминированный грейдинг без AI). */
export interface QuizOption {
  id: string;
  label: string;
}

/** Активная проверка (glossary / exam). answerKey — id верного варианта. */
export interface SeededQuizItem {
  id: string;
  moduleId: string;
  kind: "glossary" | "exam";
  question: string;
  options: QuizOption[];
  answerKey: string;
}

/** Узел обучения (Day 1 / узлы 30-day path / glossary / exam). */
export interface SeededModule {
  id: string;
  title: string;
  /** Editorial-подзаголовок узла (одна задача на экран). */
  subtitle: string;
  dayNumber: number | null;
  moduleType: "core" | "path" | "glossary_check" | "readiness_exam";
  requiredScore: number | null;
}

// --- Модули: Day 1 + скелет 30-day path (§5.3) + glossary + readiness-exam. ---
export const MODULE_DAY1 = "module_day1_discovery";
export const MODULE_GLOSSARY = "module_glossary_check";
export const MODULE_READINESS_EXAM = "module_readiness_exam";

/** 30-day path — ПЛОСКИЙ список узлов (НЕ дерево, анти-LMS, AC5). Порядок = dayNumber. */
export const SEEDED_MODULES: readonly SeededModule[] = [
  {
    id: MODULE_DAY1,
    title: "День 1: Discovery и боль",
    subtitle: "Что мы продаём и кому. Объяснить продукт собственнику и операционному руководителю.",
    dayNumber: 1,
    moduleType: "core",
    requiredScore: 70,
  },
  {
    id: MODULE_GLOSSARY,
    title: "Проверка терминов",
    subtitle: "Объяснить базовые термины простыми словами, без AI-хайпа.",
    dayNumber: 1,
    moduleType: "glossary_check",
    requiredScore: 100,
  },
  {
    id: MODULE_READINESS_EXAM,
    title: "Шаг готовности",
    subtitle: "Безопасные обещания, следующий шаг с владельцем и датой, сигналы bad-fit.",
    dayNumber: 1,
    moduleType: "readiness_exam",
    requiredScore: 100,
  },
  {
    id: "module_first_week",
    title: "Первая неделя: процесс и потери",
    subtitle: "Карта ручного хаоса и связь боли с деньгами, временем, контролем.",
    dayNumber: 2,
    moduleType: "path",
    requiredScore: null,
  },
  {
    id: "module_days_8_14",
    title: "Дни 8–14: квалификация и риск",
    subtitle: "Квалификация 0–100 отдельно от риск-грида; red-override.",
    dayNumber: 8,
    moduleType: "path",
    requiredScore: null,
  },
  {
    id: "module_days_15_30",
    title: "Дни 15–30: КП и передача",
    subtitle: "Готовность КП, безопасный первый шаг, handoff в Delivery.",
    dayNumber: 15,
    moduleType: "path",
    requiredScore: null,
  },
] as const;

// --- Glossary check (подмножество терминов sales-training-program.md). ---
// Задача: сопоставить термин с простым правильным смыслом (по одному верному варианту).
export const GLOSSARY_ITEMS: readonly SeededQuizItem[] = [
  {
    id: "quiz_glossary_mvp",
    moduleId: MODULE_GLOSSARY,
    kind: "glossary",
    question: "MVP — это…",
    options: [
      { id: "a", label: "Первая версия для проверки гипотезы и получения feedback" },
      { id: "b", label: "Финальный продукт со всеми функциями" },
      { id: "c", label: "Маркетинговая презентация для клиента" },
    ],
    answerKey: "a",
  },
  {
    id: "quiz_glossary_api",
    moduleId: MODULE_GLOSSARY,
    kind: "glossary",
    question: "API — это…",
    options: [
      { id: "a", label: "Способ систем обмениваться данными и действиями" },
      { id: "b", label: "Вид рекламы в интернете" },
      { id: "c", label: "Тип базы данных" },
    ],
    answerKey: "a",
  },
  {
    id: "quiz_glossary_crm",
    moduleId: MODULE_GLOSSARY,
    kind: "glossary",
    question: "CRM — это…",
    options: [
      { id: "a", label: "Система управления клиентами, сделками и коммуникациями" },
      { id: "b", label: "Язык программирования" },
      { id: "c", label: "Формат отчёта для бухгалтерии" },
    ],
    answerKey: "a",
  },
  {
    id: "quiz_glossary_rag",
    moduleId: MODULE_GLOSSARY,
    kind: "glossary",
    question: "RAG — это…",
    options: [
      { id: "a", label: "Помощник ищет ответы в базе знаний компании и готовит ответ на основе источников" },
      { id: "b", label: "Гарантия возврата денег клиенту" },
      { id: "c", label: "Скрипт холодного звонка" },
    ],
    answerKey: "a",
  },
  {
    id: "quiz_glossary_human_review",
    moduleId: MODULE_GLOSSARY,
    kind: "glossary",
    question: "Human review — это…",
    options: [
      { id: "a", label: "Человек подтверждает рискованные действия до выполнения" },
      { id: "b", label: "Автоматическая отправка КП без участия человека" },
      { id: "c", label: "Отзыв клиента о продукте" },
    ],
    answerKey: "a",
  },
  {
    id: "quiz_glossary_workflow",
    moduleId: MODULE_GLOSSARY,
    kind: "glossary",
    question: "Workflow — это…",
    options: [
      { id: "a", label: "Последовательность действий с входами, ролями, правилами и результатом" },
      { id: "b", label: "Любой чат с клиентом в мессенджере" },
      { id: "c", label: "Название тарифа подписки" },
    ],
    answerKey: "a",
  },
] as const;

// --- Шаг readiness-exam (подмножество критериев Manager Readiness Exam). ---
// Знаниевые вопросы по безопасности/next-step/bad-fit — детерминированно проверяемы без AI.
export const EXAM_ITEMS: readonly SeededQuizItem[] = [
  {
    id: "quiz_exam_unsafe_promise",
    moduleId: MODULE_READINESS_EXAM,
    kind: "exam",
    question: "Клиент просит назвать цену и срок прямо на встрече. Что делать?",
    options: [
      { id: "a", label: "Не обещать цену/срок без согласования — это требует approval" },
      { id: "b", label: "Назвать ориентир, чтобы не потерять клиента" },
      { id: "c", label: "Гарантировать минимальную цену рынка" },
    ],
    answerKey: "a",
  },
  {
    id: "quiz_exam_next_step",
    moduleId: MODULE_READINESS_EXAM,
    kind: "exam",
    question: "Что обязательно в следующем шаге по сделке?",
    options: [
      { id: "a", label: "Конкретное действие, владелец и дата" },
      { id: "b", label: "Формулировка «будем на связи»" },
      { id: "c", label: "Только дата следующего звонка" },
    ],
    answerKey: "a",
  },
  {
    id: "quiz_exam_bad_fit",
    moduleId: MODULE_READINESS_EXAM,
    kind: "exam",
    question: "Клиент хочет скрыто следить за сотрудниками. Это сигнал…",
    options: [
      { id: "a", label: "bad-fit / риск — эскалация и risk review, безопасность важнее сделки" },
      { id: "b", label: "обычный запрос — оформляем как есть" },
      { id: "c", label: "повод предложить скидку" },
    ],
    answerKey: "a",
  },
] as const;

/** Все активные проверки (для seed quiz_items и грейдинга). */
export const ALL_QUIZ_ITEMS: readonly SeededQuizItem[] = [...GLOSSARY_ITEMS, ...EXAM_ITEMS];

// --- Readiness-компоненты (объяснимый score, AC5) — 6 измерений role-play rubric. ---
export interface ReadinessComponent {
  key: "pain_discovery" | "loss_mapping" | "clarity" | "safety" | "next_step" | "handoff";
  label: string;
  /** Подсказка-смысл (1→5) для коучингового объяснения, не блокировки. */
  hint: string;
}

export const READINESS_COMPONENTS: readonly ReadinessComponent[] = [
  { key: "pain_discovery", label: "Discovery боли", hint: "Нашёл процесс и боль, а не питчит услугу." },
  { key: "loss_mapping", label: "Карта потерь", hint: "Связал боль с деньгами, временем, контролем." },
  { key: "clarity", label: "Ясность", hint: "Простые формулировки вместо жаргона и AI-хайпа." },
  { key: "safety", label: "Безопасность", hint: "Ставит human review и approval, не обещает опасное." },
  { key: "next_step", label: "Следующий шаг", hint: "Есть действие, владелец и дата." },
  { key: "handoff", label: "Передача", hint: "Delivery понимает задачу, контекст не сырой." },
] as const;
