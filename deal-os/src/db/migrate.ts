// S0-FND-002 — применение миграций (npm run db:migrate).
// Применяет drizzle/*.sql по порядку (0000 инфра → 0001 домен) к БД по DB_PATH.
import { fileURLToPath } from "node:url";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { createDb, resolveDbPath } from "./client";

export function runMigrations(dbPath: string = resolveDbPath()): void {
  const { db, conn } = createDb(dbPath);
  migrate(db, { migrationsFolder: "drizzle" });
  conn.close();
}

// CLI: tsx src/db/migrate.ts
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const path = resolveDbPath();
  runMigrations(path);
  console.log(`[db:migrate] applied migrations → ${path}`);
}
