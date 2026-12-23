/**
 * Online store: the rules of selling, a cart kept by a private cookie, an order that takes its
 * pieces by one statement so that none is sold twice, the staff screens, the owner's settings and
 * online payment of the whole amount (against a stand-in of Razorpay on this computer: no real
 * account, key or money).
 */
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, test } from "node:test";
import { pick, ui } from "../../../i18n";
import { formatPrice, postalOk } from "../../../regions";
import { couponSchema, type SiteConfig, storeSchema } from "../../../schema";
import { canonicalChoice, choiceLabel, choiceList, splitOptions } from "../../../sections/catalogue";
import type { AppContext } from "../../app";
import { formatMoney } from "../../dates";
import { hasModule, password, siteConfig, startTestServer, type TestServer } from "../../testing/harness";
import { work as paymentsWork } from "../payments/engine";
import { fakeRazorpay, KEY_ID } from "../payments/fake-razorpay";
import { releaseUnpaid } from "./paying";
import { couponIssue, couponOf, deliveryOf, discountOf, issueOf, paise, waysOpen } from "./shop";
import { fileSetup, fingerprint, type LineRow, loadSetup, type OrderRow, refreshView } from "./store";

// The tests run on every website, so they speak its own main language.
const language: string = siteConfig().locales.default;
const { currency, country } = siteConfig().business;
/** Money as this website writes it; the tests run on websites of any country */
const cash = (amount: number) => formatPrice(amount, currency, language, country);
/** The "store outside India" tests read prices as English writes them */
const abroadLang = siteConfig().locales.list.includes("en") ? "en" : "";
const say = (key: Parameters<typeof ui>[1]): string => ui(language, key);
/** Staff screens write money in English */
const staffCash = (amount: number) => formatPrice(amount, currency, "en", country);
const postalSample = ["560001", "94105", "12345", "SW1A 1AA", "K1A 0B1", "10115"].find((code) => postalOk(country, code)) ?? "";
const catalogue = siteConfig().content.products as { id: string; name: unknown; options?: unknown; code?: string }[];
const skip = hasModule("online-store") ? (catalogue.length >= 2 ? false : "the catalogue has fewer than two products") : "this website has no online store";
const paying = hasModule("payments");

// A fixed moment: Thursday 3 December 2026, 10:00 in India.
const NOW = Date.parse("2026-12-03T04:30:00Z");
const MINUTE = 60_000;
const [first, second] = catalogue as [(typeof catalogue)[number], (typeof catalogue)[number]];
const A = first.id;
const B = second.id;
const choiceOf = (product: (typeof catalogue)[number]) => splitOptions(pick(product.options as never, language, language))[0] ?? "";

const rules = (change: Record<string, unknown> = {}) =>
  storeSchema.parse({
    products: [
      { id: A, price: 500 },
      { id: B, price: 1200 },
    ],
    deliveryCharge: 50,
    freeAbove: 2000,
    pickup: true,
    cod: true,
    online: false,
    maxQuantity: 5,
    policy: "Test policy: returns within seven days.",
    ...change,
  });

async function useRules(server: TestServer, change: Record<string, unknown> = {}) {
  await server.db.run("DELETE FROM store_setup");
  await server.db.run("INSERT INTO store_setup (created_at, base, setup) VALUES (?, ?, ?)", NOW, fingerprint(fileSetup(server.app)), JSON.stringify(rules(change)));
  await refreshView(server.app);
}

async function reset(server: TestServer, change: Record<string, unknown> = {}, stock: Record<string, number> = {}) {
  for (const table of ["rate_limits", "store_orders", "store_carts", "store_stock", "store_choice_stock", "store_coupon_use", "store_coupon_phone", "messages", ...(paying ? ["payments", "payment_events"] : [])]) await server.db.run(`DELETE FROM ${table}`);
  for (const [id, qty] of Object.entries(stock)) await server.db.run("INSERT INTO store_stock (product_id, qty, updated_at) VALUES (?, ?, ?)", id, qty, NOW);
  await useRules(server, change);
  server.clock.now = NOW;
}

const valid = { name: "Test Buyer", phone: "+91 00000 00001", email: "", address: "12 Test Street", city: "Testville", pincode: postalSample, method: "cod", note: "", consent: "yes", lang: language, company_url: "" };
const orders = (server: TestServer) => server.db.all<OrderRow>("SELECT * FROM store_orders ORDER BY id");
const linesOf = (server: TestServer, id: number) => server.db.all<LineRow>("SELECT * FROM store_order_lines WHERE order_id = ? ORDER BY id", id);
const keyOf = (location = "") => new URL(location, "http://x").searchParams.get("key") ?? "";
const stockOf = async (server: TestServer, id: string) => (await server.db.get<{ qty: number }>("SELECT qty FROM store_stock WHERE product_id = ?", id))?.qty;
const money = cash;

describe("the rules of selling", () => {
  test("delivery is charged unless the order is big enough, and collecting is free", () => {
    const store = rules();
    assert.equal(deliveryOf(store, paise(500), "cod"), paise(50));
    assert.equal(deliveryOf(store, paise(1999), "online"), paise(50));
    assert.equal(deliveryOf(store, paise(2000), "cod"), 0, "free from the set amount");
    assert.equal(deliveryOf(store, paise(100), "pickup"), 0);
    assert.equal(deliveryOf(rules({ freeAbove: 0 }), paise(100000), "cod"), paise(50), "never free when no amount is set");
    assert.equal(deliveryOf(rules({ deliveryCharge: 0 }), paise(10), "cod"), 0);
  });

  test("the ways open follow the business's choice, and online payment needs the payment account", () => {
    assert.deepEqual(waysOpen(rules(), false), ["cod", "pickup"]);
    assert.deepEqual(waysOpen(rules({ online: true }), false), ["cod", "pickup"], "no account on the server");
    assert.deepEqual(waysOpen(rules({ online: true }), true), ["online", "cod", "pickup"]);
    assert.deepEqual(waysOpen(rules({ cod: false, pickup: false, online: true }), true), ["online"]);
  });

  test("pieces ordered are checked against what is sold, the most per order and the stock", () => {
    const store = rules();
    const sale = store.products[0];
    assert.equal(issueOf(store, sale, null, 5), null, "not counted: only the most per order applies");
    assert.equal(issueOf(store, sale, null, 6), "many");
    assert.equal(issueOf(store, sale, 3, 3), null);
    assert.equal(issueOf(store, sale, 3, 4), "short");
    assert.equal(issueOf(store, sale, 0, 1), "short");
    assert.equal(issueOf(store, undefined, null, 1), "gone");
  });

  test("the settings must make sense", () => {
    const one = (change: Record<string, unknown>) => storeSchema.safeParse(change).success;
    assert.equal(one({}), true);
    assert.equal(storeSchema.parse({}).cod, true);
    assert.equal(one({ products: [{ id: "a", price: 0 }] }), false, "a product for sale has a price");
    assert.equal(one({ products: [{ id: "a", price: 5 }, { id: "a", price: 6 }] }), false, "listed twice");
    assert.equal(one({ products: [{ id: "a", price: 5.555 }] }), false, "at most two decimals");
    assert.equal(one({ products: [{ id: "a", price: 5.5 }] }), true, "cents are allowed");
    assert.equal(one({ products: [{ id: "a", price: 5, stock: -1 }] }), false);
    assert.equal(one({ cod: false, online: false, pickup: false }), false, "no way to pay or collect");
    assert.equal(one({ maxQuantity: 0 }), false);
    assert.equal(one({ holdMinutes: 5 }), false);
  });

  test("choices a business wrote are split by line or comma", () => {
    assert.deepEqual(splitOptions("Small, Medium\nLarge;  Medium"), ["Small", "Medium", "Large"]);
    assert.deepEqual(splitOptions(""), []);
  });
});

describe("ordering on the website", { skip }, () => {
  let site: TestServer;
  before(async () => {
    site = await startTestServer({ SHOP_ORDERS_PER_HOUR: "1000", SHOP_TOTAL_PER_HOUR: "10000", SHOP_MAX_OPEN_PER_PHONE: "50", SHOP_CARTS_PER_HOUR: "1000" });
  });
  after(() => site.close());
  beforeEach(() => reset(site));

  const add = (browser: ReturnType<TestServer["browser"]>, product = A, quantity = "1", extra: Record<string, string> = {}) => browser.send("/shop/add", { form: { product, quantity, option: choiceOf(catalogue.find((p) => p.id === product) ?? first), lang: language, ...extra } });
  async function buyer(items: [string, string][] = [[A, "1"]]) {
    const browser = site.browser();
    for (const [product, quantity] of items) assert.equal((await add(browser, product, quantity)).status, 303);
    return browser;
  }
  const checkout = (browser: ReturnType<TestServer["browser"]>, change: Record<string, string> = {}) => browser.send("/shop/checkout", { form: { ...valid, ...change } });
  async function ordered(change: Record<string, string> = {}, items?: [string, string][]) {
    const browser = await buyer(items);
    const reply = await checkout(browser, change);
    assert.equal(reply.status, 303, reply.body.slice(0, 300));
    return { browser, location: reply.headers.location as string };
  }

  test("the cart is kept by a private cookie and shows the shop's price, never the visitor's", async () => {
    const browser = site.browser();
    assert.ok((await browser.send(`/shop/cart?lang=${language}`)).body.includes(say("shopEmpty")));
    const reply = await add(browser, A, "2", { price: "1", total: "1" });
    assert.equal(reply.status, 303);
    assert.ok(String(reply.headers["set-cookie"]).includes("HttpOnly"));
    const cart = await browser.send(`/shop/cart?lang=${language}`);
    assert.ok(cart.body.includes(money(500)) && cart.body.includes(money(1000)), "the price of one and of two");
    assert.ok(cart.body.includes(`name="q0"`) && cart.body.includes(say("shopProceed")));
    assert.ok((await site.browser().send(`/shop/cart?lang=${language}`)).body.includes(say("shopEmpty")), "another visitor has another cart");
    const [stored] = await site.db.all<{ digest: string }>("SELECT digest FROM store_carts");
    assert.ok(!String(reply.headers["set-cookie"]).includes(stored?.digest ?? "x"), "only a fingerprint of the cookie is stored");
  });

  test("the guard against a form sent twice leaves the cart alone", async () => {
    const guarded = await startTestServer({ DUPLICATE_SECONDS: "15", SHOP_CARTS_PER_HOUR: "1000" });
    try {
      await reset(guarded, {});
      const put = (browser: ReturnType<TestServer["browser"]>) => browser.send("/shop/add", { form: { product: A, option: choiceOf(first as never), quantity: "1", lang: language } });
      const [one, other] = [guarded.browser(), guarded.browser()];
      const [mine, theirs] = [await put(one), await put(other)];
      assert.notEqual(String(theirs.headers["set-cookie"]), String(mine.headers["set-cookie"]), "another visitor gets an own cart");
      await put(one);
      await put(one);
      const quantities = await guarded.db.all<{ qty: number }>("SELECT qty FROM store_cart_lines ORDER BY qty");
      assert.deepEqual(quantities.map((l) => l.qty), [1, 3], "each press adds one more");
    } finally {
      await guarded.close();
    }
  });

  test("a product is added to the cart only as the shop sells it", async () => {
    const browser = site.browser();
    assert.equal((await add(browser, "nothing")).status, 404, "not in the shop");
    assert.equal((await add(browser, A, "0")).status, 400);
    assert.equal((await add(browser, A, "6")).status, 400, "five at most");
    assert.equal((await add(browser, A, "x")).status, 400);
    const withChoices = choiceOf(first as never) !== "";
    assert.equal((await add(browser, A, "1", { option: "no such choice" })).status, 400, withChoices ? "a choice that is not listed" : "the product has no choices");
    assert.equal((await site.db.all("SELECT * FROM store_cart_lines")).length, 0);
    await add(browser, A, "3");
    await add(browser, A, "4");
    const [line] = await site.db.all<{ qty: number }>("SELECT qty FROM store_cart_lines");
    assert.equal(line?.qty, 5, "the same product adds up to the most per order");
    await useRules(site, { products: [{ id: B, price: 1200 }] });
    assert.equal((await add(browser, A, "1")).status, 404, "A is no longer sold");
    const cart = await browser.send(`/shop/cart?lang=${language}`);
    assert.ok(!cart.body.includes(money(500)), "a product that is no longer sold is not shown");
  });

  test("numbers in the cart can be changed or removed", async () => {
    const browser = await buyer([[A, "1"], [B, "1"]]);
    const reply = await browser.send("/shop/update", { form: { lang: language, p0: A, o0: choiceOf(first as never), q0: "3", p1: B, o1: choiceOf(second as never), q1: "0" } });
    assert.equal(reply.status, 303);
    const lines = await site.db.all<{ product_id: string; qty: number }>("SELECT product_id, qty FROM store_cart_lines");
    assert.deepEqual(lines.map((l) => [l.product_id, l.qty]), [[A, 3]]);
    await browser.send("/shop/update", { form: { lang: language, p0: A, o0: choiceOf(first as never), q0: "99" } });
    assert.equal((await site.db.get<{ qty: number }>("SELECT qty FROM store_cart_lines"))?.qty, 5, "never above the most per order");
  });

  test("an order on cash on delivery takes the pieces, keeps the prices of that day and is seen through a private address", async () => {
    await reset(site, {}, { [A]: 10 });
    const { browser, location } = await ordered({ note: "Ring the bell" }, [[A, "2"]]);
    assert.ok(location.startsWith("/shop/order?key="));
    const [order] = await orders(site);
    assert.deepEqual([order?.status, order?.pay, order?.method, order?.subtotal, order?.delivery, order?.total], ["new", "", "cod", 100000, 5000, 105000]);
    assert.equal((await linesOf(site, order?.id as number)).map((l) => [l.product_id, l.qty, l.price]).join("|"), `${A},2,50000`);
    assert.equal(await stockOf(site, A), 8, "two pieces taken");
    assert.equal((await site.db.all("SELECT * FROM store_cart_lines")).length, 0, "the cart is emptied");
    const key = keyOf(location);
    assert.ok(!JSON.stringify(order).includes(key), "the address itself is not stored");
    const mine = await browser.send(`/shop/order?key=${key}&lang=${language}`);
    assert.equal(mine.status, 200);
    assert.ok(mine.body.includes(say("shopTitleNew")) && mine.body.includes("Test Buyer") && mine.body.includes(money(1050)) && mine.body.includes("12 Test Street"));
    assert.ok(mine.body.includes("Test policy"), "the shop's own words about returns");
    assert.ok(!mine.body.includes("Ring the bell"), "the note is for staff");
    assert.equal((await site.browser().send("/shop/order?key=wrong")).status, 404);
    // The shop's price later changing does not change an order that was made.
    await useRules(site, { products: [{ id: A, price: 900 }, { id: B, price: 1200 }] });
    assert.equal((await linesOf(site, order?.id as number))[0]?.price, 50000);
  });

  test("free delivery from the set amount, and collecting from the shop costs nothing", async () => {
    await ordered({}, [[B, "2"]]);
    await ordered({ method: "pickup", address: "", city: "", pincode: "", phone: "+91 00000 00002" }, [[A, "1"]]);
    const [big, pick] = await orders(site);
    assert.deepEqual([big?.subtotal, big?.delivery, big?.total], [240000, 0, 240000]);
    assert.deepEqual([pick?.method, pick?.delivery, pick?.total, pick?.address], ["pickup", 0, 50000, ""]);
  });

  test("an order needs a name, a phone, consent and, for delivery, a full address; and only the ways the shop offers", async () => {
    const browser = await buyer();
    const refused: Record<string, string>[] = [{ name: "" }, { phone: "abc" }, { consent: "" }, { address: "" }, { address: "x" }, { city: "" }, { pincode: "12" }, { pincode: "abcdef" }, { method: "online" }, { method: "nothing" }, { email: "not-an-email" }];
    for (const bad of refused) assert.equal((await checkout(browser, bad)).status, 400, JSON.stringify(bad));
    assert.equal((await orders(site)).length, 0);
    assert.equal((await checkout(browser, { company_url: "http://spam.example" })).status, 303, "an automatic form filler is turned away without an order");
    assert.equal((await orders(site)).length, 0);
    assert.equal((await checkout(browser, { method: "pickup", address: "", city: "", pincode: "" })).status, 303, "collecting needs no address");
    await useRules(site, { pickup: false });
    const other = await buyer();
    assert.equal((await checkout(other, { method: "pickup" })).status, 400, "the shop does not offer collecting");
  });

  test("an empty cart cannot be ordered, and a cart that cannot be filled goes back to the cart", async () => {
    const empty = site.browser();
    assert.equal((await checkout(empty)).status, 303);
    assert.equal((await orders(site)).length, 0);
    assert.ok(String((await empty.send("/shop/checkout")).headers.location).startsWith("/shop/cart"));
    await reset(site, {}, { [A]: 2 });
    const browser = await buyer([[A, "3"]]);
    const cart = await browser.send(`/shop/cart?lang=${language}`);
    assert.ok(cart.body.includes(say("shopNotEnough")) && !cart.body.includes(say("shopProceed")));
    assert.equal((await checkout(browser)).status, 303);
    assert.equal((await orders(site)).length, 0);
    assert.equal(await stockOf(site, A), 2, "nothing was taken");
  });

  test("a piece is never sold twice: ten buyers for three pieces leave exactly three orders", async () => {
    await reset(site, {}, { [A]: 3 });
    const buyers = await Promise.all(Array.from({ length: 10 }, () => buyer()));
    const replies = await Promise.all(buyers.map((browser, i) => checkout(browser, { phone: `+91 00000 01${String(i).padStart(3, "0")}` })));
    assert.equal((await orders(site)).length, 3);
    assert.equal(await stockOf(site, A), 0);
    assert.equal(replies.filter((r) => String(r.headers.location).startsWith("/shop/order")).length, 3);
    assert.equal(replies.filter((r) => String(r.headers.location).startsWith("/shop/cart")).length, 7, "the others are sent back to their cart");
  });

  test("an order with several products takes all of them or none", async () => {
    await reset(site, {}, { [A]: 5, [B]: 1 });
    const one = await buyer([[A, "2"], [B, "1"]]);
    const two = await buyer([[A, "2"], [B, "1"]]);
    const replies = await Promise.all([checkout(one), checkout(two, { phone: "+91 00000 00002" })]);
    assert.equal((await orders(site)).length, 1, "only one buyer can have the last piece of the second product");
    assert.equal(await stockOf(site, A), 3, "the pieces of the first product taken for the buyer who lost are given back");
    assert.equal(await stockOf(site, B), 0);
    assert.equal(replies.filter((r) => String(r.headers.location).startsWith("/shop/order")).length, 1);
  });

  test("a product that is not counted can always be ordered", async () => {
    await ordered({}, [[A, "5"]]);
    assert.equal(await stockOf(site, A), undefined);
    assert.equal((await orders(site)).length, 1);
  });

  test("a visitor may cancel an order that was not packed; the pieces go back", async () => {
    await reset(site, {}, { [A]: 4 });
    const { browser, location } = await ordered({}, [[A, "3"]]);
    assert.equal(await stockOf(site, A), 1);
    const key = keyOf(location);
    assert.equal((await browser.send("/shop/cancel", { form: { key, lang: language } })).status, 400, "the box must be ticked");
    assert.equal((await browser.send("/shop/cancel", { form: { key, confirm: "yes", lang: language } })).status, 303);
    assert.equal((await orders(site))[0]?.status, "cancelled");
    assert.equal(await stockOf(site, A), 4);
    assert.equal((await browser.send("/shop/cancel", { form: { key, confirm: "yes", lang: language } })).status, 409, "once only");
    assert.equal(await stockOf(site, A), 4, "the pieces are given back once");

    const second = await ordered({ phone: "+91 00000 00002" }, [[A, "1"]]);
    const staff = await site.signedIn("employee");
    const token = await staff.field("/admin/store-stock");
    const id = (await orders(site)).at(-1)?.id;
    assert.equal((await staff.send(`/admin/store-orders/${id}/status`, { form: { _csrf: token, action: "pack" } })).status, 303);
    assert.equal((await second.browser.send("/shop/cancel", { form: { key: keyOf(second.location), confirm: "yes", lang: language } })).status, 409, "packed orders are cancelled by the shop");
  });

  test("an address is not asked for again for the same phone beyond the limit of open orders", async () => {
    await useRules(site, {});
    const small = await startTestServer({ SHOP_ORDERS_PER_HOUR: "1000", SHOP_TOTAL_PER_HOUR: "10000", SHOP_MAX_OPEN_PER_PHONE: "2", SHOP_CARTS_PER_HOUR: "1000" });
    try {
      await reset(small);
      const place = async () => {
        const browser = small.browser();
        await browser.send("/shop/add", { form: { product: A, quantity: "1", option: choiceOf(first as never), lang: language } });
        return browser.send("/shop/checkout", { form: { ...valid } });
      };
      assert.equal((await place()).status, 303);
      assert.equal((await place()).status, 303);
      assert.equal((await place()).status, 429, "two open orders for this phone");
    } finally {
      await small.close();
    }
  });

  test("the product page shows the shop's price and sells it; a product with no pieces left shows as out of stock", async () => {
    await reset(site, {}, { [A]: 2 });
    const open = await site.browser().send(`/product/${A}/`);
    assert.equal(open.status, 200);
    assert.ok(open.body.includes(money(500)) && open.body.includes("shop/add"), "the shop's price and the add form are there");
    assert.ok(open.body.includes(say("shopAdd")));
    await ordered({}, [[A, "2"]]);
    const sold = await site.browser().send(`/product/${A}/`);
    assert.ok(sold.body.includes(say("wareOut")) && !sold.body.includes(say("shopAdd")), "sold out");
    const staff = await site.signedIn("manager");
    const token = await staff.field("/admin/store-stock");
    const version = await staff.field("/admin/store-stock", "version");
    assert.equal((await staff.send("/admin/store-stock", { form: { _csrf: token, version, [`s.${A}`]: "5", [`s.${B}`]: "" } })).status, 303);
    assert.equal(await stockOf(site, A), 5);
    assert.ok((await site.browser().send(`/product/${A}/`)).body.includes(say("shopAdd")), "back in stock");
  });
});

describe("staff and the owner", { skip }, () => {
  let site: TestServer;
  before(async () => {
    site = await startTestServer({ SHOP_ORDERS_PER_HOUR: "1000", SHOP_TOTAL_PER_HOUR: "10000", SHOP_MAX_OPEN_PER_PHONE: "50", SHOP_CARTS_PER_HOUR: "1000" });
  });
  after(() => site.close());
  beforeEach(() => reset(site, {}, { [A]: 10, [B]: 10 }));

  async function place(items: [string, string][] = [[A, "2"]], change: Record<string, string> = {}) {
    const browser = site.browser();
    for (const [product, quantity] of items) await browser.send("/shop/add", { form: { product, quantity, option: choiceOf(catalogue.find((p) => p.id === product) as never), lang: language } });
    const reply = await browser.send("/shop/checkout", { form: { ...valid, ...change } });
    assert.equal(reply.status, 303);
    return { browser, key: keyOf(reply.headers.location as string), id: ((await orders(site)).at(-1) as OrderRow).id };
  }

  test("staff see the orders, pack, send with a tracking number, and deliver; the customer sees it", async () => {
    const { browser, key, id } = await place();
    const staff = await site.signedIn("employee");
    const token = await staff.field("/admin/store-stock");
    const list = await staff.send("/admin/store-orders");
    assert.ok(list.body.includes(`/admin/store-orders/${id}`) && list.body.includes("Test Buyer"));
    for (const view of ["waiting", "shipped", "done", "cancelled", "all"]) assert.equal((await staff.send(`/admin/store-orders?view=${view}`)).status, 200, view);
    const detail = await staff.send(`/admin/store-orders/${id}`);
    assert.ok(detail.body.includes("12 Test Street") && detail.body.includes(staffCash(1050)));
    const act = (form: Record<string, string>) => staff.send(`/admin/store-orders/${id}/status`, { form: { _csrf: token, ...form } });
    assert.equal((await act({ action: "pack" })).status, 303);
    assert.equal((await act({ action: "pack" })).status, 409, "already packed");
    assert.equal((await act({ action: "ship", courier: "Test Couriers", tracking: "TC123" })).status, 303);
    const sent = (await orders(site))[0];
    assert.deepEqual([sent?.status, sent?.courier, sent?.tracking], ["shipped", "Test Couriers", "TC123"]);
    const mine = await browser.send(`/shop/order?key=${key}&lang=${language}`);
    assert.ok(mine.body.includes(say("shopTitleShipped")) && mine.body.includes("TC123"));
    assert.equal((await act({ action: "cancel" })).status, 409, "a sent order is not cancelled, it is returned");
    assert.equal((await act({ action: "deliver" })).status, 303);
    assert.equal((await orders(site))[0]?.status, "delivered");
    assert.equal(await stockOf(site, A), 8, "delivered goods stay out of stock");
    const events = await site.db.all<{ what: string }>("SELECT what FROM store_events WHERE order_id = ? ORDER BY id", id);
    assert.ok(events.some((e) => e.what.includes("packed")) && events.some((e) => e.what.includes("sent")));
  });

  test("a cancelled or returned order gives its pieces back once", async () => {
    const one = await place();
    const two = await place([[B, "4"]], { phone: "+91 00000 00002" });
    assert.deepEqual([await stockOf(site, A), await stockOf(site, B)], [8, 6]);
    const staff = await site.signedIn("manager");
    const token = await staff.field("/admin/store-stock");
    const act = (id: number, action: string) => staff.send(`/admin/store-orders/${id}/status`, { form: { _csrf: token, action } });
    assert.equal((await act(one.id, "cancel")).status, 303);
    assert.equal(await stockOf(site, A), 10);
    assert.equal((await act(one.id, "cancel")).status, 409);
    assert.equal(await stockOf(site, A), 10, "once only");
    assert.equal((await act(two.id, "return")).status, 409, "an order that was not sent is cancelled, not returned");
    assert.equal((await staff.send(`/admin/store-orders/${two.id}/status`, { form: { _csrf: token, action: "ship", courier: "", tracking: "" } })).status, 303, "courier details are optional");
    assert.equal((await act(two.id, "return")).status, 303);
    assert.equal(await stockOf(site, B), 10, "returned goods are back in stock");
    assert.equal((await act(two.id, "return")).status, 409);
  });

  test("the stock screen counts, stops counting, and refuses a form that is out of date", async () => {
    const staff = await site.signedIn("employee");
    const token = await staff.field("/admin/store-stock");
    const version = await staff.field("/admin/store-stock", "version");
    await place();
    const stale = await staff.send("/admin/store-stock", { form: { _csrf: token, version, [`s.${A}`]: "99", [`s.${B}`]: "10" } });
    assert.equal(stale.status, 409, "an order came in after the form was opened");
    assert.equal(await stockOf(site, A), 8);
    const fresh = await staff.field("/admin/store-stock", "version");
    assert.equal((await staff.send("/admin/store-stock", { form: { _csrf: token, version: fresh, [`s.${A}`]: "x", [`s.${B}`]: "10" } })).status, 400);
    assert.equal((await staff.send("/admin/store-stock", { form: { _csrf: token, version: fresh, [`s.${A}`]: "", [`s.${B}`]: "7" } })).status, 303);
    assert.equal(await stockOf(site, A), undefined, "not counted any more");
    assert.equal(await stockOf(site, B), 7);
  });

  test("only the right roles reach the settings and may delete", async () => {
    const employee = await site.signedIn("employee");
    assert.equal((await employee.send("/admin/store-orders")).status, 200);
    assert.equal((await employee.send("/admin/store-stock")).status, 200);
    assert.equal((await employee.send("/admin/store-setup")).status, 403);
    const { id } = await place();
    const token = await employee.field("/admin/store-stock");
    assert.equal((await employee.send(`/admin/store-orders/${id}/delete`, { form: { _csrf: token, confirm: "yes" } })).status, 403);
    assert.equal((await site.browser().send("/admin/store-orders")).status, 303, "signed-out visitors are sent to sign in");
    const owner = await site.signedIn("owner");
    const ownerToken = await owner.field("/admin/store-stock");
    assert.equal((await owner.send(`/admin/store-orders/${id}/delete`, { form: { _csrf: ownerToken } })).status, 400, "the box must be ticked");
    assert.equal((await owner.send(`/admin/store-orders/${id}/delete`, { form: { _csrf: ownerToken, confirm: "yes" } })).status, 303);
    assert.equal((await orders(site)).length, 0);
    assert.equal(await stockOf(site, A), 10, "an order deleted before it left the shop gives its pieces back");
  });

  test("the owner sets prices and delivery; the website follows, with a conflict check and a way back", async () => {
    const owner = await site.signedIn("manager");
    const token = await owner.field("/admin/store-setup");
    const version = await owner.field("/admin/store-setup", "version");
    const form = (change: Record<string, string> = {}) => ({ _csrf: token, version, deliveryCharge: "80", freeAbove: "0", maxQuantity: "4", cod: "yes", [`price.${A}`]: "650", [`price.${B}`]: "", ...change });
    assert.equal((await owner.send("/admin/store-setup", { form: form({ [`price.${A}`]: "0.555" }) })).status, 400, "at most two decimals");
    assert.equal((await owner.send("/admin/store-setup", { form: form({ cod: "", pickup: "" }) })).status, 400, "a way to pay is needed");
    assert.equal((await owner.send("/admin/store-setup", { form: form({ version: "old" }) })).status, 409);
    assert.equal((await owner.send("/admin/store-setup", { form: form() })).status, 303);
    const page = await site.browser().send(`/product/${A}/`);
    assert.ok(page.body.includes(money(650)), "the new price is on the product page");
    const hidden = await site.browser().send(`/product/${B}/`);
    assert.ok(!hidden.body.includes(say("shopAdd")), "a product with no price is not sold online");
    const { id } = await place();
    assert.equal((await orders(site)).find((o) => o.id === id)?.total, 2 * 65000 + 8000);
    const reset = await owner.send("/admin/store-setup/reset", { form: { _csrf: token, confirm: "yes" } });
    assert.equal(reset.status, 303);
    assert.equal((await site.db.all("SELECT * FROM store_setup")).length, 0);
  });
});

describe("paying for an order online", { skip: skip || (paying ? false : "this website takes no online payments") }, () => {
  const ORIGIN = "https://shop.example.com";
  let server: TestServer;
  let gateway: Awaited<ReturnType<typeof fakeRazorpay>>;
  const secret = password();
  const online = { online: true, cod: false, pickup: false };
  const tick = async (app: AppContext) => {
    await paymentsWork(app);
    await releaseUnpaid(app);
  };
  const order = async (change: Record<string, string> = {}, quantity = "2") => {
    const browser = server.browser();
    await browser.send("/shop/add", { form: { product: A, quantity, option: choiceOf(first as never), lang: language } });
    const reply = await browser.send("/shop/checkout", { form: { ...valid, method: "online", ...change } });
    assert.equal(reply.status, 303, reply.body.slice(0, 300));
    const link = gateway.last();
    return { browser, key: keyOf(reply.headers.location as string), back: new URL(link.body.callback_url).searchParams.get("t") ?? "", link, id: ((await orders(server)).at(-1) as OrderRow).id };
  };
  const row = async (id: number) => (await server.db.get<OrderRow>("SELECT * FROM store_orders WHERE id = ?", id)) as OrderRow;

  before(async () => {
    gateway = await fakeRazorpay(secret);
    server = await startTestServer({ SHOP_ORDERS_PER_HOUR: "1000", SHOP_TOTAL_PER_HOUR: "10000", SHOP_MAX_OPEN_PER_PHONE: "50", SHOP_CARTS_PER_HOUR: "1000", PUBLIC_ORIGIN: ORIGIN, RAZORPAY_KEY_ID: KEY_ID, RAZORPAY_KEY_SECRET: secret, RAZORPAY_API_URL: gateway.url, PAYMENT_CURRENCY: currency });
  });
  after(async () => {
    await server.close();
    await gateway.close();
  });
  beforeEach(async () => {
    await reset(server, online, { [A]: 3 });
    gateway.links.clear();
    gateway.log.length = 0;
    gateway.state.fail = 0;
  });

  test("the whole amount is asked for, the pieces are kept meanwhile, and nobody else can take them", async () => {
    const { id, key, link } = await order();
    assert.equal(link.body.amount, 100000 + 5000, "two pieces and the delivery");
    assert.equal(link.body.expire_by, Math.ceil((NOW + 35 * MINUTE) / 1000), "30 minutes kept plus 5 minutes grace");
    const holding = await row(id);
    assert.deepEqual([holding.status, holding.pay, holding.hold_until], ["awaiting", "due", NOW + 35 * MINUTE]);
    assert.equal(await stockOf(server, A), 1, "two of three pieces are kept");
    const mine = await server.browser().send(`/shop/order?key=${key}&lang=${language}`);
    assert.ok(mine.body.includes(`href="https://rzp.example/${link.id}"`) && mine.body.includes(money(1050)) && mine.body.includes(say("shopTitleDue")));
    const other = server.browser();
    await other.send("/shop/add", { form: { product: A, quantity: "2", option: choiceOf(first as never), lang: language } });
    assert.ok(String((await other.send("/shop/checkout", { form: { ...valid, method: "online", phone: "+91 00000 00002" } })).headers.location).startsWith("/shop/cart"), "only one piece is left");
  });

  test("paid: the payment service says so, the visitor returns, and the order goes ahead", async () => {
    const { id, key, link, back } = await order();
    gateway.pay(link.id);
    const returned = await server.browser().send(`/pay/return?t=${back}`);
    assert.equal(returned.status, 303);
    assert.ok(returned.headers.location?.startsWith("/shop/order?key="));
    const kept = await row(id);
    assert.deepEqual([kept.status, kept.pay, kept.hold_until], ["new", "paid", 0]);
    assert.notEqual(keyOf(returned.headers.location), key, "a new private address, made now");
    const page = await server.browser().send(`/shop/order?key=${keyOf(returned.headers.location)}&lang=${language}`);
    assert.ok(page.body.includes(say("shopPaidOnline")) && !page.body.includes("rzp.example"));
    assert.equal(await stockOf(server, A), 1);
  });

  test("what the visitor's browser says is not believed, and an order unpaid in time gives its pieces back", async () => {
    const { id, back, link } = await order();
    assert.equal((await server.browser().send(`/pay/return?t=${back}&status=paid`)).status, 303);
    assert.deepEqual([(await row(id)).status, (await row(id)).pay], ["awaiting", "due"], "the service was asked and said it is not paid");
    server.clock.now = NOW + 36 * MINUTE;
    await tick(server.app);
    assert.deepEqual([(await row(id)).status, (await row(id)).pay], ["cancelled", "expired"]);
    assert.equal(gateway.links.get(link.id)?.status, "cancelled");
    assert.equal(await stockOf(server, A), 3);
    assert.deepEqual(await server.db.all("SELECT * FROM messages WHERE source = 'online-store'"), []);
  });

  test("a discount code lowers the amount asked for online, is given back when unpaid in time, and kept for a late payment", async () => {
    const coupons = [{ code: "WELCOME10", kind: "percent", value: 10, minOrder: 500, oncePerPhone: true, maxUses: 1 }];
    await reset(server, { ...online, coupons }, { [A]: 6 });
    const uses = async () => (await server.db.get<{ used: number }>("SELECT used FROM store_coupon_use WHERE code = 'WELCOME10'"))?.used ?? 0;
    const buy = async (phone: string) => {
      const browser = server.browser();
      await browser.send("/shop/add", { form: { product: A, quantity: "2", option: choiceOf(first as never), lang: language } });
      await browser.send("/shop/coupon", { form: { code: "welcome10", lang: language } });
      const reply = await browser.send("/shop/checkout", { form: { ...valid, method: "online", phone } });
      return { reply, link: gateway.last(), back: new URL(gateway.last()?.body.callback_url ?? "http://x/?t=").searchParams.get("t") ?? "" };
    };
    const one = await buy("+91 00000 00001");
    assert.equal(one.reply.status, 303, one.reply.body.slice(0, 300));
    assert.equal(one.link.body.amount, 100000 - 10000 + 5000, "two pieces, less the discount, and the delivery");
    assert.equal(await uses(), 1);
    const id = ((await orders(server)).at(-1) as OrderRow).id;
    assert.equal((await row(id)).discount, 10000);
    // The only use is held by this order, so nobody else can have the code meanwhile.
    const blocked = await buy("+91 00000 00002");
    assert.ok(String(blocked.reply.headers.location).includes("coupon=used"), String(blocked.reply.headers.location));
    server.clock.now = NOW + 36 * MINUTE;
    await tick(server.app);
    assert.equal((await row(id)).status, "cancelled");
    assert.equal(await uses(), 0, "given back with the pieces");
    // Paid after that: the pieces are still there, so the order revives and counts the code again.
    gateway.pay(one.link.id);
    await server.browser().send(`/pay/return?t=${one.back}`);
    assert.deepEqual([(await row(id)).status, (await row(id)).pay], ["new", "paid"]);
    assert.equal(await uses(), 1, "the paid order has its code");
    assert.equal((await row(id)).total, 95000);
  });

  test("paid just after the pieces were released: kept if they are still there, otherwise a person decides", async () => {
    const first = await order();
    server.clock.now = NOW + 36 * MINUTE;
    await tick(server.app);
    gateway.pay(first.link.id);
    await server.browser().send(`/pay/return?t=${first.back}`);
    assert.deepEqual([(await row(first.id)).status, (await row(first.id)).pay], ["new", "paid"]);
    assert.equal(await stockOf(server, A), 1, "taken again for the late payment");

    await reset(server, online, { [A]: 3 });
    gateway.links.clear();
    const late = await order();
    server.clock.now = NOW + 36 * MINUTE;
    await tick(server.app);
    const taker = server.browser();
    await taker.send("/shop/add", { form: { product: A, quantity: "3", option: choiceOf(catalogue[0] as never), lang: language } });
    assert.equal((await taker.send("/shop/checkout", { form: { ...valid, method: "online", phone: "+91 00000 00002" } })).status, 303, "somebody took the pieces");
    gateway.pay(late.link.id);
    await server.browser().send(`/pay/return?t=${late.back}`);
    assert.equal((await row(late.id)).status, "cancelled");
    const [payment] = await server.db.all<{ state: string }>("SELECT state FROM payments WHERE ref = ? AND source = 'online-store'", late.id);
    assert.equal(payment?.state, "attention");
  });

  test("the visitor may give the order up before paying; staff cannot mark a waiting order as sent", async () => {
    const { id, key, link } = await order();
    const staff = await server.signedIn("owner");
    const token = await staff.field("/admin/store-stock");
    assert.equal((await staff.send(`/admin/store-orders/${id}/status`, { form: { _csrf: token, action: "pack" } })).status, 409);
    assert.equal((await server.browser().send("/shop/cancel", { form: { key, confirm: "yes", lang: language } })).status, 303);
    assert.deepEqual([(await row(id)).status, (await row(id)).pay], ["cancelled", "void"]);
    assert.equal(gateway.links.get(link.id)?.status, "cancelled");
    assert.equal(await stockOf(server, A), 3);
  });

  test("a payment service that cannot be reached places no order and shows no secret", async () => {
    gateway.state.fail = 500;
    gateway.state.failText = `broken ${secret}`;
    const browser = server.browser();
    await browser.send("/shop/add", { form: { product: A, quantity: "1", option: choiceOf(first as never), lang: language } });
    const reply = await browser.send("/shop/checkout", { form: { ...valid, method: "online" } });
    assert.equal(reply.status, 502);
    assert.ok(!reply.body.includes(secret));
    assert.equal((await orders(server))[0]?.pay, "void");
    assert.equal(await stockOf(server, A), 3, "the pieces were given back");
    assert.ok((await browser.send(`/shop/cart?lang=${language}`)).body.includes("name=\"q0\""), "the cart is still there to try again");
  });
});

describe("choices in two languages", () => {
  const two = { locales: { default: "en", list: ["en", "hi"] } } as never;
  const shirt = { id: "shirt", options: { en: "Red, Green", hi: "लाल, हरा" } } as never;

  test("a choice means one thing in every language: it is kept as the first language names it", () => {
    assert.deepEqual(choiceList(two, shirt, "hi"), [
      { value: "Red", label: "लाल" },
      { value: "Green", label: "हरा" },
    ]);
    assert.equal(canonicalChoice(two, shirt, "लाल"), "Red", "words of the other language are accepted");
    assert.equal(canonicalChoice(two, shirt, "Red"), "Red");
    assert.equal(canonicalChoice(two, shirt, "Pink"), null);
    assert.equal(choiceLabel(two, shirt, "Green", "hi"), "हरा");
    assert.equal(choiceLabel(two, shirt, "Green", "en"), "Green");
    assert.equal(choiceLabel(two, undefined, "Green", "hi"), "Green", "a product that is gone: as ordered");
  });

  test("a choice may be named with a price and a count of its own, but not twice", () => {
    const one = (choices: unknown[]) => storeSchema.safeParse({ products: [{ id: "a", price: 5, choices }] }).success;
    assert.equal(one([{ option: "Red", price: 6 }, { option: "Green" }]), true);
    assert.equal(one([{ option: "Red" }, { option: "Red" }]), false, "listed twice");
    assert.equal(one([{ option: "Red", price: 0 }]), false, "a price is a whole number of rupees from 1");
    assert.equal(one([{ option: "Red", stock: -1 }]), false);
    assert.equal(one([{ option: "" }]), false);
  });
});

describe("choices with a price and a count of their own", { skip }, () => {
  let site: TestServer;
  const withChoices = (shown: SiteConfig): SiteConfig => ({ ...shown, content: { ...shown.content, products: shown.content.products.map((p) => (p.id === A ? { ...p, options: "Red, Green, Blue" } : p)) } });
  before(async () => {
    site = await startTestServer({ SHOP_ORDERS_PER_HOUR: "1000", SHOP_TOTAL_PER_HOUR: "10000", SHOP_MAX_OPEN_PER_PHONE: "50", SHOP_CARTS_PER_HOUR: "1000" });
    // The catalogue of this test: A has three choices. Red costs more; Green and Blue cost what A costs.
    site.app.website.overlays.unshift(withChoices);
    site.app.website.refresh();
  });
  after(async () => {
    site.app.website.overlays.splice(site.app.website.overlays.indexOf(withChoices), 1);
    await site.close();
  });

  /** A costs 500 and has 10 pieces; Red costs 600 and has 2 pieces of its own. */
  async function begin(red: number | null = 2, product: number | null = 10) {
    await reset(site, { products: [{ id: A, price: 500, choices: [{ option: "Red", price: 600 }] }, { id: B, price: 1200 }] }, product === null ? {} : { [A]: product });
    await site.db.run("DELETE FROM store_choice_stock");
    if (red !== null) await site.db.run("INSERT INTO store_choice_stock (product_id, option, qty, updated_at) VALUES (?, 'Red', ?, ?)", A, red, NOW);
    await refreshView(site.app);
  }
  const redLeft = async () => (await site.db.get<{ qty: number }>("SELECT qty FROM store_choice_stock WHERE product_id = ? AND option = 'Red'", A))?.qty;
  const buy = async (items: [string, string][], change: Record<string, string> = {}) => {
    const browser = site.browser();
    for (const [option, quantity] of items) assert.equal((await browser.send("/shop/add", { form: { product: A, quantity, option, lang: language } })).status, 303);
    return { browser, reply: await browser.send("/shop/checkout", { form: { ...valid, ...change } }) };
  };
  const placed = (reply: { headers: Record<string, unknown> }) => String(reply.headers.location).startsWith("/shop/order");

  test("each choice is priced as the shop says, and the order keeps those prices", async () => {
    await begin();
    const { browser, reply } = await buy([["Red", "1"], ["Blue", "2"]]);
    assert.ok(placed(reply));
    const [order] = await orders(site);
    const lines = await linesOf(site, (order as OrderRow).id);
    assert.deepEqual(lines.map((l) => [l.option, l.price, l.source]), [["Red", 60000, "choice"], ["Blue", 50000, "product"]]);
    assert.equal((order as OrderRow).subtotal, 60000 + 2 * 50000);
    assert.ok(browser);
  });

  test("a choice in the words of another language is the same choice", async () => {
    await begin();
    const browser = site.browser();
    assert.equal((await browser.send("/shop/add", { form: { product: A, quantity: "1", option: "Purple", lang: language } })).status, 400, "not one of the choices");
    assert.equal((await browser.send("/shop/add", { form: { product: A, quantity: "1", option: "Red", lang: language } })).status, 303);
    assert.equal((await browser.send("/shop/add", { form: { product: A, quantity: "1", option: "Red", lang: language } })).status, 303);
    const rows = await site.db.all<{ option: string; qty: number }>("SELECT option, qty FROM store_cart_lines");
    assert.deepEqual(rows, [{ option: "Red", qty: 2 }], "one line");
  });

  test("a choice with a count of its own is taken from it; the others share the product's count", async () => {
    await begin(2, 10);
    assert.ok(placed((await buy([["Red", "2"]])).reply));
    assert.equal(await redLeft(), 0);
    assert.equal(await stockOf(site, A), 10, "the product's pieces are not touched");
    const gone = await buy([["Red", "1"]], { phone: "+91 00000 00002" });
    assert.ok(!placed(gone.reply), "no Red is left, though the product still has pieces");
    assert.ok(String(gone.reply.headers.location).startsWith("/shop/cart"));
    assert.ok(placed((await buy([["Blue", "3"], ["Green", "2"]], { phone: "+91 00000 00003" })).reply));
    assert.equal(await stockOf(site, A), 5, "Green and Blue share the product's count");
    assert.equal((await orders(site)).length, 2);
  });

  test("a piece of a choice is never sold twice: six buyers for the last Red leave exactly one order", async () => {
    await begin(1, 10);
    const carts = await Promise.all(
      Array.from({ length: 6 }, async () => {
        const browser = site.browser();
        await browser.send("/shop/add", { form: { product: A, quantity: "1", option: "Red", lang: language } });
        return browser;
      }),
    );
    const replies = await Promise.all(carts.map((browser, i) => browser.send("/shop/checkout", { form: { ...valid, phone: `+91 00000 02${String(i).padStart(3, "0")}` } })));
    assert.equal(replies.filter(placed).length, 1);
    assert.equal((await orders(site)).length, 1);
    assert.equal(await redLeft(), 0);
  });

  test("a cancelled order gives its pieces back to the count they came from, once, even if the staff changed what they count", async () => {
    await begin(5, 10);
    const red = await buy([["Red", "2"]]);
    const redKey = keyOf(red.reply.headers.location as string);
    const blue = await buy([["Blue", "3"]], { phone: "+91 00000 00004" });
    const blueKey = keyOf(blue.reply.headers.location as string);
    assert.equal(await redLeft(), 3);
    assert.equal(await stockOf(site, A), 7);
    // The staff stop counting Red while its order is open.
    await site.db.run("DELETE FROM store_choice_stock");
    assert.equal((await red.browser.send("/shop/cancel", { form: { key: redKey, confirm: "yes", lang: language } })).status, 303);
    assert.equal(await stockOf(site, A), 7, "Red's pieces do not go to the product's count");
    assert.equal(await redLeft(), undefined);
    assert.equal((await blue.browser.send("/shop/cancel", { form: { key: blueKey, confirm: "yes", lang: language } })).status, 303);
    assert.equal(await stockOf(site, A), 10, "Blue's pieces go back to the product's count");
    assert.equal((await blue.browser.send("/shop/cancel", { form: { key: blueKey, confirm: "yes", lang: language } })).status, 409);
    assert.equal(await stockOf(site, A), 10, "once only");
  });

  test("the product page shows the lowest price, each choice with its price, and a choice that is out of stock cannot be chosen", async () => {
    await begin(2, 10);
    const page = (await site.browser().send(`/product/${A}/`)).body;
    assert.ok(page.includes(say("shopFromPrice").replace("{price}", formatMoney(50000, currency, language, country))), "from the lowest price");
    assert.ok(page.includes(`value="Red"`) && page.includes(cash(600)), "Red shows its price");
    assert.ok(!/value="Red"[^>]*disabled/.test(page), "Red is in stock");
    await site.db.run("UPDATE store_choice_stock SET qty = 0");
    await refreshView(site.app);
    const some = (await site.browser().send(`/product/${A}/`)).body;
    assert.ok(/value="Red"[^>]*disabled/.test(some), "Red is out");
    assert.ok(!/value="Blue"[^>]*disabled/.test(some) && some.includes(say("shopAdd")), "the others can still be bought");
    await site.db.run("UPDATE store_stock SET qty = 0");
    await refreshView(site.app);
    const none = (await site.browser().send(`/product/${A}/`)).body;
    assert.ok(none.includes(say("wareOut")) && !none.includes(say("shopAdd")), "every choice is out, so the product is");
  });

  test("the stock screen counts each choice, and the setup screen prices each choice", async () => {
    await begin(2, 10);
    const staff = await site.signedIn("manager");
    const token = await staff.field("/admin/store-stock");
    const version = await staff.field("/admin/store-stock", "version");
    const screen = await staff.send("/admin/store-stock");
    assert.ok(screen.body.includes(`name="c.${A}.Red"`) && screen.body.includes(`name="c.${A}.Blue"`), "a box for each choice");
    const form = (change: Record<string, string> = {}) => ({ _csrf: token, version, [`s.${A}`]: "10", [`s.${B}`]: "", [`c.${A}.Red`]: "7", [`c.${A}.Green`]: "", [`c.${A}.Blue`]: "1", ...change });
    assert.equal((await staff.send("/admin/store-stock", { form: form({ [`c.${A}.Red`]: "x" }) })).status, 400);
    assert.equal((await staff.send("/admin/store-stock", { form: form() })).status, 303);
    assert.equal(await redLeft(), 7);
    const blue = await site.db.get<{ qty: number }>("SELECT qty FROM store_choice_stock WHERE product_id = ? AND option = 'Blue'", A);
    assert.equal(blue?.qty, 1);
    assert.equal((await site.db.all("SELECT * FROM store_choice_stock WHERE option = 'Green'")).length, 0, "an empty box shares the product's count");

    const setupToken = await staff.field("/admin/store-setup");
    const setupVersion = await staff.field("/admin/store-setup", "version");
    const setup = (change: Record<string, string> = {}) => ({ _csrf: setupToken, version: setupVersion, deliveryCharge: "50", freeAbove: "0", maxQuantity: "5", cod: "yes", [`price.${A}`]: "500", [`price.${B}`]: "", [`cprice.${A}.Red`]: "650", [`cprice.${A}.Green`]: "", ...change });
    assert.equal((await staff.send("/admin/store-setup", { form: setup({ [`cprice.${A}.Red`]: "0.555" }) })).status, 400, "at most two decimals");
    assert.equal((await staff.send("/admin/store-setup", { form: setup() })).status, 303);
    const { setup: saved } = await loadSetup(site.app);
    assert.deepEqual(saved.products.find((p) => p.id === A)?.choices, [{ option: "Red", price: 650, stock: null }]);
    const { browser, reply } = await buy([["Red", "1"], ["Green", "1"]]);
    assert.ok(placed(reply) && browser);
    assert.deepEqual((await linesOf(site, ((await orders(site)).at(-1) as OrderRow).id)).map((l) => l.price), [65000, 50000]);
  });
});

describe("the rules of discount codes", () => {
  const code = (change: Record<string, unknown> = {}) => couponSchema.parse({ code: "welcome10", kind: "percent", value: 10, ...change });
  const store = () => rules({ coupons: [code(), code({ code: "OFF-100", kind: "amount", value: 100, active: false })] });

  test("a code is found however it is typed, and a switched-off code is not found", () => {
    assert.equal(couponOf(store(), " welcome10 ")?.code, "WELCOME10");
    assert.equal(couponOf(store(), "off-100"), undefined, "switched off");
    assert.equal(couponOf(store(), "nothing"), undefined);
    assert.equal(couponOf(store(), "  "), undefined);
  });

  test("a code has its days and its smallest order", () => {
    const c = code({ from: "2026-12-05", to: "2026-12-10", minOrder: 500 });
    assert.equal(couponIssue(undefined, 0, "2026-12-06"), "unknown");
    assert.equal(couponIssue(c, paise(900), "2026-12-04"), "early");
    assert.equal(couponIssue(c, paise(900), "2026-12-11"), "expired");
    assert.equal(couponIssue(c, paise(499), "2026-12-06"), "minimum");
    assert.equal(couponIssue(c, paise(500), "2026-12-05"), null, "the first day counts");
    assert.equal(couponIssue(c, paise(500), "2026-12-10"), null, "the last day counts");
  });

  test("the discount is a share or an amount, limited, and never takes the whole bill", () => {
    assert.equal(discountOf(code(), paise(999)), 9990, "ten percent, rounded down to a paisa");
    assert.equal(discountOf(code({ value: 15 }), 1999), 299, "rounded down");
    assert.equal(discountOf(code({ maxDiscount: 60 }), paise(1000)), paise(60), "limited");
    assert.equal(discountOf(code({ kind: "amount", value: 100, maxDiscount: 10 }), paise(1000)), paise(100), "the limit is for a percent");
    assert.equal(discountOf(code({ kind: "amount", value: 5000 }), paise(300)), paise(300) - 100, "one rupee is always paid");
    assert.equal(discountOf(code({ kind: "amount", value: 5000 }), 100), 0);
  });

  test("the settings refuse a code that makes no sense", () => {
    const one = (change: Record<string, unknown>) => couponSchema.safeParse({ code: "SAVE5", kind: "percent", value: 5, ...change }).success;
    assert.equal(one({}), true);
    assert.equal(one({ code: "ab" }), false, "too short");
    assert.equal(one({ code: "has space" }), false);
    assert.equal(one({ value: 0 }), false);
    assert.equal(one({ value: 95 }), false, "a percent is up to 90");
    assert.equal(one({ kind: "amount", value: 95 }), true, "rupees are not limited to 90");
    assert.equal(one({ from: "2026-12-10", to: "2026-12-01" }), false, "ends before it starts");
    assert.equal(one({ from: "tomorrow" }), false);
    assert.equal(one({ minOrder: -1 }), false);
    assert.equal(storeSchema.safeParse({ coupons: [code(), code()] }).success, false, "listed twice");
  });
});

describe("discount codes on the website", { skip }, () => {
  let site: TestServer;
  before(async () => {
    site = await startTestServer({ SHOP_ORDERS_PER_HOUR: "1000", SHOP_TOTAL_PER_HOUR: "10000", SHOP_MAX_OPEN_PER_PHONE: "50", SHOP_CARTS_PER_HOUR: "1000" });
  });
  after(() => site.close());

  const WELCOME = { code: "WELCOME10", kind: "percent", value: 10, minOrder: 500, maxDiscount: 0, maxUses: 0, oncePerPhone: false };
  const begin = (coupons: Record<string, unknown>[] = [WELCOME], change: Record<string, unknown> = {}) => reset(site, { coupons, ...change });
  const usesOf = async (code = "WELCOME10") => (await site.db.get<{ used: number }>("SELECT used FROM store_coupon_use WHERE code = ?", code))?.used ?? 0;
  const phones = (code = "WELCOME10") => site.db.all<{ phone_key: string }>("SELECT phone_key FROM store_coupon_phone WHERE code = ?", code);
  async function cart(items: [string, string][], typed = "WELCOME10") {
    const browser = site.browser();
    for (const [product, quantity] of items) assert.equal((await browser.send("/shop/add", { form: { product, quantity, option: choiceOf(catalogue.find((p) => p.id === product) ?? first), lang: language } })).status, 303);
    const applied = typed ? await browser.send("/shop/coupon", { form: { code: typed, lang: language } }) : undefined;
    return { browser, applied };
  }
  const place = (browser: ReturnType<TestServer["browser"]>, change: Record<string, string> = {}) => browser.send("/shop/checkout", { form: { ...valid, ...change } });
  const placed = (reply: { headers: Record<string, unknown> }) => String(reply.headers.location).startsWith("/shop/order");

  test("a code is held in the cart, shown with its discount, and taken off with one button", async () => {
    await begin();
    const { browser, applied } = await cart([[A, "2"]], " welcome10 ");
    assert.equal(applied?.status, 303);
    const page = (await browser.send(`/shop/cart?lang=${language}`)).body;
    assert.ok(page.includes("WELCOME10") && page.includes(say("shopDiscount")) && page.includes(`−${cash(100)}`), page.slice(0, 200));
    assert.equal((await browser.send("/shop/coupon", { form: { remove: "yes", lang: language } })).status, 303);
    const after = (await browser.send(`/shop/cart?lang=${language}`)).body;
    assert.ok(!after.includes(`−${cash(100)}`) && !after.includes("WELCOME10</strong>"));
    const unknown = await browser.send("/shop/coupon", { form: { code: "NOPE", lang: language } });
    assert.ok(String(unknown.headers.location).includes("coupon=unknown"));
    const said = (await browser.send(String(unknown.headers.location))).body;
    assert.ok(said.includes(say("shopCouponUnknown")));
  });

  test("a switched-off code looks like one that does not exist, and a cart under the smallest order says so", async () => {
    await begin([{ ...WELCOME, active: false }]);
    const off = await cart([[A, "2"]]);
    assert.ok(String(off.applied?.headers.location).includes("coupon=unknown"));
    await begin();
    const exact = await cart([[A, "1"]]);
    assert.ok((await exact.browser.send(`/shop/cart?lang=${language}`)).body.includes(`−${cash(50)}`), "500 is the smallest order, and one piece of A is exactly 500");
    await begin([{ ...WELCOME, minOrder: 600 }]);
    const under = await cart([[A, "1"]]);
    const cartPage = (await under.browser.send(`/shop/cart?lang=${language}`)).body;
    assert.ok(cartPage.includes(say("shopCouponMinimum").replace("{amount}", cash(600))), "the smallest order is told");
    const back = await place(under.browser);
    assert.ok(String(back.headers.location).startsWith("/shop/cart"), "checkout is not open with a code that cannot be used");
    assert.equal((await orders(site)).length, 0);
  });

  test("the order keeps the code and the discount; delivery is judged on what is paid for the goods", async () => {
    await begin();
    const two = await cart([[A, "2"]]);
    const reply = await place(two.browser);
    assert.ok(placed(reply), String(reply.headers.location));
    const [order] = (await orders(site)) as [OrderRow];
    assert.deepEqual([order.coupon, order.subtotal, order.discount, order.delivery, order.total], ["WELCOME10", 100000, 10000, 5000, 95000]);
    assert.equal(await usesOf(), 1);
    const page = (await two.browser.send(`${String(reply.headers.location)}&lang=${language}`)).body;
    assert.ok(page.includes("WELCOME10") && page.includes(`−${cash(100)}`) && page.includes(money(950)));
    // Goods of 2200 are delivered free, but with 20 percent off they are 1760, and delivery is charged.
    await begin([{ ...WELCOME, value: 20 }]);
    const big = await cart([[A, "2"], [B, "1"]]);
    const bigReply = await place(big.browser, { phone: "+91 00000 00002" });
    assert.ok(placed(bigReply));
    const bigOrder = (await orders(site)).at(-1) as OrderRow;
    assert.deepEqual([bigOrder.subtotal, bigOrder.discount, bigOrder.delivery, bigOrder.total], [220000, 44000, 5000, 181000]);
    await begin();
    const free = await cart([[A, "2"], [B, "1"]], "");
    assert.ok(placed(await place(free.browser, { phone: "+91 00000 00003" })));
    assert.equal(((await orders(site)).at(-1) as OrderRow).delivery, 0, "without the code the same goods are delivered free");
  });

  test("a code with a limit of orders is never used more often: six buyers for the last use leave one order", async () => {
    await begin([{ ...WELCOME, maxUses: 1 }]);
    const buyers = await Promise.all(Array.from({ length: 6 }, () => cart([[A, "2"]])));
    const replies = await Promise.all(buyers.map(({ browser }, i) => place(browser, { phone: `+91 00000 03${String(i).padStart(3, "0")}` })));
    assert.equal(replies.filter(placed).length, 1, "one order is placed");
    assert.equal(await usesOf(), 1);
    const rows = await orders(site);
    assert.equal(rows.length, 1);
    assert.equal(rows[0]?.discount, 10000);
    const refused = replies.find((r) => !placed(r));
    assert.ok(String(refused?.headers.location).startsWith("/shop/cart") && String(refused?.headers.location).includes("coupon=used"));
  });

  test("a code for one order per phone number is used once for each number, however it is written", async () => {
    await begin([{ ...WELCOME, oncePerPhone: true }]);
    assert.ok(placed(await place((await cart([[A, "2"]])).browser, { phone: "+91 98765 43210" })));
    const again = await place((await cart([[A, "2"]])).browser, { phone: "098765-43210" });
    assert.ok(String(again.headers.location).includes("coupon=phone"), String(again.headers.location));
    assert.equal(await usesOf(), 1, "the refused order used nothing");
    assert.equal((await orders(site)).length, 1);
    assert.ok(placed(await place((await cart([[A, "2"]])).browser, { phone: "+91 98765 43211" })), "another number may use it");
    await begin([{ ...WELCOME, oncePerPhone: false }]);
    assert.ok(placed(await place((await cart([[A, "2"]])).browser, { phone: "+91 98765 43210" })));
    assert.ok(placed(await place((await cart([[A, "2"]])).browser, { phone: "+91 98765 43210" })), "this code lets one phone use it again");
    assert.equal(await usesOf(), 2);
  });

  test("a cancelled order gives its use back once, and the phone number may use the code again", async () => {
    await begin([{ ...WELCOME, oncePerPhone: true, maxUses: 1 }]);
    const one = await cart([[A, "2"]]);
    const reply = await place(one.browser);
    assert.ok(placed(reply));
    assert.equal(await usesOf(), 1);
    assert.equal((await phones()).length, 1);
    const key = keyOf(reply.headers.location as string);
    assert.equal((await one.browser.send("/shop/cancel", { form: { key, confirm: "yes", lang: language } })).status, 303);
    assert.equal(await usesOf(), 0);
    assert.equal((await phones()).length, 0);
    assert.equal((await one.browser.send("/shop/cancel", { form: { key, confirm: "yes", lang: language } })).status, 409);
    assert.equal(await usesOf(), 0, "given back once");
    assert.ok(placed(await place((await cart([[A, "2"]])).browser)), "the same number and the same last use are free again");
    assert.equal(await usesOf(), 1);
  });

  test("a delivered order keeps its use; staff cancelling an open order gives it back", async () => {
    await begin([{ ...WELCOME, oncePerPhone: true }]);
    const staff = await site.signedIn("manager");
    assert.ok(placed(await place((await cart([[A, "2"]])).browser)));
    assert.ok(placed(await place((await cart([[A, "2"]])).browser, { phone: "+91 00000 00002" })));
    const [open, done] = (await orders(site)) as [OrderRow, OrderRow];
    const change = async (id: number, action: string) => {
      const token = await staff.field(`/admin/store-orders/${id}`);
      return staff.send(`/admin/store-orders/${id}/status`, { form: { _csrf: token, action } });
    };
    for (const action of ["pack", "deliver"]) assert.equal((await change(done.id, action)).status, 303, action);
    assert.equal((await change(open.id, "cancel")).status, 303);
    assert.equal(await usesOf(), 1, "only the delivered order still counts");
    const page = await staff.send(`/admin/store-orders/${done.id}`);
    assert.ok(page.body.includes("WELCOME10") && page.body.includes(staffCash(100)), "the staff see the code and the discount");
  });

  test("the owner's screen shows the codes and their use, saves them, and refuses wrong numbers", async () => {
    await begin();
    assert.ok(placed(await place((await cart([[A, "2"]])).browser)));
    const staff = await site.signedIn("owner");
    const screen = await staff.send("/admin/store-setup");
    assert.ok(screen.body.includes(`value="WELCOME10"`) && screen.body.includes('name="coupon.0.code"') && screen.body.includes('name="coupon.1.code"'), "the saved code and an empty row");
    const token = await staff.field("/admin/store-setup");
    const version = await staff.field("/admin/store-setup", "version");
    const form = (change: Record<string, string> = {}) => ({ _csrf: token, version, deliveryCharge: "50", freeAbove: "2000", maxQuantity: "5", cod: "yes", pickup: "yes", [`price.${A}`]: "500", [`price.${B}`]: "1200", "coupon.0.code": "welcome10", "coupon.0.kind": "percent", "coupon.0.value": "10", "coupon.0.minOrder": "500", "coupon.0.active": "yes", ...change });
    assert.equal((await staff.send("/admin/store-setup", { form: form({ "coupon.0.value": "95" }) })).status, 400, "ninety percent at most");
    assert.equal((await staff.send("/admin/store-setup", { form: form({ "coupon.0.value": "1.5" }) })).status, 400, "whole numbers");
    assert.equal((await staff.send("/admin/store-setup", { form: form({ "coupon.1.code": "welcome10", "coupon.1.value": "5" }) })).status, 400, "listed twice");
    assert.equal((await staff.send("/admin/store-setup", { form: form({ "coupon.0.from": "2026-12-10", "coupon.0.to": "2026-12-01" }) })).status, 400);
    const ok = form({ "coupon.0.maxUses": "20", "coupon.0.oncePerPhone": "yes", "coupon.1.code": "flat-100", "coupon.1.kind": "amount", "coupon.1.value": "100", "coupon.1.active": "yes", "coupon.1.to": "2026-12-31" });
    assert.equal((await staff.send("/admin/store-setup", { form: ok })).status, 303);
    const { setup } = await loadSetup(site.app);
    assert.deepEqual(
      setup.coupons.map((c) => [c.code, c.kind, c.value, c.minOrder, c.maxUses, c.oncePerPhone, c.to]),
      [["WELCOME10", "percent", 10, 500, 20, true, ""], ["FLAT-100", "amount", 100, 0, 0, false, "2026-12-31"]],
    );
    assert.equal(setup.coupons[1]?.oncePerPhone, false, "a box left unticked is off");
    const shown = await staff.send("/admin/store-setup");
    assert.ok(shown.body.includes("WELCOME10 — used 1 time(s)"), "WELCOME10 was used once");
    // The next visitor can use the new code at once.
    const fresh = await cart([[A, "2"]], "flat-100");
    assert.ok(!String(fresh.applied?.headers.location).includes("unknown"));
    const removal = await staff.field("/admin/store-setup", "version");
    assert.equal((await staff.send("/admin/store-setup", { form: { ...ok, version: removal, "coupon.1.remove": "yes" } })).status, 303);
    assert.deepEqual((await loadSetup(site.app)).setup.coupons.map((c) => c.code), ["WELCOME10"]);
    const gone = await cart([[A, "2"]], "flat-100");
    assert.ok(String(gone.applied?.headers.location).includes("coupon=unknown"));
  });
});

describe("a store outside India", { skip: skip || (abroadLang ? false : "the website has no English version") }, () => {
  let site: TestServer;
  // The same shop, sold in the United States in dollars.
  const abroad = (shown: SiteConfig): SiteConfig => ({ ...shown, business: { ...shown.business, country: "US", currency: "USD" } });
  before(async () => {
    site = await startTestServer({ SHOP_ORDERS_PER_HOUR: "1000", SHOP_TOTAL_PER_HOUR: "10000", SHOP_MAX_OPEN_PER_PHONE: "50", SHOP_CARTS_PER_HOUR: "1000" });
    site.app.website.overlays.unshift(abroad);
    site.app.website.refresh();
  });
  after(async () => {
    site.app.website.overlays.splice(site.app.website.overlays.indexOf(abroad), 1);
    await site.close();
  });
  const buy = async (quantity = "2", typed = "") => {
    const browser = site.browser();
    assert.equal((await browser.send("/shop/add", { form: { product: A, quantity, option: choiceOf(first), lang: abroadLang } })).status, 303);
    if (typed) await browser.send("/shop/coupon", { form: { code: typed, lang: abroadLang } });
    return browser;
  };

  test("prices have cents, are shown in dollars, and the order keeps them exactly", async () => {
    await reset(site, { products: [{ id: A, price: 19.99 }, { id: B, price: 1200 }], deliveryCharge: 4.5, freeAbove: 0 });
    const browser = await buy("3");
    const cart = (await browser.send(`/shop/cart?lang=${abroadLang}`)).body;
    assert.ok(cart.includes("$19.99") && cart.includes("$59.97") && cart.includes("$4.50"), "dollars and cents");
    assert.ok(!cart.includes("₹"), "no rupee sign anywhere");
    const reply = await browser.send("/shop/checkout", { form: { ...valid, pincode: "94105" } });
    assert.equal(reply.status, 303, reply.body.slice(0, 300));
    const [order] = await orders(site);
    assert.deepEqual([order?.subtotal, order?.delivery, order?.total], [5997, 450, 6447]);
  });

  test("the address asks for the postal code of the country, not a six digit PIN", async () => {
    await reset(site, { products: [{ id: A, price: 19.99 }] });
    const browser = await buy("1");
    const page = (await browser.send(`/shop/checkout?lang=${abroadLang}`)).body;
    assert.ok(page.includes(ui(abroadLang, "shopPostal")) && !page.includes(ui(abroadLang, "shopPincode")), "a postal code, not a PIN code");
    for (const pincode of ["560001", "ABC", ""]) {
      const refused = await browser.send("/shop/checkout", { form: { ...valid, pincode, lang: abroadLang } });
      assert.equal(refused.status, 400, `"${pincode}" is not a United States ZIP code`);
      assert.ok(refused.body.includes(ui(abroadLang, "shopErrPostal")));
    }
    assert.equal((await browser.send("/shop/checkout", { form: { ...valid, pincode: "94105-1234", lang: abroadLang } })).status, 303);
  });

  test("a discount in dollars keeps its cents, and a percent is rounded down to a cent", async () => {
    await reset(site, { products: [{ id: A, price: 19.99 }], coupons: [{ code: "SAVE", kind: "amount", value: 2.5, oncePerPhone: false }, { code: "TEN", kind: "percent", value: 10, oncePerPhone: false }] });
    const flat = await buy("2", "SAVE");
    assert.ok((await flat.send(`/shop/cart?lang=${abroadLang}`)).body.includes("−$2.50"));
    assert.equal((await flat.send("/shop/checkout", { form: { ...valid, pincode: "94105" } })).status, 303);
    const percent = await buy("3", "TEN");
    assert.equal((await percent.send("/shop/checkout", { form: { ...valid, pincode: "94105", phone: "+1 415 555 0102" } })).status, 303);
    const rows = await orders(site);
    assert.deepEqual(rows.map((r) => [r.subtotal, r.discount]), [[3998, 250], [5997, 599]]);
  });

  test("the owner's screen takes prices with cents, shows the currency and refuses a third decimal", async () => {
    await reset(site);
    const staff = await site.signedIn("owner");
    const screen = (await staff.send("/admin/store-setup")).body;
    assert.ok(screen.includes("USD") && !screen.includes("rupees"), "the money of the website, not rupees");
    const token = await staff.field("/admin/store-setup");
    const version = await staff.field("/admin/store-setup", "version");
    const form = (change: Record<string, string> = {}) => ({ _csrf: token, version, deliveryCharge: "4.50", freeAbove: "0", maxQuantity: "5", cod: "yes", [`price.${A}`]: "19.99", [`price.${B}`]: "", ...change });
    assert.equal((await staff.send("/admin/store-setup", { form: form({ [`price.${A}`]: "19.999" }) })).status, 400);
    assert.equal((await staff.send("/admin/store-setup", { form: form() })).status, 303);
    const { setup } = await loadSetup(site.app);
    assert.deepEqual([setup.products[0]?.price, setup.deliveryCharge], [19.99, 4.5]);
  });

  test("online payment is offered only in the currency of the payment account", async () => {
    await reset(site, { online: true, cod: true });
    const page = (await (await buy("1")).send(`/shop/checkout?lang=${abroadLang}`)).body;
    assert.ok(!/value="online"/.test(page), "no payment account here, so nothing online");
  });
});
