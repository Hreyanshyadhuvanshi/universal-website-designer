/** Product enquiries: validation, limits, authorisation, statuses and notes. */
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, test } from "node:test";
import { ui } from "../../../i18n";
import { productSlug, productTitle } from "../../../sections/catalogue";
import type { SiteConfig } from "../../../schema";
import { type Browser, siteConfig, startTestServer, type TestServer } from "../../testing/harness";

let site: TestServer;
before(async () => {
  site = await startTestServer();
});
after(() => site.close());
const reset = async () => {
  await site.db.run("DELETE FROM rate_limits");
  await site.db.run("DELETE FROM product_enquiries");
};
beforeEach(reset);

// The tests run on every website, so they use its own language and its own products.
const config: SiteConfig = siteConfig();
const language: string = config.locales.default;
const product = config.content.products[0];
const valid = { name: "Test Visitor", phone: "+91 00000 00000", email: "", product: product?.id ?? "", option: "Sample choice", quantity: "2", message: "First line\r\nsecond line", consent: "yes", locale: language, company_url: "" };
const send = (form: Record<string, string>) => site.browser().send("/product-enquiry", { form });
const count = async () => (await site.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM product_enquiries"))?.n;

interface Row {
  id: number;
  status: string;
  product_id: string;
  product_name: string;
  wanted_option: string;
  quantity: string;
  message: string;
  staff_note: string;
}
const row = async () => (await site.db.get<Row>("SELECT * FROM product_enquiries ORDER BY id DESC LIMIT 1")) as Row;

const askPage = () => {
  const page = config.pages.find((p) => p.sections.some((s) => s.type === "catalogue" && s.variant === "request"));
  return page?.slug ? `/${page.slug}/` : "/";
};

async function act(browser: Browser, id: number, action: string, form: Record<string, string>) {
  const token = await browser.field(`/admin/product-enquiries/${id}`);
  return browser.send(`/admin/product-enquiries/${id}/${action}`, { form: { _csrf: token, ...form } });
}

describe("public pages and form", () => {
  test("the enquiry page says that nothing is ordered and asks for no address or payment details", async () => {
    const page = await site.browser().send(askPage());
    assert.equal(page.status, 200);
    assert.match(page.body, /<form action="(\.\.\/)*product-enquiry" method="post">/);
    assert.ok(page.body.includes(ui(language, "askNote")));
    assert.ok(!/name="(address|pincode|card|upi|aadhaar|pan|dob)/i.test(page.body));
  });

  test("each product has a page with the enquiry form", async () => {
    for (const item of config.content.products) {
      const page = await site.browser().send(`/${productSlug(item)}/`);
      assert.equal(page.status, 200, item.id);
      assert.ok(page.body.includes(`name="product" value="${item.id}"`), item.id);
    }
    assert.equal((await site.browser().send("/product/no-such-product/")).status, 404);
  });

  test("stores an enquiry with the product it is about, and a list without one", async () => {
    const reply = await send(valid);
    assert.equal(reply.status, 303);
    assert.equal(reply.headers.location, `/product-enquiry/sent?lang=${language}`);
    const stored = await row();
    assert.deepEqual([stored.status, stored.product_id, stored.product_name, stored.wanted_option, stored.quantity, stored.message], ["new", valid.product, product ? productTitle(config, product) : "", "Sample choice", "2", "First line\nsecond line"]);
    assert.ok((await site.browser().send(`/product-enquiry/sent?lang=${language}`)).body.includes(ui(language, "askSent")));
    assert.equal((await send({ ...valid, product: "", option: "", quantity: "", message: "A list of things" })).status, 303);
    assert.equal((await row()).product_name, "");
  });

  test("refuses empty, wrong or unknown input and keeps what was typed", async () => {
    const changes: Record<string, string>[] = [
      { name: " " },
      { phone: "abc" },
      { email: "wrong" },
      { consent: "" },
      { product: "no-such-product" },
      { product: "", message: "  " },
      { option: "x".repeat(101) },
      { quantity: "x".repeat(41) },
      { message: "x".repeat(1001) },
    ];
    for (const change of changes) {
      await reset();
      assert.equal((await send({ ...valid, ...change })).status, 400, JSON.stringify(change));
    }
    assert.ok((await send({ ...valid, product: "", message: "" })).body.includes(ui(language, "errNeedItem")));
    const reply = await send({ ...valid, name: '"><script>alert(1)</script>', phone: "" });
    assert.ok(!reply.body.includes("<script>alert"));
    assert.ok(reply.body.includes("second line"), "the typed text is kept");
    assert.equal(await count(), 0);
  });

  test("accepts the form only from the website itself, drops form fillers and limits repeats", async () => {
    assert.equal((await site.browser().send("/product-enquiry", { form: valid, origin: "https://evil.example" })).status, 403);
    assert.equal((await send({ ...valid, company_url: "https://spam.example" })).status, 303);
    assert.equal(await count(), 0);
    for (let n = 0; n < 5; n++) assert.equal((await send(valid)).status, 303);
    assert.equal((await send(valid)).status, 429);
    assert.equal(await count(), 5);
  });
});

describe("admin", () => {
  test("is closed to visitors", async () => {
    await send(valid);
    const { id } = await row();
    const visitor = site.browser();
    for (const path of ["/admin/product-enquiries", `/admin/product-enquiries/${id}`]) assert.equal((await visitor.send(path)).headers.location, "/admin/login");
    for (const action of ["note", "status", "delete"]) assert.equal((await visitor.send(`/admin/product-enquiries/${id}/${action}`, { form: { confirm: "yes", note: "x", status: "replied" } })).status, 401);
    assert.deepEqual([(await row()).status, (await row()).staff_note], ["new", ""]);
  });

  test("lists, filters, keeps a private note and starts a reply", async () => {
    await send(valid);
    const { id } = await row();
    const staff = await site.signedIn("employee");
    assert.equal((await act(staff, id, "note", { note: "Private words about the buyer" })).status, 303);
    assert.equal((await act(staff, id, "note", { note: "x".repeat(2001) })).status, 400);
    assert.equal((await row()).staff_note, "Private words about the buyer");
    const detail = (await staff.send(`/admin/product-enquiries/${id}`)).body;
    const message = /https:\/\/wa\.me\/910000000000\?text=([^"]*)/.exec(detail)?.[1] ?? "";
    assert.ok(message, "a reply is started");
    assert.ok(!decodeURIComponent(message).includes("Private words"), "the note is not in the message");
    assert.match((await staff.send("/admin/product-enquiries?view=new")).body, /Test Visitor/);
    assert.ok(!(await staff.send("/admin/product-enquiries?view=closed")).body.includes("Test Visitor"));
    if (product) {
      assert.match((await staff.send(`/admin/product-enquiries?product=${product.id}`)).body, /Test Visitor/);
      assert.ok(!(await staff.send("/admin/product-enquiries?product=another-one")).body.includes("Test Visitor"));
    }
    const log = await site.db.all<{ detail: string }>("SELECT detail FROM audit_log");
    assert.ok(!log.some((entry) => entry.detail.includes("Private words")), "the note stays out of the activity log");
  });

  test("moves only between sensible states and lets only the owner delete", async () => {
    await send(valid);
    const { id } = await row();
    const manager = await site.signedIn("manager");
    assert.equal((await act(manager, id, "status", { status: "completed" })).status, 409);
    for (const status of ["waiting", "replied", "completed", "new", "closed"]) assert.equal((await act(manager, id, "status", { status })).status, 303, status);
    assert.equal((await act(manager, id, "status", { status: "replied" })).status, 409);
    assert.equal((await act(manager, id, "delete", { confirm: "yes" })).status, 403);
    const owner = await site.signedIn("owner");
    assert.equal((await act(owner, id, "delete", {})).status, 400);
    assert.equal((await act(owner, id, "delete", { confirm: "yes" })).status, 303);
    assert.equal(await count(), 0);
    assert.equal((await owner.send(`/admin/product-enquiries/${id}`)).status, 404);
    assert.equal((await owner.send("/admin/product-enquiries?view=new%27%20OR%201=1&product=%27%20OR%201=1")).status, 200);
  });
});
