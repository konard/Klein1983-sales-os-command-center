// S0-FND-002 — полный reset БД (npm run db:reset).
// Удаляет файл БД (+ WAL/SHM) по DB_PATH и заново применяет миграции. Чистая база для
// smoke от нуля (Ф6) и локальной разработки. Не сидирует — seed запускается отдельно (db:seed).
import { existsSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { runMigrations } from "./migrate";
import { resolveDbPath } from "./client";

export function resetDatabase(dbPath: string = resolveDbPath()): void {
  if (dbPath !== ":memory:") {
    for (const suffix of ["", "-wal", "-shm"]) {
      const f = dbPath + suffix;
      if (existsSync(f)) rmSync(f);
    }
  }
  runMigrations(dbPath);
}

// CLI: tsx src/db/reset.ts
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const path = resolveDbPath();
  resetDatabase(path);
  console.log(`[db:reset] dropped + re-migrated → ${path}`);
}
