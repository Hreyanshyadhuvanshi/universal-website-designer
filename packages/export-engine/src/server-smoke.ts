/**
 * Checks a dynamic website the way its owner would use it, from outside: migrate,
 * create an account, start the real server, send what visitors can send, sign in, edit, restart.
 */
import { type ChildProcess, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { request as httpRequest } from "node:http";
import { join } from "node:path";
import { postalSample } from "@uwe/site-kit/regions";

const CLI = ["--import", "tsx", "src/kit/server/cli.ts"];

function command(source: string, args: string[], env: NodeJS.ProcessEnv): Promise<string> {
  return new Promise((done, fail) => {
    const child = spawn(process.execPath, [...CLI, ...args], { cwd: source, env, windowsHide: true });
    let output = "";
    child.stdout.on("data", (d) => (output += d));
    child.stderr.on("data", (d) => (output += d));
    child.stdin.end();
    const timer = setTimeout(() => child.kill(), 60_000);
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) done(output);
      else fail(new Error(`${args[0]} failed: ${output.slice(-400)}`));
    });
  });
}

function startServer(source: string, env: NodeJS.ProcessEnv): Promise<{ child: ChildProcess; port: number }> {
  return new Promise((done, fail) => {
    const child = spawn(process.execPath, [...CLI, "serve"], { cwd: source, env, windowsHide: true });
    let output = "";
    const timer = setTimeout(() => {
      child.kill();
      fail(new Error(`server did not start: ${output.slice(-400)}`));
    }, 30_000);
    child.on("close", (code) => {
      clearTimeout(timer);
      fail(new Error(`server stopped (${code}): ${output.slice(-400)}`));
    });
    child.stderr.on("data", (d) => (output += d));
    child.stdout.on("data", (d) => {
      output += d;
      const port = /Website: http:\/\/127\.0\.0\.1:(\d+)\//.exec(output)?.[1];
      if (!port) return;
      clearTimeout(timer);
      done({ child, port: Number(port) });
    });
  });
}

const stopServer = (child: ChildProcess) =>
  new Promise<void>((done) => {
    // A killed process has no exit code, only a signal; waiting for it again would never end.
    if (child.exitCode !== null || child.signalCode !== null) return done();
    child.once("close", () => done());
    child.kill();
  });

function client(port: number) {
  const cookies = new Map<string, string>();
  return async (path: string, form?: Record<string, string>) => {
    const body = form ? new URLSearchParams(form).toString() : undefined;
    return new Promise<{ status: number; body: string; location: string }>((done, fail) => {
      const headers: Record<string, string> = { cookie: [...cookies].map(([k, v]) => `${k}=${v}`).join("; ") };
      if (body !== undefined) Object.assign(headers, { origin: `http://127.0.0.1:${port}`, "content-type": "application/x-www-form-urlencoded", "content-length": String(Buffer.byteLength(body)) });
      const req = httpRequest({ host: "127.0.0.1", port, path, method: body === undefined ? "GET" : "POST", headers }, (res) => {
        let text = "";
        res.setEncoding("utf8");
        res.on("data", (d) => (text += d));
        res.on("end", () => {
          for (const line of res.headers["set-cookie"] ?? []) {
            const [pair = ""] = line.split(";");
            const [name = "", ...rest] = pair.split("=");
            cookies.set(name, rest.join("="));
          }
          done({ status: res.statusCode ?? 0, body: text, location: res.headers.location ?? "" });
        });
      });
      req.on("error", fail);
      req.end(body);
    });
  };
}

const csrfOf = (html: string) => /name="_csrf" value="([^"]+)"/.exec(html)?.[1] ?? "";

function expect(condition: boolean, what: string): void {
  if (!condition) throw new Error(what);
}

export async function serverSmoke(source: string, expectedText: string, baseEnv: NodeJS.ProcessEnv): Promise<{ ok: boolean; detail: string }> {
  const database = join(source, "data", "smoke.db");
  const email = "smoke-test@example.test";
  // Random, used only inside the temporary verification folder.
  const secret = randomBytes(18).toString("base64url");
  // Nothing may leave the computer during verification, whatever is set on it.
  const env: NodeJS.ProcessEnv = { ...baseEnv, DATABASE_FILE: database, PORT: "0", STAFF_LANGUAGE: "en", HOST: "127.0.0.1", PUBLIC_ORIGIN: "", SMTP_HOST: "", WHATSAPP_TOKEN: "", WHATSAPP_PHONE_NUMBER_ID: "", RAZORPAY_KEY_ID: "", STRIPE_SECRET_KEY: "", STRIPE_WEBHOOK_SECRET: "", PAYMENT_GATEWAY: "", RAZORPAY_KEY_SECRET: "", RAZORPAY_WEBHOOK_SECRET: "" };
  const done: string[] = [];
  let server: ChildProcess | undefined;
  try {
    await command(source, ["migrate"], env);
    await command(source, ["create-user", "--email", email, "--name", "Smoke Test", "--role", "owner"], { ...env, ADMIN_PASSWORD: secret });
    done.push("migrate and account command");
    let started = await startServer(source, env);
    server = started.child;
    let get = client(started.port);

    const home = await get("/");
    expect(home.status === 200 && home.body.includes(expectedText), `home page ${home.status}`);
    expect((await get("/no-such-page/")).status === 404, "unknown page must be 404");
    expect((await get("/content/site.json")).status === 404, "project files must not be served");
    expect((await get("/admin")).location === "/admin/login", "admin must ask for sign-in");
    const site = JSON.parse(readFileSync(join(source, "content", "site.json"), "utf8")) as { business: { country: string }; server: { modules: string[] }; rooms?: { noticeDays: number; minNights: number }; store?: { products: { id: string }[] }; pages: { sections: { type: string; variant: string }[] }[] };
    const modules = site.server.modules;
    // What a visitor sends must reach the matching admin list, before and after a restart.
    const received: { page: string; text: string }[] = [];
    if (modules.includes("enquiry-management")) {
      const message = `Verification enquiry ${randomBytes(6).toString("hex")}`;
      const sent = await get("/enquiry", { name: "Verification", phone: "+91 00000 00000", email: "", message, locale: "en", company_url: "" });
      const stored = !sent.location || sent.location.startsWith("/enquiry/sent");
      expect(sent.status === 303 && stored, `enquiry ${sent.status}`);
      received.push({ page: "/admin/enquiries", text: message });
    }
    if (modules.includes("appointment-requests")) {
      const name = `Verification ${randomBytes(4).toString("hex")}`;
      const date = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
      const sent = await get("/appointment-request", { name, phone: "+91 00000 00000", email: "", service: "", person: "", date, time: "any", consent: "yes", locale: "en", company_url: "" });
      expect(sent.status === 303 && sent.location.startsWith("/appointment-request/sent"), `appointment request ${sent.status}`);
      received.push({ page: "/admin/appointments", text: name });
    }
    if (modules.includes("appointment-booking")) {
      const first = /name="service"[^>]*>\s*<option value="([^"]+)"/.exec((await get("/book")).body)?.[1] ?? "";
      expect(first !== "", "the booking page must offer a service");
      const times = (await get(`/book/times?service=${encodeURIComponent(first)}`)).body;
      const date = /name="date" value="([^"]+)"/.exec(times)?.[1] ?? "";
      const time = /name="time" value="([^"]+)"/.exec(times)?.[1] ?? "";
      expect(date !== "" && time !== "", "the booking page must offer a free time");
      const name = `Verification ${randomBytes(4).toString("hex")}`;
      const asked = { service: first, person: "", date, time, name, phone: "+91 00000 00000", email: "", whatsapp: "yes", consent: "yes", locale: "en", company_url: "" };
      const sent = await get("/book", asked);
      expect(sent.status === 303 && sent.location.startsWith("/book/mine?key="), `booking ${sent.status}`);
      expect((await get(sent.location)).body.includes(name), "the private link must show the booking");
      received.push({ page: "/admin/appointment-bookings", text: name });
    }
    if (modules.includes("class-seats")) {
      const page = (await get("/seats")).body;
      const chosen = /name="class" value="([^"]+)"/.exec(page)?.[1] ?? "";
      const date = /name="date" value="([^"]+)"/.exec(page)?.[1] ?? "";
      expect(chosen !== "" && date !== "", "the class seat page must offer a class with free seats");
      const name = `Verification ${randomBytes(4).toString("hex")}`;
      const sent = await get("/seats/book", { class: chosen, date, count: "1", name, phone: "+91 00000 00000", email: "", whatsapp: "yes", consent: "yes", locale: "en", company_url: "" });
      expect(sent.status === 303 && sent.location.startsWith("/seats/mine?key="), `class seat booking ${sent.status}`);
      expect((await get(sent.location)).body.includes(name), "the private link must show the seats");
      received.push({ page: "/admin/class-seats", text: name });
    }
    if (modules.includes("table-bookings")) {
      const page = (await get("/tables?guests=2")).body;
      const date = /name="date" value="([^"]+)"/.exec(page)?.[1] ?? "";
      const time = /name="time" value="([^"]+)"/.exec(page)?.[1] ?? "";
      expect(date !== "" && time !== "", "the table page must offer a free time");
      const name = `Verification ${randomBytes(4).toString("hex")}`;
      const sent = await get("/tables/book", { date, time, guests: "2", name, phone: "+91 00000 00000", email: "", note: "", whatsapp: "yes", consent: "yes", locale: "en", company_url: "" });
      expect(sent.status === 303 && sent.location.startsWith("/tables/mine?key="), `table booking ${sent.status}`);
      expect((await get(sent.location)).body.includes(name), "the private link must show the table booking");
      received.push({ page: "/admin/table-bookings", text: name });
    }
    if (modules.includes("room-bookings")) {
      const nights = Math.max(1, site.rooms?.minNights ?? 1);
      const day = (ahead: number) => new Date(Date.now() + ahead * 86_400_000).toISOString().slice(0, 10);
      const checkin = day((site.rooms?.noticeDays ?? 1) + 2);
      const checkout = day((site.rooms?.noticeDays ?? 1) + 2 + nights);
      const page = (await get(`/rooms?checkin=${checkin}&checkout=${checkout}&guests=1`)).body;
      const room = /name="room" value="([^"]+)"/.exec(page)?.[1] ?? "";
      expect(room !== "", "the room page must offer a free room");
      const name = `Verification ${randomBytes(4).toString("hex")}`;
      const sent = await get("/rooms/book", { room, checkin, checkout, guests: "1", name, phone: "+91 00000 00000", email: "", note: "", whatsapp: "yes", consent: "yes", locale: "en", company_url: "" });
      expect(sent.status === 303 && sent.location.startsWith("/rooms/mine?key="), `room booking ${sent.status}`);
      expect((await get(sent.location)).body.includes(name), "the private link must show the room booking");
      received.push({ page: "/admin/room-bookings", text: name });
    }
    if (modules.includes("online-store")) {
      const product = site.store?.products[0]?.id ?? "";
      expect(product !== "", "the store must sell a product");
      const name = `Verification ${randomBytes(4).toString("hex")}`;
      // A product with choices needs one: the first choice its page offers that is not out of stock is taken.
      const select = /name="option"[\s\S]*?<\/select>/.exec((await get(`/product/${product}/`)).body)?.[0] ?? "";
      const choice = /<option value="([^"]*)"(?![^>]*disabled)/.exec(select)?.[1] ?? "";
      const added = await get("/shop/add", { product, quantity: "1", option: choice, lang: "en" });
      expect(added.status === 303, `adding to the cart ${added.status}`);
      expect((await get("/shop/cart")).body.includes("/shop/checkout"), "the cart must lead to checkout");
      const sent = await get("/shop/checkout", { name, phone: "+91 00000 00000", email: "", address: "12 Verification Street", city: "Verification town", pincode: postalSample(site.business.country), method: "cod", note: "", consent: "yes", lang: "en", company_url: "" });
      expect(sent.status === 303 && sent.location.startsWith("/shop/order?key="), `order ${sent.status} ${sent.location}`);
      expect((await get(sent.location)).body.includes(name), "the private link must show the order");
      received.push({ page: "/admin/store-orders", text: name });
    }
    if (modules.includes("admission-enquiries")) {
      const student = `Verification ${randomBytes(4).toString("hex")}`;
      const sent = await get("/admission-enquiry", { student, guardian: "", phone: "+91 00000 00000", email: "", course: "", batch: "", level: "", message: "", consent: "yes", locale: "en", company_url: "" });
      expect(sent.status === 303 && sent.location.startsWith("/admission-enquiry/sent"), `admission enquiry ${sent.status}`);
      received.push({ page: "/admin/admissions", text: student });
    }
    if (modules.includes("site-visits")) {
      const name = `Verification ${randomBytes(4).toString("hex")}`;
      const date = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
      const sent = await get("/visit-request", { name, phone: "+91 00000 00000", email: "", property: "", date, time: "any", note: "", consent: "yes", locale: "en", company_url: "" });
      expect(sent.status === 303 && sent.location.startsWith("/visit-request/sent"), `site visit request ${sent.status}`);
      received.push({ page: "/admin/visits", text: name });
    }
    if (modules.includes("product-enquiries")) {
      const name = `Verification ${randomBytes(4).toString("hex")}`;
      const sent = await get("/product-enquiry", { name, phone: "+91 00000 00000", email: "", product: "", option: "", quantity: "", message: "Verification question", consent: "yes", locale: "en", company_url: "" });
      expect(sent.status === 303 && sent.location.startsWith("/product-enquiry/sent"), `product enquiry ${sent.status}`);
      received.push({ page: "/admin/product-enquiries", text: name });
    }
    if (modules.includes("consultation-requests")) {
      const name = `Verification ${randomBytes(4).toString("hex")}`;
      const date = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
      const sent = await get("/consultation-request", { name, phone: "+91 00000 00000", email: "", organisation: "", service: "", meeting: "", date, time: "any", matter: "Verification question", consent: "yes", locale: "en", company_url: "" });
      expect(sent.status === 303 && sent.location.startsWith("/consultation-request/sent"), `consultation request ${sent.status}`);
      received.push({ page: "/admin/consultations", text: name });
    }
    if (modules.includes("service-requests")) {
      const date = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
      for (const kind of new Set(site.pages.flatMap((p) => p.sections.filter((s) => s.type === "servicerequest").map((s) => s.variant)))) {
        const name = `Verification ${randomBytes(4).toString("hex")}`;
        const sent = await get("/service-request", { kind, name, phone: "+91 00000 00000", email: "", service: "", area: "", address: "Verification address", destination: kind === "move" ? "Verification delivery" : "", details: "Verification request", date, time: "any", consent: "yes", locale: "en", company_url: "" });
        expect(sent.status === 303 && sent.location.startsWith("/service-request/sent"), `service request ${sent.status}`);
        received.push({ page: "/admin/jobs", text: name });
      }
    }
    if (modules.includes("event-enquiries")) {
      const date = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);
      for (const kind of new Set(site.pages.flatMap((p) => p.sections.filter((s) => s.type === "eventenquiry").map((s) => s.variant)))) {
        const name = `Verification ${randomBytes(4).toString("hex")}`;
        const sent = await get("/event-enquiry", { kind, name, phone: "+91 00000 00000", email: "", service: "", date, endDate: "", place: "", guests: "", details: "Verification enquiry", consent: "yes", locale: "en", company_url: "" });
        expect(sent.status === 303 && sent.location.startsWith("/event-enquiry/sent"), `event enquiry ${sent.status}`);
        received.push({ page: "/admin/events", text: name });
      }
    }
    if (modules.includes("travel-requests")) {
      const day = (ahead: number) => new Date(Date.now() + ahead * 86_400_000).toISOString().slice(0, 10);
      for (const kind of ["stay", "tour", "ride"].filter((k) => site.pages.some((p) => p.sections.some((s) => s.type === "travelrequest" && s.variant === k)))) {
        const name = `Verification ${randomBytes(4).toString("hex")}`;
        const sent = await get("/travel-request", { kind, name, phone: "+91 00000 00000", email: "", choice: "", date: day(3), endDate: kind === "stay" ? day(5) : "", time: kind === "ride" ? "10:00" : "", people: "2", children: "0", rooms: "1", from: "Verification place", to: "Verification place", note: "", consent: "yes", locale: "en", company_url: "" });
        expect(sent.status === 303 && sent.location.startsWith("/travel-request/sent"), `${kind} request ${sent.status}`);
        received.push({ page: "/admin/bookings", text: name });
      }
    }
    if (modules.includes("food-requests")) {
      const kinds = new Set(site.pages.flatMap((p) => p.sections.filter((s) => s.type === "foodrequest").map((s) => s.variant)));
      const date = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
      for (const kind of kinds) {
        const name = `Verification ${randomBytes(4).toString("hex")}`;
        const asked: Record<string, string> = kind === "table" ? { time: "20:00", guests: "2", details: "" } : { time: "", details: "Verification order", quantity: "", handover: "" };
        const sent = await get("/food-request", { kind, name, phone: "+91 00000 00000", email: "", date, ...asked, consent: "yes", locale: "en", company_url: "" });
        expect(sent.status === 303 && sent.location.startsWith("/food-request/sent"), `${kind} request ${sent.status}`);
        received.push({ page: "/admin/requests", text: name });
      }
    }
    const login = await get("/admin/login");
    const signedIn = await get("/admin/login", { _csrf: csrfOf(login.body), email, password: secret });
    expect(signedIn.status === 303 && signedIn.location === "/admin", `sign-in ${signedIn.status}`);
    const arrived = async (when: string) => {
      for (const { page, text } of received) {
        const list = await get(page);
        expect(list.status === 200 && list.body.includes(text), `${page} must show what the visitor sent${when}`);
      }
    };
    await arrived("");
    done.push(`pages, sign-in${[...new Set(received.map((r) => `, ${r.page.slice(7)}`))].join("")}`);
    if (site.server.modules.includes("appointment-booking") && site.server.modules.includes("notifications")) {
      const booking = /href="(\/admin\/appointment-bookings\/\d+)"/.exec((await get("/admin/appointment-bookings")).body)?.[1] ?? "";
      const page = (await get(booking)).body;
      if (page.includes('value="confirmed"')) expect((await get(`${booking}/status`, { _csrf: csrfOf(page), status: "confirmed" })).status === 303, "the booking must be confirmable");
      expect((await get("/admin/messages")).body.includes('href="https://wa.me/'), "a WhatsApp message must wait to be sent");
      done.push("message waiting for WhatsApp");
    }
    if (site.server.modules.includes("payments")) {
      expect((await get("/admin/payments")).body.includes("Not set up"), "the payments screen must say that no payment account is set up");
      // The notice address of the payment service is closed until its secret is set.
      expect((await get("/payments/razorpay/webhook", {})).status === 404, "the notice address must stay closed until its secret is set");
      done.push("payments screen");
    }

    const city = `Verified ${randomBytes(4).toString("hex")}`;
    const editor = await get("/admin/content/business");
    if (editor.status === 200) {
      const value = (name: string) => new RegExp(`name="${name}" value="([^"]*)"`).exec(editor.body)?.[1] ?? "";
      const saved = await get("/admin/content/business", { ...formValues(editor.body), _csrf: csrfOf(editor.body), version: value("version"), rows: "1", "i0.city": city });
      expect(saved.status === 303, `content save ${saved.status}`);
      expect((await get("/")).body.includes(city), "the saved change must be visible");
      done.push("content edit");
    }

    await stopServer(server);
    started = await startServer(source, env);
    server = started.child;
    get = client(started.port);
    const again = await get("/admin/login");
    await get("/admin/login", { _csrf: csrfOf(again.body), email, password: secret });
    await arrived(" after a restart");
    if (editor.status === 200) expect((await get("/")).body.includes(city), "the edit must survive a restart");
    done.push("restart keeps data");

    await stopServer(server);
    const backup = join(source, "backups", "smoke.db");
    await command(source, ["backup", "--to", backup], env);
    expect(existsSync(backup), "backup file missing");
    done.push("backup");
    return { ok: true, detail: done.join("; ") };
  } catch (error) {
    return { ok: false, detail: `${(error as Error).message} (passed before: ${done.join("; ") || "nothing"})` };
  } finally {
    if (server) await stopServer(server);
  }
}

/** The text fields of the save form, as a browser would send them back. */
function formValues(html: string): Record<string, string> {
  const decode = (v: string) => v.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
  const start = html.search(/<form [^>]*action="\/admin\/content\/business"[^>]*>/);
  const form = html.slice(start, html.indexOf("</form>", start));
  const values: Record<string, string> = {};
  for (const [tag] of form.matchAll(/<input[^>]*>/g)) {
    const name = /name="([^"]*)"/.exec(tag)?.[1];
    if (name && !/type="checkbox"/.test(tag)) values[name] = decode(/value="([^"]*)"/.exec(tag)?.[1] ?? "");
  }
  for (const [, name, value] of form.matchAll(/<textarea name="([^"]*)"[^>]*>([^<]*)<\/textarea>/g)) values[name as string] = decode(value as string);
  return values;
}
