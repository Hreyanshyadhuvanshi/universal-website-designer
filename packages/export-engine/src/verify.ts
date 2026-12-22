/** Independent export check: unpack in a clean folder, install, build, test and serve. */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve, sep } from "node:path";
import { ENGINE_ROOT } from "@uwe/engine/paths";
import type { Check } from "@uwe/quality-engine/report";
import { unzipSync } from "fflate";
import { serverSmoke } from "./server-smoke";

export function npmCli(): string {
  const nodeDir = dirname(process.execPath);
  const candidates = [process.env.npm_execpath, join(nodeDir, "node_modules/npm/bin/npm-cli.js"), join(nodeDir, "../lib/node_modules/npm/bin/npm-cli.js")];
  const found = candidates.find((c) => c && /npm-cli\.js$/.test(c) && existsSync(c));
  if (!found) throw new Error("npm was not found next to Node.js");
  return found;
}

/** Environment without anything that could leak the engine into the clean build. */
export function cleanEnv(): NodeJS.ProcessEnv {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(npm_|NODE_PATH$|NODE_OPTIONS$|UWE_|INIT_CWD$)/i.test(k)));
  const key = Object.keys(env).find((k) => k.toLowerCase() === "path") ?? "PATH";
  const separator = process.platform === "win32" ? ";" : ":";
  const inherited = (env[key] ?? "").split(separator).filter((p) => !p.includes("node_modules"));
  env[key] = [dirname(process.execPath), ...inherited].join(separator);
  env.npm_config_cache = join(ENGINE_ROOT, ".npm-cache");
  env.npm_config_update_notifier = "false";
  return env;
}

export function run(args: string[], cwd: string, timeoutMs = 300_000): Promise<{ code: number; output: string; ms: number }> {
  const started = Date.now();
  return new Promise((done) => {
    const child = spawn(process.execPath, args, { cwd, env: cleanEnv(), windowsHide: true });
    let output = "";
    const collect = (d: Buffer) => {
      output = (output + d.toString()).slice(-500_000);
    };
    child.stdout.on("data", collect);
    child.stderr.on("data", collect);
    const timer = setTimeout(() => child.kill(), timeoutMs);
    child.on("close", (code) => {
      clearTimeout(timer);
      done({ code: code ?? 1, output, ms: Date.now() - started });
    });
  });
}

export function extractZip(zipFile: string, target: string): void {
  for (const [name, data] of Object.entries(unzipSync(readFileSync(zipFile)))) {
    const file = resolve(target, name);
    if (!file.startsWith(resolve(target) + sep)) throw new Error("ZIP contains an unsafe path");
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, data);
  }
}

function smokeServer(source: string, expected: string): Promise<{ ok: boolean; detail: string }> {
  return new Promise((done) => {
    const child = spawn(process.execPath, ["--import", "tsx", "scripts/preview.ts"], { cwd: source, env: { ...cleanEnv(), PORT: "0" }, windowsHide: true });
    let output = "";
    let settled = false;
    const finish = (ok: boolean, detail: string) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      child.once("close", () => done({ ok, detail }));
      child.kill();
    };
    const timer = setTimeout(() => finish(false, `server did not start: ${output}`), 30_000);
    child.stderr.on("data", (d) => (output += d));
    child.stdout.on("data", async (d) => {
      output += d;
      const url = /Preview: (http:\/\/\S+)/.exec(output)?.[1];
      if (!url) return;
      try {
        const home = await fetch(url);
        const text = await home.text();
        const missing = await fetch(`${url}no-such-page/`);
        const ok = home.status === 200 && text.includes(expected) && missing.status === 404;
        finish(ok, `home ${home.status}, unknown page ${missing.status}`);
      } catch (error) {
        finish(false, (error as Error).message);
      }
    });
  });
}

export async function verifyPackage(zipFile: string, folderName: string, expectedText: string, options: { dynamic?: boolean } = {}): Promise<Check[]> {
  const work = mkdtempSync(join(tmpdir(), "uwe-verify-"));
  const checks: Check[] = [];
  const add = (name: string, ok: boolean, detail: string, critical = true) => checks.push({ area: "Export", name, result: ok ? "PASS" : "FAIL", critical, detail });
  try {
    extractZip(zipFile, work);
    const source = join(work, folderName, "website-source");
    const npm = npmCli();
    const steps: [string, string[]][] = [
      ["Clean install (npm ci)", [npm, "ci", "--no-audit", "--no-fund", "--prefer-offline"]],
      ["Type check in clean folder", [npm, "run", "typecheck"]],
      ["Production build in clean folder", [npm, "run", "build"]],
      ...(options.dynamic ? [["Database migrations in clean folder", [npm, "run", "migrate"]] as [string, string[]]] : []),
      [options.dynamic ? "Tests in clean folder (pages, sign-in, authorisation, forms)" : "Tests in clean folder", [npm, "test"]],
    ];
    let failed = false;
    for (const [name, args] of steps) {
      if (failed) {
        checks.push({ area: "Export", name, result: "NOT TESTED", critical: true, detail: "an earlier step failed" });
        continue;
      }
      const result = await run(args, source);
      failed = result.code !== 0;
      add(name, !failed, failed ? result.output.slice(-600) : `passed in ${(result.ms / 1000).toFixed(1)} s`);
    }
    const smokeName = options.dynamic ? "Server smoke test (enquiry, sign-in, admin, edit, restart, backup)" : "Preview server smoke test";
    if (failed) checks.push({ area: "Export", name: smokeName, result: "NOT TESTED", critical: true, detail: "an earlier step failed" });
    else {
      const smoke = options.dynamic ? await serverSmoke(source, expectedText, cleanEnv()) : await smokeServer(source, expectedText);
      add(smokeName, smoke.ok, smoke.detail);
    }
    const audit = await run([npm, "audit", "--json"], source, 90_000);
    try {
      const report = JSON.parse(audit.output.slice(audit.output.indexOf("{")));
      const v = report.metadata.vulnerabilities as Record<string, number>;
      const serious = (v.high ?? 0) + (v.critical ?? 0);
      add("Dependency vulnerability audit", serious === 0, `critical ${v.critical}, high ${v.high}, moderate ${v.moderate}, low ${v.low}`);
    } catch {
      checks.push({ area: "Export", name: "Dependency vulnerability audit", result: "NOT TESTED", critical: false, detail: "npm audit gave no readable answer (offline?)" });
    }
  } finally {
    rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
  }
  return checks;
}
