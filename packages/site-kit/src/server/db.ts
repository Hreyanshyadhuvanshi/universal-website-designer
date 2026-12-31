/**
 * Small database interface used by all server modules. Statements use "?" parameters;
 * values are never pasted into SQL text. The only adapter today is SQLite, which is
 * part of Node.js. An adapter for another database implements the same interface.
 */
import { AsyncLocalStorage } from "node:async_hooks";
import { mkdirSync } from "node:fs";
import { open as openFile } from "node:fs/promises";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";

export type Value = string | number | null;

export interface Database {
  get<T>(sql: string, ...params: Value[]): Promise<T | undefined>;
  all<T>(sql: string, ...params: Value[]): Promise<T[]>;
  run(sql: string, ...params: Value[]): Promise<{ changes: number; lastId: number }>;
  /** Run a script and one closing statement as a single transaction (used by migrations). */
  atomically(script: string, then: { sql: string; params: Value[] }): Promise<void>;
  /**
   * Everything `work` writes is kept together, or none of it when it throws or the server stops.
   * Other requests wait meanwhile, so never call another service inside it.
   */
  transaction<T>(work: () => Promise<T>): Promise<T>;
  /** Everything written so far is on the disk afterwards and survives a power failure. */
  settle(): Promise<void>;
  /** Write a consistent copy of the database to a new file. */
  backupTo(file: string): Promise<void>;
  close(): Promise<void>;
}

export function openSqlite(file: string): Database {
  if (file !== ":memory:") mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec("PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");
  // NORMAL leaves the last writes to the system for some seconds; settle() puts them on the disk.
  if (file !== ":memory:") db.exec("PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;");
  const plain = <T>(row: unknown): T => ({ ...(row as object) }) as T;
  // There is one connection: while a transaction is open, only the code that opened it may use it.
  const owner = new AsyncLocalStorage<{ done: boolean }>();
  let open: Promise<void> | null = null;
  let running: Promise<void> = Promise.resolve();
  let waiting: Promise<void> | null = null;
  /** Beside the website's work, because a slow disk takes a tenth of a second. SQLite keeps no lock on this file. */
  const toDisk = async () => {
    if (file === ":memory:") return;
    const log = await openFile(`${file}-wal`, "r+");
    try {
      await log.sync();
    } finally {
      await log.close();
    }
  };
  const turn = async () => {
    const mine = owner.getStore();
    while (open && (!mine || mine.done)) await open;
  };
  return {
    async get<T>(sql: string, ...params: Value[]) {
      await turn();
      const row = db.prepare(sql).get(...params);
      return row === undefined ? undefined : plain<T>(row);
    },
    async all<T>(sql: string, ...params: Value[]) {
      await turn();
      return db.prepare(sql).all(...params).map((row) => plain<T>(row));
    },
    async run(sql: string, ...params: Value[]) {
      await turn();
      const result = db.prepare(sql).run(...params);
      return { changes: Number(result.changes), lastId: Number(result.lastInsertRowid) };
    },
    async transaction<T>(work: () => Promise<T>) {
      const mine = owner.getStore();
      if (mine && !mine.done) return work();
      while (open) await open;
      db.exec("BEGIN IMMEDIATE");
      let release = () => {};
      open = new Promise<void>((done) => {
        release = done;
      });
      const store = { done: false };
      try {
        const result = await owner.run(store, work);
        db.exec("COMMIT");
        return result;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      } finally {
        store.done = true;
        open = null;
        release();
      }
    },
    async atomically(script, then) {
      await turn();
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
    settle() {
      // One write to the disk at a time; everybody who comes during it shares the next one.
      waiting ??= running.catch(() => {}).then(() => {
        running = waiting ?? Promise.resolve();
        waiting = null;
        return toDisk();
      });
      return waiting;
    },
    async backupTo(target) {
      await turn();
      mkdirSync(dirname(target), { recursive: true });
      db.prepare("VACUUM INTO ?").run(target);
    },
    async close() {
      db.close();
    },
  };
}
