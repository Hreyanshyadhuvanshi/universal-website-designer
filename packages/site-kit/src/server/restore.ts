/** Put a backup made by the `backup` command back in place of the website's database. */
import { copyFileSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { openSqlite } from "./db";

/** The backup must be a whole, healthy database of a website of this kind; nothing is replaced otherwise. */
function check(source: string): void {
  if (!existsSync(source)) throw new Error("The backup file does not exist");
  let db: DatabaseSync | undefined;
  try {
    db = new DatabaseSync(source, { readOnly: true });
    const integrity = db.prepare("PRAGMA integrity_check").get() as { integrity_check?: string } | undefined;
    if (integrity?.integrity_check !== "ok") throw new Error("damaged");
    db.prepare("SELECT COUNT(*) FROM schema_migrations").get();
    db.prepare("SELECT COUNT(*) FROM users").get();
  } catch {
    throw new Error("This file is not a usable backup of this website's database");
  } finally {
    db?.close();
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
  for (const extra of ["-wal", "-shm"]) rmSync(`${to}${extra}`, { force: true });
  copyFileSync(from, to);
  return safety;
}
