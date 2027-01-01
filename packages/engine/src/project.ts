/** Customer project manager. Every project lives in its own folder under clients/. */
import { appendFileSync, copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { crc32 } from "node:zlib";
import { buildSite } from "@uwe/site-kit/node/build";
import { registry } from "@uwe/site-kit/sections/index";
import { parseSite, type SiteConfig } from "@uwe/site-kit/schema";
import { unzipSync, zipSync } from "fflate";
import { MAX_IMAGE_BYTES } from "./assets";
import { installFonts } from "./fonts";
import { generateSite } from "./generator";
import { importList } from "./importers";
import { type ProjectInput, parseInput } from "./input";
import { lock, savedLockKey, unlock } from "./lock";
import { backupsDir, clientsDir, ENGINE_ROOT, ENGINE_VERSION, listFiles, PROJECT_ID, projectDir, readJson, sha256, timestamp, writeFileAtomic, writeJson } from "./paths";
import { getTemplate } from "./registries";

export type Status = "draft" | "generated" | "qc-failed" | "qc-passed" | "approved" | "exported" | "delivered" | "published";

export interface ExportRecord {
  at: string;
  file: string;
  version: string;
  draft: boolean;
  verified: boolean;
  durationMs: number;
  /** Fingerprint of the website it was made from; packages from before this was recorded count as old. */
  siteHash?: string;
}

export interface ProjectRecord {
  id: string;
  customerName: string;
  businessName: string;
  industryId: string;
  templateId: string;
  mode: string;
  status: Status;
  archived: boolean;
  version: string;
  createdAt: string;
  updatedAt: string;
  modules: string[];
  generated?: { at: string; siteHash: string; engineVersion: string; templateVersion: string; notes: string[] };
  manuallyEdited: boolean;
  qc?: { at: string; siteHash: string; evidenceHash?: string; deliveryReady: boolean; counts: Record<string, number> };
  approval?: { by: string; at: string; siteHash: string; note: string };
  exports: ExportRecord[];
  deliveredAt?: string;
  publishedUrl?: string;
  timings: { generationMs?: number; qcMs?: number; exportMs?: number };
}

export class ConflictError extends Error {
  override name = "ConflictError";
}

const recordFile = (id: string) => join(projectDir(id), "project.json");
export const siteDir = (id: string) => join(projectDir(id), "site");
export const siteFile = (id: string) => join(siteDir(id), "content", "site.json");
export const originalsDir = (id: string) => join(projectDir(id), "originals");
export const previewDir = (id: string) => join(projectDir(id), "build", "preview");
const inputFile = (id: string) => join(projectDir(id), "input.json");
const historyDir = (id: string) => join(projectDir(id), "history");

export function logEvent(id: string, message: string): void {
  appendFileSync(join(projectDir(id), "history.log"), `${new Date().toISOString()} ${message}\n`);
}

export function getProject(id: string): ProjectRecord {
  if (!existsSync(recordFile(id))) throw new Error(`Project ${id} does not exist`);
  return readJson<ProjectRecord>(recordFile(id));
}

export function saveRecord(record: ProjectRecord): ProjectRecord {
  record.updatedAt = new Date().toISOString();
  writeJson(recordFile(record.id), record);
  return record;
}

export function listProjects(): ProjectRecord[] {
  if (!existsSync(clientsDir())) return [];
  return readdirSync(clientsDir())
    .filter((n) => PROJECT_ID.test(n) && existsSync(recordFile(n)))
    .map(getProject);
}

function allocateId(): string {
  mkdirSync(clientsDir(), { recursive: true });
  let next = Math.max(0, ...readdirSync(clientsDir()).filter((n) => PROJECT_ID.test(n)).map((n) => Number(n.slice(7)))) + 1;
  for (;;) {
    const id = `CLIENT-${String(next).padStart(4, "0")}`;
    try {
      mkdirSync(join(clientsDir(), id));
      return id;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      next++;
    }
  }
}

/** For command line imports: copy referenced files into the project and replace paths by names. */
export function importFiles(raw: Record<string, unknown>, baseDir: string, originals: string): Record<string, unknown> {
  const data = structuredClone(raw) as Record<string, any>;
  mkdirSync(originals, { recursive: true });
  const taken = new Map<string, string>();
  const bring = (value: unknown): unknown => {
    if (typeof value !== "string" || !value) return value;
    const source = resolve(baseDir, value);
    if (!existsSync(source)) throw new Error(`File not found: ${value}`);
    let name = basename(source);
    for (let n = 2; taken.has(name) && taken.get(name) !== source; n++) name = `${n}-${basename(source)}`;
    taken.set(name, source);
    copyFileSync(source, join(originals, name));
    return name;
  };
  for (const key of ["logo", "heroImage", "aboutImage"]) if (data[key]) data[key] = bring(data[key]);
  for (const list of ["services", "products", "team", "gallery", "properties", "works"]) for (const item of data[list] ?? []) if (item.image) item.image = bring(item.image);
  for (const work of data.works ?? []) if (Array.isArray(work.photos)) work.photos = work.photos.map(bring);
  for (const kind of ["services", "products", "faqs", "properties", "works"] as const) {
    const key = `${kind}Csv`;
    if (data[key]) data[kind] = [...(data[kind] ?? []), ...importList(kind, readFileSync(resolve(baseDir, data[key]), "utf8"))];
    delete data[key];
  }
  if (data.descriptionFile) data.description = readFileSync(resolve(baseDir, data.descriptionFile), "utf8").trim();
  delete data.descriptionFile;
  return data;
}

export function createProject(raw: unknown, options: { importFrom?: string } = {}): ProjectRecord {
  const id = allocateId();
  try {
    const data = options.importFrom ? importFiles(raw as Record<string, unknown>, options.importFrom, originalsDir(id)) : raw;
    const input = parseInput(data);
    mkdirSync(originalsDir(id), { recursive: true });
    mkdirSync(join(siteDir(id), "custom"), { recursive: true });
    writeFileSync(join(siteDir(id), "custom", "custom.css"), "/* Hand-written styles for this customer. The engine never overwrites this file. */\n");
    writeJson(inputFile(id), input);
    const now = new Date().toISOString();
    const record: ProjectRecord = {
      id,
      customerName: input.customerName,
      businessName: input.businessName,
      industryId: input.industryId,
      templateId: input.templateId,
      mode: input.mode,
      status: "draft",
      archived: false,
      version: "1.0.0",
      createdAt: now,
      updatedAt: now,
      modules: input.modules,
      manuallyEdited: false,
      exports: [],
      timings: {},
    };
    saveRecord(record);
    logEvent(id, "project created");
    return record;
  } catch (error) {
    rmSync(join(clientsDir(), id), { recursive: true, force: true });
    throw error;
  }
}

export const getInput = (id: string): ProjectInput => parseInput(readJson(inputFile(id)));

/** The customer's own picture files that are copied into a delivery package. */
export function deliveredOriginals(input: ProjectInput): string[] {
  const lists = [input.services, input.products, input.team, input.gallery, input.properties, input.works];
  return [...new Set([input.logo, input.heroImage, input.aboutImage, ...lists.flatMap((list) => list.map((i) => i.image)), ...input.works.flatMap((w) => w.photos)].filter(Boolean))];
}

export function updateInput(id: string, raw: unknown): ProjectRecord {
  const record = getProject(id);
  const input = parseInput(raw);
  // Project details go into the delivery package, so a change needs a new check and approval.
  if (JSON.stringify(input) !== JSON.stringify(getInput(id))) {
    if (record.generated) record.status = "generated";
    delete record.qc;
    delete record.approval;
  }
  writeJson(inputFile(id), input);
  Object.assign(record, { customerName: input.customerName, businessName: input.businessName, industryId: input.industryId, templateId: input.templateId, mode: input.mode, modules: input.modules });
  logEvent(id, "project details updated");
  return saveRecord(record);
}

export function addUpload(id: string, fileName: string, data: Uint8Array): string {
  getProject(id);
  const clean = basename(fileName).replace(/[^\w.() -]+/g, "_").replace(/^\.+/, "") || "upload";
  if (!/\.(jpe?g|png|webp|avif|gif|svg|tiff?)$/i.test(clean)) throw new Error("Only image files can be uploaded");
  if (data.byteLength > MAX_IMAGE_BYTES) throw new Error("Image is larger than 15 MB");
  writeFileAtomic(join(originalsDir(id), clean), data);
  logEvent(id, `image uploaded: ${clean}`);
  return clean;
}

export function getSite(id: string): SiteConfig {
  if (!existsSync(siteFile(id))) throw new Error(`Project ${id} has not been generated yet`);
  return parseSite(readJson(siteFile(id)));
}

/** The code copied into every delivery: a change to it changes the website, so it is part of the fingerprint. */
function kitFingerprint(): string {
  const files = ["site-kit", "export-engine"].flatMap((name) => {
    const source = join(ENGINE_ROOT, "packages", name, "src");
    return listFiles(source).map((f) => `${name}/${f}:${sha256(readFileSync(join(source, f)))}`);
  });
  return sha256(files.join("\n"));
}

/** Fingerprint of the quality report and screenshots, which are part of the delivery package. */
export function evidenceFingerprint(id: string): string {
  const dir = join(projectDir(id), "qc");
  const files = ["report.json", "screenshots/desktop-home.png", "screenshots/mobile-home.png"];
  return sha256(files.map((f) => `${f}:${existsSync(join(dir, f)) ? sha256(readFileSync(join(dir, f))) : "missing"}`).join("\n"));
}

/** Fingerprint of everything that ends up in the delivery. Quality check and approval are tied to it. */
export function siteFingerprint(id: string): string {
  const site = getSite(id);
  const root = siteDir(id);
  const parts = [readFileSync(siteFile(id))];
  const css = join(root, "custom", "custom.css");
  if (existsSync(css)) parts.push(readFileSync(css));
  const files = Object.values(site.assets).flatMap((a) => [a.src, ...a.variants.map((v) => v.src)]);
  // Fonts and the sample websites under public/demo are copied whole.
  for (const folder of ["fonts", "demo"]) {
    const dir = join(root, "public", folder);
    if (existsSync(dir)) files.push(...listFiles(dir).map((f) => `${folder}/${f}`));
  }
  const hashed = [...new Set(files)].sort().map((file) => [file, join(root, "public", file)] as const);
  hashed.push(...deliveredOriginals(getInput(id)).sort().map((file) => [`originals/${file}`, join(originalsDir(id), file)] as const));
  for (const [name, full] of hashed) parts.push(Buffer.from(`${name}:${existsSync(full) ? sha256(readFileSync(full)) : "missing"}`));
  parts.push(Buffer.from(kitFingerprint()));
  return sha256(Buffer.concat(parts));
}

function snapshot(id: string, reason: string): string | null {
  if (!existsSync(siteFile(id))) return null;
  const name = `${timestamp()}_${reason}.json`;
  mkdirSync(historyDir(id), { recursive: true });
  copyFileSync(siteFile(id), join(historyDir(id), name));
  return name;
}

export function listVersions(id: string): string[] {
  getProject(id);
  return existsSync(historyDir(id)) ? readdirSync(historyDir(id)).sort().reverse() : [];
}

function hasManualEdits(record: ProjectRecord): boolean {
  if (!record.generated || !existsSync(siteFile(record.id))) return false;
  return sha256(readFileSync(siteFile(record.id))) !== record.generated.siteHash;
}

export async function generate(id: string, options: { overwrite?: boolean } = {}): Promise<ProjectRecord> {
  const started = Date.now();
  const record = getProject(id);
  if (hasManualEdits(record) && !options.overwrite) {
    throw new ConflictError(`${id}: site.json was edited after the last generation. Generating again would replace those edits. Confirm "overwrite" to continue (the edited version is kept in history).`);
  }
  const input = getInput(id);
  const result = await generateSite(input, { projectId: id, siteDir: siteDir(id), originalsDir: originalsDir(id) });
  snapshot(id, "before-generate");
  writeJson(siteFile(id), result.site);
  record.generated = {
    at: new Date().toISOString(),
    siteHash: sha256(readFileSync(siteFile(id))),
    engineVersion: ENGINE_VERSION,
    templateVersion: getTemplate(input.templateId).version,
    notes: result.notes,
  };
  record.modules = result.modules;
  record.manuallyEdited = false;
  record.status = "generated";
  delete record.qc;
  delete record.approval;
  record.timings.generationMs = Date.now() - started;
  logEvent(id, `website generated from template ${input.templateId}`);
  return saveRecord(record);
}

/** Save a hand or editor change to the website configuration. */
export function saveSite(id: string, raw: unknown, reason = "before-edit"): ProjectRecord {
  const record = getProject(id);
  const site = parseSite(raw);
  if (site.siteId !== id) throw new Error("This configuration belongs to a different project");
  snapshot(id, reason);
  installFonts(site, join(siteDir(id), "public"));
  writeJson(siteFile(id), site);
  record.manuallyEdited = true;
  record.status = "generated";
  delete record.qc;
  delete record.approval;
  logEvent(id, "website configuration edited");
  return saveRecord(record);
}

export function restoreVersion(id: string, name: string): ProjectRecord {
  if (!listVersions(id).includes(name)) throw new Error("That version does not exist");
  return saveSite(id, readJson(join(historyDir(id), name)), "before-restore");
}

export function buildPreview(id: string, basePath = `/preview/${id}/`) {
  const site = getSite(id);
  installFonts(site, join(siteDir(id), "public"));
  return buildSite({ siteDir: siteDir(id), outDir: previewDir(id), registry, basePath });
}

export function approve(id: string, by: string, note = ""): ProjectRecord {
  const record = getProject(id);
  if (!by.trim()) throw new Error("Approval needs the name of the person who checked the website");
  const hash = siteFingerprint(id);
  if (!record.qc || record.qc.siteHash !== hash || record.qc.evidenceHash !== evidenceFingerprint(id)) throw new Error("Run the quality check on the current version before approving");
  if (!record.qc.deliveryReady) throw new Error("Critical quality checks are failing; the website cannot be approved");
  record.approval = { by: by.trim(), at: new Date().toISOString(), siteHash: hash, note };
  record.status = "approved";
  logEvent(id, `approved by ${record.approval.by}`);
  return saveRecord(record);
}

export const isApproved = (record: ProjectRecord) => !!record.approval && record.approval.siteHash === siteFingerprint(record.id);

/** Delivery packages made from exactly what is approved now. Older ones must not be handed over as current. */
export const currentDeliveries = (record: ProjectRecord): string[] =>
  isApproved(record) ? record.exports.filter((e) => !e.draft && e.verified && e.siteHash === record.approval!.siteHash).map((e) => e.file) : [];

export function setArchived(id: string, archived: boolean): ProjectRecord {
  const record = getProject(id);
  record.archived = archived;
  logEvent(id, archived ? "archived" : "restored from archive");
  return saveRecord(record);
}

export function markDelivery(id: string, change: { delivered?: boolean; publishedUrl?: string }): ProjectRecord {
  const record = getProject(id);
  if (!currentDeliveries(record).length) throw new Error("Export a verified delivery package of the currently approved version first");
  if (change.delivered) {
    record.deliveredAt = new Date().toISOString();
    record.status = "delivered";
  }
  if (change.publishedUrl) {
    if (!/^https?:\/\//i.test(change.publishedUrl)) throw new Error("Published address must start with http:// or https://");
    record.publishedUrl = change.publishedUrl;
    record.status = "published";
  }
  logEvent(id, `status: ${record.status}`);
  return saveRecord(record);
}

export function duplicateProject(id: string, customerName: string): ProjectRecord {
  const input = getInput(id);
  const copy = createProject({ ...input, customerName });
  cpSync(originalsDir(id), originalsDir(copy.id), { recursive: true });
  logEvent(copy.id, `duplicated from ${id}`);
  return copy;
}

/** Unpacks a ZIP and refuses it when a file does not match its checksum; fflate does not look at them. */
function readBackup(zip: Buffer): Record<string, Uint8Array> {
  const archive = unzipSync(zip);
  // shortcut: reads the plain ZIP directory only; ZIP64 (over 4 GB or 65,535 files) is refused.
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const count = zip.readUInt16LE(end + 10);
  let at = zip.readUInt32LE(end + 16);
  let checked = 0;
  for (; checked < count && zip.readUInt32LE(at) === 0x02014b50; checked++) {
    const nameLength = zip.readUInt16LE(at + 28);
    const name = zip.toString("utf8", at + 46, at + 46 + nameLength);
    const data = archive[name];
    if (!data || crc32(data) !== zip.readUInt32LE(at + 16)) throw new Error(`The backup is damaged: ${name}. Nothing was changed.`);
    at += 46 + nameLength + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
  }
  if (checked !== count || checked !== Object.keys(archive).length) throw new Error("The backup is damaged. Nothing was changed.");
  return archive;
}

export function backupProject(id: string): string {
  getProject(id);
  const root = projectDir(id);
  const entries: Record<string, Uint8Array> = {};
  for (const file of listFiles(root, (n) => n === "build")) entries[file] = readFileSync(join(root, file));
  const target = join(backupsDir(), id, `${id}_${timestamp()}.zip`);
  writeFileAtomic(target, zipSync(entries));
  readBackup(readFileSync(target));
  logEvent(id, `backup created: ${basename(target)}`);
  return target;
}

export function listBackups(id: string): string[] {
  const dir = join(backupsDir(), id);
  getProject(id);
  return existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".zip")).sort().reverse() : [];
}

/**
 * Backs up every project and puts a copy of each backup under another folder, for example one that a
 * cloud service syncs. Nothing there is ever replaced or removed. The copies are locked once a password
 * was chosen for them.
 */
export function backupAll(to: string): string[] {
  if (!existsSync(to)) throw new Error(`Folder not found: ${to}`);
  const key = savedLockKey();
  return listProjects().map(({ id }) => {
    const source = backupProject(id);
    const data = key ? lock(readFileSync(source), key) : readFileSync(source);
    const target = join(to, id, `${basename(source)}${key ? ".locked" : ""}`);
    writeFileAtomic(target, data);
    if (!readFileSync(target).equals(data)) throw new Error(`The copy of ${id} does not match its backup`);
    return target;
  });
}

/** Checks a backup and writes it to a folder beside the project, so that a failure half way changes nothing. */
function stage(id: string, zip: Buffer): string {
  const archive = readBackup(zip);
  const record = JSON.parse(Buffer.from(archive["project.json"] as Uint8Array).toString("utf8")) as ProjectRecord;
  if (record.id !== id) throw new Error("Backup belongs to a different project");
  const root = projectDir(id);
  // Every path is checked before anything is written; "CLIENT-00011" also starts with "CLIENT-0001", hence the separator.
  const files = Object.entries(archive).map(([file, data]) => [resolve(root, file), data] as const);
  if (files.some(([target]) => !target.startsWith(resolve(root) + sep))) throw new Error("Backup contains an unsafe path");
  const staging = `${root}.restoring`;
  rmSync(staging, { recursive: true, force: true });
  for (const [target, data] of files) {
    const staged = join(staging, relative(root, target));
    mkdirSync(dirname(staged), { recursive: true });
    writeFileSync(staged, data);
  }
  return staging;
}

/** The newest copy of each project that `backupAll` left in a folder. The names hold the time. */
export const copiesIn = (from: string) =>
  readdirSync(from)
    .filter((id) => PROJECT_ID.test(id))
    .flatMap((id) => {
      const newest = readdirSync(join(from, id)).filter((f) => f.startsWith(`${id}_`) && /\.zip(\.locked)?$/.test(f)).sort().at(-1);
      return newest ? [{ id, file: join(from, id, newest) }] : [];
    });

/** For a new PC: brings back every project that is not here. One that is here is never touched. */
export function recoverAll(from: string, password = ""): { id: string; file: string; result: "recovered" | "already here" | "failed"; error?: string }[] {
  return copiesIn(from).map(({ id, file }) => {
    if (existsSync(projectDir(id))) return { id, file, result: "already here" };
    try {
      const data = readFileSync(file);
      renameSync(stage(id, file.endsWith(".locked") ? unlock(data, password) : data), projectDir(id));
      logEvent(id, `recovered from ${basename(file)}`);
      return { id, file, result: "recovered" };
    } catch (error) {
      return { id, file, result: "failed", error: (error as Error).message };
    }
  });
}

/** Restores a backup after first backing up the current state. */
export function restoreBackup(id: string, name: string): ProjectRecord {
  if (!listBackups(id).includes(name)) throw new Error("That backup does not exist");
  const root = projectDir(id);
  const staging = stage(id, readFileSync(join(backupsDir(), id, name)));
  backupProject(id);
  const replaced = `${root}.replaced`;
  rmSync(replaced, { recursive: true, force: true });
  renameSync(root, replaced);
  try {
    renameSync(staging, root);
  } catch (error) {
    renameSync(replaced, root);
    throw error;
  }
  rmSync(replaced, { recursive: true, force: true });
  logEvent(id, `restored from backup ${name}`);
  return getProject(id);
}

export function metrics() {
  const all = listProjects().filter((p) => !p.archived);
  const average = (values: (number | undefined)[]) => {
    const v = values.filter((x): x is number => typeof x === "number");
    return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null;
  };
  const count = (test: (p: ProjectRecord) => boolean) => all.filter(test).length;
  return {
    total: all.length,
    completed: count((p) => p.exports.some((e) => !e.draft && e.verified)),
    underDevelopment: count((p) => ["draft", "generated", "qc-failed", "qc-passed", "approved"].includes(p.status)),
    delivered: count((p) => !!p.deliveredAt),
    published: count((p) => !!p.publishedUrl),
    pendingApproval: count((p) => p.status === "qc-passed"),
    failedQc: count((p) => p.status === "qc-failed"),
    averageGenerationMs: average(all.map((p) => p.timings.generationMs)),
    averageQcMs: average(all.map((p) => p.timings.qcMs)),
    averageExportMs: average(all.map((p) => p.timings.exportMs)),
  };
}
