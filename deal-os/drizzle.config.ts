// drizzle-kit config (D-005). Диалект SQLite; миграции — в ./drizzle, схема — ./src/db/schema.
// Команды: npm run db:generate (генерация SQL-миграций), db:migrate, db:reset, db:seed.
import { defineConfig } from "drizzle-kit";
import { resolveDbPath } from "./src/db/client";

export default defineConfig({
  dialect: "sqlite",
  schema: "./src/db/schema/index.ts",
  out: "./drizzle",
  dbCredentials: { url: resolveDbPath() },
  strict: true,
  verbose: true,
});
