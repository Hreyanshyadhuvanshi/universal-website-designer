/**
 * Small database interface used by all server modules. Statements use "?" parameters;
 * values are never pasted into SQL text. The only adapter today is SQLite, which is
 * part of Node.js. An adapter for another database implements the same interface.
 */
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";

export type Value = string | number | null;

export interface Database {
  get<T>(sql: string, ...params: Value[]): Promise<T | undefined>;
  all<T>(sql: string, ...params: Value[]): Promise<T[]>;
  run(sql: string, ...params: Value[]): Promise<{ changes: number; lastId: number }>;
  /** Run a script and one closing statement as a single transaction (used by migrations). */
  atomically(script: string, then: { sql: string; params: Value[] }): Promise<void>;
  /** Write a consistent copy of the database to a new file. */
  backupTo(file: string): Promise<void>;
  close(): Promise<void>;
}

export function openSqlite(file: string): Database {
  if (file !== ":memory:") mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec("PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");
  if (file !== ":memory:") db.exec("PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;");
  const plain = <T>(row: unknown): T => ({ ...(row as object) }) as T;
  return {
    async get<T>(sql: string, ...params: Value[]) {
      const row = db.prepare(sql).get(...params);
      return row === undefined ? undefined : plain<T>(row);
    },
    async all<T>(sql: string, ...params: Value[]) {
      return db.prepare(sql).all(...params).map((row) => plain<T>(row));
    },
    async run(sql: string, ...params: Value[]) {
      const result = db.prepare(sql).run(...params);
      return { changes: Number(result.changes), lastId: Number(result.lastInsertRowid) };
    },
    async atomically(script, then) {
      db.exec("BEGIN IMMEDIATE");
      try {
        db.exec(script);
        db.prepare(then.sql).run(...then.params);
        db.exec("COMMIT");
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
    async backupTo(target) {
      mkdirSync(dirname(target), { recursive: true });
      db.prepare("VACUUM INTO ?").run(target);
    },
    async close() {
      db.close();
    },
  };
}
