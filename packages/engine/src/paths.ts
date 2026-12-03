import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const ENGINE_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
export const ENGINE_VERSION: string = JSON.parse(readFileSync(join(ENGINE_ROOT, "package.json"), "utf8")).version;

/** Customer data location. Tests point UWE_DATA_DIR at a temporary folder. */
export function dataRoot(): string {
  return process.env.UWE_DATA_DIR ? resolve(process.env.UWE_DATA_DIR) : ENGINE_ROOT;
}
export const clientsDir = () => join(dataRoot(), "clients");
export const exportsDir = () => join(dataRoot(), "exports");
export const backupsDir = () => join(dataRoot(), "backups");

export const PROJECT_ID = /^CLIENT-\d{4,}$/;

export function projectDir(id: string): string {
  if (!PROJECT_ID.test(id)) throw new Error(`Invalid project id: ${id}`);
  return join(clientsDir(), id);
}

export function readJson<T = unknown>(file: string): T {
  return JSON.parse(readFileSync(file, "utf8").replace(/^﻿/, "")) as T;
}

/** Write through a temporary file so an interrupted run never leaves half a file. */
export function writeFileAtomic(file: string, data: string | Uint8Array): void {
  mkdirSync(dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.tmp`;
  writeFileSync(temp, data);
  renameSync(temp, file);
}

export const writeJson = (file: string, value: unknown) => writeFileAtomic(file, `${JSON.stringify(value, null, 2)}\n`);

export const sha256 = (data: string | Uint8Array) => createHash("sha256").update(data).digest("hex");

export function listFiles(root: string, skip: (name: string) => boolean = () => false): string[] {
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir).sort()) {
      if (skip(name)) continue;
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else out.push(relative(root, full).replaceAll("\\", "/"));
    }
  };
  walk(root);
  return out;
}

export function slugify(value: string, fallback: string): string {
  const slug = value
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
    .replace(/-+$/, "");
  return slug || fallback;
}

export const timestamp = () => new Date().toISOString().replace(/[:.]/g, "-");
