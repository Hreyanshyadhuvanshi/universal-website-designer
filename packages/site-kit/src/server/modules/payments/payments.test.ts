/**
 * Advance payments for bookings, against a stand-in of Razorpay on this computer. Nothing
 * leaves the computer, no real account or key is used and no money moves.
 */
import assert from "node:assert/strict";
import { createServer as createHttp } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, beforeEach, describe, test } from "node:test";
import { ui } from "../../../i18n";
import { bookingSchema } from "../../../schema";
import type { AppContext } from "../../app";
import { loadConfig } from "../../config";
import { hasModule, modulesOfSite, password, siteConfig, siteRoot, startTestServer, type TestServer } from "../../testing/harness";
import { releaseUnpaid } from "../appointment-booking/paying";
import { fileSetup, fingerprint } from "../appointment-booking/store";
import { type PaymentRow, work } from "./engine";
import { sign } from "./razorpay";
import { account } from "./settings";

const site = siteConfig();
const language: string = site.locales.default;
const service = site.content.services[0];
const skip = hasModule("appointment-booking") && hasModule("payments") && service ? false : "this website takes no advance payments";

// A fixed moment: Thursday 3 December 2026, 10:00 in India.
const NOW = Date.parse("2026-12-03T04:30:00Z");
const MINUTE = 60_000;
const ORIGIN = "https://shop.example.com";
const KEY_ID = "rzp_test_abcDEF123456";
// Written in two pieces so the secret scan of an export does not take it for a real key
const liveKey = `rzp_${"live"}_abcDEF123456`;
const everyDay = [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, from: "10:00", to: "18:00" }));

interface Link {
  id: string;
  body: { amount: number; currency: string; reference_id: string; description: string; accept_partial: boolean; callback_url: string; callback_method: string; expire_by: number; customer: { name: string; contact: string }; notify: { sms: boolean; email: boolean } };
  status: "created" | "paid" | "expired" | "cancelled";
  amount: number;
  amountPaid: number;
}

async function fakeRazorpay(secret: string) {
  const links = new Map<string, Link>();
  const log: { method: string; path: string; authorization: string }[] = [];
  const state = { fail: 0, failText: "" };
  const json = (link: Link) => ({ id: link.id, short_url: `https://rzp.example/${link.id}`, status: link.status, amount: link.amount, amount_paid: link.amountPaid, currency: link.body.currency, reference_id: link.body.reference_id });
  const server = createHttp((request, response) => {
    let text = "";
    request.on("data", (d) => (text += d));
    request.on("end", () => {
      const authorization = request.headers.authorization ?? "";
      const path = request.url ?? "";
      log.push({ method: request.method ?? "", path, authorization });
      const reply = (status: number, body: unknown) => {
        response.writeHead(status, { "Content-Type": "application/json", Connection: "close" });
        response.end(JSON.stringify(body));
      };
      if (state.fail) return reply(state.fail, { error: { code: "BAD_REQUEST_ERROR", description: state.failText } });
      if (authorization !== `Basic ${Buffer.from(`${KEY_ID}:${secret}`).toString("base64")}`) return reply(401, { error: { description: "Authentication failed" } });
      if (request.method === "POST" && path === "/v1/payment_links/") {
        const body = JSON.parse(text) as Link["body"];
        const link: Link = { id: `plink_${links.size + 1}`, body, status: "created", amount: body.amount, amountPaid: 0 };
        links.set(link.id, link);
        return reply(200, json(link));
      }
      const found = /^\/v1\/payment_links\/([A-Za-z0-9_]+)(\/cancel)?$/.exec(path);
      const link = found ? links.get(found[1] as string) : undefined;
      if (!link) return reply(404, { error: { description: "No such payment link" } });
      if (found?.[2] && request.method === "POST") link.status = "cancelled";
      return reply(200, json(link));
    });
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  return {
    links,
    log,
    state,
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    /** The visitor pays on Razorpay's page */
    pay(id: string) {
      const link = links.get(id) as Link;
      link.status = "paid";
      link.amountPaid = link.amount;
    },
    last: () => [...links.values()].at(-1) as Link,
    close: () => new Promise((done) => server.close(done)),
  };
}

const rules = { daysAhead: 30, services: [{ service: service?.id ?? "", minutes: 30, price: 1000, advanceFixed: 300 }], people: [{ id: "person-1", name: "Test Person", hours: everyDay }] };

async function reset(server: TestServer, mode: "approval" | "instant" = "approval", offer: Record<string, number> = {}) {
  for (const table of ["rate_limits", "bookings", "messages", "payments", "payment_events", "booking_setup"]) await server.db.run(`DELETE FROM ${table}`);
  const setup = bookingSchema.parse({ ...rules, mode, services: [{ ...rules.services[0], ...offer }] });
  await server.db.run("INSERT INTO booking_setup (created_at, base, setup) VALUES (?, ?, ?)", NOW, fingerprint(fileSetup(server.app)), JSON.stringify(setup));
  server.clock.now = NOW;
}

const visitorForm = { service: service?.id ?? "", person: "person-1", date: "2026-12-05", time: "11:00", name: "Zed Visitor", phone: "+91 00000 00001", email: "", consent: "yes", locale: language, company_url: "" };
const payments = (server: TestServer) => server.db.all<PaymentRow>("SELECT * FROM payments ORDER BY id");
const booking = async (server: TestServer, id?: number) => (await server.db.get<{ id: number; status: string; pay: string; pay_amount: number; hold_until: number }>(`SELECT id, status, pay, pay_amount, hold_until FROM bookings ${id ? "WHERE id = ?" : "ORDER BY id DESC LIMIT 1"}`, ...(id ? [id] : [])))!;
const keyOf = (location = "") => new URL(location, ORIGIN).searchParams.get("key") ?? "";
const tick = async (app: AppContext) => {
  await work(app);
  await releaseUnpaid(app);
};

/** Book with an advance and return the private key of the visitor and the payment's return token */
async function book(server: TestServer, gateway: Awaited<ReturnType<typeof fakeRazorpay>>, change: Record<string, string> = {}) {
  const reply = await server.browser().send("/book", { form: { ...visitorForm, ...change } });
  assert.equal(reply.status, 303, reply.body.slice(0, 300));
  const link = gateway.last();
  return { key: keyOf(reply.headers.location), back: new URL(link.body.callback_url).searchParams.get("t") ?? "", link, id: (await booking(server)).id };
}

async function owner(server: TestServer) {
  const browser = await server.signedIn("owner");
  const token = await browser.field("/admin/payments");
  return { browser, send: (path: string, form: Record<string, string> = {}) => browser.send(path, { form: { _csrf: token, ...form } }) };
}

describe("advance payments", { skip }, () => {
  let server: TestServer;
  let gateway: Awaited<ReturnType<typeof fakeRazorpay>>;
  const secret = password();
  const hook = password();
  before(async () => {
    gateway = await fakeRazorpay(secret);
    server = await startTestServer({ PUBLIC_ORIGIN: ORIGIN, RAZORPAY_KEY_ID: KEY_ID, RAZORPAY_KEY_SECRET: secret, RAZORPAY_WEBHOOK_SECRET: hook, RAZORPAY_API_URL: gateway.url });
  });
  after(async () => {
    await server.close();
    await gateway.close();
  });
  beforeEach(async () => {
    await reset(server);
    gateway.links.clear();
    gateway.log.length = 0;
    gateway.state.fail = 0;
  });

  test("a service without an advance is booked as before, and the payment service is never called", async () => {
    await reset(server, "approval", { advanceFixed: 0 });
    const reply = await server.browser().send("/book", { form: visitorForm });
    assert.equal(reply.status, 303);
    assert.deepEqual([(await booking(server)).status, (await booking(server)).pay], ["pending", ""]);
    assert.equal(gateway.log.length, 0);
    assert.deepEqual(await payments(server), []);
  });

  test("with an advance the time is held, a payment page is asked for, and the visitor can pay from the booking page", async () => {
    const times = await server.browser().send(`/book/times?service=${service?.id}&date=2026-12-05&lang=${language}`);
    assert.ok(times.body.includes("₹300"), "the advance is told before booking");
    assert.ok(times.body.includes(ui(language, "bookPayGo")));

    const { key, link, id } = await book(server, gateway);
    assert.equal(gateway.log.length, 1);
    assert.equal(link.body.amount, 30000);
    assert.equal(link.body.currency, "INR");
    assert.equal(link.body.accept_partial, false);
    assert.equal(link.body.callback_method, "get");
    assert.ok(link.body.reference_id.length <= 40);
    assert.ok(link.body.callback_url.startsWith(`${ORIGIN}/pay/return?t=`));
    assert.equal(link.body.expire_by, Math.ceil((NOW + 25 * MINUTE) / 1000), "20 minutes held plus 5 minutes grace");
    assert.deepEqual(link.body.customer, { name: "Zed Visitor", contact: "+910000000001" });
    assert.deepEqual(link.body.notify, { sms: false, email: false });
    assert.ok(link.body.description.includes("Zed") === false, "the description names the service, not the visitor");

    const held = await booking(server, id);
    assert.deepEqual([held.status, held.pay, held.pay_amount, held.hold_until], ["pending", "due", 30000, NOW + 25 * MINUTE]);

    const page = await server.browser().send(`/book/mine?key=${key}&lang=${language}`);
    assert.ok(page.body.includes(`href="https://rzp.example/${link.id}"`), "a button to the provider's page");
    assert.ok(page.body.includes("₹300") && page.body.includes(ui(language, "bookDueTitle")));

    // Nobody else can take the held time.
    const other = await server.browser().send("/book", { form: { ...visitorForm, name: "Other", phone: "+91 00000 00002" } });
    assert.equal(other.status, 409);
    assert.equal((await payments(server)).length, 1);
  });

  test("an instant-confirmation website still waits for the payment", async () => {
    await reset(server, "instant");
    const { id, link } = await book(server, gateway);
    assert.deepEqual([(await booking(server, id)).status, (await booking(server, id)).pay], ["pending", "due"]);
    gateway.pay(link.id);
    await tick(server.app);
    assert.deepEqual([(await booking(server, id)).status, (await booking(server, id)).pay], ["confirmed", "paid"]);
  });

  test("paid: the provider says so, the visitor returns, and the booking is kept", async () => {
    const { id, key, link, back } = await book(server, gateway);
    gateway.pay(link.id);
    const returned = await server.browser().send(`/pay/return?t=${back}`);
    assert.equal(returned.status, 303);
    assert.ok(returned.headers.location?.startsWith("/book/mine?key="));
    const kept = await booking(server, id);
    assert.deepEqual([kept.status, kept.pay, kept.hold_until], ["pending", "paid", 0]);
    const [row] = await payments(server);
    assert.deepEqual([row?.state, row?.applied], ["paid", 1]);
    const fresh = keyOf(returned.headers.location);
    assert.notEqual(fresh, key, "a new private address, made now");
    for (const k of [key, fresh]) {
      const page = await server.browser().send(`/book/mine?key=${k}&lang=${language}`);
      assert.equal(page.status, 200);
      assert.ok(page.body.includes(ui(language, "bookPayPaid")) && page.body.includes("₹300"));
      assert.ok(!page.body.includes("rzp.example"), "no payment button after paying");
    }
    // The same return again changes nothing.
    assert.equal((await server.browser().send(`/pay/return?t=${back}`)).status, 303);
    assert.equal((await payments(server)).length, 1);
  });

  test("what the visitor's browser says is not believed", async () => {
    const { id, back } = await book(server, gateway);
    const forged = await server.browser().send(`/pay/return?t=${back}&razorpay_payment_link_status=paid&razorpay_payment_id=pay_x&razorpay_signature=${"0".repeat(64)}`);
    assert.equal(forged.status, 303);
    assert.deepEqual([(await booking(server, id)).pay, (await payments(server))[0]?.state], ["due", "created"]);
    assert.equal((await server.browser().send("/pay/return?t=notatoken0123456789012345")).status, 404);
    assert.equal((await server.browser().send("/pay/return")).status, 404);
  });

  test("a notice from the provider needs its signature, and only makes the website ask the provider", async () => {
    const { id, link } = await book(server, gateway);
    const body = JSON.stringify({ event: "payment_link.paid", payload: { payment_link: { entity: { id: link.id, reference_id: link.body.reference_id, status: "paid" } } } });
    const browser = server.browser();

    const unsigned = await browser.send("/payments/razorpay/webhook", { raw: body });
    const wrong = await browser.send("/payments/razorpay/webhook", { raw: body, headers: { "x-razorpay-signature": sign(body, "another-secret") } });
    assert.deepEqual([unsigned.status, wrong.status], [400, 400]);

    // A true signature on an event that claims payment: the provider is asked, and has not been paid.
    const claim = await browser.send("/payments/razorpay/webhook", { raw: body, headers: { "x-razorpay-signature": sign(body, hook), "x-razorpay-event-id": "evt_1" } });
    assert.equal(claim.status, 200);
    assert.equal((await booking(server, id)).pay, "due");

    gateway.pay(link.id);
    const real = await browser.send("/payments/razorpay/webhook", { raw: body, headers: { "x-razorpay-signature": sign(body, hook), "x-razorpay-event-id": "evt_2" } });
    assert.equal(real.status, 200);
    assert.equal((await booking(server, id)).pay, "paid");
    const again = await browser.send("/payments/razorpay/webhook", { raw: body, headers: { "x-razorpay-signature": sign(body, hook), "x-razorpay-event-id": "evt_2" } });
    assert.ok(again.body.includes("already handled"));
    assert.equal((await browser.send("/payments/razorpay/webhook", { raw: "not json", headers: { "x-razorpay-signature": sign("not json", hook) } })).status, 400);
    assert.equal((await browser.send("/payments/razorpay/webhook", { raw: "x".repeat(70_000), headers: { "x-razorpay-signature": "0".repeat(64) } })).status, 413);
    // Another service may not post a form here, and a normal form may not skip the Origin check elsewhere.
    assert.equal((await browser.send("/book", { form: visitorForm, origin: "https://elsewhere.example" })).status, 403);
  });

  test("without any notice, the open payments are asked about every minute", async () => {
    const { id, link } = await book(server, gateway);
    await tick(server.app);
    assert.equal((await booking(server, id)).pay, "due");
    gateway.pay(link.id);
    await tick(server.app);
    assert.equal((await booking(server, id)).pay, "paid");
  });

  test("a payment recorded but not yet passed on is passed on after a stop", async () => {
    const { id, link } = await book(server, gateway);
    gateway.pay(link.id);
    await server.db.run("UPDATE payments SET state = 'paid', paid_at = ?, applied = 0", NOW);
    await tick(server.app);
    assert.deepEqual([(await booking(server, id)).pay, (await payments(server))[0]?.applied], ["paid", 1]);
  });

  test("a time that is not paid for is given back, without telling anybody", async () => {
    const { id, link } = await book(server, gateway);
    server.clock.now = NOW + 24 * MINUTE;
    await tick(server.app);
    assert.equal((await booking(server, id)).pay, "due", "still within the time and its grace");
    server.clock.now = NOW + 26 * MINUTE;
    await tick(server.app);
    assert.deepEqual([(await booking(server, id)).status, (await booking(server, id)).pay], ["cancelled", "expired"]);
    assert.equal(gateway.links.get(link.id)?.status, "cancelled", "the payment page stops working");
    assert.equal((await payments(server))[0]?.state, "lapsed");
    assert.deepEqual(await server.db.all("SELECT * FROM messages"), []);
    // The time is free again.
    const again = await server.browser().send("/book", { form: { ...visitorForm, name: "Other", phone: "+91 00000 00002" } });
    assert.equal(again.status, 303);
  });

  test("paid just after the time was released: kept if still free, otherwise a person decides", async () => {
    const first = await book(server, gateway);
    server.clock.now = NOW + 26 * MINUTE;
    await tick(server.app);
    assert.equal((await booking(server, first.id)).pay, "expired");
    gateway.pay(first.link.id);
    await server.browser().send(`/pay/return?t=${first.back}`);
    assert.deepEqual([(await booking(server, first.id)).status, (await booking(server, first.id)).pay], ["pending", "paid"]);

    // The same, but somebody took the time meanwhile.
    await reset(server);
    gateway.links.clear();
    const late = await book(server, gateway);
    server.clock.now = NOW + 26 * MINUTE;
    await tick(server.app);
    const taken = await server.browser().send("/book", { form: { ...visitorForm, name: "Other", phone: "+91 00000 00002" } });
    assert.equal(taken.status, 303);
    gateway.links.get(late.link.id)!.status = "created";
    gateway.pay(late.link.id);
    await server.browser().send(`/pay/return?t=${late.back}`);
    assert.equal((await booking(server, late.id)).status, "cancelled");
    const [row] = await payments(server);
    assert.equal(row?.state, "attention");

    const staff = await owner(server);
    const page = await staff.browser.send("/admin/payments");
    assert.ok(page.body.includes("Needs a decision (1)") && page.body.includes("₹300"));
    assert.equal((await staff.send(`/admin/payments/${row?.id}/refunded`)).status, 303);
    assert.equal((await payments(server))[0]?.state, "refunded");
    assert.equal((await staff.send(`/admin/payments/${row?.id}/refunded`)).status, 409);
  });

  test("the visitor may give the time up before paying", async () => {
    const { id, key, link } = await book(server, gateway);
    const reply = await server.browser().send("/book/cancel", { form: { key, confirm: "yes", lang: language } });
    assert.equal(reply.status, 303);
    assert.deepEqual([(await booking(server, id)).status, (await booking(server, id)).pay], ["cancelled", "void"]);
    assert.equal(gateway.links.get(link.id)?.status, "cancelled");
    assert.deepEqual(await server.db.all("SELECT * FROM messages"), []);
  });

  test("staff cannot confirm a time that is waiting for its payment, and cancelling it stops the payment", async () => {
    const { id, link } = await book(server, gateway);
    const staff = await owner(server);
    const confirm = await staff.send(`/admin/appointment-bookings/${id}/status`, { status: "confirmed" });
    assert.equal(confirm.status, 409);
    const page = await staff.browser.send(`/admin/appointment-bookings/${id}`);
    assert.ok(page.body.includes("waiting for payment") && !page.body.includes(">Confirm<"));
    assert.equal((await staff.send(`/admin/appointment-bookings/${id}/status`, { status: "cancelled" })).status, 303);
    assert.deepEqual([(await booking(server, id)).status, (await booking(server, id)).pay], ["cancelled", "void"]);
    assert.equal(gateway.links.get(link.id)?.status, "cancelled");
  });

  test("a paid booking that is cancelled leaves a decision about the money", async () => {
    const { id, link, back } = await book(server, gateway);
    gateway.pay(link.id);
    await server.browser().send(`/pay/return?t=${back}`);
    const staff = await owner(server);
    const before = await staff.browser.send("/admin/payments");
    assert.ok(before.body.includes("Needs a decision (0)"));
    assert.equal((await staff.send(`/admin/appointment-bookings/${id}/status`, { status: "cancelled" })).status, 303);
    assert.equal((await booking(server, id)).pay, "paid");
    const after = await staff.browser.send("/admin/payments");
    assert.ok(after.body.includes("Needs a decision (1)"));
    const [row] = await payments(server);
    assert.equal((await staff.send(`/admin/payments/${row?.id}/kept`)).status, 303);
    assert.ok((await staff.browser.send("/admin/payments")).body.includes("Needs a decision (0)"));
    assert.equal((await payments(server))[0]?.state, "paid");
  });

  test("an amount that differs from what was asked is not accepted by itself", async () => {
    const { id, link } = await book(server, gateway);
    gateway.pay(link.id);
    (gateway.links.get(link.id) as Link).amount = 100;
    await tick(server.app);
    assert.equal((await payments(server))[0]?.state, "attention");
    assert.equal((await booking(server, id)).pay, "due");
  });

  test("when the payment service cannot be used nothing stays booked, and no secret is shown", async () => {
    gateway.state.fail = 500;
    gateway.state.failText = `broken ${secret}`;
    const reply = await server.browser().send("/book", { form: visitorForm });
    assert.equal(reply.status, 502);
    assert.ok(reply.body.includes(ui(language, "bookPayFailed")));
    assert.ok(!reply.body.includes(secret) && !reply.body.includes(KEY_ID));
    assert.deepEqual([(await booking(server)).status, (await booking(server)).pay], ["cancelled", "void"]);
    gateway.state.fail = 0;
    assert.equal((await server.browser().send("/book", { form: visitorForm })).status, 303);
  });

  test("a percentage of the price is worked out, and the screens show payments to the right people", async () => {
    await reset(server, "approval", { advanceFixed: 0, advancePercent: 25, price: 1999 });
    const { link } = await book(server, gateway);
    assert.equal(link.body.amount, 49975);

    const staff = await owner(server);
    const page = await staff.browser.send("/admin/payments");
    assert.ok(page.body.includes("test mode: no real money") && page.body.includes("₹499.75"));
    assert.ok(page.body.includes(`${ORIGIN}/payments/razorpay/webhook`));
    assert.ok(!page.body.includes(secret) && !page.body.includes(hook));
    const setupPage = await staff.browser.send("/admin/booking-setup");
    assert.ok(setupPage.body.includes('name="holdMinutes"') && setupPage.body.includes(`name="s.${service?.id}.advancePercent"`));

    const employee = await server.signedIn("employee");
    assert.equal((await employee.send("/admin/payments")).status, 200);
    const [row] = await payments(server);
    const token = await employee.field("/admin/payments");
    assert.equal((await employee.send(`/admin/payments/${row?.id}/check`, { form: { _csrf: token } })).status, 403);
    assert.equal((await server.browser().send("/admin/payments")).status, 303);
    assert.equal((await staff.send(`/admin/payments/${row?.id}/check`)).status, 303);
  });

  test("the owner saves the advance and the holding time in the booking times screen", async () => {
    const staff = await owner(server);
    /** The screen's fields as they stand, ready to be sent back */
    const fields = async () => {
      const page = await staff.browser.send("/admin/booking-setup");
      const form = new URLSearchParams();
      for (const m of page.body.matchAll(/<input[^>]*name="([^"]+)"[^>]*>/g)) {
        const tag = m[0];
        const value = /value="([^"]*)"/.exec(tag)?.[1];
        if (/type="(checkbox|radio)"/.test(tag)) {
          if (/checked/.test(tag) && value !== undefined) form.append(m[1] as string, value);
        } else if (value !== undefined) form.set(m[1] as string, value);
      }
      form.set("mode", /<option value="([^"]+)" selected/.exec(/<select name="mode">[\s\S]*?<\/select>/.exec(page.body)?.[0] ?? "")?.[1] ?? "approval");
      return form;
    };
    const form = await fields();
    form.set("holdMinutes", "30");
    form.set(`s.${service?.id}.price`, "800");
    form.set(`s.${service?.id}.advanceFixed`, "");
    form.set(`s.${service?.id}.advancePercent`, "50");
    const saved = await staff.browser.send("/admin/booking-setup", { form });
    assert.equal(saved.status, 303, saved.body.slice(0, 400));
    const { link } = await book(server, gateway);
    assert.equal(link.body.amount, 40000);
    assert.equal(link.body.expire_by, Math.ceil((NOW + 35 * MINUTE) / 1000));
    // Both an amount and a percentage are refused.
    const both = await fields();
    both.set(`s.${service?.id}.advanceFixed`, "100");
    const refused = await staff.browser.send("/admin/booking-setup", { form: both });
    assert.equal(refused.status, 400);
    assert.ok(refused.body.includes("either as an amount or as a percentage"));
  });
});

describe("advance payments are not asked for without an account", { skip }, () => {
  let server: TestServer;
  before(async () => {
    server = await startTestServer();
  });
  after(() => server.close());

  test("the website books as before and the screen says payments are not set up", async () => {
    await reset(server);
    const reply = await server.browser().send("/book", { form: visitorForm });
    assert.equal(reply.status, 303);
    assert.deepEqual([(await booking(server)).status, (await booking(server)).pay], ["pending", ""]);
    const staff = await owner(server);
    assert.ok((await staff.browser.send("/admin/payments")).body.includes("Not set up: bookings are free"));
    assert.equal((await server.browser().send("/payments/razorpay/webhook", { raw: "{}" })).status, 404);
  });
});

describe("payment settings", { skip }, () => {
  const modules = modulesOfSite();
  const secret = password();
  const read = (env: Record<string, string>) => account({ config: loadConfig({ PORT: "0", ...env }, modules, siteRoot) } as unknown as AppContext);
  const good = { PUBLIC_ORIGIN: ORIGIN, RAZORPAY_KEY_ID: KEY_ID, RAZORPAY_KEY_SECRET: secret };

  test("a wrong or unsafe setting stops the website at start", () => {
    assert.equal(read({}), null);
    assert.equal(read(good)?.live, false);
    assert.throws(() => read({ PUBLIC_ORIGIN: ORIGIN, RAZORPAY_KEY_ID: KEY_ID }), /both/);
    assert.throws(() => read({ PUBLIC_ORIGIN: ORIGIN, RAZORPAY_KEY_SECRET: secret }), /both/);
    assert.throws(() => read({ ...good, RAZORPAY_KEY_ID: "somekey" }), /rzp_test/);
    assert.throws(() => read({ RAZORPAY_KEY_ID: KEY_ID, RAZORPAY_KEY_SECRET: secret }), /PUBLIC_ORIGIN/);
    assert.throws(() => read({ PUBLIC_ORIGIN: "http://127.0.0.1:4321", RAZORPAY_KEY_ID: liveKey, RAZORPAY_KEY_SECRET: secret }), /https/);
    assert.equal(read({ ...good, RAZORPAY_KEY_ID: liveKey })?.live, true);
    assert.throws(() => read({ ...good, RAZORPAY_API_URL: "http://api.example.com" }), /https/);
    assert.throws(() => read({ ...good, PAYMENT_CURRENCY: "rupee" }), /three-letter/);
  });
});
