/**
 * Copies of the nightly database backup of websites that are live, fetched from their servers over SSH.
 * The key on the server may do one thing: send the newest backup (deploy/send-backup.sh in the package).
 */
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, rmSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { checkBackup } from "@uwe/site-kit/server/restore";
import { backupsDir, projectDir, readJson, sha256, writeFileAtomic, writeJson } from "./paths";
import { getProject, listProjects } from "./project";

const KEY = join(homedir(), ".ssh", "uwe-backup");
const TOO_OLD_HOURS = 36;
const serverFile = (id: string) => join(projectDir(id), "server.json");

/** Remembers where the website runs: user@host or user@host:port. */
export function setServer(id: string, address: string): void {
  getProject(id);
  // Strict, because it becomes an argument of ssh: nothing may look like an option.
  if (!/^[a-z_][a-z0-9_-]*@[a-z0-9][a-z0-9.-]*(:\d{1,5})?$/i.test(address)) throw new Error("Give the address as user@host or user@host:port");
  writeJson(serverFile(id), { address });
}

const overSsh = (address: string): Buffer => {
  if (!existsSync(KEY)) throw new Error(`There is no key ${KEY} yet; DEPLOYMENT_GUIDE.md says how to make it`);
  const [host = "", port = "22"] = address.split(":");
  // shortcut: the whole backup is held in memory, write it in pieces when a database comes near 1 GB
  const run = spawnSync("ssh", ["-T", "-i", KEY, "-p", port, "-o", "IdentitiesOnly=yes", "-o", "BatchMode=yes", "-o", "ConnectTimeout=20", "-o", "StrictHostKeyChecking=accept-new", host], { maxBuffer: 2 ** 30, timeout: 600_000, windowsHide: true });
  if (run.error || run.status !== 0) throw new Error(run.error?.message || run.stderr.toString("utf8").trim() || `ssh ended with ${run.status}`);
  return run.stdout;
};

export interface FetchedBackup {
  file: string;
  isNew: boolean;
  hours: number;
  tooOld: boolean;
}

export function fetchBackup(id: string, now = Date.now(), receive = overSsh): FetchedBackup {
  const { address } = readJson<{ address: string }>(serverFile(id));
  const answer = receive(address);
  const end = answer.indexOf("\n");
  const [, name = "", seconds, sum] = /^(site-[\w-]+\.db) (\d+) ([0-9a-f]{64})$/.exec(answer.subarray(0, Math.max(end, 0)).toString("latin1")) ?? [];
  if (!name) throw new Error("The server did not send a backup");
  const data = answer.subarray(end + 1);
  if (sha256(data) !== sum) throw new Error("The copy is damaged or cut off; nothing was kept");
  const dir = join(backupsDir(), id, "server");
  const file = join(dir, name);
  const isNew = !existsSync(file);
  if (isNew) {
    writeFileAtomic(file, data);
    try {
      checkBackup(file);
    } catch (error) {
      rmSync(file);
      throw error;
    }
    writeFileAtomic(`${file}.sha256`, `${sum}\n`);
    thinOut(dir);
  }
  const hours = Math.round((now - Number(seconds) * 1000) / 3_600_000);
  return { file, isNew, hours, tooOld: hours > TOO_OLD_HOURS };
}

/** Keeps the newest 14 and the newest of each of the last 6 months. The names begin with the date. */
function thinOut(dir: string): void {
  const files = readdirSync(dir).filter((f) => f.endsWith(".db")).sort().reverse();
  const month = (f: string) => f.slice(0, "site-2027-01".length);
  const monthly = files.filter((f, i) => i === 0 || month(f) !== month(files[i - 1] as string)).slice(0, 6);
  for (const f of files.slice(14)) if (!monthly.includes(f)) for (const gone of [f, `${f}.sha256`]) rmSync(join(dir, gone), { force: true });
}

/** Every website with a known server, or one. A server that fails does not stop the others. */
export function fetchBackups(only?: string): { id: string; fetched?: FetchedBackup; error?: string }[] {
  const ids = only ? [getProject(only).id] : listProjects().filter((p) => !p.archived && existsSync(serverFile(p.id))).map((p) => p.id);
  if (only && !existsSync(serverFile(only))) throw new Error(`No server is known for ${only}; use the server command first`);
  return ids.map((id) => {
    try {
      return { id, fetched: fetchBackup(id) };
    } catch (error) {
      return { id, error: (error as Error).message };
    }
  });
}
