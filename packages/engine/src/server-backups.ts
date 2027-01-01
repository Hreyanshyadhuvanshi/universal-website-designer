/**
 * Copies of the nightly database backup of websites that are live, fetched from their servers over SSH.
 * The key on the server may do one thing: send the newest backup (deploy/send-backup.sh in the package).
 * They hold customers' data, so they are locked before they touch the disk.
 */
import { execFile } from "node:child_process";
import { existsSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { checkHealthy } from "@uwe/site-kit/server/restore";
import { lock, savedLockKey, unlock } from "./lock";
import { backupsDir, projectDir, readJson, sha256, writeFileAtomic, writeJson } from "./paths";
import { getProject, listProjects } from "./project";

const KEY = join(homedir(), ".ssh", "uwe-backup");
const TOO_OLD_HOURS = 36;
const serverFile = (id: string) => join(projectDir(id), "server.json");

const copiesDir = (id: string) => join(backupsDir(), id, "server");

/** Remembers where the website runs: user@host or user@host:port. */
export function setServer(id: string, address: string): void {
  getProject(id);
  // Strict, because it becomes an argument of ssh: nothing may look like an option.
  if (!/^[a-z_][a-z0-9_-]*@[a-z0-9][a-z0-9.-]*(:\d{1,5})?$/i.test(address)) throw new Error("Give the address as user@host or user@host:port");
  writeJson(serverFile(id), { address });
}

const overSsh = async (address: string): Promise<Buffer> => {
  if (!existsSync(KEY)) throw new Error(`There is no key ${KEY} yet; DEPLOYMENT_GUIDE.md says how to make it`);
  const [host = "", port = "22"] = address.split(":");
  // shortcut: the whole backup is held in memory, write it in pieces when a database comes near 1 GB
  const args = ["-T", "-i", KEY, "-p", port, "-o", "IdentitiesOnly=yes", "-o", "BatchMode=yes", "-o", "ConnectTimeout=20", "-o", "StrictHostKeyChecking=accept-new", host];
  return new Promise((done, fail) => {
    const ssh = execFile("ssh", args, { encoding: "buffer", maxBuffer: 2 ** 30, timeout: 600_000, windowsHide: true }, (error, stdout, stderr) =>
      error ? fail(new Error(stderr.toString("utf8").trim() || error.message)) : done(stdout),
    );
    ssh.stdin?.end();
  });
};

export interface FetchedBackup {
  file: string;
  isNew: boolean;
  hours: number;
  tooOld: boolean;
}

/** In memory, so that the open database is never written to this computer. */
function checkWhole(data: Buffer): void {
  const db = new DatabaseSync(":memory:");
  try {
    db.deserialize(data);
    checkHealthy(db);
  } catch {
    throw new Error("The server sent something that is not a usable backup; nothing was kept");
  } finally {
    db.close();
  }
}

export async function fetchBackup(id: string, now = Date.now(), receive: (address: string) => Buffer | Promise<Buffer> = overSsh): Promise<FetchedBackup> {
  const key = savedLockKey();
  if (!key) throw new Error("Choose the password for the copies first: npm run uwe -- backup-password");
  const { address } = readJson<{ address: string }>(serverFile(id));
  const answer = await receive(address);
  const end = answer.indexOf("\n");
  const [, name = "", seconds, sum] = /^(site-[\w-]+\.db) (\d+) ([0-9a-f]{64})$/.exec(answer.subarray(0, Math.max(end, 0)).toString("latin1")) ?? [];
  if (!name) throw new Error("The server did not send a backup");
  const data = answer.subarray(end + 1);
  if (sha256(data) !== sum) throw new Error("The copy is damaged or cut off; nothing was kept");
  const dir = copiesDir(id);
  const file = join(dir, `${name}.locked`);
  const isNew = !existsSync(file);
  if (isNew) {
    checkWhole(data);
    writeFileAtomic(file, lock(data, key));
    thinOut(id);
  }
  const hours = Math.round((now - Number(seconds) * 1000) / 3_600_000);
  return { file, isNew, hours, tooOld: hours > TOO_OLD_HOURS };
}

/** The copies of one website, newest first. The names begin with the date. */
export const listCopies = (id: string) => (existsSync(copiesDir(id)) ? readdirSync(copiesDir(id)).filter((f) => f.endsWith(".db.locked")).sort().reverse() : []);

export const hasServer = (id: string) => existsSync(serverFile(id));

/** How old the newest copy on this computer is, from the time in its name (site-2027-01-01T02-30-00-000Z.db.locked). */
export function newestCopy(id: string, now = Date.now()): { hours: number; tooOld: boolean } | undefined {
  const [, day, h, m] = /^site-(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-/.exec(listCopies(id)[0] ?? "") ?? [];
  if (!day) return undefined;
  const hours = Math.round((now - Date.parse(`${day}T${h}:${m}:00Z`)) / 3_600_000);
  return { hours, tooOld: hours > TOO_OLD_HOURS };
}

/** Writes one copy (the newest when none is named) as an open database, ready for the restore command of the website. */
export function openBackup(id: string, to: string, password: string, name = listCopies(id)[0]): string {
  getProject(id);
  if (!name || !listCopies(id).includes(name)) throw new Error("That copy does not exist");
  if (existsSync(to)) throw new Error("The target file already exists; choose a new name");
  const data = unlock(readFileSync(join(copiesDir(id), name)), password);
  writeFileAtomic(to, data);
  writeFileAtomic(`${to}.sha256`, `${sha256(data)}\n`);
  return name;
}

/** Keeps the newest 14 and the newest of each of the last 6 months. */
function thinOut(id: string): void {
  const files = listCopies(id);
  const month = (f: string) => f.slice(0, "site-2027-01".length);
  const monthly = files.filter((f, i) => i === 0 || month(f) !== month(files[i - 1] as string)).slice(0, 6);
  for (const f of files.slice(14)) if (!monthly.includes(f)) rmSync(join(copiesDir(id), f));
}

/** Every website with a known server, or one. A server that fails does not stop the others. */
export async function fetchBackups(only?: string): Promise<{ id: string; fetched?: FetchedBackup; error?: string }[]> {
  const ids = only ? [getProject(only).id] : listProjects().filter((p) => !p.archived && hasServer(p.id)).map((p) => p.id);
  if (only && !hasServer(only)) throw new Error(`No server is known for ${only}; use the server command first`);
  const all = [];
  // One after the other: each holds a whole database in memory.
  for (const id of ids) {
    try {
      all.push({ id, fetched: await fetchBackup(id) });
    } catch (error) {
      all.push({ id, error: (error as Error).message });
    }
  }
  return all;
}
