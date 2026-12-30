/**
 * Quality checks of a dynamic website: the module security tests, then a visitor and an
 * owner using the real server in a real browser. Everything runs on a temporary database.
 */
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { ENGINE_ROOT, listFiles } from "@uwe/engine/paths";
import { createUser } from "@uwe/site-kit/server/accounts";
import { createApp } from "@uwe/site-kit/server/app";
import { loadConfig } from "@uwe/site-kit/server/config";
import type { ServerModule } from "@uwe/site-kit/server/contract";
import { openSqlite } from "@uwe/site-kit/server/db";
import { migrate } from "@uwe/site-kit/server/migrate";
import { serverModules } from "@uwe/site-kit/server/modules/index";
import { postalSample } from "@uwe/site-kit/regions";
import { registry } from "@uwe/site-kit/sections/index";
import type { SiteConfig } from "@uwe/site-kit/schema";
import { launchBrowser, VIEWPORTS } from "./browser";
import type { Check } from "./report";

const KIT = join(ENGINE_ROOT, "packages", "site-kit", "src");

export function runModuleTests(siteDir: string, modules: string[]): Promise<{ passed: number; failed: number; output: string }> {
  const files = modules.flatMap((id) =>
    listFiles(join(KIT, "server", "modules", id))
      .filter((f) => f.endsWith(".test.ts"))
      .map((f) => relative(ENGINE_ROOT, join(KIT, "server", "modules", id, f))),
  );
  return new Promise((done) => {
    const env: NodeJS.ProcessEnv = { ...process.env, SITE_ROOT: siteDir };
    delete env.NODE_TEST_CONTEXT;
    const child = spawn(process.execPath, ["--import", "tsx", "--test", "--test-reporter=tap", ...files], { cwd: ENGINE_ROOT, env, windowsHide: true });
    let output = "";
    child.stdout.on("data", (d) => (output += d));
    child.stderr.on("data", (d) => (output += d));
    const timer = setTimeout(() => child.kill(), 240_000);
    child.on("close", (code) => {
      clearTimeout(timer);
      const count = (name: string) => Number(new RegExp(`^# ${name} (\\d+)`, "m").exec(output)?.[1] ?? 0);
      const failed = count("fail") + count("cancelled");
      done({ passed: count("pass"), failed: code === 0 ? failed : Math.max(failed, 1), output });
    });
  });
}

export async function dynamicChecks(site: SiteConfig, siteDir: string, shotsDir: string): Promise<{ checks: Check[]; screenshots: string[] }> {
  const checks: Check[] = [];
  const screenshots: string[] = [];
  const ids = site.server?.modules ?? [];
  const add = (area: Check["area"], name: string, ok: boolean, detail: string, critical = true) => checks.push({ area, name, result: ok ? "PASS" : "FAIL", critical, detail });

  const tests = await runModuleTests(siteDir, ids);
  const firstFailures = tests.output
    .split("\n")
    .filter((l) => /^\s*not ok /.test(l))
    .slice(0, 4)
    .map((l) => l.trim().replace(/^not ok \d+ - /, ""));
  add("Security", "Server tests: migrations, sign-in, permissions, forms, limits", tests.failed === 0 && tests.passed > 0, `${tests.passed} passed, ${tests.failed} failed${firstFailures.length ? `: ${firstFailures.join("; ")}` : ""}`);

  const modules = ids.map((id) => serverModules[id] as ServerModule);
  const work = mkdtempSync(join(tmpdir(), "uwe-qc-server-"));
  const browser = await launchBrowser();
  const db = openSqlite(join(work, "qc.db"));
  let close = async () => {};
  const problems: string[] = [];
  const accessibility: string[] = [];
  const overflow: string[] = [];
  const done: string[] = [];
  try {
    if (!browser) {
      checks.push({ area: "Functional", name: "Visitor and owner in a real browser", result: "NOT TESTED", critical: true, detail: "Neither Google Chrome nor Microsoft Edge could be started" });
      return { checks, screenshots };
    }
    await migrate(db, modules);
    const email = "qc-owner@example.test";
    const secret = randomBytes(18).toString("base64url");
    await createUser(db, { email, name: "Quality Check", role: "owner", password: secret });
    const config = loadConfig({ DATABASE_FILE: join(work, "qc.db"), PORT: "0", STAFF_LANGUAGE: "en", DUPLICATE_SECONDS: "0" }, modules, siteDir);
    const { server } = await createApp({ siteDir, registry, modules, db, config, log: (m) => problems.push(m.slice(0, 200)) });
    await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
    close = async () => {
      server.closeAllConnections();
      await new Promise((closed) => server.close(closed));
    };
    const url = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
    const axe = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
    mkdirSync(shotsDir, { recursive: true });

    const contact = site.pages.find((p) => p.sections.some((s) => s.type === "contact"));
    const message = "Fictional enquiry sent by the quality check.";
    // The kinds of request the website offers, decided by the sections on its pages.
    // Where tables are booked on their own pages, the table section is a button, not a request form.
    const tableBooking = ids.includes("table-bookings") && (site.tables?.tables.length ?? 0) > 0;
    const kinds = ids.includes("food-requests") ? (["table", "order"] as const).filter((k) => !(k === "table" && tableBooking) && site.pages.some((p) => p.sections.some((s) => s.type === "foodrequest" && s.variant === k))) : [];
    // Where rooms are booked on their own pages, the stay section is a button, not a request form.
    const roomBooking = ids.includes("room-bookings") && (site.rooms?.rooms.length ?? 0) > 0;
    const trips = ids.includes("travel-requests") ? (["stay", "tour", "ride"] as const).filter((k) => !(k === "stay" && roomBooking) && site.pages.some((p) => p.sections.some((s) => s.type === "travelrequest" && s.variant === k))) : [];
    const enquiryKinds = ids.includes("event-enquiries") ? (["event", "project"] as const).filter((k) => site.pages.some((p) => p.sections.some((s) => s.type === "eventenquiry" && s.variant === k))) : [];
    const jobKinds = ids.includes("service-requests") ? (["job", "move"] as const).filter((k) => site.pages.some((p) => p.sections.some((s) => s.type === "servicerequest" && s.variant === k))) : [];
    for (const [device, viewport] of [["desktop", VIEWPORTS.desktop], ["mobile", VIEWPORTS.mobile]] as const) {
      const context = await browser.newContext({ viewport, reducedMotion: "reduce" });
      const page = await context.newPage();
      page.on("pageerror", (e) => problems.push(`${device}: ${e.message}`));
      const inspect = async (name: string, screenshot = true) => {
        const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        if (wide > 1) overflow.push(`${device} ${name} is ${wide}px too wide`);
        // The server forbids scripts, so the accessibility tool is injected by the test browser only.
        await page.evaluate(axe);
        const found = (await page.evaluate("axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21a','wcag21aa']}).then(r=>r.violations.map(v=>({id:v.id,impact:v.impact,target:String(v.nodes[0].target)})))")) as { id: string; impact: string; target: string }[];
        accessibility.push(...found.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${device} ${name}: ${v.id} (${v.target})`));
        if (!screenshot) return;
        const file = `${device}-server-${name}.png`;
        await page.screenshot({ path: join(shotsDir, file), fullPage: true });
        screenshots.push(file);
      };
      const submit = (selector: string) => Promise.all([page.waitForLoadState("load"), page.locator(selector).click()]);

      if (ids.includes("enquiry-management") && contact) {
        await page.goto(`${url}/${contact.slug ? `${contact.slug}/` : ""}`);
        await page.fill('.contact form [name="name"]', "Quality Check");
        await page.fill('.contact form [name="phone"]', "+91 00000 00000");
        await page.fill('.contact form [name="message"]', "   ");
        await submit('.contact form button[type="submit"]');
        await page.waitForSelector(".field-error");
        await inspect("enquiry-error");
        await page.fill('.contact form [name="message"]', message);
        await submit('.contact form button[type="submit"]');
        await page.waitForURL(/\/enquiry\/sent/);
        await inspect("enquiry-sent");
      }

      const booking = site.pages.find((p) => p.sections.some((s) => s.type === "appointment"));
      if (ids.includes("appointment-requests") && booking) {
        const tomorrow = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
        await page.goto(`${url}/${booking.slug ? `${booking.slug}/` : ""}`);
        await page.fill('.appointment form [name="name"]', "Quality Check");
        await page.fill('.appointment form [name="phone"]', "+91 00000 00000");
        await page.fill('.appointment form [name="date"]', "2000-01-01");
        await page.check('.appointment form [name="consent"]');
        await submit('.appointment form button[type="submit"]');
        await page.waitForSelector(".field-error");
        await inspect("appointment-error");
        await page.fill('.appointment form [name="date"]', tomorrow);
        await submit('.appointment form button[type="submit"]');
        await page.waitForURL(/\/appointment-request\/sent/);
        await inspect("appointment-sent");
      }

      const slots = site.pages.find((p) => p.sections.some((s) => s.type === "booking"));
      if (ids.includes("appointment-booking") && slots) {
        const form = ".booking form";
        await page.goto(`${url}/${slots.slug ? `${slots.slug}/` : ""}`);
        await submit(`${form} button[type="submit"]`);
        await page.waitForURL(/\/book\?/);
        await inspect("booking-service");
        await submit(`${form} button[type="submit"]`);
        await page.waitForURL(/\/book\/times/);
        await inspect("booking-times");
        await page.locator(`${form} [name="time"]`).first().check();
        if (await page.locator(`${form} [name="whatsapp"]`).count()) await page.check(`${form} [name="whatsapp"]`);
        await page.fill(`${form} [name="name"]`, "   ");
        await page.fill(`${form} [name="phone"]`, "+91 00000 00000");
        await page.check(`${form} [name="consent"]`);
        await submit(`${form} button[type="submit"]`);
        await page.waitForSelector(".field-error");
        await inspect("booking-error");
        await page.fill(`${form} [name="name"]`, `Quality Check booking ${device}`);
        await submit(`${form} button[type="submit"]`);
        await page.waitForURL(/\/book\/mine\?key=/);
        await inspect("booking-mine");
      }

      const timetable = site.pages.find((p) => p.sections.some((s) => s.type === "timetable"));
      if (ids.includes("class-seats") && timetable) {
        const form = 'form[action$="/seats/book"]';
        await page.goto(`${url}/${timetable.slug ? `${timetable.slug}/` : ""}`);
        await submit('.timetable form.seatlink button[type="submit"]');
        await page.waitForURL(/\/seats\?/);
        await inspect("seats-day");
        await page.locator(`${form} input[name="class"]:not([disabled])`).first().check({ force: true });
        if (await page.locator(`${form} [name="whatsapp"]`).count()) await page.check(`${form} [name="whatsapp"]`);
        await page.fill(`${form} [name="name"]`, "   ");
        await page.fill(`${form} [name="phone"]`, "+91 00000 00000");
        await page.check(`${form} [name="consent"]`);
        await submit(`${form} button[type="submit"]`);
        await page.waitForSelector(".field-error");
        await inspect("seats-error");
        await page.fill(`${form} [name="name"]`, `Quality Check seats ${device}`);
        await submit(`${form} button[type="submit"]`);
        await page.waitForURL(/\/seats\/mine\?key=/);
        await inspect("seats-mine");
      }

      const tableAsking = site.pages.find((p) => p.sections.some((s) => s.type === "foodrequest" && s.variant === "table"));
      if (tableBooking && tableAsking) {
        const form = 'form[action$="/tables/book"]';
        await page.goto(`${url}/${tableAsking.slug ? `${tableAsking.slug}/` : ""}`);
        await submit('.foodrequest-table form.tablelink button[type="submit"]');
        await page.waitForURL(/\/tables\?/);
        await inspect("tables-day");
        await page.locator(`${form} input[name="time"]`).first().check({ force: true });
        if (await page.locator(`${form} [name="whatsapp"]`).count()) await page.check(`${form} [name="whatsapp"]`);
        await page.fill(`${form} [name="name"]`, "   ");
        await page.fill(`${form} [name="phone"]`, "+91 00000 00000");
        await page.check(`${form} [name="consent"]`);
        await submit(`${form} button[type="submit"]`);
        await page.waitForSelector(".field-error");
        await inspect("tables-error");
        await page.fill(`${form} [name="name"]`, `Quality Check tables ${device}`);
        await submit(`${form} button[type="submit"]`);
        await page.waitForURL(/\/tables\/mine\?key=/);
        await inspect("tables-mine");
      }

      const roomAsking = site.pages.find((p) => p.sections.some((s) => s.type === "travelrequest" && s.variant === "stay"));
      if (roomBooking && roomAsking && site.rooms) {
        const form = 'form[action$="/rooms/book"]';
        // Dates a few days ahead, by the clock of the machine running the check: enough notice and a stay the rules accept.
        // The second device stays right after the first one: the same room, back to back.
        const nights = Math.max(1, site.rooms.minNights);
        const stayFrom = new Date(Date.now() + (site.rooms.noticeDays + 3 + (device === "mobile" ? nights : 0)) * 86_400_000);
        const stayTo = new Date(stayFrom.getTime() + nights * 86_400_000);
        const day = (d: Date) => d.toISOString().slice(0, 10);
        await page.goto(`${url}/${roomAsking.slug ? `${roomAsking.slug}/` : ""}`);
        await submit('.travelrequest-stay form.roomlink button[type="submit"]');
        await page.waitForURL(/\/rooms\?/);
        await inspect("rooms-dates");
        await page.fill('form[action$="/rooms"] [name="checkin"]', day(stayFrom));
        await page.fill('form[action$="/rooms"] [name="checkout"]', day(stayTo));
        await submit('form[action$="/rooms"] button[type="submit"]');
        await page.waitForURL(/checkin=/);
        await inspect("rooms-choose");
        await page.locator(`${form} input[name="room"]`).first().check({ force: true });
        if (await page.locator(`${form} [name="whatsapp"]`).count()) await page.check(`${form} [name="whatsapp"]`);
        await page.fill(`${form} [name="name"]`, "   ");
        await page.fill(`${form} [name="phone"]`, "+91 00000 00000");
        await page.check(`${form} [name="consent"]`);
        await submit(`${form} button[type="submit"]`);
        await page.waitForSelector(".field-error");
        await inspect("rooms-error");
        await page.fill(`${form} [name="name"]`, `Quality Check rooms ${device}`);
        await submit(`${form} button[type="submit"]`);
        await page.waitForURL(/\/rooms\/mine\?key=/);
        await inspect("rooms-mine");
      }

      const admission = site.pages.find((p) => p.sections.some((s) => s.type === "admission"));
      if (ids.includes("admission-enquiries") && admission) {
        const form = ".admission form";
        await page.goto(`${url}/${admission.slug ? `${admission.slug}/` : ""}`);
        await page.fill(`${form} [name="student"]`, "   ");
        await page.fill(`${form} [name="phone"]`, "+91 00000 00000");
        await page.check(`${form} [name="consent"]`);
        await submit(`${form} button[type="submit"]`);
        await page.waitForSelector(".field-error");
        await inspect("admission-error");
        await page.fill(`${form} [name="student"]`, "Quality Check student");
        await submit(`${form} button[type="submit"]`);
        await page.waitForURL(/\/admission-enquiry\/sent/);
        await inspect("admission-sent");
      }

      const visiting = site.pages.find((p) => p.sections.some((s) => s.type === "properties" && s.variant === "visit"));
      const listed = site.content.properties.find((p) => p.status !== "sold" && p.status !== "rented");
      if (ids.includes("site-visits") && visiting) {
        const day = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
        const ask = async (path: string, scope: string, name: string, mistake: boolean) => {
          const form = `${scope} form[action$="visit-request"]`;
          await page.goto(`${url}/${path}`);
          await page.fill(`${form} [name="name"]`, name);
          await page.fill(`${form} [name="phone"]`, "+91 00000 00000");
          await page.fill(`${form} [name="date"]`, mistake ? "2000-01-01" : day);
          await page.check(`${form} [name="consent"]`);
          await submit(`${form} button[type="submit"]`);
          if (mistake) {
            await page.waitForSelector(".field-error");
            await inspect("visit-request-error");
            await page.fill(`${form} [name="date"]`, day);
            await submit(`${form} button[type="submit"]`);
          }
          await page.waitForURL(/\/visit-request\/sent/);
        };
        await ask(visiting.slug ? `${visiting.slug}/` : "", ".properties-visit", "Quality Check visitor", true);
        await inspect("visit-request-sent");
        if (listed) await ask(`property/${listed.id}/`, ".properties-detail", "Quality Check property page", false);
      }

      const shopPage = site.pages.find((p) => p.sections.some((s) => s.type === "catalogue" && s.variant === "request"));
      const item = site.content.products[0];
      if (ids.includes("product-enquiries") && shopPage) {
        const ask = async (path: string, scope: string, name: string, mistake: boolean) => {
          const form = `${scope} form[action$="product-enquiry"]`;
          await page.goto(`${url}/${path}`);
          await page.fill(`${form} [name="name"]`, name);
          await page.fill(`${form} [name="phone"]`, "+91 00000 00000");
          await page.check(`${form} [name="consent"]`);
          if (mistake) {
            // Neither a product nor a message: the shop would not know what is wanted.
            await submit(`${form} button[type="submit"]`);
            await page.waitForSelector(".field-error");
            await inspect("product-enquiry-error");
          }
          await page.fill(`${form} [name="message"]`, "Fictional question by the quality check.");
          await submit(`${form} button[type="submit"]`);
          await page.waitForURL(/\/product-enquiry\/sent/);
        };
        await ask(shopPage.slug ? `${shopPage.slug}/` : "", ".catalogue-request", "Quality Check shopper", true);
        await inspect("product-enquiry-sent");
        if (item) await ask(`product/${item.id}/`, ".catalogue-detail", "Quality Check product page", false);
      }

      // Online store: a product is put in the cart, the order is placed on cash on delivery, and the private page shows it.
      const selling = ids.includes("online-store") ? site.store?.products[0] : undefined;
      if (selling) {
        const form = 'form[action$="/shop/checkout"][method="post"]';
        await page.goto(`${url}/product/${selling.id}/`);
        await inspect("shop-product");
        await submit('.shopbox form[action$="/shop/add"] button[type="submit"]');
        await page.waitForURL(/\/shop\/cart/);
        // A discount code, when the store has one, is tried in the cart.
        const code = site.store?.coupons.find((c) => c.active);
        if (code) {
          await page.fill('form[action$="/shop/coupon"] [name="code"]', code.code);
          await submit('form[action$="/shop/coupon"] button[type="submit"]');
          await page.waitForURL(/\/shop\/cart/);
          // A code the first product does not qualify for (a minimum order, for example) would send checkout back to the cart: it is taken off.
          if (await page.locator("main .field-error").count()) {
            await submit('form[action$="/shop/coupon"] button[name="remove"]');
            await page.waitForURL(/\/shop\/cart/);
          }
        }
        await inspect("shop-cart");
        await submit('form[action$="/shop/checkout"][method="get"] button[type="submit"]');
        await page.waitForURL(/\/shop\/checkout/);
        await inspect("shop-checkout");
        await page.fill(`${form} [name="name"]`, "   ");
        // A code that allows one order per phone must see a different phone on each device.
        await page.fill(`${form} [name="phone"]`, `+91 00000 0000${device === "mobile" ? 1 : 0}`);
        await page.fill(`${form} [name="address"]`, "12 Verification Street");
        await page.fill(`${form} [name="city"]`, "Verification town");
        await page.fill(`${form} [name="pincode"]`, postalSample(site.business.country));
        await page.locator(`${form} input[name="method"]`).first().check({ force: true });
        await page.check(`${form} [name="consent"]`);
        await submit(`${form} button[type="submit"]`);
        await page.waitForSelector(".field-error");
        await inspect("shop-error");
        await page.fill(`${form} [name="name"]`, `Quality Check shop ${device}`);
        await submit(`${form} button[type="submit"]`);
        await page.waitForURL(/\/shop\/order\?key=/);
        await inspect("shop-order");
      }

      const advising = site.pages.find((p) => p.sections.some((s) => s.type === "consultation" && s.variant === "request"));
      if (ids.includes("consultation-requests") && advising) {
        const form = '.consultation-request form[action$="consultation-request"]';
        const day = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
        await page.goto(`${url}/${advising.slug ? `${advising.slug}/` : ""}`);
        await page.fill(`${form} [name="name"]`, "Quality Check client");
        await page.fill(`${form} [name="phone"]`, "+91 00000 00000");
        await page.fill(`${form} [name="date"]`, day);
        await page.check(`${form} [name="consent"]`);
        // Neither a service nor a few words: the office would not know what it is about.
        await submit(`${form} button[type="submit"]`);
        await page.waitForSelector(".field-error");
        await inspect("consultation-error");
        if (site.content.services.length) await page.selectOption(`${form} [name="service"]`, { index: 1 });
        await page.fill(`${form} [name="matter"]`, "Fictional matter by the quality check.");
        await submit(`${form} button[type="submit"]`);
        await page.waitForURL(/\/consultation-request\/sent/);
        await inspect("consultation-sent");
      }

      for (const kind of enquiryKinds) {
        const asking = site.pages.find((p) => p.sections.some((s) => s.type === "eventenquiry" && s.variant === kind)) as SiteConfig["pages"][number];
        const form = `.eventenquiry-${kind} form[action$="event-enquiry"]`;
        await page.goto(`${url}/${asking.slug ? `${asking.slug}/` : ""}`);
        await page.fill(`${form} [name="name"]`, `Quality Check ${kind}`);
        await page.fill(`${form} [name="phone"]`, "+91 00000 00000");
        await page.fill(`${form} [name="details"]`, "Fictional enquiry sent by the quality check.");
        await page.fill(`${form} [name="date"]`, "2000-01-01");
        await page.check(`${form} [name="consent"]`);
        await submit(`${form} button[type="submit"]`);
        await page.waitForSelector(".field-error");
        await inspect(`${kind}-enquiry-error`);
        await page.fill(`${form} [name="date"]`, new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10));
        await submit(`${form} button[type="submit"]`);
        await page.waitForURL(/\/event-enquiry\/sent/);
        await inspect(`${kind}-enquiry-sent`);
      }

      for (const kind of jobKinds) {
        const asking = site.pages.find((p) => p.sections.some((s) => s.type === "servicerequest" && s.variant === kind)) as SiteConfig["pages"][number];
        const form = `.servicerequest-${kind} form[action$="service-request"]`;
        await page.goto(`${url}/${asking.slug ? `${asking.slug}/` : ""}`);
        await page.fill(`${form} [name="name"]`, `Quality Check ${kind}`);
        await page.fill(`${form} [name="phone"]`, "+91 00000 00000");
        await page.fill(`${form} [name="address"]`, "Fictional address used by the quality check");
        if (kind === "move") await page.fill(`${form} [name="destination"]`, "Fictional delivery address");
        await page.fill(`${form} [name="details"]`, "Fictional work described by the quality check.");
        await page.fill(`${form} [name="date"]`, "2000-01-01");
        await page.check(`${form} [name="consent"]`);
        await submit(`${form} button[type="submit"]`);
        await page.waitForSelector(".field-error");
        await inspect(`service-${kind}-error`);
        await page.fill(`${form} [name="date"]`, new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10));
        if (site.content.areas.length && kind === "job") await page.selectOption(`${form} [name="area"]`, { index: 1 });
        await submit(`${form} button[type="submit"]`);
        await page.waitForURL(/\/service-request\/sent/);
        await inspect(`service-${kind}-sent`);
      }

      for (const kind of trips) {
        const asking = site.pages.find((p) => p.sections.some((s) => s.type === "travelrequest" && s.variant === kind)) as SiteConfig["pages"][number];
        const form = `.travelrequest-${kind} form`;
        const day = (ahead: number) => new Date(Date.now() + ahead * 86_400_000).toISOString().slice(0, 10);
        await page.goto(`${url}/${asking.slug ? `${asking.slug}/` : ""}`);
        await page.fill(`${form} [name="name"]`, `Quality Check ${kind}`);
        await page.fill(`${form} [name="phone"]`, "+91 00000 00000");
        await page.fill(`${form} [name="date"]`, "2000-01-01");
        if (kind === "stay") await page.fill(`${form} [name="endDate"]`, day(4));
        if (kind === "ride") {
          await page.fill(`${form} [name="from"]`, "Sample pick-up place");
          await page.fill(`${form} [name="to"]`, "Sample drop place");
          await page.fill(`${form} [name="time"]`, "10:00");
        }
        await page.check(`${form} [name="consent"]`);
        await submit(`${form} button[type="submit"]`);
        await page.waitForSelector(".field-error");
        await inspect(`${kind}-request-error`);
        await page.fill(`${form} [name="date"]`, day(2));
        await submit(`${form} button[type="submit"]`);
        await page.waitForURL(/\/travel-request\/sent/);
        await inspect(`${kind}-request-sent`);
      }

      for (const kind of kinds) {
        const asking = site.pages.find((p) => p.sections.some((s) => s.type === "foodrequest" && s.variant === kind));
        const form = `.foodrequest-${kind} form`;
        await page.goto(`${url}/${asking?.slug ? `${asking.slug}/` : ""}`);
        await page.fill(`${form} [name="name"]`, `Quality Check ${kind}`);
        await page.fill(`${form} [name="phone"]`, "+91 00000 00000");
        await page.fill(`${form} [name="date"]`, "2000-01-01");
        if (kind === "table") {
          await page.fill(`${form} [name="time"]`, "20:00");
          await page.fill(`${form} [name="guests"]`, "2");
        } else await page.fill(`${form} [name="details"]`, "Fictional order sent by the quality check.");
        await page.check(`${form} [name="consent"]`);
        await submit(`${form} button[type="submit"]`);
        await page.waitForSelector(".field-error");
        await inspect(`${kind}-error`);
        await page.fill(`${form} [name="date"]`, new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10));
        await submit(`${form} button[type="submit"]`);
        await page.waitForURL(/\/food-request\/sent/);
        await inspect(`${kind}-sent`);
      }

      await page.goto(`${url}/admin`);
      await inspect("sign-in");
      await page.fill('[name="email"]', email);
      await page.fill('[name="password"]', secret);
      await submit('main button[type="submit"]');
      await page.waitForURL(`${url}/admin`);
      await inspect("admin");
      if (ids.includes("enquiry-management")) {
        await page.goto(`${url}/admin/enquiries`);
        await page.getByRole("link", { name: "Quality Check" }).first().click();
        await page.waitForURL(/\/admin\/enquiries\/\d+/);
        if (!(await page.locator("main").textContent())?.includes(message)) throw new Error("the enquiry is not shown to the owner");
        await inspect("enquiry");
        await page.goto(`${url}/admin/enquiries`);
        await inspect("enquiries");
        done.push(`${device}: enquiry sent and read`);
      }
      if (ids.includes("appointment-requests") && booking) {
        await page.goto(`${url}/admin/appointments?view=new`);
        await page.getByRole("link", { name: "Quality Check" }).first().click();
        await page.waitForURL(/\/admin\/appointments\/\d+/);
        await page.fill('main [name="time"]', "11:00");
        await submit('main form[action$="/confirm"] button[type="submit"]');
        await page.waitForURL(/saved=1/);
        if (!(await page.locator("main").textContent())?.includes("Confirmed for")) throw new Error("the confirmation is not shown");
        await inspect("appointment");
        await page.goto(`${url}/admin/appointments`);
        await inspect("appointments");
        done.push(`${device}: appointment requested and confirmed`);
      }
      if (ids.includes("appointment-booking") && slots) {
        await page.goto(`${url}/admin/appointment-bookings`);
        await page.getByRole("link", { name: `Quality Check booking ${device}` }).click();
        await page.waitForURL(/\/admin\/appointment-bookings\/\d+/);
        const confirm = 'main button[name="status"][value="confirmed"]';
        if (await page.locator(confirm).count()) {
          await submit(confirm);
          await page.waitForURL(/saved=1/);
        }
        await page.fill('main [name="note"]', "Fictional note by the quality check.");
        await submit('main form[action$="/note"] button[type="submit"]');
        await page.waitForURL(/saved=1/);
        if ((await page.locator("main .badge").first().textContent()) !== "confirmed") throw new Error("the booking is not shown as confirmed");
        await inspect("booked");
        const day = await page.locator('main form[action$="/move"] [name="date"]').inputValue();
        await page.goto(`${url}/admin/appointment-bookings`);
        await inspect("booked-list");
        await page.goto(`${url}/admin/appointment-bookings/calendar?view=week&date=${day}`);
        await inspect("calendar-week");
        await page.goto(`${url}/admin/appointment-bookings/calendar?view=day&date=${day}`);
        if (!(await page.locator("main").textContent())?.includes(`Quality Check booking ${device}`)) throw new Error("the booking is not in the calendar");
        await inspect("calendar-day");
        if (ids.includes("notifications")) {
          // Without a WhatsApp account the confirmation waits for a person to send it.
          await page.goto(`${url}/admin/messages`);
          const card = `section.message:has-text("Quality Check booking ${device}")`;
          if (!(await page.locator(`${card} a[href^="https://wa.me/"]`).count())) throw new Error("no WhatsApp message waits for the confirmed booking");
          await inspect("messages");
          await submit(`${card} form[action$="/done"] button`);
          await page.waitForURL(/saved=1/);
          await page.goto(`${url}/admin/messages/settings`);
          await submit('main form[action="/admin/messages/settings"] button[type="submit"]');
          await page.waitForURL(/saved=1/);
          await inspect("message-settings", device === "mobile");
          done.push(`${device}: WhatsApp message waiting, marked as sent, message settings saved`);
        }
        if (ids.includes("payments")) {
          // No payment account is set up here, so booking stays free and the screen says so.
          await page.goto(`${url}/admin/payments`);
          if (!(await page.locator("main").textContent())?.includes("Not set up")) throw new Error("the payments screen does not say that payments are not set up");
          await inspect("payments", device === "mobile");
          done.push(`${device}: payments screen opened`);
        }
        await page.goto(`${url}/admin/booking-setup`);
        await submit('main form[action="/admin/booking-setup"] button[type="submit"]');
        await page.waitForURL(/saved=1/);
        await inspect("booking-setup", device === "mobile");
        done.push(`${device}: appointment booked, confirmed and shown in the calendar`);
      }
      if (ids.includes("class-seats") && timetable) {
        await page.goto(`${url}/admin/class-seats`);
        await page.getByRole("link", { name: `Quality Check seats ${device}` }).click();
        await page.waitForURL(/\/admin\/class-seats\/\d+/);
        const confirm = 'main button[name="status"][value="confirmed"]';
        if (await page.locator(confirm).count()) {
          await submit(confirm);
          await page.waitForURL(/saved=1/);
        }
        await page.fill('main [name="note"]', "Fictional note by the quality check.");
        await submit('main form[action$="/note"] button[type="submit"]');
        await page.waitForURL(/saved=1/);
        if ((await page.locator("main .badge").first().textContent()) !== "confirmed") throw new Error("the class booking is not shown as confirmed");
        await inspect("seats-booked");
        const day = await page.locator('main form[action$="/move"] [name="date"]').inputValue();
        await page.goto(`${url}/admin/class-seats`);
        await inspect("seats-list");
        await page.goto(`${url}/admin/class-seats/sessions?date=${day}`);
        if (!(await page.locator("main").textContent())?.includes(`Quality Check seats ${device}`)) throw new Error("the class booking is not in the day's register");
        await inspect("seats-register");
        await page.goto(`${url}/admin/class-seats/new`);
        await inspect("seats-new", device === "mobile");
        await page.goto(`${url}/admin/class-seat-setup`);
        await submit('main form[action="/admin/class-seat-setup"] button[type="submit"]');
        await page.waitForURL(/saved=1/);
        await inspect("seats-setup", device === "mobile");
        done.push(`${device}: class seats booked, confirmed and shown in the day's register`);
      }
      if (tableBooking && tableAsking) {
        await page.goto(`${url}/admin/table-bookings`);
        await page.getByRole("link", { name: `Quality Check tables ${device}` }).click();
        await page.waitForURL(/\/admin\/table-bookings\/\d+/);
        const confirm = 'main button[name="status"][value="confirmed"]';
        if (await page.locator(confirm).count()) {
          await submit(confirm);
          await page.waitForURL(/saved=1/);
        }
        await page.fill('main [name="note"]', "Fictional note by the quality check.");
        await submit('main form[action$="/note"] button[type="submit"]');
        await page.waitForURL(/saved=1/);
        if ((await page.locator("main .badge").first().textContent()) !== "confirmed") throw new Error("the table booking is not shown as confirmed");
        await inspect("tables-booked");
        const day = await page.locator('main form[action$="/move"] [name="date"]').inputValue();
        await page.goto(`${url}/admin/table-bookings`);
        await inspect("tables-list");
        await page.goto(`${url}/admin/table-bookings/day?date=${day}`);
        if (!(await page.locator("main").textContent())?.includes(`Quality Check tables ${device}`)) throw new Error("the table booking is not in the plan of the day");
        await inspect("tables-plan");
        await page.goto(`${url}/admin/table-bookings/new`);
        await inspect("tables-new", device === "mobile");
        await page.goto(`${url}/admin/table-setup`);
        await submit('main form[action="/admin/table-setup"] button[type="submit"]');
        await page.waitForURL(/saved=1/);
        await inspect("tables-setup", device === "mobile");
        done.push(`${device}: table booked, confirmed and shown in the plan of the day`);
      }
      if (roomBooking && roomAsking) {
        await page.goto(`${url}/admin/room-bookings`);
        await page.getByRole("link", { name: `Quality Check rooms ${device}` }).click();
        await page.waitForURL(/\/admin\/room-bookings\/\d+/);
        const confirm = 'main button[name="status"][value="confirmed"]';
        if (await page.locator(confirm).count()) {
          await submit(confirm);
          await page.waitForURL(/saved=1/);
        }
        await page.fill('main [name="note"]', "Fictional note by the quality check.");
        await submit('main form[action$="/note"] button[type="submit"]');
        await page.waitForURL(/saved=1/);
        if ((await page.locator("main .badge").first().textContent()) !== "confirmed") throw new Error("the room booking is not shown as confirmed");
        await inspect("rooms-booked");
        const day = await page.locator('main form[action$="/move"] [name="checkin"]').inputValue();
        await page.goto(`${url}/admin/room-bookings`);
        await inspect("rooms-list");
        await page.goto(`${url}/admin/room-bookings/day?date=${day}`);
        if (!(await page.locator("main").textContent())?.includes(`Quality Check rooms ${device}`)) throw new Error("the room booking is not in the rooms of its first day");
        await inspect("rooms-day");
        await page.goto(`${url}/admin/room-bookings/new`);
        await inspect("rooms-new", device === "mobile");
        await page.goto(`${url}/admin/room-setup`);
        await submit('main form[action="/admin/room-setup"] button[type="submit"]');
        await page.waitForURL(/saved=1/);
        await inspect("rooms-setup", device === "mobile");
        done.push(`${device}: room booked, confirmed and shown among the rooms of its first day`);
      }
      for (const kind of kinds) {
        await page.goto(`${url}/admin/requests?view=new&kind=${kind}`);
        await page.getByRole("link", { name: `Quality Check ${kind}` }).first().click();
        await page.waitForURL(/\/admin\/requests\/\d+/);
        await page.fill('main [name="time"]', "20:30");
        await submit('main form[action$="/confirm"] button[type="submit"]');
        await page.waitForURL(/saved=1/);
        if (!(await page.locator("main").textContent())?.includes("Confirmed for")) throw new Error("the confirmation is not shown");
        await inspect(`request-${kind}`);
        await page.goto(`${url}/admin/requests`);
        await inspect(`requests-${kind}`);
        done.push(`${device}: ${kind} requested and confirmed`);
      }
      if (ids.includes("admission-enquiries") && admission) {
        await page.goto(`${url}/admin/admissions?view=new`);
        await page.getByRole("link", { name: "Quality Check student" }).first().click();
        await page.waitForURL(/\/admin\/admissions\/\d+/);
        await page.fill('main [name="note"]', "Fictional note by the quality check.");
        await submit('main form[action$="/followup"] button[type="submit"]');
        await page.waitForURL(/saved=1/);
        await submit('main button[name="status"][value="contacted"]');
        await page.waitForURL(/saved=1/);
        await inspect("admission");
        await page.goto(`${url}/admin/admissions`);
        await inspect("admissions");
        done.push(`${device}: admission enquiry sent and followed up`);
      }
      if (ids.includes("site-visits") && visiting) {
        await page.goto(`${url}/admin/visits?view=new`);
        await page.getByRole("link", { name: listed ? "Quality Check property page" : "Quality Check visitor" }).first().click();
        await page.waitForURL(/\/admin\/visits\/\d+/);
        if (listed && !(await page.locator("main").textContent())?.includes("All requests for it")) throw new Error("the property of the request is not shown");
        await page.fill('main [name="time"]', "11:00");
        await submit('main form[action$="/confirm"] button[type="submit"]');
        await page.waitForURL(/saved=1/);
        await page.fill('main [name="note"]', "Fictional note by the quality check.");
        await submit('main form[action$="/note"] button[type="submit"]');
        await page.waitForURL(/saved=1/);
        if (!(await page.locator("main").textContent())?.includes("Confirmed for")) throw new Error("the confirmation is not shown");
        await inspect("visit");
        await page.goto(`${url}/admin/visits`);
        await inspect("visits");
        done.push(`${device}: site visit requested and confirmed`);
      }
      if (ids.includes("product-enquiries") && shopPage) {
        await page.goto(`${url}/admin/product-enquiries?view=new`);
        await page.getByRole("link", { name: item ? "Quality Check product page" : "Quality Check shopper" }).first().click();
        await page.waitForURL(/\/admin\/product-enquiries\/\d+/);
        if (item && !(await page.locator("main").textContent())?.includes("All enquiries about it")) throw new Error("the product of the enquiry is not shown");
        await page.fill('main [name="note"]', "Fictional note by the quality check.");
        await submit('main form[action$="/note"] button[type="submit"]');
        await page.waitForURL(/saved=1/);
        await submit('main button[name="status"][value="replied"]');
        await page.waitForURL(/saved=1/);
        await inspect("product-enquiry");
        await page.goto(`${url}/admin/product-enquiries`);
        await inspect("product-enquiries");
        done.push(`${device}: product enquiry sent and answered`);
      }

      if (selling) {
        await page.goto(`${url}/admin/store-orders`);
        await inspect("shop-orders");
        await page.locator("tr", { hasText: `Quality Check shop ${device}` }).locator("a").first().click();
        await page.waitForURL(/\/admin\/store-orders\/\d+/);
        await submit('main button[name="action"][value="pack"]');
        await page.waitForURL(/saved=1/);
        await page.fill('main [name="note"]', "Fictional note by the quality check.");
        await submit('main form[action$="/note"] button[type="submit"]');
        await page.waitForURL(/saved=1/);
        await page.fill('main [name="tracking"]', "QC0001");
        await submit('main button[type="submit"]:text("Mark as sent")');
        await page.waitForURL(/saved=1/);
        if ((await page.locator("main .badge").first().textContent()) !== "sent") throw new Error("the order is not shown as sent");
        await inspect("shop-order-sent", device === "mobile");
        await page.goto(`${url}/admin/store-stock`);
        await inspect("shop-stock", device === "mobile");
        await page.goto(`${url}/admin/store-setup`);
        await submit('main form[action="/admin/store-setup"] button[type="submit"]');
        await page.waitForURL(/saved=1/);
        await inspect("shop-setup", device === "mobile");
        done.push(`${device}: product ordered, packed and sent`);
      }
      if (ids.includes("consultation-requests") && advising) {
        await page.goto(`${url}/admin/consultations?view=new`);
        await page.getByRole("link", { name: "Quality Check client" }).first().click();
        await page.waitForURL(/\/admin\/consultations\/\d+/);
        await page.fill('main [name="time"]', "11:00");
        await submit('main form[action$="/confirm"] button[type="submit"]');
        await page.waitForURL(/saved=1/);
        await page.fill('main [name="note"]', "Fictional note by the quality check.");
        await submit('main form[action$="/note"] button[type="submit"]');
        await page.waitForURL(/saved=1/);
        if (!(await page.locator("main").textContent())?.includes("Confirmed for")) throw new Error("the confirmation is not shown");
        await inspect("consultation");
        await page.goto(`${url}/admin/consultations`);
        await inspect("consultations");
        done.push(`${device}: consultation requested and confirmed`);
      }
      for (const kind of enquiryKinds) {
        await page.goto(`${url}/admin/events?view=new`);
        await page.getByRole("link", { name: `Quality Check ${kind}` }).first().click();
        await page.waitForURL(/\/admin\/events\/\d+/);
        await submit('main form[action$="/dates"] button[value="booked"]');
        await page.waitForURL(/saved=1/);
        await page.fill('main [name="note"]', "Fictional note by the quality check.");
        await submit('main form[action$="/note"] button[type="submit"]');
        await page.waitForURL(/saved=1/);
        if (!(await page.locator("main").textContent())?.includes("Booked for")) throw new Error("the booked day is not shown");
        await inspect(`enquiry-${kind}`);
        await page.goto(`${url}/admin/events`);
        await inspect(`enquiries-${kind}`);
        done.push(`${device}: ${kind} enquiry sent and booked`);
      }
      for (const kind of jobKinds) {
        await page.goto(`${url}/admin/jobs?view=new`);
        await page.getByRole("link", { name: `Quality Check ${kind}` }).first().click();
        await page.waitForURL(/\/admin\/jobs\/\d+/);
        await page.fill('main [name="time"]', "11:00");
        await page.fill('main [name="assigned"]', "Quality Check worker");
        await submit('main form[action$="/schedule"] button[type="submit"]');
        await page.waitForURL(/saved=1/);
        await submit('main button[name="status"][value="working"]');
        await page.waitForURL(/saved=1/);
        if (!(await page.locator("main").textContent())?.includes("Fixed for")) throw new Error("the fixed day is not shown");
        await inspect(`job-${kind}`);
        await page.goto(`${url}/admin/jobs`);
        await inspect(`jobs-${kind}`);
        done.push(`${device}: ${kind === "move" ? "pick-up" : "service"} requested, fixed and started`);
      }
      for (const kind of trips) {
        await page.goto(`${url}/admin/bookings?view=new`);
        await page.getByRole("link", { name: `Quality Check ${kind}` }).first().click();
        await page.waitForURL(/\/admin\/bookings\/\d+/);
        await submit('main form[action$="/confirm"] button[type="submit"]');
        await page.waitForURL(/saved=1/);
        await inspect(`${kind}-booking`);
        await page.goto(`${url}/admin/bookings`);
        await inspect(`${kind}-bookings`);
        done.push(`${device}: ${kind} request sent and confirmed`);
      }
      if (ids.includes("content-editing")) {
        await page.goto(`${url}/admin/content`);
        await inspect("content");
        await page.goto(`${url}/admin/content/business`);
        const city = `Checked ${device}`;
        await page.fill('[name="i0.city"]', city);
        await submit('main form[action="/admin/content/business"] button[type="submit"]');
        await page.waitForURL(/saved=1/);
        await inspect("content-business", device === "mobile");
        const shown = await context.newPage();
        await shown.goto(`${url}/${contact?.slug ? `${contact.slug}/` : ""}`);
        if (!(await shown.locator("body").textContent())?.includes(city)) throw new Error("a saved change is not visible on the website");
        await shown.close();
        done.push(`${device}: content changed`);
      }
      await context.close();
    }
    add("Functional", "Visitor and owner in a real browser", problems.length === 0, problems.length ? problems.slice(0, 4).join("; ") : done.join("; "));
  } catch (error) {
    add("Functional", "Visitor and owner in a real browser", false, `${(error as Error).message.split("\n")[0]} (passed before: ${done.join("; ") || "nothing"})`);
  } finally {
    await browser?.close();
    await close();
    await db.close();
    rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
  }
  add("Accessibility", "axe-core on admin and form pages: no serious or critical violations", accessibility.length === 0, accessibility.length ? accessibility.slice(0, 6).join("; ") : "WCAG 2.1 A/AA rules, desktop and mobile");
  add("Visual", "Admin and form pages fit desktop and mobile", overflow.length === 0, overflow.length ? overflow.slice(0, 6).join("; ") : "no horizontal overflow");
  checks.push({ area: "Security", name: "Public server with HTTPS, proxy and real domain", result: "NOT TESTED", critical: false, detail: "test after deployment" });
  checks.push({ area: "Security", name: "Independent security audit", result: "NOT TESTED", critical: false, detail: "planned for Phase 9" });
  checks.push(
    ids.includes("notifications")
      ? { area: "Functional", name: "Email notification of new enquiries", result: "NOT TESTED", critical: false, detail: "send a real enquiry after deployment, with the business's own mail account set up" }
      : { area: "Functional", name: "Email notification of new enquiries", result: "NOT APPLICABLE", critical: false, detail: "not part of this website; enquiries are read in the admin area" },
  );
  return { checks, screenshots };
}
