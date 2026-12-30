/**
 * Nothing a customer saved is lost by an update, nothing unchecked or unapproved is delivered,
 * and a damaged backup never replaces working data. Everything here is fictional.
 */
import { execFile, execFileSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { exportProject } from "@uwe/export-engine";
import { ENGINE_ROOT, exportsDir } from "@uwe/engine/paths";
import * as projects from "@uwe/engine/project";
import { runQc } from "@uwe/quality-engine";
import { registry } from "@uwe/site-kit/sections/index";
import { createUser, findUser } from "@uwe/site-kit/server/accounts";
import { createApp } from "@uwe/site-kit/server/app";
import { loadConfig } from "@uwe/site-kit/server/config";
import type { ServerModule } from "@uwe/site-kit/server/contract";
import { openSqlite } from "@uwe/site-kit/server/db";
import { migrate } from "@uwe/site-kit/server/migrate";
import { serverModules } from "@uwe/site-kit/server/modules/index";
import { applyOverrides } from "@uwe/site-kit/server/modules/content-editing/store";
import { checksum, restoreDatabase } from "@uwe/site-kit/server/restore";
import { unzipSync, zipSync } from "fflate";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDashboard } from "../apps/agency-dashboard/server/app";
import { fullInput, tempData } from "./helpers";

let data: ReturnType<typeof tempData>;
beforeAll(() => {
  data = tempData();
});
afterAll(() => data.cleanup());

const PASSWORD = "test-only-Passw0rd!";

async function picture(id: string, name: string, background: string) {
  mkdirSync(projects.originalsDir(id), { recursive: true });
  writeFileSync(join(projects.originalsDir(id), name), await sharp({ create: { width: 400, height: 300, channels: 3, background } }).png().toBuffer());
}

/** The website's own server on a database file, with a signed-in owner. */
async function start(id: string, dbFile: string) {
  const modules = projects.getSite(id).server!.modules.map((m) => serverModules[m] as ServerModule);
  const db = openSqlite(dbFile);
  await migrate(db, modules);
  if (!(await findUser(db, "owner@example.test"))) await createUser(db, { email: "owner@example.test", name: "Owner", role: "owner", password: PASSWORD });
  const config = loadConfig({ DATABASE_FILE: dbFile, PORT: "0" }, modules, projects.siteDir(id));
  const { server } = await createApp({ siteDir: projects.siteDir(id), registry, modules, db, config, log: () => {} });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const origin = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const jar = new Map<string, string>();
  const send = async (path: string, form?: Record<string, string>) => {
    const response = await fetch(origin + path, {
      method: form ? "POST" : "GET",
      redirect: "manual",
      body: form && new URLSearchParams(form).toString(),
      headers: { ...(form && { "content-type": "application/x-www-form-urlencoded", origin }), cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; ") },
    });
    for (const cookie of response.headers.getSetCookie()) {
      const pair = cookie.split(";")[0]!;
      jar.set(pair.slice(0, pair.indexOf("=")), pair.slice(pair.indexOf("=") + 1));
    }
    return { status: response.status, body: await response.text() };
  };
  const csrf = (body: string) => /name="_csrf" value="([^"]*)"/.exec(body)?.[1] ?? "";
  await send("/admin/login", { _csrf: csrf((await send("/admin/login")).body), email: "owner@example.test", password: PASSWORD });
  /** Open a content form, change some fields and save it. */
  const save = async (section: string, change: (fields: Record<string, string>) => void) => {
    const action = `/admin/content/${section}`;
    const page = (await send(action)).body;
    const from = page.indexOf(`action="${action}"`);
    const html = page.slice(from, page.indexOf("</form>", from));
    const fields: Record<string, string> = {};
    for (const [tag] of html.matchAll(/<input[^>]*>/g)) {
      const name = /name="([^"]*)"/.exec(tag)?.[1];
      if (name && !tag.includes('type="checkbox"')) fields[name] = /value="([^"]*)"/.exec(tag)?.[1] ?? "";
    }
    for (const [, name, value] of html.matchAll(/<textarea name="([^"]*)"[^>]*>([^<]*)<\/textarea>/g)) fields[name!] = value!;
    change(fields);
    return (await send(action, fields)).status;
  };
  const stop = async () => {
    server.closeAllConnections();
    await new Promise((closed) => server.close(closed));
    await db.close();
  };
  return { db, send, save, stop };
}

describe("an update keeps what the customer saved", () => {
  it("shows the edits after the agency replaces a picture, and lets the customer go on editing", async () => {
    const input = (image: string, more: object[] = []) => ({ ...fullInput, mode: "dynamic", services: [{ name: "Testing", summary: "A fictional service.", image }, ...more] });
    const { id } = projects.createProject({ ...fullInput, mode: "dynamic" });
    await picture(id, "old.png", "#aa0000");
    await picture(id, "new.png", "#0000aa");
    projects.updateInput(id, input("old.png"));
    await projects.generate(id);
    const dbFile = join(data.dir, `${id}.db`);
    const oldPicture = projects.getSite(id).content.services[0]!.image;

    let site = await start(id, dbFile);
    expect(await site.save("business", (f) => (f["i0.tagline.en"] = "Saved by the customer"))).toBe(303);
    expect(await site.save("services", (f) => (f["i0.name.en"] = "Customer service name"))).toBe(303);
    await site.stop();

    projects.updateInput(id, input("new.png", [{ name: "Added by the agency", summary: "Later." }]));
    await projects.generate(id);
    const newPicture = projects.getSite(id).content.services[0]!.image;
    expect(newPicture).not.toBe(oldPicture);

    site = await start(id, dbFile);
    let home = (await site.send("/")).body;
    expect(home).toContain("Saved by the customer");
    expect(home).toContain("Customer service name");
    expect(home).toContain(projects.getSite(id).assets[newPicture]!.src);
    expect(await site.save("services", (f) => (f["i0.name.en"] = "Edited after the update"))).toBe(303);
    await site.stop();

    // A broken update does not start, and leaves the saved edits for the next good one.
    const file = projects.siteFile(id);
    const good = readFileSync(file, "utf8");
    writeFileSync(file, "{ broken");
    await expect(start(id, dbFile)).rejects.toThrow();
    writeFileSync(file, good);
    site = await start(id, dbFile);
    home = (await site.send("/")).body;
    expect(home).toContain("Edited after the update");
    expect(home).toContain("Saved by the customer");
    await site.stop();
  }, 120_000);

  it("leaves out only the saved part that no longer fits", async () => {
    const { id } = projects.createProject(fullInput);
    await projects.generate(id);
    const file = projects.getSite(id);
    const skipped: string[] = [];
    const service = file.content.services[0]!;
    const shown = applyOverrides(
      file,
      { business: { base: "", items: [{ tagline: "Still shown" }] }, services: { base: "", items: [service, service] as never } },
      (_label, key) => skipped.push(key),
    );
    expect(shown.business.tagline).toBe("Still shown");
    expect(shown.content.services).toEqual(file.content.services);
    expect(skipped).toEqual(["services"]);
  }, 60_000);
});

describe("only the checked and approved website is delivered", () => {
  let id = "";
  beforeAll(async () => {
    id = projects.createProject(fullInput).id;
    await projects.generate(id);
    await runQc(id);
    projects.approve(id, "Automated test");
  }, 120_000);

  const inSite = (...parts: string[]) => join(projects.siteDir(id), ...parts);
  const approved = () => projects.isApproved(projects.getProject(id));

  /** Make a change, see that nothing can be delivered, and put the file back. */
  async function refusedAfter(file: string, change: (file: string) => void) {
    const before = existsSync(file) ? readFileSync(file) : null;
    change(file);
    expect(approved(), file).toBe(false);
    await expect(exportProject(id)).rejects.toThrow(/quality check|approve/);
    if (before) writeFileSync(file, before);
    else rmSync(file);
    expect(approved(), `${file} put back`).toBe(true);
  }

  it("is invalid after a file is added, changed or removed", async () => {
    mkdirSync(inSite("public", "demo"), { recursive: true });
    await refusedAfter(inSite("public", "demo", "index.html"), (f) => writeFileSync(f, "<p>added</p>"));
    await refusedAfter(inSite("public", "fonts", "extra.woff2"), (f) => writeFileSync(f, "added"));
    await refusedAfter(inSite("public", "fonts", "fonts.css"), (f) => appendFileSync(f, "/* changed */"));
    await refusedAfter(inSite("public", "fonts", "fonts.css"), (f) => rmSync(f));
    await refusedAfter(inSite("custom", "custom.css"), (f) => appendFileSync(f, "body{}"));
    await refusedAfter(projects.siteFile(id), (f) => writeFileSync(f, readFileSync(f, "utf8").replace("Fictional test business", "Changed")));
  }, 120_000);

  it("refuses a quality report changed after the check", async () => {
    const report = join(projects.siteDir(id), "..", "qc", "report.json");
    const before = readFileSync(report);
    appendFileSync(report, " ");
    expect(() => projects.approve(id, "Automated test")).toThrow(/quality check/);
    await expect(exportProject(id)).rejects.toThrow(/quality check/);
    writeFileSync(report, before);
  }, 60_000);

  it("refuses a change made while the package is being prepared", async () => {
    const css = inSite("custom", "custom.css");
    const before = readFileSync(css);
    const running = exportProject(id);
    appendFileSync(css, "body{}");
    await expect(running).rejects.toThrow(/quality check/);
    writeFileSync(css, before);
  }, 60_000);

  it("refuses through the command line and the dashboard as well", async () => {
    const css = inSite("custom", "custom.css");
    const before = readFileSync(css);
    appendFileSync(css, "body{}");
    expect(() => execFileSync(process.execPath, ["--import", "tsx", "packages/engine/src/cli.ts", "export", id], { cwd: ENGINE_ROOT, stdio: "pipe" })).toThrow(/quality check/);
    const dashboard = createDashboard();
    await new Promise<void>((done) => dashboard.listen(0, "127.0.0.1", done));
    const port = (dashboard.address() as { port: number }).port;
    const response = await fetch(`http://127.0.0.1:${port}/api/projects/${id}/actions/export`, { method: "POST", headers: { "content-type": "application/json", "x-uwe-dashboard": "1" }, body: "{}" });
    dashboard.closeAllConnections();
    dashboard.close();
    expect(response.ok).toBe(false);
    expect(await response.text()).toMatch(/quality check/);
    expect(existsSync(join(exportsDir(), id))).toBe(false);
    writeFileSync(css, before);
  }, 60_000);

  it("is invalid after the project details or the customer's own pictures change", async () => {
    await picture(id, "logo.png", "#123456");
    projects.updateInput(id, { ...fullInput, logo: "logo.png" });
    expect(projects.getProject(id).approval).toBeUndefined();
    await projects.generate(id);
    await runQc(id);
    projects.approve(id, "Automated test");
    await picture(id, "logo.png", "#654321");
    expect(approved()).toBe(false);
  }, 180_000);

  it("does not accept a check during which the website changed", async () => {
    const running = runQc(id);
    appendFileSync(inSite("custom", "custom.css"), "body{}");
    const report = await running;
    expect(report.deliveryReady).toBe(false);
    expect(report.blockers.map((b) => b.name)).toContain("Nothing changed during the quality check");
    expect(() => projects.approve(id, "Automated test")).toThrow(/quality check/);
    await expect(exportProject(id)).rejects.toThrow(/quality check/);
  }, 120_000);
});

describe("a damaged backup changes nothing", () => {
  it("refuses a damaged or cut-off project backup and restores a good one exactly", async () => {
    const { id } = projects.createProject(fullInput);
    await projects.generate(id);
    const zip = projects.backupProject(id);
    const name = zip.split(/[\\/]/).pop()!;
    const kept = readFileSync(projects.siteFile(id), "utf8");
    writeFileSync(projects.siteFile(id), kept.replace("Fictional test business", "Work done later"));
    const current = readFileSync(projects.siteFile(id), "utf8");

    const stored = Buffer.from(zipSync(unzipSync(readFileSync(zip)), { level: 0 }));
    const flipped = Buffer.from(stored);
    flipped[flipped.indexOf("Fictional test business")] = "X".charCodeAt(0);
    for (const [file, bytes] of [["flipped.zip", flipped], ["cut.zip", stored.subarray(0, stored.length / 2)]] as const) {
      writeFileSync(join(zip, "..", file), bytes);
      expect(() => projects.restoreBackup(id, file), file).toThrow();
      expect(readFileSync(projects.siteFile(id), "utf8")).toBe(current);
    }
    projects.restoreBackup(id, name);
    expect(readFileSync(projects.siteFile(id), "utf8")).toBe(kept);
  }, 60_000);

  it("never writes a damaged database over a working one", async () => {
    const { id } = projects.createProject({ ...fullInput, mode: "dynamic" });
    await projects.generate(id);
    const dbFile = join(data.dir, `${id}.db`);
    const site = await start(id, dbFile);
    const enquiry = (message: string) => site.send("/enquiry", { name: "Visitor", phone: "+91 00000 11111", email: "", message, locale: "en", company_url: "" });
    await enquiry("message in the backup");
    // The website's own backup command, which also writes the checksum file.
    const backup = join(data.dir, "backup.db");
    const tsx = pathToFileURL(join(ENGINE_ROOT, "node_modules", "tsx", "dist", "loader.mjs")).href;
    // Not the waiting form: it stops this process, and on a busy computer the server's idle connection closes unnoticed.
    await promisify(execFile)(process.execPath, ["--import", tsx, join(ENGINE_ROOT, "packages/site-kit/src/server/cli.ts"), "backup", "--to", backup], { cwd: projects.siteDir(id), env: { ...process.env, DATABASE_FILE: dbFile, TSX_TSCONFIG_PATH: join(ENGINE_ROOT, "tsconfig.json") } });
    expect(readFileSync(`${backup}.sha256`, "utf8").trim()).toBe(checksum(backup));
    await enquiry("message after the backup");
    await site.stop();

    const messages = async () => {
      const db = openSqlite(dbFile);
      const rows = await db.all<{ message: string }>("SELECT message FROM enquiries ORDER BY id");
      await db.close();
      return rows.map((r) => r.message);
    };
    const bytes = readFileSync(backup);
    const damaged = Buffer.from(bytes);
    damaged[damaged.indexOf("message in the backup")] = "M".charCodeAt(0);
    const safety = join(data.dir, "safety");
    for (const bad of [damaged, bytes.subarray(0, 4096), Buffer.from("not a database")]) {
      writeFileSync(backup, bad);
      await expect(restoreDatabase(dbFile, backup, safety)).rejects.toThrow(/damaged|not a usable/);
      expect(await messages()).toEqual(["message in the backup", "message after the backup"]);
    }
    writeFileSync(backup, bytes);
    await restoreDatabase(dbFile, backup, safety);
    expect(await messages()).toEqual(["message in the backup"]);
    expect(existsSync(`${dbFile}.restoring`)).toBe(false);
  }, 90_000);
});
