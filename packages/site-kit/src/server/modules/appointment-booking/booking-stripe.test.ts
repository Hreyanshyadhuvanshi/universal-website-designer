/**
 * Advance payments for bookings through Stripe, against a stand-in of Stripe on this computer.
 * Nothing leaves the computer, no real account or key is used and no money moves.
 */
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, test } from "node:test";
import { ui } from "../../../i18n";
import { bookingSchema } from "../../../schema";
import type { AppContext } from "../../app";
import { loadConfig } from "../../config";
import { hasModule, modulesOfSite, password, siteConfig, siteRoot, startTestServer, type TestServer } from "../../testing/harness";
import { releaseUnpaid } from "./paying";
import { fileSetup, fingerprint } from "./store";
import { type PaymentRow, work } from "../payments/engine";
import { fakeStripe } from "../payments/fake-stripe";
import { sign } from "../payments/stripe";
import { account } from "../payments/settings";

const site = siteConfig();
const language: string = site.locales.default;
const service = site.content.services[0];
const skip = hasModule("appointment-booking") && hasModule("payments") && service ? false : "this website takes no advance payments";

// A fixed moment: Thursday 3 December 2026, 10:00 in India.
const NOW = Date.parse("2026-12-03T04:30:00Z");
const MINUTE = 60_000;
const ORIGIN = "https://shop.example.com";
// Written in two pieces so the secret scan of an export does not take it for a real key
const liveKey = `sk_${"live"}_abcDEF123456789`;
const everyDay = [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, from: "10:00", to: "18:00" }));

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
async function book(server: TestServer, gateway: Awaited<ReturnType<typeof fakeStripe>>, change: Record<string, string> = {}) {
  const reply = await server.browser().send("/book", { form: { ...visitorForm, ...change } });
  assert.equal(reply.status, 303, reply.body.slice(0, 300));
  const link = gateway.last();
  return { key: keyOf(reply.headers.location), back: new URL(link.form.get("success_url") ?? "").searchParams.get("t") ?? "", link, id: (await booking(server)).id };
}

async function owner(server: TestServer) {
  const browser = await server.signedIn("owner");
  const token = await browser.field("/admin/payments");
  return { browser, send: (path: string, form: Record<string, string> = {}) => browser.send(path, { form: { _csrf: token, ...form } }) };
}

const TEST_KEY = `sk_${"test"}_abcDEF123456789`;
const seconds = () => Math.floor(NOW / 1000);

describe("advance payments through Stripe", { skip }, () => {
  let server: TestServer;
  let gateway: Awaited<ReturnType<typeof fakeStripe>>;
  const hook = `whsec_${password()}`;
  before(async () => {
    gateway = await fakeStripe(TEST_KEY);
    server = await startTestServer({ PUBLIC_ORIGIN: ORIGIN, PAYMENT_GATEWAY: "stripe", STRIPE_SECRET_KEY: TEST_KEY, STRIPE_WEBHOOK_SECRET: hook, STRIPE_API_URL: gateway.url });
  });
  after(async () => {
    await server.close();
    await gateway.close();
  });
  beforeEach(async () => {
    await reset(server);
    gateway.sessions.clear();
    gateway.log.length = 0;
    gateway.state.fail = 0;
  });

  test("with an advance the time is held and a Stripe Checkout page is asked for, with only what Stripe needs", async () => {
    const { key, link, id, back } = await book(server, gateway);
    assert.equal(gateway.log.length, 1);
    assert.equal(gateway.log[0]?.authorization, `Bearer ${TEST_KEY}`);
    const form = link.form;
    assert.equal(form.get("mode"), "payment");
    assert.equal(form.get("line_items[0][price_data][unit_amount]"), "30000");
    assert.equal(form.get("line_items[0][price_data][currency]"), "inr");
    assert.equal(form.get("line_items[0][quantity]"), "1");
    assert.equal(gateway.log[0]?.idempotency, form.get("client_reference_id"), "asking twice cannot make two pages");
    assert.ok(form.get("success_url")?.startsWith(`${ORIGIN}/pay/return?t=`));
    assert.equal(form.get("success_url"), form.get("cancel_url"));
    assert.ok(back.length > 20);
    const lasts = Number(form.get("expires_at")) - seconds();
    assert.ok(lasts >= 30 * 60 && lasts <= 24 * 3600, "Stripe takes a page that lasts 30 minutes to 24 hours");
    assert.ok(![...form.values()].some((v) => v.includes("Zed") || v.includes("00001")), "nothing about the visitor is sent");

    const held = await booking(server, id);
    assert.deepEqual([held.status, held.pay, held.pay_amount, held.hold_until], ["pending", "due", 30000, NOW + 25 * MINUTE]);
    const page = await server.browser().send(`/book/mine?key=${key}&lang=${language}`);
    assert.ok(page.body.includes(`href="https://checkout.stripe.example/c/pay/${link.id}"`), "a button to Stripe's page");
    const [row] = await payments(server);
    assert.equal(row?.gateway, "stripe");
  });

  test("paid: Stripe says so, the visitor returns, and the booking is kept", async () => {
    const { id, link, back } = await book(server, gateway);
    gateway.pay(link.id);
    const returned = await server.browser().send(`/pay/return?t=${back}`);
    assert.equal(returned.status, 303);
    assert.deepEqual([(await booking(server, id)).pay, (await payments(server))[0]?.state], ["paid", "paid"]);
  });

  test("a payment that Stripe has not collected yet is not taken as paid", async () => {
    const { id, link } = await book(server, gateway);
    gateway.pay(link.id, true);
    await tick(server.app);
    assert.equal((await booking(server, id)).pay, "due");
    gateway.settle(link.id);
    await tick(server.app);
    assert.equal((await booking(server, id)).pay, "paid");
  });

  test("a notice needs Stripe's signature and a recent time, and only makes the website ask Stripe", async () => {
    const { id, link } = await book(server, gateway);
    const body = JSON.stringify({ id: "evt_1", type: "checkout.session.completed", data: { object: { id: link.id, client_reference_id: link.form.get("client_reference_id") } } });
    const browser = server.browser();
    const send = (raw: string, signature: string) => browser.send("/payments/stripe/webhook", { raw, headers: { "stripe-signature": signature } });

    assert.equal((await send(body, "")).status, 400);
    assert.equal((await send(body, sign(body, "another-secret", seconds()))).status, 400);
    assert.equal((await send(body, sign(body, hook, seconds() - 600))).status, 400, "an old notice is refused");
    assert.equal((await send(body, sign(`${body} `, hook, seconds()))).status, 400, "the body must be the one signed");

    // A true signature on an event that claims payment: Stripe is asked, and has not been paid.
    assert.equal((await send(body, sign(body, hook, seconds()))).status, 200);
    assert.equal((await booking(server, id)).pay, "due");

    const second = JSON.stringify({ id: "evt_2", type: "checkout.session.completed", data: { object: { id: link.id } } });
    gateway.pay(link.id);
    assert.equal((await send(second, sign(second, hook, seconds()))).status, 200);
    assert.equal((await booking(server, id)).pay, "paid");
    assert.ok((await send(second, sign(second, hook, seconds()))).body.includes("already handled"));
    assert.equal((await send("not json", sign("not json", hook, seconds()))).status, 400);
    // Razorpay's address is not open while Stripe is the service.
    assert.equal((await browser.send("/payments/razorpay/webhook", { raw: body })).status, 404);
  });

  test("the time given back also closes Stripe's page, so that nobody pays for what was given back", async () => {
    const { id, link } = await book(server, gateway);
    server.clock.now = NOW + 26 * MINUTE;
    await tick(server.app);
    assert.equal(link.status, "expired");
    assert.ok(gateway.log.some((c) => c.path.endsWith("/expire")));
    assert.deepEqual([(await booking(server, id)).status, (await booking(server, id)).pay], ["cancelled", "expired"]);
    assert.equal((await payments(server))[0]?.state, "lapsed");
  });

  test("paid at the last moment is still kept: Stripe refuses to close a page that was paid", async () => {
    const { id, link } = await book(server, gateway);
    gateway.pay(link.id);
    server.clock.now = NOW + 26 * MINUTE;
    await tick(server.app);
    assert.equal((await booking(server, id)).pay, "paid");
  });

  test("an amount that differs from what was asked is not accepted by itself", async () => {
    const { id, link } = await book(server, gateway);
    gateway.pay(link.id);
    link.amount = 100;
    await tick(server.app);
    assert.equal((await payments(server))[0]?.state, "attention");
    assert.equal((await booking(server, id)).pay, "due");
  });

  test("the visitor may give the time up before paying, and staff cancelling it also closes the page", async () => {
    const first = await book(server, gateway);
    const reply = await server.browser().send("/book/cancel", { form: { key: first.key, confirm: "yes", lang: language } });
    assert.equal(reply.status, 303);
    assert.deepEqual([(await booking(server, first.id)).status, (await booking(server, first.id)).pay], ["cancelled", "void"]);
    assert.equal(first.link.status, "expired");

    await reset(server);
    gateway.sessions.clear();
    const second = await book(server, gateway);
    const staff = await owner(server);
    assert.equal((await staff.send(`/admin/appointment-bookings/${second.id}/status`, { status: "cancelled" })).status, 303);
    assert.equal(second.link.status, "expired");
  });

  test("when Stripe cannot be used nothing stays booked, and no secret is shown", async () => {
    gateway.state.fail = 500;
    gateway.state.failText = `broken ${TEST_KEY}`;
    const reply = await server.browser().send("/book", { form: visitorForm });
    assert.equal(reply.status, 502);
    assert.ok(reply.body.includes(ui(language, "bookPayFailed")));
    assert.ok(!reply.body.includes(TEST_KEY));
    assert.deepEqual([(await booking(server)).status, (await booking(server)).pay], ["cancelled", "void"]);
  });

  test("a payment asked for through another service is left to a person after the service was changed", async () => {
    const { id } = await book(server, gateway);
    await server.db.run("UPDATE payments SET gateway = 'razorpay'");
    await tick(server.app);
    const [row] = await payments(server);
    assert.equal(row?.state, "attention");
    assert.ok(row?.note.includes("Razorpay") && row.note.includes("Stripe"));
    assert.equal((await booking(server, id)).pay, "due");
  });

  test("the screen names Stripe and its notice address, and shows no secret", async () => {
    await book(server, gateway);
    const page = await (await owner(server)).browser.send("/admin/payments");
    assert.ok(page.body.includes("Stripe, test mode: no real money"));
    assert.ok(page.body.includes(`${ORIGIN}/payments/stripe/webhook`));
    assert.ok(!page.body.includes(TEST_KEY) && !page.body.includes(hook));
  });
});

describe("Stripe settings", { skip }, () => {
  const modules = modulesOfSite();
  const read = (env: Record<string, string>) => account({ config: loadConfig({ PORT: "0", ...env }, modules, siteRoot) } as unknown as AppContext);
  const good = { PUBLIC_ORIGIN: ORIGIN, PAYMENT_GATEWAY: "stripe", STRIPE_SECRET_KEY: TEST_KEY };

  test("a wrong or unsafe setting stops the website at start", () => {
    assert.equal(read({ PAYMENT_GATEWAY: "stripe" }), null);
    assert.equal(read(good)?.live, false);
    assert.equal(read(good)?.gateway, "stripe");
    assert.throws(() => read({ ...good, PAYMENT_GATEWAY: "paypal" }), /razorpay or stripe/);
    assert.throws(() => read({ ...good, STRIPE_SECRET_KEY: "somekey" }), /sk_test/);
    assert.throws(() => read({ PAYMENT_GATEWAY: "stripe", STRIPE_SECRET_KEY: TEST_KEY }), /PUBLIC_ORIGIN/);
    assert.throws(() => read({ PUBLIC_ORIGIN: "http://127.0.0.1:4321", PAYMENT_GATEWAY: "stripe", STRIPE_SECRET_KEY: liveKey }), /https/);
    assert.equal(read({ ...good, STRIPE_SECRET_KEY: liveKey })?.live, true);
    assert.throws(() => read({ ...good, STRIPE_API_URL: "http://api.example.com" }), /https/);
    assert.throws(() => read({ ...good, PAYMENT_CURRENCY: "dollar" }), /three-letter/);
    // Razorpay's keys are ignored while Stripe is chosen.
    assert.equal(read({ ...good, RAZORPAY_KEY_ID: "rzp_test_abcDEF123456", RAZORPAY_KEY_SECRET: "x" })?.gateway, "stripe");
  });
});
