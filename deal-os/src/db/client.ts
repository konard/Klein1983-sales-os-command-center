// S0-FND-002 — SQLite connection (D-005).
// Контракт безопасности фундамента (AC5): better-sqlite3 — синхронный single-writer;
// держим РОВНО ОДНО соединение на процесс, WAL + busy_timeout, чтобы конкурентная
// запись не давала SQLITE_BUSY и предсказуемо соблюдался порядок validate→redact→tx→log.
//
// Путь к БД — через env DB_PATH (провизия Docker-deferred D-023): по умолчанию
// каталог deal-os/data/, который контейнер позже монтирует томом без правок кода.

import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import * as schema from "./schema";

export type DbConnection = ReturnType<typeof Database>;
export type Db = ReturnType<typeof buildDrizzle>;

/** Абсолютный путь к файлу БД: DB_PATH или дефолт deal-os/data/deal-os.db. */
export function resolveDbPath(): string {
  const fromEnv = process.env.DB_PATH?.trim();
  // process.cwd() при запуске npm-скриптов из deal-os/ = сама deal-os/.
  return resolve(fromEnv && fromEnv.length > 0 ? fromEnv : "data/deal-os.db");
}

/** Открыть соединение и применить безопасные PRAGMA (WAL + busy_timeout). */
export function openConnection(dbPath: string): DbConnection {
  if (dbPath !== ":memory:") {
    mkdirSync(dirname(dbPath), { recursive: true });
  }
  const conn = new Database(dbPath);
  conn.pragma("journal_mode = WAL"); // конкурентное чтение при одном писателе
  conn.pragma("busy_timeout = 5000"); // ждать освобождения writer-lock, не падать сразу
  conn.pragma("foreign_keys = ON"); // FK-целостность доменной схемы
  return conn;
}

function buildDrizzle(conn: DbConnection) {
  return drizzle(conn, { schema });
}

/**
 * Явная фабрика — соединение + drizzle на конкретный путь.
 * Используется миграциями/reset/seed и тестами (временный/in-memory путь),
 * чтобы рантайм-синглтон не кэшировал тестовый путь.
 */
export function createDb(dbPath: string = resolveDbPath()): {
  db: Db;
  conn: DbConnection;
} {
  const conn = openConnection(dbPath);
  return { db: buildDrizzle(conn), conn };
}

// --- Рантайм-синглтон приложения: РОВНО ОДНО соединение на процесс (AC5). ---
let singleton: { db: Db; conn: DbConnection } | null = null;

/** Единственное соединение приложения (ленивое). Не использовать в тестах. */
export function getDb(): Db {
  if (!singleton) {
    singleton = createDb();
  }
  return singleton.db;
}

export { schema };
