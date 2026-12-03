/** Real browser checks using the Chrome or Edge already installed on this computer. */
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { startStaticServer } from "@uwe/site-kit/node/serve";
import { type Browser, chromium } from "playwright-core";
import type { Check } from "./report";

export const VIEWPORTS = { desktop: { width: 1440, height: 900 }, tablet: { width: 768, height: 1024 }, mobile: { width: 390, height: 844 } } as const;
export type Device = keyof typeof VIEWPORTS;

export async function launchBrowser(): Promise<Browser | null> {
  for (const channel of ["chrome", "msedge"]) {
    try {
      return await chromium.launch({ channel, headless: true });
    } catch {
      // try the next installed browser
    }
  }
  return null;
}

export interface BrowserResult {
  checks: Check[];
  screenshots: string[];
  metrics: Record<string, number>;
}

interface PageRef {
  path: string;
  locale: string;
}

export async function browserChecks(outDir: string, pages: PageRef[], shotsDir: string): Promise<BrowserResult> {
  const checks: Check[] = [];
  const screenshots: string[] = [];
  const metrics: Record<string, number> = {};
  const add = (area: Check["area"], name: string, problems: string[], critical: boolean, ok: string, bad: "FAIL" | "WARNING" = critical ? "FAIL" : "WARNING") =>
    checks.push({ area, name, critical, result: problems.length ? bad : "PASS", detail: problems.length ? `${problems.length}: ${[...new Set(problems)].slice(0, 6).join("; ")}` : ok });

  const browser = await launchBrowser();
  if (!browser) {
    checks.push({ area: "Visual", name: "Browser checks", result: "NOT TESTED", critical: true, detail: "Neither Google Chrome nor Microsoft Edge could be started" });
    return { checks, screenshots, metrics };
  }
  const { server, url } = await startStaticServer(outDir);
  const axe = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
  const consoleErrors: string[] = [];
  const failed: string[] = [];
  const external: string[] = [];
  const overflow: string[] = [];
  const images: string[] = [];
  const serious: string[] = [];
  const minor: string[] = [];
  const menu: string[] = [];
  const narrowing: string[] = [];
  let narrowed = 0;
  let bytes = 0;
  mkdirSync(shotsDir, { recursive: true });
  try {
    for (const [device, viewport] of Object.entries(VIEWPORTS) as [Device, (typeof VIEWPORTS)[Device]][]) {
      const context = await browser.newContext({ viewport, reducedMotion: "reduce" });
      const page = await context.newPage();
      let label = "";
      page.on("console", (m) => m.type() === "error" && consoleErrors.push(`${label}: ${m.text()}`));
      page.on("pageerror", (e) => consoleErrors.push(`${label}: ${e.message}`));
      page.on("response", async (r) => {
        if (r.status() >= 400) failed.push(`${label}: ${r.status()} ${r.url().replace(url, "/")}`);
        if (device === "mobile" && label === "mobile /") bytes += (await r.body().catch(() => Buffer.alloc(0))).byteLength;
      });
      page.on("request", (r) => !r.url().startsWith(url) && !r.url().startsWith("data:") && external.push(r.url()));
      for (const [index, ref] of pages.entries()) {
        label = `${device} /${ref.path}`;
        const started = Date.now();
        await page.goto(url + ref.path, { waitUntil: "load" });
        if (device === "mobile" && index === 0) metrics.mobileHomeLoadMs = Date.now() - started;
        await page.evaluate(async () => {
          for (const img of Array.from(document.images)) {
            img.loading = "eager";
            img.decoding = "sync";
          }
          await Promise.all(Array.from(document.images, (i) => i.decode().catch(() => {})));
          await document.fonts.ready;
          // Scroll through once so that everything is painted before the screenshot.
          for (let y = 0; y < document.body.scrollHeight; y += window.innerHeight) {
            window.scrollTo({ top: y, behavior: "instant" });
            await new Promise((r) => requestAnimationFrame(r));
          }
          window.scrollTo({ top: 0, behavior: "instant" });
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        });
        const info = await page.evaluate(() => ({
          overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          broken: Array.from(document.images)
            .filter((i) => !i.naturalWidth)
            .map((i) => i.getAttribute("src") ?? ""),
        }));
        if (info.overflow > 1) overflow.push(`${label} is ${info.overflow}px too wide`);
        images.push(...info.broken.map((s) => `${label}: ${s}`));
        // Property lists are narrowed by the style sheet alone: try every choice.
        if (device !== "tablet" && (await page.locator(".properties .finder").count())) {
          const shown = page.locator(".properties .shelf .prop:visible");
          const all = await page.locator(".properties .shelf .prop").count();
          const choices = await page.locator('.properties .finder input[class^="f-"]').evaluateAll((inputs) => inputs.map((i) => i.className));
          for (const choice of choices) {
            await page.locator(`.properties .finder input.${choice}`).check();
            const expected = await page.locator(`.properties .shelf .prop.is-${choice.slice(2)}`).count();
            const seen = await shown.count();
            if (!expected || seen !== expected) narrowing.push(`${label}: choice ${choice.slice(2)} shows ${seen} of the expected ${expected}`);
            await page.locator(".properties .finder .clear").click();
            if ((await shown.count()) !== all) narrowing.push(`${label}: clearing does not show all ${all}`);
            narrowed++;
          }
        }
        if (device !== "tablet") {
          await page.evaluate(axe);
          const found = (await page.evaluate("axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21a','wcag21aa','best-practice']}).then(r=>r.violations.map(v=>({id:v.id,impact:v.impact,n:v.nodes.length,target:String(v.nodes[0].target)})))")) as { id: string; impact: string; n: number; target: string }[];
          for (const v of found) (v.impact === "serious" || v.impact === "critical" ? serious : minor).push(`${label}: ${v.id} (${v.n}, ${v.target})`);
        }
        // Representative screenshots: the first four pages of every device size.
        if (index < 4) {
          const name = `${device}-${ref.path.replace(/\/$/, "").replaceAll("/", "_") || "home"}.png`;
          await page.screenshot({ path: join(shotsDir, name), fullPage: true });
          screenshots.push(name);
        }
        if (device === "mobile" && index === 0) {
          const toggle = page.locator(".nav-mobile summary");
          if (!(await toggle.isVisible())) menu.push("menu button is not visible");
          else {
            await toggle.click();
            if (!(await page.locator(".nav-mobile nav a").first().isVisible())) menu.push("menu does not open");
            else await page.screenshot({ path: join(shotsDir, "mobile-menu.png") });
          }
        }
      }
      await context.close();
    }
  } finally {
    await browser.close();
    server.close();
  }
  metrics.mobileHomeKB = Math.round(bytes / 1024);
  const total = `${pages.length} pages checked`;
  add("Visual", "No horizontal overflow (desktop, tablet, mobile)", overflow, true, total);
  add("Visual", "Images load", images, true, total);
  add("Functional", "Mobile navigation opens", menu, true, "opened and links visible");
  if (narrowed) add("Functional", "Property list can be narrowed", narrowing, true, `${narrowed} choices tried on desktop and mobile`);
  add("Functional", "No failed requests", failed, true, total);
  add("Technical", "No browser console errors", consoleErrors, true, total);
  add("Security", "No requests to third-party servers", external, false, "all resources are local");
  add("Accessibility", "axe-core: no serious or critical violations", serious, true, `${total}, WCAG 2.1 A/AA rules`);
  add("Accessibility", "axe-core: minor and moderate findings", minor, false, "none");
  checks.push({ area: "Performance", name: "Mobile home page weight", critical: false, result: metrics.mobileHomeKB <= 1500 ? "PASS" : "WARNING", detail: `${metrics.mobileHomeKB} KB transferred, local load ${metrics.mobileHomeLoadMs} ms (local server, not a real network)` });
  checks.push({ area: "Performance", name: "Lighthouse scores", critical: false, result: "NOT TESTED", detail: "Lighthouse is not installed yet" });
  return { checks, screenshots, metrics };
}
