/** Creates the independent delivery ZIP and proves that it works without this engine. */
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, relative } from "node:path";
import { ENGINE_ROOT, exportsDir, listFiles, projectDir, readJson, slugify, writeFileAtomic } from "@uwe/engine/paths";
import { deliveredOriginals, evidenceFingerprint, getInput, getProject, getSite, isApproved, logEvent, originalsDir, saveRecord, siteDir, siteFingerprint } from "@uwe/engine/project";
import type { QcReport } from "@uwe/quality-engine";
import { type Check, reportMarkdown, summarise } from "@uwe/quality-engine/report";
import { describe, scanTree } from "@uwe/quality-engine/scan";
import { zipSync } from "fflate";
import { registry } from "@uwe/site-kit/sections/index";
import { serverModules } from "@uwe/site-kit/server/modules/index";
import { packageDocuments } from "./documents";
import { lockfilePath, runtimePackageJson, writeWebsiteSource } from "./runtime";
import { npmCli, run, verifyPackage } from "./verify";

/** Resolve the dependency lockfile once per dependency set (needs the npm registry). */
export async function ensureLockfile(): Promise<string> {
  const target = lockfilePath();
  if (existsSync(target)) return target;
  const work = mkdtempSync(join(tmpdir(), "uwe-lock-"));
  try {
    writeFileAtomic(join(work, "package.json"), JSON.stringify(runtimePackageJson("website", "1.0.0"), null, 2));
    const result = await run([npmCli(), "install", "--package-lock-only", "--no-audit", "--no-fund"], work);
    if (result.code !== 0) throw new Error(`Could not create the dependency lockfile:\n${result.output.slice(-800)}`);
    writeFileAtomic(target, readFileSync(join(work, "package-lock.json")));
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
  return target;
}

function zipFolder(folder: string, rootName: string, zipFile: string): void {
  const entries: Record<string, Uint8Array> = {};
  for (const file of listFiles(folder, (n) => n === "node_modules" || n === "dist")) entries[`${rootName}/${file}`] = readFileSync(join(folder, file));
  writeFileAtomic(zipFile, zipSync(entries, { level: 6 }));
}

function licenseNotices(source: string, dynamic: boolean): string {
  const rows = Object.keys({ ...runtimePackageJson("website", "1.0.0").dependencies, ...runtimePackageJson("website", "1.0.0").devDependencies }).map((name) => {
    const meta = readJson<{ version: string; license: string }>(join(ENGINE_ROOT, "node_modules", name, "package.json"));
    return `| ${name} | ${meta.version} | ${meta.license} |`;
  });
  const fonts = listFiles(join(source, "public", "fonts")).filter((f) => f.endsWith(".LICENSE.txt"));
  return [
    "# License notices",
    "",
    "## Open-source software",
    "",
    "| Package | Version | License |",
    "|---|---|---|",
    ...rows,
    "",
    "Packages installed by `npm ci` carry their own license files in `node_modules`.",
    ...(dynamic ? ["", "The database is SQLite (public domain) as built into Node.js (MIT license); nothing extra is installed for it."] : []),
    "",
    "## Fonts (SIL Open Font License; full texts in website-source/public/fonts)",
    "",
    ...fonts.map((f) => `- ${f.replace(".LICENSE.txt", "")}`),
    "",
    "## Images",
    "",
    "Images were supplied for this project. The website owner is responsible for holding the rights to use them.",
    "",
  ].join("\n");
}

/** 1.0 for the first delivery, then one minor step for every further verified delivery. */
function nextVersion(exports: { draft: boolean; verified: boolean }[]): string {
  return `1.${exports.filter((e) => !e.draft && e.verified).length}`;
}

export async function exportProject(id: string, options: { draft?: boolean } = {}) {
  const started = Date.now();
  const draft = options.draft ?? false;
  const record = getProject(id);
  const site = getSite(id);
  const qcFile = join(projectDir(id), "qc", "report.json");
  const qc = existsSync(qcFile) ? readJson<QcReport>(qcFile) : null;
  const checkGate = () => {
    if (!qc || record.qc?.siteHash !== siteFingerprint(id) || record.qc.evidenceHash !== evidenceFingerprint(id)) throw new Error("Run the quality check on the current version first");
    if (draft) return;
    if (!qc.deliveryReady || !record.qc.deliveryReady) throw new Error(`Critical quality checks are failing: ${qc.blockers.map((b) => b.name).join(", ")}`);
    if (!isApproved(record)) throw new Error("A person must approve the current version before a delivery package is made (or export a draft)");
  };
  checkGate();
  await ensureLockfile();
  // Again, with nothing awaited between here and the last copied file.
  checkGate();

  const version = nextVersion(record.exports);
  const name = `${id}-${slugify(record.businessName, "website")}-v${version}${draft ? "-DRAFT" : ""}`;
  const folder = join(exportsDir(), id, name);
  const zipFile = join(exportsDir(), id, `${name}.zip`);
  // These two paths only ever contain packages generated by this function.
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true });

  const source = join(folder, "website-source");
  const modules = site.server?.modules ?? [];
  const { components } = writeWebsiteSource({ site, siteDir: siteDir(id), target: source, packageName: slugify(record.businessName, "website"), version: `${version}.0` });

  const input = getInput(id);
  mkdirSync(join(folder, "assets"), { recursive: true });
  let copied = 0;
  for (const file of deliveredOriginals(input)) {
    copyFileSync(join(originalsDir(id), file), join(folder, "assets", file));
    copied++;
  }
  if (!copied) writeFileAtomic(join(folder, "assets", "README.md"), "No images were supplied for this website.\n");

  const itemPages = [...new Set(site.pages.flatMap((p) => p.sections.map((s) => s.type)))].reduce((sum, type) => sum + (registry[type]?.details?.(site).length ?? 0), 0);
  const pageCount = (site.pages.length + itemPages + (site.features.serviceDetailPages ? site.content.services.length : 0)) * site.locales.list.length;
  for (const [file, text] of Object.entries(packageDocuments({ site, version, draft, pageCount, components }))) writeFileAtomic(join(folder, file), text);
  writeFileAtomic(join(folder, "LICENSE_NOTICES.md"), licenseNotices(source, modules.length > 0));
  // A readable copy of the database definition; the server applies the files inside website-source.
  for (const id of modules.length ? ["core", ...modules] : []) {
    const base = join(source, "src", "kit", "server", ...(id === "core" ? [] : ["modules", id]), "migrations");
    for (const file of id === "core" ? ["0001_core.sql"] : (serverModules[id]?.migrations ?? [])) {
      writeFileAtomic(join(folder, "database", "migrations", id, file), readFileSync(join(base, file)));
    }
  }
  mkdirSync(join(folder, "screenshots"), { recursive: true });
  for (const [from, to] of [["desktop-home.png", "desktop.png"], ["mobile-home.png", "mobile.png"]] as const) {
    const shot = join(projectDir(id), "qc", "screenshots", from);
    if (existsSync(shot)) copyFileSync(shot, join(folder, "screenshots", to));
  }

  // Another program may have written while the files were being copied.
  try {
    checkGate();
  } catch (error) {
    rmSync(folder, { recursive: true, force: true });
    throw error;
  }

  const checks: Check[] = [];
  const otherClient = new RegExp(`CLIENT-(?!${id.slice(7)}\\b)\\d{4,}`);
  const scan = scanTree(folder, {
    forbidden: [
      ["reference to a private engine package", /@uwe\//],
      ["agency folder name", /Universal-Website-Engine/i],
      ["another customer's project id", otherClient],
    ],
  });
  const scanCheck = (checkName: string, findings: typeof scan.secrets, ok: string) =>
    checks.push({ area: "Export", name: checkName, critical: true, result: findings.length ? "FAIL" : "PASS", detail: findings.length ? describe(findings) : ok });
  scanCheck("No secrets in the package", scan.secrets, `${scan.scanned} text files scanned`);
  scanCheck("No absolute local paths in the package", scan.localPaths, "none found");
  scanCheck("No engine, agency or other-client references", scan.forbidden, "none found");
  const data = listFiles(folder).filter((f) => /\.(db|db-wal|db-shm|sqlite)$/i.test(f)).map((file) => ({ file, what: "database file" }));
  scanCheck("No database or visitor data in the package", data, "no database files");

  zipFolder(folder, name, zipFile);
  checks.push(...(await verifyPackage(zipFile, name, site.business.name.replace(/&/g, "&amp;"), { dynamic: modules.length > 0 })));

  const all = [...(qc as QcReport).checks, ...checks];
  const result = summarise(all);
  const verified = checks.every((c) => !c.critical || c.result === "PASS");
  writeFileAtomic(
    join(folder, "QC_REPORT.md"),
    reportMarkdown(`Quality report — ${record.businessName}, version ${version}${draft ? " (DRAFT)" : ""}`, all, [
      draft ? "Final human approval: **not given (draft)**." : `Final human approval: ${record.approval?.by} on ${record.approval?.at.slice(0, 10)}.`,
      `Independent export check: **${verified ? "passed" : "FAILED"}**.`,
    ]),
  );
  // Rebuilt only to include the final report; website-source is the tested one.
  zipFolder(folder, name, zipFile);
  let finalZip = zipFile;
  if (!verified) {
    finalZip = zipFile.replace(/\.zip$/, "-FAILED.zip");
    copyFileSync(zipFile, finalZip);
    rmSync(zipFile);
  }

  const durationMs = Date.now() - started;
  const fresh = getProject(id);
  fresh.version = version;
  fresh.exports.push({ at: new Date().toISOString(), file: relative(exportsDir(), finalZip).replaceAll("\\", "/"), version, draft, verified, durationMs, siteHash: record.qc!.siteHash });
  fresh.timings.exportMs = durationMs;
  if (!draft && verified) fresh.status = "exported";
  logEvent(id, `${draft ? "draft " : ""}export ${basename(finalZip)}: ${verified ? "verified" : "verification failed"}`);
  saveRecord(fresh);
  return { zip: finalZip, folder, verified, draft, durationMs, checks, summary: result };
}
