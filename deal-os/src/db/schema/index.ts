// Единая точка схемы для drizzle-клиента (рантайм реэкспортирует ВСЁ).
//
// Порядок миграций (pre-mortem P11): инфра-подмиграция 0000 (audit_logs, analytics_events,
// ai_action_logs, seed_runs) сгенерирована РАНЬШЕ доменных таблиц, чтобы потребители Ф4-Ф5
// не встали. Доменные + training-таблицы — миграция 0001.
export * from "./infra";
export * from "./domain";
export * from "./training";
