/** Put a backup made by the `backup` command back in place of the website's database. */
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { openSqlite } from "./db";

export const checksum = (file: string) => createHash("sha256").update(readFileSync(file)).digest("hex");

/** Throws unless this is an undamaged database of a website of this kind. */
export function checkHealthy(db: DatabaseSync): void {
  const integrity = db.prepare("PRAGMA integrity_check").get() as { integrity_check?: string } | undefined;
  if (integrity?.integrity_check !== "ok") throw new Error("damaged");
  db.prepare("SELECT COUNT(*) FROM schema_migrations").get();
  db.prepare("SELECT COUNT(*) FROM users").get();
}

/** The backup must be a whole, healthy database of a website of this kind; nothing is replaced otherwise. */
function check(source: string): void {
  if (!existsSync(source)) throw new Error("The backup file does not exist");
  // SQLite cannot see a changed character inside a value; the checksum written with the backup can.
  const sum = `${source}.sha256`;
  if (existsSync(sum) && readFileSync(sum, "utf8").trim() !== checksum(source)) throw new Error("The backup is damaged: it does not match its checksum file. Nothing was changed.");
  let db: DatabaseSync | undefined;
  try {
    db = new DatabaseSync(source, { readOnly: true });
    checkHealthy(db);
  } catch {
    throw new Error("This file is not a usable backup of this website's database");
  } finally {
    db?.close();
  }
}

/**
 * A running website would go on writing into the file that was replaced, and lose those bookings. Only the last
 * user of a database can leave the write-ahead log, on every system.
 */
function checkUnused(file: string): void {
  const db = new DatabaseSync(file);
  try {
    db.exec("PRAGMA busy_timeout = 1000; PRAGMA journal_mode = DELETE;");
  } catch (error) {
    if (!/locked|busy/i.test((error as Error).message)) throw error;
    throw new Error("The website is still running. Stop it, then restore. Nothing was changed.");
  } finally {
    db.close();
  }
}

/**
 * Replaces `target` with the backup. The website must be stopped. The database that is replaced is first
 * copied to `safetyDir`; its path is returned (empty when there was no database yet).
 * Run the migrate command afterwards when the backup is older than the website's software.
 */
export async function restoreDatabase(target: string, source: string, safetyDir: string, now = Date.now()): Promise<string> {
  const from = resolve(source);
  const to = resolve(target);
  if (from === to) throw new Error("Choose a backup file, not the database itself");
  check(from);
  let safety = "";
  if (existsSync(to)) {
    checkUnused(to);
    safety = join(safetyDir, `before-restore-${new Date(now).toISOString().replace(/[:.]/g, "-")}.db`);
    if (existsSync(safety)) throw new Error("A safety copy with this name exists already; try again in a second");
    const current = openSqlite(to);
    try {
      await current.backupTo(safety);
    } finally {
      await current.close();
    }
  }
  mkdirSync(dirname(to), { recursive: true });
  // Copied beside the database and checked again, then swapped in: the live file is never half written.
  const staged = `${to}.restoring`;
  try {
    copyFileSync(from, staged);
    check(staged);
    if (checksum(staged) !== checksum(from)) throw new Error("The copy of the backup does not match it. Nothing was changed.");
    for (const extra of ["-wal", "-shm"]) rmSync(`${to}${extra}`, { force: true });
    renameSync(staged, to);
  } finally {
    for (const extra of ["", "-wal", "-shm"]) rmSync(`${staged}${extra}`, { force: true });
  }
  return safety;
}
