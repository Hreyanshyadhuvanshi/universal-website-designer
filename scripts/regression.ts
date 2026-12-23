/**
 * Regression check of the 20 demo websites, run on the delivered draft packages (the ZIP files in exports/).
 * Every website gets its own PASS, FAIL, BLOCKED or NOT APPLICABLE for each check; nothing is skipped silently.
 *
 *   npx tsx scripts/regression.ts                 all demo exports
 *   npx tsx scripts/regression.ts CLIENT-0012     only the named ones
 *   npx tsx scripts/regression.ts --no-generate   do not run the generator again
 *
 * It never edits a demo project except by running the generator again, and it records whether that changed anything.
 * Reports: documentation/regression/latest.json and latest.md.
 */
import { type ChildProcess, execSync, spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { serverSmoke } from "@uwe/export-engine/server-smoke";
import { postalSample } from "@uwe/site-kit/regions";
import { cleanEnv, extractZip, npmCli, run } from "@uwe/export-engine/verify";
import { ENGINE_ROOT } from "@uwe/engine/paths";
import { generate } from "@uwe/engine/project";
import { launchBrowser } from "@uwe/quality-engine/browser";
import type { Browser, Page } from "playwright-core";

type Result = "PASS" | "FAIL" | "BLOCKED" | "NOT APPLICABLE";
interface Row {
  id: string;
  name: string;
  result: Result;
  detail: string;
}

const CHECKS: [string, string][] = [
  ["install", "Clean install and build of the delivered package (prerequisite)"],
  ["generate", "1. Website generation succeeds"],
  ["modules", "2. Correct profession modules are loaded"],
  ["design", "3. Correct design is applied"],
  ["home", "4. Public homepage loads"],
  ["nav", "5. Navigation works"],
  ["pages", "6. All configured pages load"],
  ["assets", "7. Images and assets load"],
  ["languages", "8. Languages display correctly"],
  ["formsRender", "9. Forms render correctly"],
  ["formsSubmit", "10. Forms submit successfully"],
  ["login", "11. Admin login works"],
  ["edit", "12. Content editing persists"],
  ["isolation", "13. Database is isolated"],
  ["restart", "14. Server restart preserves data"],
  ["independent", "15. No unexpected external engine dependency"],
  ["console", "16. No critical browser console errors"],
  ["links", "17. No broken links"],
  ["mobile", "18. Mobile layout works"],
  ["bar", "19. Contact bar and photo viewer work"],
  ["booking", "A. Appointment booking"],
  ["seats", "B. Class booking"],
  ["tables", "C. Table reservation"],
  ["rooms", "D. Room booking"],
  ["property", "E. Property enquiries"],
  ["catalogue", "F. Product catalogue"],
  ["cart", "G. Cart and checkout"],
];

/**
 * What each demo website was declared to do, written down independently of the generator:
 * the profession modules it must have, and no other profession module.
 */
const DECLARED: Record<string, string[]> = {
  "CLIENT-0001": [],
  "CLIENT-0003": ["consultation-requests"],
  "CLIENT-0004": ["appointment-requests"],
  "CLIENT-0005": ["appointment-requests"],
  "CLIENT-0006": ["food-requests"],
  "CLIENT-0007": ["admission-enquiries"],
  "CLIENT-0008": ["travel-requests"],
  "CLIENT-0009": ["site-visits"],
  "CLIENT-0010": ["product-enquiries"],
  "CLIENT-0011": ["consultation-requests", "invoicing"],
  "CLIENT-0012": ["service-requests", "custom-forms"],
  "CLIENT-0013": ["event-enquiries"],
  "CLIENT-0014": ["appointment-booking", "payments"],
  "CLIENT-0015": ["appointment-requests", "class-seats", "payments"],
  "CLIENT-0016": ["food-requests", "table-bookings", "payments"],
  "CLIENT-0017": ["travel-requests", "room-bookings", "payments"],
  "CLIENT-0018": ["product-enquiries", "online-store", "payments", "invoicing"],
  "CLIENT-0019": ["product-enquiries", "online-store", "payments"],
  "CLIENT-0020": ["product-enquiries", "online-store", "payments"],
  "CLIENT-0021": ["travel-requests"],
};
const PROFESSION_MODULES = ["appointment-requests", "appointment-booking", "class-seats", "table-bookings", "room-bookings", "food-requests", "travel-requests", "admission-enquiries", "site-visits", "product-enquiries", "consultation-requests", "service-requests", "event-enquiries", "online-store", "invoicing", "payments", "custom-forms"];
const COMMON_MODULES = ["customer-accounts", "enquiry-management", "notifications", "content-editing"];

const OUT = join(ENGINE_ROOT, "documentation", "regression");
const WORK = join(ENGINE_ROOT, "regression-work");
const SHOTS = join(WORK, "shots");
const args = process.argv.slice(2);
const only = args.filter((a) => /^CLIENT-\d+$/.test(a));
const generateAgain = !args.includes("--no-generate");
const sha = (text: string | Buffer) => createHash("sha256").update(text).digest("hex").slice(0, 16);
const readJson = <T = any>(file: string): T => JSON.parse(readFileSync(file, "utf8"));

// ---------- small helpers ----------

function listFiles(dir: string, keep: (name: string) => boolean = () => true): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listFiles(path, keep));
    else if (keep(path)) out.push(path);
  }
  return out;
}

const BLANK_ENV = { PUBLIC_ORIGIN: "", SMTP_HOST: "", WHATSAPP_TOKEN: "", WHATSAPP_PHONE_NUMBER_ID: "", RAZORPAY_KEY_ID: "", RAZORPAY_KEY_SECRET: "", RAZORPAY_WEBHOOK_SECRET: "", STRIPE_SECRET_KEY: "", STRIPE_WEBHOOK_SECRET: "", PAYMENT_GATEWAY: "" };

function command(source: string, argv: string[], env: NodeJS.ProcessEnv): Promise<string> {
  return new Promise((done, fail) => {
    const child = spawn(process.execPath, ["--import", "tsx", "src/kit/server/cli.ts", ...argv], { cwd: source, env, windowsHide: true });
    let output = "";
    child.stdout.on("data", (d) => (output += d));
    child.stderr.on("data", (d) => (output += d));
    child.stdin.end();
    const timer = setTimeout(() => child.kill(), 60_000);
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) done(output);
      else fail(new Error(`${argv[0]} failed: ${output.slice(-300)}`));
    });
  });
}

interface Running {
  child: ChildProcess;
  base: string;
  log: () => string;
}

/** Starts the delivered server (dynamic) or the delivered preview server (static) and waits for its address. */
function start(source: string, env: NodeJS.ProcessEnv, dynamic: boolean): Promise<Running> {
  return new Promise((done, fail) => {
    const script = dynamic ? ["--import", "tsx", "src/kit/server/cli.ts", "serve"] : ["--import", "tsx", "scripts/preview.ts"];
    const child = spawn(process.execPath, script, { cwd: source, env, windowsHide: true });
    let output = "";
    const timer = setTimeout(() => {
      child.kill();
      fail(new Error(`server did not start: ${output.slice(-300)}`));
    }, 40_000);
    child.on("close", (code) => {
      clearTimeout(timer);
      fail(new Error(`server stopped (${code}): ${output.slice(-300)}`));
    });
    const seen = (d: Buffer) => {
      output += d;
      const url = /(?:Website|Preview): (http:\/\/127\.0\.0\.1:\d+\/)/.exec(output)?.[1];
      if (!url) return;
      clearTimeout(timer);
      done({ child, base: url, log: () => output });
    };
    child.stdout.on("data", seen);
    child.stderr.on("data", (d) => (output += d));
  });
}

const stop = (child: ChildProcess) =>
  new Promise<void>((done) => {
    if (child.exitCode !== null || child.signalCode !== null) return done();
    child.once("close", () => done());
    child.kill();
  });

async function get(url: string): Promise<{ status: number; body: string; type: string }> {
  const reply = await fetch(url, { redirect: "manual" });
  const type = reply.headers.get("content-type") ?? "";
  return { status: reply.status, body: /text|json|xml|javascript|svg/.test(type) ? await reply.text() : (await reply.arrayBuffer(), ""), type };
}

const attrs = (html: string, tag: string, attr: string) => [...html.matchAll(new RegExp(`<${tag}\\b[^>]*?\\s${attr}="([^"]*)"`, "g"))].map((m) => (m[1] ?? "").replace(/&amp;/g, "&"));
const hasDevanagari = (text: string) => /[\u0900-\u097F]/.test(text);
const visibleText = (html: string) =>
  html
    .replace(/<(script|style)[\s\S]*?<\/\1>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&[a-z#0-9]+;/g, " ");

// ---------- the browser part ----------

interface BrowseResult {
  consoleErrors: string[];
  failed: string[];
  brokenImages: string[];
  overflow: string[];
  formIssues: string[];
  external: string[];
  forms: number;
  menuProblem: string;
  /** Contact bar and photo viewer problems, and how many photo viewers were opened. */
  extras: string[];
  viewers: number;
}

/** What the website itself says it has: the contact bar must match it exactly. */
interface Contact {
  on: boolean;
  call: boolean;
  whatsapp: boolean;
  map: string;
}

/** The Call, WhatsApp and Map buttons: only the ones the website has contacts for, usable on a phone, quiet on a desktop. */
async function checkBar(page: Page, device: "desktop" | "mobile", contact: Contact, label: string, problems: string[]): Promise<void> {
  const seen = await page.evaluate(() => {
    const out: Record<string, { shown: boolean; height: number; bottom: number; href: string } | null> = {};
    for (const key of ["quick", "quick-call", "wa-float", "quick-map"]) {
      const e = document.querySelector(`.${key}`);
      if (!e) {
        out[key] = null;
        continue;
      }
      const r = e.getBoundingClientRect();
      out[key] = { shown: getComputedStyle(e).display !== "none" && r.height > 0, height: r.height, bottom: r.bottom, href: e.getAttribute("href") ?? "" };
    }
    return { out, vh: window.innerHeight };
  });
  const o = seen.out;
  const any = contact.on && (contact.call || contact.whatsapp || !!contact.map);
  if (!any) {
    if (o.quick) problems.push(`${label}: a contact bar is shown although the website has no contact for it`);
    return;
  }
  if (!o.quick) return void problems.push(`${label}: the contact bar is missing`);
  const wanted: [string, boolean][] = [["quick-call", contact.call], ["wa-float", contact.whatsapp], ["quick-map", !!contact.map]];
  for (const [key, expected] of wanted) {
    if (!!o[key] !== expected) problems.push(`${label}: .${key} is ${o[key] ? "shown" : "missing"} but the website ${expected ? "has" : "has no"} contact for it`);
  }
  if (o["quick-call"] && !o["quick-call"].href.startsWith("tel:")) problems.push(`${label}: the Call button does not start a call`);
  if (o["quick-map"] && o["quick-map"].href !== contact.map) problems.push(`${label}: the Map button does not open the website's map link`);
  for (const key of ["quick-call", "wa-float", "quick-map"]) {
    const e = o[key];
    if (!e) continue;
    if (device === "mobile") {
      if (!e.shown) problems.push(`${label}: .${key} is hidden on a phone`);
      else if (e.height < 44) problems.push(`${label}: .${key} is only ${Math.round(e.height)} px tall, too small to tap`);
      else if (Math.abs(e.bottom - seen.vh) > 20) problems.push(`${label}: .${key} is not at the bottom of the phone screen`);
    } else if (key !== "wa-float" && e.shown) problems.push(`${label}: .${key} shows on a desktop where only the WhatsApp button belongs`);
  }
}

/** A gallery photo opens large, shows its picture and a Close button, and closes again. */
async function checkViewer(page: Page, label: string, result: BrowseResult): Promise<void> {
  const zoom = page.locator(".gallery .zoom").first();
  if (!(await zoom.count())) return;
  result.viewers++;
  try {
    await zoom.click({ timeout: 8_000 });
    const state = await page.evaluate(async () => {
      const box = document.querySelector(".lightbox:target") as HTMLElement | null;
      if (!box) return { open: false, picture: false, close: false };
      const img = box.querySelector("img");
      if (img) {
        img.loading = "eager";
        await img.decode().catch(() => {});
      }
      const r = box.getBoundingClientRect();
      const c = box.querySelector(".shut")?.getBoundingClientRect();
      return {
        open: getComputedStyle(box).display !== "none" && r.width >= window.innerWidth - 1 && r.height >= window.innerHeight - 1,
        picture: !!img && img.naturalWidth > 0 && img.getBoundingClientRect().width > 0,
        close: !!c && c.height >= 40 && c.top >= 0 && c.right <= window.innerWidth + 1,
      };
    });
    if (!state.open) result.extras.push(`${label}: the photo viewer did not open`);
    else {
      if (!state.picture) result.extras.push(`${label}: the photo viewer shows no picture`);
      if (!state.close) result.extras.push(`${label}: the Close button of the photo viewer is not reachable`);
      await page.locator(".lightbox:target .shut").click({ timeout: 8_000 });
      if (await page.locator(".lightbox:target").count()) result.extras.push(`${label}: the photo viewer did not close`);
    }
  } catch (error) {
    result.extras.push(`${label}: the photo viewer failed: ${(error as Error).message.split("\n")[0]?.slice(0, 120)}`);
  }
}

async function browse(browser: Browser, base: string, paths: string[], device: "desktop" | "mobile", shot: string | null, contact: Contact): Promise<BrowseResult> {
  const result: BrowseResult = { consoleErrors: [], failed: [], brokenImages: [], overflow: [], formIssues: [], external: [], forms: 0, menuProblem: "", extras: [], viewers: 0 };
  const context = await browser.newContext({ viewport: device === "mobile" ? { width: 390, height: 844 } : { width: 1440, height: 900 }, reducedMotion: "reduce" });
  const page = await context.newPage();
  let label = "";
  page.on("console", (m) => m.type() === "error" && result.consoleErrors.push(`${label}: ${m.text().slice(0, 160)}`));
  page.on("pageerror", (e) => result.consoleErrors.push(`${label}: ${e.message.slice(0, 160)}`));
  page.on("response", (r) => r.status() >= 400 && result.failed.push(`${label}: ${r.status()} ${r.url().replace(base, "/")}`));
  page.on("request", (r) => !r.url().startsWith(base) && !r.url().startsWith("data:") && !r.url().startsWith("blob:") && result.external.push(r.url()));
  try {
    for (const [index, path] of paths.entries()) {
      label = `${device} /${path}`;
      await page.goto(base + path, { waitUntil: "load", timeout: 30_000 });
      await page.evaluate(async () => {
        for (const img of Array.from(document.images)) img.loading = "eager";
        await Promise.all(Array.from(document.images, (i) => i.decode().catch(() => {})));
        await document.fonts.ready;
      });
      const info = await page.evaluate(() => {
        return {
          overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          broken: Array.from(document.images).filter((i) => !i.naturalWidth).map((i) => i.getAttribute("src") ?? ""),
          forms: Array.from(document.forms).map((f) => ({
            action: f.getAttribute("action") ?? "",
            filter: f.classList.contains("finder"),
            hasSubmit: !!f.querySelector('button[type="submit"], input[type="submit"], button:not([type])'),
            unnamed: Array.from(f.elements).filter((e) => /^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName) && !["hidden", "submit", "button"].includes((e as HTMLInputElement).type) && (e as HTMLInputElement).name !== "company_url" && !(e as HTMLInputElement).labels?.length && !e.getAttribute("aria-label") && !e.closest("label")).length,
            width: f.getBoundingClientRect().width,
            right: f.getBoundingClientRect().right,
          })),
        };
      });
      if (info.overflow > 1) result.overflow.push(`${label} is ${info.overflow}px too wide`);
      result.brokenImages.push(...info.broken.map((s) => `${label}: ${s}`));
      for (const f of info.forms) {
        result.forms++;
        // The narrowing choices of a product or property list are a style-sheet filter: they send nothing.
        if (f.filter) {
          if (f.unnamed) result.formIssues.push(`${label}: the list filter has ${f.unnamed} choice(s) without a label`);
          continue;
        }
        if (!f.action && !f.hasSubmit) result.formIssues.push(`${label}: a form has neither action nor button`);
        if (!f.hasSubmit) result.formIssues.push(`${label}: form ${f.action || "(no action)"} has no submit button`);
        if (f.unnamed) result.formIssues.push(`${label}: form ${f.action} has ${f.unnamed} field(s) without a label`);
        if (f.width < 1) result.formIssues.push(`${label}: form ${f.action} is not visible`);
        if (device === "mobile" && f.right > 391) result.formIssues.push(`${label}: form ${f.action} is wider than the phone`);
      }
      // /demo/ holds the agency site's sample websites, each with contacts of its own or none.
      if (!path.startsWith("demo/")) await checkBar(page, device, contact, label, result.extras);
      await checkViewer(page, label, result);
      if (device === "mobile" && index === 0) {
        const toggle = page.locator(".nav-mobile summary");
        if (!(await toggle.count()) || !(await toggle.isVisible())) result.menuProblem = "the phone menu button is not visible";
        else {
          await toggle.click();
          if (!(await page.locator(".nav-mobile nav a, .nav-mobile a").first().isVisible())) result.menuProblem = "the phone menu does not open";
        }
      }
      if (shot && index === 0) await page.screenshot({ path: join(SHOTS, `${shot}-${device}.png`), fullPage: false });
    }
  } finally {
    await context.close();
  }
  return result;
}

/** Fills the visible fields of a form with plainly fictional values and presses its send button. */
async function submit(page: Page, formSelector: string, name: string, chosen: Record<string, string> = {}): Promise<void> {
  const form = page.locator(formSelector).first();
  const groups = new Set<string>();
  for (const field of await form.locator("input, select, textarea").all()) {
    const type = (await field.getAttribute("type")) ?? "text";
    const fieldName = (await field.getAttribute("name")) ?? "";
    if (["hidden", "submit", "button"].includes(type) || fieldName === "company_url") continue;
    if (type === "checkbox") await field.check().catch(() => {});
    else if (type === "radio") {
      if (!groups.has(fieldName) && (chosen[fieldName] === undefined || (await field.getAttribute("value")) === chosen[fieldName])) {
        groups.add(fieldName);
        await field.check().catch(() => {});
      }
    } else if ((await field.evaluate((e) => e.tagName)) === "SELECT") {
      const options = await field.locator("option").count();
      await field.selectOption({ index: options > 1 ? 1 : 0 }).catch(() => {});
    } else if (chosen[fieldName] !== undefined) await field.fill(chosen[fieldName] as string);
    else if ((await field.getAttribute("inputmode")) === "numeric" || (await field.getAttribute("inputmode")) === "decimal") await field.fill("3");
    else if (type === "email") await field.fill("regression@example.test");
    else if (type === "tel") await field.fill("+91 00000 00000");
    else if (type === "number") await field.fill("3");
    else if (type === "date") await field.fill(new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10));
    else if (fieldName === "name" || fieldName === "f_name") await field.fill(name);
    else await field.fill(fieldName.includes("name") ? name : "Regression test message, please ignore");
  }
  await form.locator('button[type="submit"], input[type="submit"], button:not([type])').first().click();
}

// ---------- one website ----------

interface SiteReport {
  id: string;
  business: string;
  industry: string;
  template: string;
  mode: string;
  result: Result;
  seconds: number;
  rows: Row[];
  notes: string[];
  marker: string;
  dbPath: string;
}

const installed = new Map<string, string>();

async function regress(zipPath: string, id: string, browser: Browser | null): Promise<SiteReport> {
  const started = Date.now();
  const input = readJson(join(ENGINE_ROOT, "clients", id, "input.json"));
  const dynamic = input.mode === "dynamic";
  const rows = new Map<string, Row>(CHECKS.map(([key, name]) => [key, { id: key, name, result: "BLOCKED", detail: "not reached" }]));
  const set = (key: string, result: Result, detail: string) => rows.set(key, { id: key, name: rows.get(key)?.name ?? key, result, detail });
  const notes: string[] = [];
  const browserFlows = new Map<string, [Result, string]>();
  const marker = `Regression-${id.slice(-4)}-${randomBytes(3).toString("hex")}`;
  const work = join(WORK, id);
  const report = (): SiteReport => {
    const all = [...rows.values()];
    const result: Result = all.some((r) => r.result === "FAIL") ? "FAIL" : all.some((r) => r.result === "BLOCKED") ? "BLOCKED" : "PASS";
    return { id, business: input.businessName, industry: input.industryId, template: input.templateId, mode: input.mode, result, seconds: Math.round((Date.now() - started) / 1000), rows: all, notes, marker, dbPath: join(work, "source", "data", "regression.db") };
  };
  rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
  mkdirSync(work, { recursive: true });
  const source = join(work, "source");
  let running: Running | null = null;
  const guard = async (key: string, body: () => Promise<[Result, string]>) => {
    try {
      const [result, detail] = await body();
      set(key, result, detail);
    } catch (error) {
      set(key, "FAIL", `crashed: ${(error as Error).message.slice(0, 300)}`);
    }
  };

  try {
    // 1. Generation: run it again and see whether the result is the same as before.
    const siteFile = join(ENGINE_ROOT, "clients", id, "site", "content", "site.json");
    if (!generateAgain) set("generate", "BLOCKED", "run with --no-generate: the generator was not run again");
    else {
      await guard("generate", async () => {
        const before = existsSync(siteFile) ? sha(readFileSync(siteFile)) : "";
        await generate(id);
        const after = sha(readFileSync(siteFile));
        return ["PASS", before === after ? "generated again without error; the result is identical to the earlier one" : `generated again without error; the result differs from the earlier one (${before.slice(0, 6)} to ${after.slice(0, 6)}), so the delivered package may be out of date`];
      });
    }

    // Unpack the delivered package exactly as a customer would.
    extractZip(zipPath, work);
    const folder = readdirSync(work, { withFileTypes: true }).find((e) => e.isDirectory() && e.name.startsWith("CLIENT-"))?.name ?? "";
    const delivered = join(work, folder, "website-source");
    if (!existsSync(delivered)) throw new Error("the ZIP has no website-source folder");
    // Keep the path short and stable: the source lives in work/<id>/source.
    renameSync(delivered, source);
    const site = readJson(join(source, "content", "site.json"));
    if (generateAgain) {
      const fresh = sha(readFileSync(siteFile));
      const delivered = sha(readFileSync(join(source, "content", "site.json")));
      if (fresh !== delivered) notes.push("The generated site.json differs from the one inside the delivered package (the package is from an older generation).");
    }

    // Install (modules shared between websites with the same dependencies) and build.
    const pkg = readJson(join(source, "package.json"));
    const key = sha(JSON.stringify([pkg.dependencies, pkg.devDependencies]));
    const npm = npmCli();
    let installOk = true;
    let installDetail = "";
    if (installed.has(key)) {
      symlinkSync(installed.get(key) as string, join(source, "node_modules"), "junction");
      installDetail = "dependencies shared with an identical earlier install";
    } else {
      const ci = await run([npm, "ci", "--no-audit", "--no-fund", "--prefer-offline"], source);
      installOk = ci.code === 0;
      installDetail = installOk ? `npm ci ${(ci.ms / 1000).toFixed(0)} s` : ci.output.slice(-300);
      if (installOk) installed.set(key, join(source, "node_modules"));
    }
    if (installOk) {
      const build = await run([npm, "run", "build"], source);
      installOk = build.code === 0;
      installDetail += installOk ? `; build ${(build.ms / 1000).toFixed(0)} s` : `; build failed: ${build.output.slice(-300)}`;
    }
    set("install", installOk ? "PASS" : "FAIL", installDetail);
    if (!installOk) return report();

    // 2. Profession modules.
    await guard("modules", async () => {
      const have: string[] = site.server?.modules ?? [];
      const want = DECLARED[id];
      if (!want) return ["BLOCKED", "this website is not in the declared list of the regression script"];
      if (!dynamic) return have.length ? ["FAIL", `a static website carries server modules: ${have.join(", ")}`] : ["PASS", "static website: no server modules, as declared"];
      const missing = [...COMMON_MODULES, ...want].filter((m) => !have.includes(m));
      const foreign = have.filter((m) => PROFESSION_MODULES.includes(m) && !want.includes(m));
      return missing.length || foreign.length ? ["FAIL", `${missing.length ? `missing: ${missing.join(", ")}. ` : ""}${foreign.length ? `not declared: ${foreign.join(", ")}` : ""}`] : ["PASS", `loaded: ${want.join(", ") || "no profession module"} (plus the common ones)`];
    });

    // 3. Design: the delivered theme must be the template's own theme, and the built style sheet must use its colour.
    await guard("design", async () => {
      const template = readJson(join(ENGINE_ROOT, "templates", `${input.templateId}.json`));
      const problems: string[] = [];
      if (!input.brand && JSON.stringify(site.theme.colors) !== JSON.stringify(template.theme.colors)) problems.push("theme colours differ from the template");
      if (site.header.variant !== template.header.variant) problems.push(`header ${site.header.variant}, template says ${template.header.variant}`);
      if (site.footer.variant !== template.footer.variant) problems.push(`footer ${site.footer.variant}, template says ${template.footer.variant}`);
      const css = listFiles(join(source, "dist"), (f) => f.endsWith(".css")).map((f) => readFileSync(f, "utf8")).join("\n").toLowerCase();
      if (!css.includes(String(site.theme.colors.primary).toLowerCase())) problems.push(`the built style sheet does not contain the primary colour ${site.theme.colors.primary}`);
      return problems.length ? ["FAIL", problems.join("; ")] : ["PASS", `template ${input.templateId}: colours, header, footer and built CSS agree`];
    });

    // Start the delivered website.
    const env: NodeJS.ProcessEnv = { ...cleanEnv(), PORT: "0", HOST: "127.0.0.1", STAFF_LANGUAGE: "en", DATABASE_FILE: join(source, "data", "regression.db"), ...BLANK_ENV };
    const email = "regression@example.test";
    const password = randomBytes(18).toString("base64url");
    const dbFileBefore = existsSync(env.DATABASE_FILE as string);
    if (dynamic) {
      await command(source, ["migrate"], env);
      await command(source, ["create-user", "--email", email, "--name", "Regression", "--role", "owner"], { ...env, ADMIN_PASSWORD: password });
    }
    running = await start(source, env, dynamic);
    let base = running.base;

    // The pages that the built website contains.
    const dist = join(source, "dist");
    const built = listFiles(dist, (f) => f.endsWith("index.html")).map((f) => relative(dist, f).replaceAll("\\", "/").replace(/index\.html$/, ""));
    const locales: string[] = site.locales.list;
    const defaultLocale: string = site.locales.default;
    const expected = site.pages.flatMap((p: { slug: string }) => locales.map((l) => (l === defaultLocale ? "" : `${l}/`) + (p.slug ? `${p.slug}/` : "")));
    const crawl = [...new Set([...built, ...expected])].filter((p) => !p.startsWith("admin"));
    const pageHtml = new Map<string, string>();
    for (const path of crawl) {
      const reply = await get(base + path).catch(() => ({ status: 0, body: "", type: "" }));
      pageHtml.set(path, reply.status === 200 ? reply.body : `@@${reply.status}`);
    }
    const moduleIds: string[] = site.server?.modules ?? [];
    const modulePages: [string, string][] = [
      ["appointment-booking", "book"],
      ["class-seats", "seats"],
      ["table-bookings", "tables"],
      ["room-bookings", "rooms"],
      ["online-store", "shop/cart"],
    ];

    // 4. Homepage.
    await guard("home", async () => {
      const home = pageHtml.get("") ?? "";
      const problems: string[] = [];
      if (home.startsWith("@@")) problems.push(`status ${home.slice(2)}`);
      else {
        if (!home.includes(input.businessName.replace(/&/g, "&amp;")) && !home.includes(input.businessName)) problems.push("the business name is not on the page");
        if (!/<title>[^<]+<\/title>/.test(home)) problems.push("no page title");
        if (!/<h1[\s>]/.test(home)) problems.push("no main heading");
      }
      return problems.length ? ["FAIL", problems.join("; ")] : ["PASS", "status 200 with business name, title and main heading"];
    });

    // 5. Navigation: every page meant for the menu is linked from the home page, in every language, and each link opens.
    await guard("nav", async () => {
      const problems: string[] = [];
      let checked = 0;
      for (const l of locales) {
        const homePath = l === defaultLocale ? "" : `${l}/`;
        const html = pageHtml.get(homePath) ?? "";
        const nav = /<nav[^>]*>[\s\S]*?<\/nav>/.exec(html)?.[0] ?? "";
        const targets = new Set(attrs(nav, "a", "href").map((h) => new URL(h, base + homePath).pathname));
        for (const p of site.pages.filter((x: { inNav: boolean }) => x.inNav)) {
          const path = `/${l === defaultLocale ? "" : `${l}/`}${p.slug ? `${p.slug}/` : ""}`;
          if (!targets.has(path)) problems.push(`/${homePath} menu does not link ${path}`);
        }
        for (const target of targets) {
          checked++;
          const reply = await get(new URL(target, base).href).catch(() => ({ status: 0 }));
          if (reply.status !== 200) problems.push(`${target} gives ${reply.status}`);
        }
      }
      return problems.length ? ["FAIL", problems.slice(0, 6).join("; ")] : ["PASS", `${checked} menu links open and every menu page is linked`];
    });

    // 6. All configured pages.
    await guard("pages", async () => {
      const bad = crawl.filter((p) => pageHtml.get(p)?.startsWith("@@")).map((p) => `/${p} gives ${pageHtml.get(p)?.slice(2)}`);
      for (const [m, path] of modulePages) {
        if (!moduleIds.includes(m)) continue;
        const reply = await get(base + path).catch(() => ({ status: 0 }));
        if (reply.status !== 200) bad.push(`/${path} gives ${reply.status}`);
      }
      if (moduleIds.length) {
        const privacy = await get(`${base}privacy/`);
        if (privacy.status !== 200) bad.push(`/privacy/ gives ${privacy.status}`);
      }
      const missing = expected.filter((p: string) => !built.includes(p));
      if (missing.length) bad.push(`not built: ${missing.slice(0, 4).join(", ")}`);
      return bad.length ? ["FAIL", `${bad.length}: ${bad.slice(0, 6).join("; ")}`] : ["PASS", `${crawl.length} pages (the configured pages in every language, plus product, property and form pages) answer 200`];
    });

    // 7. Assets: everything that the pages ask for, over HTTP, plus broken images in the real browser (below).
    const assetUrls = new Set<string>();
    for (const [path, html] of pageHtml) {
      if (html.startsWith("@@")) continue;
      const here = base + path;
      const found = [...attrs(html, "img", "src"), ...attrs(html, "script", "src"), ...[...html.matchAll(/<link\b[^>]*>/g)].filter((m) => /rel="(stylesheet|icon|preload|manifest|apple-touch-icon)/.test(m[0])).flatMap((m) => attrs(m[0], "link", "href")), ...attrs(html, "source", "srcset").flatMap((s) => s.split(",").map((x) => x.trim().split(" ")[0] ?? ""))];
      for (const f of found) if (f && !f.startsWith("data:") && !/^https?:/.test(f)) assetUrls.add(new URL(f, here).href);
    }
    const stylesheets = [...assetUrls].filter((u) => u.endsWith(".css"));
    for (const css of stylesheets) {
      const body = (await get(css).catch(() => ({ body: "" }))).body;
      for (const m of body.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)) if (m[1] && !m[1].startsWith("data:") && !/^https?:/.test(m[1])) assetUrls.add(new URL(m[1], css).href);
    }
    const assetProblems: string[] = [];
    for (const url of assetUrls) {
      const reply = await get(url).catch(() => ({ status: 0, type: "" }));
      if (reply.status !== 200) assetProblems.push(`${url.replace(base, "/")} gives ${reply.status}`);
    }

    // The real browser: every page on a desktop and on a phone.
    let desk: BrowseResult | null = null;
    let phone: BrowseResult | null = null;
    const detail = crawl.filter((p) => /^(\w\w\/)?(product|property|project)\//.test(p));
    const browsePaths = [...crawl.filter((p) => !detail.includes(p)), ...detail.slice(0, 4)].sort((a, b) => (a === "" ? -1 : b === "" ? 1 : 0));
    if (browser) {
      mkdirSync(SHOTS, { recursive: true });
      try {
        const contact: Contact = {
          on: site.features?.whatsappButton !== false,
          call: !!site.business.phone,
          whatsapp: /\d/.test(site.business.whatsapp ?? ""),
          map: site.business.mapUrl ?? "",
        };
        desk = await browse(browser, base, browsePaths, "desktop", id, contact);
        phone = await browse(browser, base, browsePaths, "mobile", id, contact);
      } catch (error) {
        notes.push(`The browser part stopped: ${(error as Error).message.slice(0, 300)}`);
        desk = null;
        phone = null;
      }
    }
    const browsed = !!(browser && desk && phone);
    set("assets", assetProblems.length || desk?.brokenImages.length ? "FAIL" : browsed ? "PASS" : "BLOCKED", assetProblems.length || desk?.brokenImages.length ? [...assetProblems, ...(desk?.brokenImages ?? [])].slice(0, 5).join("; ") : browsed ? `${assetUrls.size} files requested by the pages answer 200 and no image is broken in the browser` : "the browser part did not run (see the note)");

    // 8. Languages.
    await guard("languages", async () => {
      const problems: string[] = [];
      const labelOf = (html: string) => /<button[^>]*type="submit"[^>]*>([^<]+)</.exec(html)?.[1]?.trim() ?? "";
      const contact = site.pages.find((p: { id: string }) => p.id === "contact");
      for (const l of locales) {
        const home = pageHtml.get(l === defaultLocale ? "" : `${l}/`) ?? "";
        const lang = /<html[^>]*\slang="([^"]+)"/.exec(home)?.[1];
        if (lang !== l) problems.push(`/${l}/ says lang="${lang}"`);
        const text = visibleText(home.replace(/<a\b[^>]*hrefLang="[^"]*"[^>]*>[^<]*<\/a>/g, " "));
        if (l === "hi" && !hasDevanagari(text)) problems.push("the Hindi home page has no Hindi text");
        if (l !== "hi" && hasDevanagari(text)) problems.push(`the ${l} home page contains Hindi text`);
        if (locales.length > 1 && !new RegExp(`hreflang="${locales.find((x) => x !== l)}"|href="[^"]*"[^>]*lang="${locales.find((x) => x !== l)}"`, "i").test(home)) problems.push(`/${l} has no link to the other language`);
        if (contact && l !== "en" && locales.includes("en")) {
          const slug = contact.slug ? `${contact.slug}/` : "";
          const mine = labelOf(pageHtml.get(`${l === defaultLocale ? "" : `${l}/`}${slug}`) ?? "");
          const english = labelOf(pageHtml.get(`${defaultLocale === "en" ? "" : "en/"}${slug}`) ?? "");
          if (mine && english && mine === english) problems.push(`the ${l} contact form button still says "${english}"`);
        }
      }
      return problems.length ? ["FAIL", problems.join("; ")] : ["PASS", `${locales.join(", ")}: lang attribute, script of the text and form wording agree`];
    });

    // 9. Forms render.
    if (!browsed) set("formsRender", "BLOCKED", "the browser part did not run");
    else {
      const issues = [...(desk?.formIssues ?? []), ...(phone?.formIssues ?? [])];
      const count = desk?.forms ?? 0;
      set("formsRender", issues.length ? "FAIL" : count ? "PASS" : "NOT APPLICABLE", issues.length ? `${issues.length}: ${[...new Set(issues)].slice(0, 5).join("; ")}` : count ? `${count} forms on desktop pages (and on phone): action, send button and a label for every field` : "no form on any page");
    }

    // 10 to 14: forms submit, admin, editing, restart, database (dynamic websites only).
    const adminChecks = ["formsSubmit", "login", "edit", "isolation", "restart"];
    if (!dynamic) {
      for (const k of adminChecks) set(k, "NOT APPLICABLE", "static website: no server, no database, no admin area");
    } else if (!browser) {
      for (const k of adminChecks) set(k, "BLOCKED", "no browser available");
    } else {
      const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      const page = await context.newPage();
      const consoleErrors: string[] = [];
      page.on("console", (m) => m.type() === "error" && consoleErrors.push(`admin ${page.url().replace(base, "/")}: ${m.text().slice(0, 140)}`));
      page.on("pageerror", (e) => consoleErrors.push(`admin: ${e.message.slice(0, 140)}`));
      const signIn = async (who: Page) => {
        await who.goto(`${base}admin/login`);
        await who.locator('input[type="email"]').fill(email);
        await who.locator('input[type="password"]').fill(password);
        await Promise.all([who.waitForURL(/\/admin\/?$/, { timeout: 15_000 }), who.locator('form button[type="submit"]').first().click()]);
      };
      const contactPath = site.pages.find((p: { id: string }) => p.id === "contact")?.slug;
      const submitted: string[] = [];

      await guard("formsSubmit", async () => {
        const done: string[] = [];
        if (moduleIds.includes("enquiry-management") && contactPath !== undefined) {
          await page.goto(`${base}${contactPath}/`);
          await submit(page, 'form[action$="enquiry"]', marker);
          await page.waitForURL(/enquiry\/sent/, { timeout: 15_000 });
          submitted.push(marker);
          done.push("contact enquiry");
        }
        for (const form of site.customForms ?? []) {
          await page.goto(`${base}${form.id}/`);
          await submit(page, 'form[action$="custom-form"]', marker);
          await page.waitForURL(/custom-form\/sent/, { timeout: 8_000 }).catch(async () => {
            throw new Error(`the form "${form.id}" was refused: ${(await page.locator("form").first().innerText()).replace(/\s+/g, " ").slice(0, 250)}`);
          });
          done.push(`custom form "${form.id}"`);
        }
        return done.length ? ["PASS", `sent from the page in the browser: ${done.join(", ")}; the profession forms are sent in the checks A to G below`] : ["NOT APPLICABLE", "no enquiry or custom form to send here"];
      });

      await guard("login", async () => {
        const wrong = await context.newPage();
        await wrong.goto(`${base}admin/login`);
        await wrong.locator('input[type="email"]').fill(email);
        await wrong.locator('input[type="password"]').fill("not-the-password");
        await wrong.locator('form button[type="submit"]').first().click();
        await wrong.waitForLoadState("load");
        const refused = !/\/admin\/?$/.test(new URL(wrong.url()).pathname) || /login/.test(wrong.url());
        await wrong.close();
        await signIn(page);
        const heading = (await page.locator("h1").first().textContent())?.trim();
        return refused && heading ? ["PASS", `a wrong password is refused; the right one opens "${heading}"`] : ["FAIL", `wrong password refused: ${refused}; admin heading: ${heading}`];
      });

      const city = `Regression ${randomBytes(3).toString("hex")}`;
      await guard("edit", async () => {
        await page.goto(`${base}admin/content/business`);
        await page.locator('input[name="i0.city"]').fill(city);
        await page.locator('form[action="/admin/content/business"] button[type="submit"]').click();
        await page.waitForLoadState("load");
        const home = (await get(base)).body;
        return home.includes(city) ? ["PASS", "a changed city shows on the public home page straight away"] : ["FAIL", "the saved change is not on the public page"];
      });

      // Everything above must still be there after the server is stopped and started again.
      await stop(running.child);
      running = await start(source, env, dynamic);
      const base2 = running.base;
      base = base2;
      await guard("restart", async () => {
        const problems: string[] = [];
        if (!(await get(base2)).body.includes(city)) problems.push("the edited city is gone");
        const clean = await browser.newContext();
        const second = await clean.newPage();
        await second.goto(`${base2}admin/login`);
        await second.locator('input[type="email"]').fill(email);
        await second.locator('input[type="password"]').fill(password);
        await Promise.all([second.waitForURL(/\/admin\/?$/, { timeout: 15_000 }), second.locator('form button[type="submit"]').first().click()]);
        if (submitted.length) {
          await second.goto(`${base2}admin/enquiries`);
          if (!(await second.content()).includes(marker)) problems.push("the enquiry sent before is gone");
        }
        await clean.close();
        return problems.length ? ["FAIL", problems.join("; ")] : ["PASS", "the edit, the sign-in and the enquiry are all still there after a restart"];
      });
      // A to G in the browser: a visitor clicks through the booking, order or request pages, and staff see it in the admin area.
      const second = locales.find((l) => l !== defaultLocale);
      const variants: { id: string; label: string; width: number; height: number; locale: string }[] = [
        { id: "desktop", label: "desktop", width: 1280, height: 900, locale: "" },
        { id: "phone", label: "phone 390 px", width: 390, height: 844, locale: "" },
        ...(second ? [{ id: second, label: `${second} pages on desktop`, width: 1280, height: 900, locale: second }] : []),
      ];
      const usesFlows = moduleIds.some((m) => ["appointment-booking", "class-seats", "table-bookings", "room-bookings", "site-visits", "online-store"].includes(m));
      for (const variant of usesFlows ? variants : []) {
        const lq = variant.locale ? `?lang=${variant.locale}` : "";
        const prefix = variant.locale ? `${variant.locale}/` : "";
        const wantedLang = variant.locale || defaultLocale;
        const visitor = await browser.newContext({ viewport: { width: variant.width, height: variant.height } });
        const vp = await visitor.newPage();
        const flowName = `${marker}-${variant.id}`;
        const consoleOf: string[] = [];
        vp.on("pageerror", (e) => consoleOf.push(e.message.slice(0, 120)));
        const listed = async (path: string) => {
          await page.goto(`${base}${path}`);
          if (/login/.test(page.url())) {
            await signIn(page);
            await page.goto(`${base}${path}`);
          }
          return (await page.content()).includes(flowName);
        };
        // A request (not a booking) is answered with a plain thank-you page, so only a booking's private page must show the name.
        const seen = async (urlPart: RegExp, what: string, showsName = true) => {
          await vp.waitForURL(urlPart, { timeout: 15_000 }).catch(async () => {
            throw new Error(`${what} was not accepted: ${(await vp.locator("main").innerText()).replace(/\s+/g, " ").slice(0, 220)}`);
          });
          if (showsName && !(await vp.content()).includes(flowName)) throw new Error(`${what}: the page after sending does not show the name`);
        };
        const record = (key: string, result: Result, text: string) => {
          const before = browserFlows.get(key);
          browserFlows.set(key, [before?.[0] === "FAIL" || result === "FAIL" ? "FAIL" : "PASS", `${before ? `${before[1]}; ` : ""}[${variant.label}] ${text}`]);
        };
        const flow = async (key: string, module: string, adminPath: string, body: () => Promise<string>) => {
          if (!moduleIds.includes(module)) return;
          try {
            const what = await body();
            const html = await vp.content();
            const lang = /<html[^>]*\slang="([^"]+)"/.exec(html)?.[1];
            if (lang !== wantedLang) throw new Error(`the page after sending says lang="${lang}", expected "${wantedLang}"`);
            if (variant.locale === "hi" && !hasDevanagari(visibleText(html))) throw new Error("the Hindi page after sending has no Hindi text");
            record(key, (await listed(adminPath)) ? "PASS" : "FAIL", (await listed(adminPath)) ? `${what}; ${adminPath} lists it` : `${what}, but ${adminPath} does not list it`);
          } catch (error) {
            record(key, "FAIL", (error as Error).message.slice(0, 300));
          }
        };
        const day = (ahead: number) => new Date(Date.now() + ahead * 86_400_000).toISOString().slice(0, 10);
        await flow("booking", "appointment-booking", "admin/appointment-bookings", async () => {
          await vp.goto(`${base}book${lq}`);
          const select = vp.locator('form[action$="/book/times"] select[name="service"]');
          const value = await select.locator("option").evaluateAll((o) => (o as HTMLOptionElement[]).map((x) => x.value).find((v) => v) ?? "");
          await select.selectOption(value);
          await vp.locator('form[action$="/book/times"] button[type="submit"]').click();
          await vp.waitForSelector('form[action$="/book"] input[name="time"]', { timeout: 10_000 });
          await submit(vp, 'form[action$="/book"]', flowName);
          await seen(/book\/mine\?key=/, "the booking");
          return "chose a service and a free time on the page and booked; its private page shows the name";
        });
        await flow("seats", "class-seats", "admin/class-seats", async () => {
          await vp.goto(`${base}seats${lq}`);
          // Each variant books on its own day: a class may have only a few seats, and a full class is a correct refusal.
          await vp.locator('a[href*="date="]').nth(variants.indexOf(variant)).click();
          await submit(vp, 'form[action$="/seats/book"]', flowName);
          await seen(/seats\/mine\?key=/, "the seat booking");
          return "chose a class on the page and booked a seat; its private page shows the name";
        });
        await flow("tables", "table-bookings", "admin/table-bookings", async () => {
          await vp.goto(`${base}tables${lq}`);
          if (!(await vp.locator('form[action$="/tables/book"]').count())) await vp.locator('form[action$="/tables"] button[type="submit"]').click();
          await vp.waitForSelector('form[action$="/tables/book"] input[name="time"]', { timeout: 10_000 });
          await submit(vp, 'form[action$="/tables/book"]', flowName);
          await seen(/tables\/mine\?key=/, "the table booking");
          return "asked for a table for two, chose a free time and booked; its private page shows the name";
        });
        await flow("rooms", "room-bookings", "admin/room-bookings", async () => {
          const rooms = site.rooms ?? {};
          const start = (rooms.noticeDays ?? 1) + 2;
          await vp.goto(`${base}rooms${lq}`);
          await vp.locator('form[action$="/rooms"] input[name="checkin"]').fill(day(start));
          await vp.locator('form[action$="/rooms"] input[name="checkout"]').fill(day(start + Math.max(1, rooms.minNights ?? 1)));
          await vp.locator('form[action$="/rooms"] input[name="guests"]').fill("1");
          await vp.locator('form[action$="/rooms"] button[type="submit"]').click();
          await vp.waitForSelector('form[action$="/rooms/book"] input[name="room"]', { timeout: 10_000 });
          await submit(vp, 'form[action$="/rooms/book"]', flowName);
          await seen(/rooms\/mine\?key=/, "the room booking");
          return "chose dates and a free room on the page and booked; its private page shows the name";
        });
        await flow("property", "site-visits", "admin/visits", async () => {
          const holder = [...pageHtml].find(([p, h]) => (variant.locale ? p.startsWith(prefix) : !p.match(/^\w\w\//)) && /action="[^"]*visit-request"/.test(h))?.[0];
          if (holder === undefined) throw new Error("no page has a visit request form");
          await vp.goto(`${base}${holder}`);
          await submit(vp, 'form[action$="visit-request"]', flowName);
          await seen(/visit-request\/sent/, "the visit request", false);
          return `sent a site visit request from /${holder} and saw the thank-you page`;
        });
        await flow("cart", "online-store", "admin/store-orders", async () => {
          const holder = [...pageHtml].find(([p, h]) => (variant.locale ? p.startsWith(prefix) : !p.match(/^\w\w\//)) && /action="[^"]*shop\/add"/.test(h))?.[0];
          if (holder === undefined) throw new Error("no product page has an add-to-cart form");
          await vp.goto(`${base}${holder}`);
          const choice = vp.locator('form[action*="shop/add"] select[name="option"]');
          if (await choice.count()) await choice.selectOption(await choice.locator("option:not([disabled])").evaluateAll((o) => (o as HTMLOptionElement[]).map((x) => x.value).find((v) => v) ?? ""));
          await vp.locator('form[action*="shop/add"] button[type="submit"]').first().click();
          await vp.goto(`${base}shop/cart${lq}`);
          if (!(await vp.content()).includes("shop/checkout")) throw new Error("the cart has no way to checkout");
          await vp.goto(`${base}shop/checkout${lq}`);
          await submit(vp, 'form[action*="shop/checkout"]', flowName, { pincode: postalSample(site.business.country), method: "cod" });
          await seen(/shop\/order\?key=/, "the order");
          return "added a product to the cart, checked out with cash on delivery; its private page shows the name";
        });
        if (consoleOf.length) for (const key of browserFlows.keys()) browserFlows.get(key)?.[0] === "PASS" && browserFlows.set(key, ["FAIL", `script errors on the page: ${consoleOf[0]}`]);
        await visitor.close();
      }
      set("isolation", "BLOCKED", "decided after all websites ran, by looking for foreign data in each database");
      if (dbFileBefore) set("isolation", "FAIL", "a database file existed before the first start of this package");
      await context.close();
      for (const e of consoleErrors) desk?.consoleErrors.push(e);
    }

    // 15. No dependency on the engine.
    await guard("independent", async () => {
      const problems: string[] = [];
      const allowed = new Set(["react", "react-dom", "zod", "tsx", "typescript", "@types/node", "@types/react", "@types/react-dom"]);
      for (const name of [...Object.keys(pkg.dependencies ?? {}), ...Object.keys(pkg.devDependencies ?? {})]) if (!allowed.has(name)) problems.push(`unexpected package ${name}`);
      const text = (f: string) => /\.(ts|tsx|mjs|js|json|md|css|html|yml|yaml|toml|sh|cmd|ps1)$/.test(f) && !f.includes("package-lock.json") && !f.includes(`${"node_modules"}`);
      const files = listFiles(source, (f) => !f.includes("node_modules") && !f.includes(`${join(source, "dist")}`) && !f.includes(`${join(source, "data")}`) && text(f));
      const pattern = /@uwe\/|Universal-Website-Engine|[A-Za-z]:\\Users\\|D:\\(?!\s)|\.\.\/packages\/|HistoryStudio|Free-Documentary/;
      for (const f of files) {
        const content = readFileSync(f, "utf8");
        const hit = pattern.exec(content);
        if (hit && !/LICENSE_NOTICES|DEPLOYMENT|INSTALLATION/.test(f)) problems.push(`${relative(source, f)} mentions "${hit[0]}"`);
      }
      const external = [...new Set([...(desk?.external ?? []), ...(phone?.external ?? [])])];
      if (external.length) problems.push(`the pages asked for outside addresses: ${external.slice(0, 3).join(", ")}`);
      if (!browser) notes.push("External requests of the pages were not watched (no browser).");
      return problems.length ? ["FAIL", problems.slice(0, 5).join("; ")] : ["PASS", `only react, react-dom, zod and tooling; ${files.length} files without a reference to the engine or this computer${browser ? "; the pages asked for nothing outside the website" : ""}`];
    });

    // 16. Console errors.
    if (!browsed) set("console", "BLOCKED", "the browser part did not run");
    else {
      const errors = [...(desk?.consoleErrors ?? []), ...(phone?.consoleErrors ?? [])];
      const failed = [...(desk?.failed ?? []), ...(phone?.failed ?? [])];
      set("console", errors.length || failed.length ? "FAIL" : "PASS", errors.length || failed.length ? `${errors.length} console errors, ${failed.length} failed requests: ${[...new Set([...errors, ...failed])].slice(0, 4).join("; ")}` : `${browsePaths.length} pages in the browser (desktop and phone) plus the admin area: no console error, no failed request`);
    }

    // 17. Links: every internal link of every page.
    await guard("links", async () => {
      const bad: string[] = [];
      const seen = new Set<string>();
      for (const [path, html] of pageHtml) {
        if (html.startsWith("@@")) continue;
        for (const href of attrs(html, "a", "href")) {
          if (!href || /^(mailto:|tel:|javascript:|https?:|sms:)/.test(href)) continue;
          if (href.startsWith("#")) {
            if (href.length > 1 && !html.includes(`id="${href.slice(1)}"`)) bad.push(`/${path}: ${href} has no target`);
            continue;
          }
          const url = new URL(href, base + path);
          url.hash = "";
          if (seen.has(url.href)) continue;
          seen.add(url.href);
          const reply = await get(url.href).catch(() => ({ status: 0 }));
          if (reply.status >= 400 || reply.status === 0) bad.push(`/${path}: ${href} gives ${reply.status}`);
        }
      }
      return bad.length ? ["FAIL", `${bad.length}: ${bad.slice(0, 5).join("; ")}`] : ["PASS", `${seen.size} different internal links on ${pageHtml.size} pages all open`];
    });

    // 18. Mobile.
    if (!browsed || !phone) set("mobile", "BLOCKED", "the browser part did not run");
    else {
      const problems = [...phone.overflow, ...(phone.menuProblem ? [phone.menuProblem] : [])];
      set("mobile", problems.length ? "FAIL" : "PASS", problems.length ? problems.slice(0, 5).join("; ") : `${browsePaths.length} pages at 390 px: no sideways scroll, the menu opens (screenshot in regression-work/shots)`);
    }

    // 19. Contact bar and photo viewer.
    if (!desk || !phone) set("bar", "BLOCKED", "the browser part did not run");
    else {
      const problems = [...new Set([...desk.extras, ...phone.extras])];
      const opened = desk.viewers + phone.viewers;
      set("bar", problems.length ? "FAIL" : "PASS", problems.length ? `${problems.length}: ${problems.slice(0, 4).join("; ")}` : `contact buttons match the website's own phone, WhatsApp and map on ${browsePaths.length} pages (phone: tappable and at the bottom; desktop: WhatsApp only); ${opened ? `${opened} photo viewer(s) opened, showed the picture and closed` : "no gallery on this website, so no photo viewer to open"}`);
    }

    // Product catalogue and property pages, seen in the browser.
    const catalogueSection = site.pages.some((p: { sections: { type: string }[] }) => p.sections.some((s) => ["catalogue", "products", "properties"].includes(s.type)));
    await guard("catalogue", async () => {
      const items = [...(site.content.products ?? []), ...(site.content.properties ?? [])];
      if (!catalogueSection || !items.length) return ["NOT APPLICABLE", "this website has no product or property list"];
      const list = site.pages.find((p: { sections: { type: string }[] }) => p.sections.some((s) => ["catalogue", "products", "properties"].includes(s.type)));
      const html = pageHtml.get(list.slug ? `${list.slug}/` : "") ?? "";
      const entries = (html.match(/class="[^"]*\bentry\b/g) ?? []).length || (html.match(/<article/g) ?? []).length;
      const details = detail.filter((p) => !pageHtml.get(p)?.startsWith("@@"));
      const withName = details.filter((p) => visibleText(pageHtml.get(p) ?? "").length > 200);
      return entries && details.length === withName.length ? ["PASS", `list page shows ${entries} entries; ${details.length} detail pages open with content (the list filters are checked by the quality check)`] : ["FAIL", `list entries ${entries}, detail pages ${details.length} of which with content ${withName.length}`];
    });

    // A to G: the profession flows, driven over HTTP by the delivered package's own smoke test, after the browser part.
    await stop(running.child);
    running = null;
    const flows: [string, string, string[]][] = [
      ["booking", "appointment-booking", ["appointment-bookings"]],
      ["seats", "class-seats", ["class-seats"]],
      ["tables", "table-bookings", ["table-bookings"]],
      ["rooms", "room-bookings", ["room-bookings"]],
      ["property", "site-visits", ["visits"]],
      ["cart", "online-store", ["store-orders"]],
    ];
    const applicable = flows.filter(([, m]) => moduleIds.includes(m));
    if (!dynamic) for (const [k] of flows) set(k, "NOT APPLICABLE", "static website");
    else {
      for (const [k, m] of flows) if (!moduleIds.includes(m)) set(k, "NOT APPLICABLE", `no ${m} module on this website`);
      if (applicable.length) {
        const smoke = await serverSmoke(source, input.businessName.replace(/&/g, "&amp;").split(" ")[0] ?? "", cleanEnv());
        for (const [k, m, stage] of applicable) {
          const reached = stage.some((s) => smoke.detail.includes(s));
          const http: [Result, string] = smoke.ok ? ["PASS", "sent over HTTP, shown on its private link, listed in admin and kept after a restart"] : reached ? ["PASS", `sent over HTTP and listed in admin (a later step of the same run failed: ${smoke.detail.slice(0, 120)})`] : [smoke.detail.toLowerCase().includes(stage[0]?.split("-")[0] ?? "~~") ? "FAIL" : "BLOCKED", `the HTTP run stopped before or at this step: ${smoke.detail.slice(0, 200)}`];
          const click = browserFlows.get(k) ?? (browser && dynamic ? (["BLOCKED", "the browser flow did not run"] as [Result, string]) : (["BLOCKED", "no browser available"] as [Result, string]));
          const result: Result = click[0] === "FAIL" || http[0] === "FAIL" ? "FAIL" : click[0] === "BLOCKED" || http[0] === "BLOCKED" ? "BLOCKED" : "PASS";
          set(k, result, `${m}. In the browser: ${click[1]}. Over HTTP: ${http[1]}`);
        }
      }
    }
    if (dynamic && !moduleIds.includes("online-store")) set("cart", "NOT APPLICABLE", "no online store on this website");
    return report();
  } catch (error) {
    notes.push(`The run stopped: ${(error as Error).message.slice(0, 300)}`);
    for (const row of rows.values()) if (row.result === "BLOCKED" && row.detail === "not reached") row.detail = `not reached: ${(error as Error).message.slice(0, 160)}`;
    return report();
  } finally {
    if (running) await stop(running.child);
  }
}

// ---------- the whole run ----------

async function main(): Promise<void> {
  const exportsDir = process.env.REGRESSION_EXPORTS_DIR ?? join(ENGINE_ROOT, "exports");
  const found = readdirSync(exportsDir)
    .filter((d) => /^CLIENT-\d+$/.test(d) && (!only.length || only.includes(d)))
    .map((d) => {
      const zips = readdirSync(join(exportsDir, d)).filter((f) => f.endsWith("-DRAFT.zip") || (f.endsWith(".zip") && !f.includes("FAILED"))).sort();
      return { id: d, zip: zips.length ? join(exportsDir, d, zips[zips.length - 1] as string) : "" };
    });
  mkdirSync(WORK, { recursive: true });
  mkdirSync(OUT, { recursive: true });
  const browser = await launchBrowser();
  if (!browser) console.log("WARNING: neither Chrome nor Edge could be started; browser checks will be BLOCKED");
  const reports: SiteReport[] = [];
  for (const { id, zip } of found) {
    console.log(`\n== ${id} ${zip ? "" : "(no delivered package)"}`);
    if (!zip) {
      reports.push({ id, business: "", industry: "", template: "", mode: "", result: "BLOCKED", seconds: 0, rows: [], notes: ["no delivered package (ZIP) found"], marker: "", dbPath: "" });
      continue;
    }
    const one = await regress(zip, id, browser);
    reports.push(one);
    console.log(`${id} ${one.business}: ${one.result} in ${one.seconds} s  ${one.rows.filter((r) => r.result === "FAIL").map((r) => r.id).join(",")}`);
  }
  await browser?.close();

  // 13. Isolation: a marker sent to one website must not be found in the database of any other.
  for (const a of reports) {
    const row = a.rows.find((r) => r.id === "isolation");
    if (!row || a.mode !== "dynamic" || !existsSync(a.dbPath)) continue;
    if (row.result === "FAIL") continue;
    const own = readFileSync(a.dbPath).toString("latin1") + (existsSync(`${a.dbPath}-wal`) ? readFileSync(`${a.dbPath}-wal`).toString("latin1") : "");
    const problems: string[] = [];
    if (!own.includes(a.marker) && a.rows.find((r) => r.id === "formsSubmit")?.result === "PASS") problems.push("its own enquiry is not in its own database");
    for (const b of reports) {
      if (b === a || !b.marker || !existsSync(b.dbPath)) continue;
      const other = readFileSync(b.dbPath).toString("latin1") + (existsSync(`${b.dbPath}-wal`) ? readFileSync(`${b.dbPath}-wal`).toString("latin1") : "");
      if (other.includes(a.marker)) problems.push(`its data is in the database of ${b.id}`);
    }
    row.result = problems.length ? "FAIL" : "PASS";
    row.detail = problems.length ? problems.join("; ") : `own database inside its own folder, empty before the first start; its test data is in no other website's database (${reports.filter((r) => r.mode === "dynamic").length} databases compared)`;
    const rest = a.rows.some((r) => r.result === "FAIL") ? "FAIL" : a.rows.some((r) => r.result === "BLOCKED") ? "BLOCKED" : "PASS";
    a.result = rest;
  }

  const stamp = new Date().toISOString();
  const commit = execSync("git rev-parse --short HEAD", { cwd: ENGINE_ROOT }).toString().trim();
  const summary = { PASS: 0, FAIL: 0, BLOCKED: 0, "NOT APPLICABLE": 0 } as Record<Result, number>;
  for (const r of reports) summary[r.result]++;
  const slim = reports.map(({ dbPath: _db, marker: _m, ...rest }) => rest);
  writeFileSync(join(OUT, "latest.json"), `${JSON.stringify({ generatedAt: stamp, engineCommit: commit, regenerated: generateAgain, summary, sites: slim }, null, 2)}\n`);

  const mark: Record<Result, string> = { PASS: "PASS", FAIL: "FAIL", BLOCKED: "BLOCKED", "NOT APPLICABLE": "n/a" };
  const lines: string[] = [
    "# Regression of the 20 demo websites",
    "",
    `Run: ${stamp} on commit ${commit}. Each website was unpacked from its delivered draft ZIP in a clean folder, installed, built and started on its own port with its own empty database. The generator was ${generateAgain ? "run again before the check" : "not run again"}.`,
    "",
    `**Result: ${summary.PASS} PASS, ${summary.FAIL} FAIL, ${summary.BLOCKED} BLOCKED** (n/a rows are not counted: a check that does not apply to a website is not a failure).`,
    "",
    "| Website | Profession | Design | Mode | Result | Failed or blocked checks |",
    "|---|---|---|---|---|---|",
    ...reports.map((r) => `| ${r.id} ${r.business} | ${r.industry} | ${r.template} | ${r.mode} | **${r.result}** | ${r.rows.filter((x) => x.result === "FAIL" || x.result === "BLOCKED").map((x) => `${x.id} (${x.result})`).join(", ") || "none"} |`),
    "",
    "## Every check of every website",
    "",
    `| Check | ${reports.map((r) => r.id.slice(-4)).join(" | ")} |`,
    `|---|${reports.map(() => "---").join("|")}|`,
    ...CHECKS.map(([key, name]) => `| ${name} | ${reports.map((r) => mark[r.rows.find((x) => x.id === key)?.result ?? "BLOCKED"]).join(" | ")} |`),
    "",
    "## Details",
    "",
    ...reports.flatMap((r) => [
      `### ${r.id} ${r.business} — ${r.result}`,
      "",
      ...r.notes.map((n) => `- Note: ${n}`),
      ...r.rows.filter((x) => x.result !== "NOT APPLICABLE").map((x) => `- ${x.result} · ${x.name}: ${x.detail}`),
      "",
    ]),
  ];
  writeFileSync(join(OUT, "latest.md"), `${lines.join("\n")}\n`);
  console.log(`\nResult: ${summary.PASS} PASS, ${summary.FAIL} FAIL, ${summary.BLOCKED} BLOCKED. Report: documentation/regression/latest.md`);
}

await main();
