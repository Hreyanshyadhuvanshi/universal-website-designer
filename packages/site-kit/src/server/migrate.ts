/** Applies the SQL files of the selected modules, once each, in a fixed order. */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import type { ServerModule } from "./contract";
import type { Database } from "./db";

export interface Migration {
  id: string;
  sql: string;
  checksum: string;
}

const CORE = { id: "core", migrations: ["0001_core.sql"], migrationsDir: new URL("./migrations/", import.meta.url) };

/** Core tables first, then every module in the order given (dependencies come first). */
export function listMigrations(modules: ServerModule[]): Migration[] {
  return [CORE, ...modules].flatMap((module) =>
    module.migrations.map((file) => {
      // Line endings are normalised so that a Windows checkout does not look like a change.
      const sql = readFileSync(new URL(file, module.migrationsDir), "utf8").replace(/\r\n/g, "\n");
      return { id: `${module.id}/${file}`, sql, checksum: createHash("sha256").update(sql).digest("hex") };
    }),
  );
}

const TABLE = "CREATE TABLE IF NOT EXISTS schema_migrations (id TEXT PRIMARY KEY, checksum TEXT NOT NULL, applied_at INTEGER NOT NULL)";

export async function pendingMigrations(db: Database, modules: ServerModule[]): Promise<Migration[]> {
  await db.run(TABLE);
  const applied = new Map((await db.all<{ id: string; checksum: string }>("SELECT id, checksum FROM schema_migrations")).map((r) => [r.id, r.checksum]));
  return listMigrations(modules).filter((m) => {
    const known = applied.get(m.id);
    if (known === undefined) return true;
    if (known !== m.checksum) throw new Error(`Migration ${m.id} was changed after it was applied. Add a new migration file instead.`);
    return false;
  });
}

export async function migrate(db: Database, modules: ServerModule[], now = Date.now()): Promise<string[]> {
  const pending = await pendingMigrations(db, modules);
  for (const m of pending) {
    await db.atomically(m.sql, { sql: "INSERT INTO schema_migrations (id, checksum, applied_at) VALUES (?, ?, ?)", params: [m.id, m.checksum, now] });
  }
  return pending.map((m) => m.id);
}
