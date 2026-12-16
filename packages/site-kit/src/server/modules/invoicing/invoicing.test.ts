/** Invoicing: whole-number arithmetic, numbering, locking, payment records, settings snapshot, printing and permissions. */
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, test } from "node:test";
import { ui } from "../../../i18n";
import { formatMoney } from "../../dates";
import { type Browser, siteConfig, startTestServer, type TestServer } from "../../testing/harness";
import { hundredths, MAX_QTY, MAX_RATE, MAX_UNIT, plain, signedHundredths, totals } from "./calc";

const config = siteConfig();
const language: string = config.locales.default;
const { currency, country } = config.business;
const cash = (amount: number) => formatMoney(amount, currency, language, country);

describe("the arithmetic", () => {
  test("numbers are read with at most two decimals and limits", () => {
    assert.equal(hundredths("1,250.5", MAX_UNIT), 125050);
    assert.equal(hundredths("10", MAX_UNIT), 1000);
    assert.equal(hundredths("0", MAX_QTY, 1), null);
    assert.equal(hundredths("1.234", MAX_UNIT), null);
    assert.equal(hundredths("-5", MAX_UNIT), null);
    assert.equal(hundredths("1e3", MAX_UNIT), null);
    assert.equal(hundredths("", MAX_UNIT), null);
    assert.equal(hundredths("100.01", MAX_RATE), null);
    assert.equal(plain(150), "1.5");
    assert.equal(plain(1800), "18");
  });

  test("tax is worked out for each line and the lines always add to the total", () => {
    // 3 x 3.33 = 9.99, tax 18% = 1.7982 -> 1.80
    assert.deepEqual(totals([{ description: "a", qty: 300, unit: 333, rate: 1800 }]), { net: 999, tax: 180, total: 1179 });
    // half a unit of 0.99 is 0.495, which is rounded up
    assert.equal(totals([{ description: "a", qty: 50, unit: 99, rate: 0 }]).net, 50);
    assert.deepEqual(totals([{ description: "a", qty: 100, unit: 1000, rate: 500 }, { description: "b", qty: 100, unit: 1000, rate: 1200 }]), { net: 2000, tax: 170, total: 2170 });
    // the largest line stays exact
    assert.deepEqual(totals([{ description: "a", qty: MAX_QTY, unit: MAX_UNIT, rate: MAX_RATE }]), { net: 10_000_000_000_000, tax: 10_000_000_000_000, total: 20_000_000_000_000 });
  });

  test("prices that include the tax have it taken out, and a minus sign makes a discount", () => {
    // 118.00 with 18% tax inside is 100.00 and 18.00
    assert.deepEqual(totals([{ description: "a", qty: 100, unit: 11800, rate: 1800 }], true), { net: 10000, tax: 1800, total: 11800 });
    // 9.99 with 18% inside: tax 1.5239 -> 1.52, the rest is the net, and the total is what was typed
    assert.deepEqual(totals([{ description: "a", qty: 100, unit: 999, rate: 1800 }], true), { net: 847, tax: 152, total: 999 });
    assert.deepEqual(totals([{ description: "a", qty: 100, unit: 1000, rate: 0 }], true), { net: 1000, tax: 0, total: 1000 });
    // a discount of 5.00 on a normal invoice takes 0.90 of tax off with it
    assert.deepEqual(totals([{ description: "a", qty: 100, unit: 10000, rate: 1800 }, { description: "d", qty: 100, unit: -500, rate: 1800 }]), { net: 9500, tax: 1710, total: 11210 });
    assert.equal(signedHundredths("-5.5", MAX_UNIT), -550);
    assert.equal(signedHundredths("5", MAX_UNIT), 500);
    assert.equal(signedHundredths("--5", MAX_UNIT), null);
    assert.equal(signedHundredths("-", MAX_UNIT), null);
  });
});

let site: TestServer;
let owner: Browser;
before(async () => {
  site = await startTestServer();
  owner = await site.signedIn("owner");
});
after(() => site.close());
beforeEach(async () => {
  await site.db.run("DELETE FROM invoices");
  await site.db.run("UPDATE invoice_settings SET legal_name = '', tax_label = 'Tax', tax_number = '', prefix = 'INV-', first_number = 1, default_rate = 0, inclusive = 0, due_days = 14, payment_note = '', footer_note = ''");
  // 10:00 in India on 3 December 2026
  site.clock.now = Date.parse("2026-12-03T04:30:00Z");
});

const post = async (browser: Browser, page: string, action: string, form: Record<string, string> = {}) => browser.send(action, { form: { _csrf: await browser.field(page), ...form } });
const goodForm = (extra: Record<string, string> = {}): Record<string, string> => ({
  customer_name: "Test Customer",
  customer_address: "1 Example Road\nSample Town",
  customer_email: "",
  customer_tax_number: "",
  issue_date: "2026-12-03",
  due_date: "2026-12-17",
  locale: language,
  note: "",
  desc0: "Sample work",
  qty0: "3",
  unit0: "3.33",
  rate0: "18",
  ...extra,
});
const idOf = (location: string | undefined) => Number(/\/admin\/invoices\/(\d+)/.exec(location ?? "")?.[1]);
const draft = async (extra: Record<string, string> = {}, browser: Browser = owner) => {
  const reply = await post(browser, "/admin/invoices/new", "/admin/invoices/create", goodForm(extra));
  assert.equal(reply.status, 303, reply.body.slice(0, 400));
  return idOf(reply.headers.location);
};
const act = (id: number, action: string, form: Record<string, string> = {}, browser: Browser = owner) => post(browser, `/admin/invoices/${id}`, `/admin/invoices/${id}/${action}`, form);
const row = async (id: number) => (await site.db.get<Record<string, string | number | null>>("SELECT * FROM invoices WHERE id = ?", id)) ?? {};

describe("writing and issuing", () => {
  test("a draft keeps its lines and totals, and has no number", async () => {
    const id = await draft();
    const saved = await row(id);
    assert.deepEqual([saved.status, saved.seq, saved.net, saved.tax, saved.total, saved.currency], ["draft", null, 999, 180, 1179, currency]);
    const page = await owner.send(`/admin/invoices/${id}`);
    assert.ok(page.body.includes("Sample work") && page.body.includes("Draft invoice"));
  });

  test("a wrong form is refused with what to fix, and nothing is stored", async () => {
    const reply = await post(owner, "/admin/invoices/new", "/admin/invoices/create", goodForm({ customer_name: "", qty0: "0", unit0: "1.234", rate0: "101", due_date: "2026-12-01" }));
    assert.equal(reply.status, 400);
    for (const text of ["customer's name", "Line 1: the quantity", "Line 1: the price", "Line 1: the tax", "due date"]) assert.ok(reply.body.includes(text), text);
    assert.equal((await site.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM invoices"))?.n, 0);
    // what was typed is given back
    assert.ok(reply.body.includes("Sample work"));
  });

  test("an empty line is skipped, and a half-filled one is refused", async () => {
    const id = await draft({ desc1: "", qty1: "", unit1: "", rate1: "18" });
    assert.equal((await site.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM invoice_lines WHERE invoice_id = ?", id))?.n, 1);
    const bad = await post(owner, "/admin/invoices/new", "/admin/invoices/create", goodForm({ desc1: "Only a name" }));
    assert.equal(bad.status, 400);
  });

  test("issuing gives running numbers that are never given twice, and locks the invoice", async () => {
    const first = await draft();
    const second = await draft();
    assert.equal((await act(first, "issue")).status, 303);
    assert.deepEqual([(await row(first)).status, (await row(first)).seq, (await row(first)).prefix], ["issued", 1, "INV-"]);
    assert.equal((await act(second, "issue")).status, 303);
    assert.equal((await row(second)).seq, 2);
    assert.equal((await act(first, "issue")).status, 409, "once");
    assert.equal((await owner.send(`/admin/invoices/${first}/edit`)).status, 409);
    assert.equal((await act(first, "save", goodForm({ customer_name: "Someone else" }))).status, 409);
    assert.equal((await row(first)).customer_name, "Test Customer");
    assert.equal((await act(first, "delete", { confirm: "yes" })).status, 409, "an issued invoice is not deleted");
    // a cancelled number is not used again
    assert.equal((await act(second, "void", { reason: "Wrong customer" })).status, 303);
    const third = await draft();
    await act(third, "issue");
    assert.equal((await row(third)).seq, 3);
  });

  test("two people issuing together never get the same number", async () => {
    const ids = await Promise.all([draft(), draft(), draft(), draft()]);
    const other = await site.signedIn("manager");
    await Promise.all(ids.map((id, i) => act(id, "issue", {}, i % 2 ? owner : other)));
    const numbers = (await site.db.all<{ seq: number }>("SELECT seq FROM invoices ORDER BY seq")).map((r) => r.seq);
    assert.deepEqual(numbers, [1, 2, 3, 4]);
  });

  test("the first number and the prefix come from the settings, and an issued invoice keeps its own", async () => {
    await site.db.run("UPDATE invoice_settings SET first_number = 500, prefix = 'A/'");
    const first = await draft();
    await act(first, "issue");
    assert.deepEqual([(await row(first)).seq, (await row(first)).prefix], [500, "A/"]);
    await site.db.run("UPDATE invoice_settings SET prefix = 'B-', first_number = 1");
    const second = await draft();
    await act(second, "issue");
    assert.deepEqual([(await row(second)).seq, (await row(second)).prefix], [501, "B-"]);
    const list = await owner.send("/admin/invoices");
    assert.ok(list.body.includes("A/0500") && list.body.includes("B-0501"));
  });

  test("an invoice without lines is not issued", async () => {
    const id = await draft({ desc0: "", qty0: "", unit0: "" });
    const reply = await act(id, "issue");
    assert.equal(reply.status, 400);
    assert.equal((await row(id)).status, "draft");
  });

  test("a draft can be changed and deleted", async () => {
    const id = await draft();
    const saved = await act(id, "save", goodForm({ desc1: "More", qty1: "2", unit1: "10", rate1: "0" }));
    assert.equal(saved.status, 303);
    assert.equal((await row(id)).total, 1179 + 2000);
    const fewer = await post(owner, `/admin/invoices/${id}/edit`, `/admin/invoices/${id}/save`, goodForm());
    assert.equal(fewer.status, 303);
    assert.equal((await site.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM invoice_lines WHERE invoice_id = ?", id))?.n, 1);
    assert.equal((await act(id, "delete")).status, 400, "the box must be ticked");
    assert.equal((await act(id, "delete", { confirm: "yes" })).status, 303);
    assert.equal((await site.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM invoice_lines"))?.n, 0);
  });
});

describe("payment and cancelling", () => {
  test("paid, not paid after all, and cancelled with a reason", async () => {
    const id = await draft();
    await act(id, "issue");
    assert.equal((await act(id, "pay", { paid_on: "nonsense" })).status, 400);
    assert.equal((await act(id, "pay", { paid_on: "2026-12-05", paid_how: "Bank transfer" })).status, 303);
    assert.deepEqual([(await row(id)).status, (await row(id)).paid_on, (await row(id)).paid_how], ["paid", "2026-12-05", "Bank transfer"]);
    assert.equal((await act(id, "void", { reason: "x" })).status, 409, "a paid invoice is first marked as not paid");
    assert.equal((await act(id, "pay", { paid_on: "2026-12-05" })).status, 409);
    assert.equal((await act(id, "unpay")).status, 303);
    assert.deepEqual([(await row(id)).status, (await row(id)).paid_on], ["issued", ""]);
    assert.equal((await act(id, "void", { reason: "" })).status, 400);
    assert.equal((await act(id, "void", { reason: "Customer cancelled" })).status, 303);
    assert.deepEqual([(await row(id)).status, (await row(id)).void_reason], ["void", "Customer cancelled"]);
    assert.equal((await act(id, "pay", { paid_on: "2026-12-05" })).status, 409);
  });

  test("an invoice past its due date shows as overdue and the list adds up what waits", async () => {
    const late = await draft({ issue_date: "2026-11-01", due_date: "2026-11-15" });
    const fine = await draft();
    const paid = await draft();
    for (const id of [late, fine, paid]) await act(id, "issue");
    await act(paid, "pay", { paid_on: "2026-12-03" });
    const all = await owner.send("/admin/invoices");
    assert.ok(all.body.includes("badge-invoice-overdue"));
    assert.ok(all.body.includes(formatMoney(1179 * 2, currency, "en", country)) && all.body.includes(formatMoney(1179, currency, "en", country)), "waiting, and late");
    const overdue = await owner.send("/admin/invoices?view=overdue");
    assert.ok(overdue.body.includes("INV-0001") && !overdue.body.includes("INV-0002"));
    const found = await owner.send("/admin/invoices?q=INV-0003");
    assert.ok(found.body.includes("INV-0003") && !found.body.includes("INV-0001"));
    assert.ok((await owner.send("/admin/invoices?q=Test%20Customer")).body.includes("INV-0001"));
    assert.ok(!(await owner.send("/admin/invoices?q=%25")).body.includes("INV-0001"), "a percent sign is not a wildcard");
  });
});

describe("printing", () => {
  test("the invoice shows the seller as it was when issued, tax by rate and totals, in the chosen language", async () => {
    await site.db.run("UPDATE invoice_settings SET tax_label = 'GST', tax_number = 'TAX-111', payment_note = 'Pay to account 000', footer_note = 'Thank you', legal_name = 'Sample Legal Name'");
    const id = await draft({ desc1: "Second", qty1: "1", unit1: "100", rate1: "5", customer_tax_number: "CUST-9", note: "Printed note" });
    const preview = await owner.send(`/admin/invoices/${id}/print`);
    assert.ok(preview.body.includes("DRAFT") && preview.body.includes("TAX-111"));
    await act(id, "issue");
    await site.db.run("UPDATE invoice_settings SET tax_number = 'TAX-222', legal_name = 'Changed Name', payment_note = 'Other'");
    const page = (await owner.send(`/admin/invoices/${id}/print`)).body;
    assert.ok(page.includes("Sample Legal Name") && page.includes("TAX-111") && !page.includes("TAX-222") && !page.includes("Changed Name") && !page.includes("Other"));
    assert.ok(page.includes("Pay to account 000") && page.includes("Thank you") && page.includes("Printed note") && page.includes("CUST-9"));
    for (const key of ["invWord", "invNumber", "invDue", "invBillTo", "invSubtotal", "invTotal", "invHowToPay"] as const) assert.ok(page.includes(ui(language, key)), key);
    assert.ok(page.includes("INV-0001") && page.includes("GST 18%") && page.includes("GST 5%"));
    // 9.99 + 100.00 = 109.99 net, tax 1.80 at 18% and 5.00 at 5%, total 116.79
    for (const amount of [10999, 180, 500, 11679]) assert.ok(page.includes(cash(amount)), String(amount));
  });

  test("a paid or cancelled invoice says so, and the invoice's language is not translated with the staff screens", async () => {
    const id = await draft();
    await act(id, "issue");
    await act(id, "pay", { paid_on: "2026-12-05" });
    assert.ok((await owner.send(`/admin/invoices/${id}/print`)).body.includes(ui(language, "invPaidOn").replace("{date}", "")));
    const staffLanguage = language === "fr" ? "es" : "fr";
    const other = await startTestServer({ STAFF_LANGUAGE: staffLanguage });
    try {
      await other.db.run("INSERT INTO invoices (created_at, updated_at, status, seq, prefix, locale, currency, customer_name, issue_date, due_date) VALUES (1, 1, 'issued', 1, 'X-', 'en', ?, 'Name', '2026-12-03', '2026-12-17')", currency);
      const staff = await other.signedIn("owner");
      const page = (await staff.send("/admin/invoices/1/print")).body;
      assert.ok(page.includes(">Invoice<") && page.includes("Bill to"), "the invoice stays in its own language");
      assert.ok(!(await staff.send("/admin/invoices")).body.includes("New invoice"), "while the staff screen is translated");
    } finally {
      await other.close();
    }
  });
});

describe("who may do what", () => {
  test("owners and managers write invoices, only the owner changes the settings, employees and visitors see nothing", async () => {
    const manager = await site.signedIn("manager");
    const employee = await site.signedIn("employee");
    const id = await draft({}, manager);
    assert.equal((await manager.send(`/admin/invoices/${id}/print`)).status, 200);
    assert.equal((await manager.send("/admin/invoice-settings")).status, 403);
    assert.equal((await employee.send("/admin/invoices")).status, 403);
    assert.equal((await employee.send(`/admin/invoices/${id}/print`)).status, 403);
    assert.equal((await employee.send("/admin/invoices/new")).status, 403);
    assert.equal((await site.browser().send("/admin/invoices")).status, 303);
    const sneaky = await employee.send(`/admin/invoices/${id}/issue`, { form: { _csrf: await employee.field("/admin/password") } });
    assert.equal(sneaky.status, 403);
    assert.equal((await row(id)).status, "draft");
    assert.ok(!(await employee.send("/admin/password")).body.includes('href="/admin/invoices"'));
  });

  test("the settings are checked and saved", async () => {
    const page = "/admin/invoice-settings";
    const good = { legal_name: "Sample Legal", tax_label: "VAT", tax_number: "VAT-1", prefix: "INV-", first_number: "7", default_rate: "20", due_days: "30", payment_note: "Bank 000", footer_note: "" };
    assert.equal((await post(owner, page, "/admin/invoice-settings/save", { ...good, tax_label: "" })).status, 400);
    assert.equal((await post(owner, page, "/admin/invoice-settings/save", { ...good, prefix: "<b>" })).status, 400);
    assert.equal((await post(owner, page, "/admin/invoice-settings/save", { ...good, default_rate: "120" })).status, 400);
    assert.equal((await post(owner, page, "/admin/invoice-settings/save", good)).status, 303);
    const saved = await site.db.get<Record<string, string | number>>("SELECT * FROM invoice_settings");
    assert.deepEqual([saved?.tax_label, saved?.first_number, saved?.default_rate, saved?.due_days], ["VAT", 7, 2000, 30]);
    const form = (await owner.send("/admin/invoices/new")).body;
    assert.ok(form.includes('value="2026-12-03"') && form.includes('value="2027-01-02"'), "the due date follows the days to pay");
    assert.ok(form.includes('value="20"'), "the usual tax percentage fills new lines");
  });
});

describe("prices with the tax inside, and discounts", () => {
  test("an invoice can be written with the tax inside the prices, and the printout says so", async () => {
    const id = await draft({ inclusive: "yes", qty0: "1", unit0: "118", rate0: "18" });
    const saved = await row(id);
    assert.deepEqual([saved.inclusive, saved.net, saved.tax, saved.total], [1, 10000, 1800, 11800]);
    assert.ok((await owner.send(`/admin/invoices/${id}/print`)).body.includes(ui(language, "invInclusive")));
    const again = await draft({ qty0: "1", unit0: "118", rate0: "18" });
    assert.deepEqual([(await row(again)).inclusive, (await row(again)).total], [0, 13924]);
  });

  test("a discount line is allowed, and a total below zero is not", async () => {
    const id = await draft({ qty0: "1", unit0: "100", rate0: "0", desc1: "Discount", qty1: "1", unit1: "-10", rate1: "0" });
    assert.equal((await row(id)).total, 9000);
    const bad = await post(owner, "/admin/invoices/new", "/admin/invoices/create", goodForm({ qty0: "1", unit0: "10", rate0: "0", desc1: "Discount", qty1: "1", unit1: "-20", rate1: "0" }));
    assert.equal(bad.status, 400);
    assert.ok(bad.body.includes("below 0"));
  });

  test("the setting makes a new invoice start with the box ticked", async () => {
    await site.db.run("UPDATE invoice_settings SET inclusive = 1");
    assert.ok(/name="inclusive"[^>]*checked/.test((await owner.send("/admin/invoices/new")).body));
    await site.db.run("UPDATE invoice_settings SET inclusive = 0");
    assert.ok(!/name="inclusive"[^>]*checked/.test((await owner.send("/admin/invoices/new")).body));
  });
});

describe("an invoice for an online-store order", () => {
  const hasStore = async () => Boolean(await site.db.get("SELECT 1 AS x FROM sqlite_master WHERE name = 'store_orders'"));
  const order = async (status = "new", extra = "delivery = 5000, discount = 10000, coupon = 'TEST10'") => {
    const made = await site.db.run(
      "INSERT INTO store_orders (created_at, updated_at, name, phone, phone_key, email, address, city, pincode, method, status, subtotal, delivery, total, locale) VALUES (1, 1, 'Test Buyer', '9000000000', '9000000000', 'buyer@example.test', '2 Sample Lane', 'Sample City', '000000', 'cod', ?, 0, 0, 0, ?)",
      status, language,
    );
    await site.db.run(`UPDATE store_orders SET subtotal = 23000, total = 18000, ${extra} WHERE id = ?`, made.lastId);
    await site.db.run("INSERT INTO store_order_lines (order_id, product_id, name, option, qty, price) VALUES (?, 'p1', 'Sample Shirt', 'Blue', 2, 10000)", made.lastId);
    await site.db.run("INSERT INTO store_order_lines (order_id, product_id, name, option, qty, price) VALUES (?, 'p2', 'Sample Cap', '', 1, 3000)", made.lastId);
    return made.lastId;
  };
  const press = (id: number) => post(owner, `/admin/store-orders/${id}`, `/admin/invoices/from-order/${id}`);

  test("the draft has the order's items, delivery and discount, and the customer", async (t) => {
    if (!(await hasStore())) return t.skip("this website has no online store");
    await site.db.run("DELETE FROM store_orders");
    await site.db.run("UPDATE invoice_settings SET inclusive = 1, default_rate = 1800");
    const id = await order();
    const reply = await press(id);
    assert.equal(reply.status, 303, reply.body.slice(0, 300));
    const invoice = idOf(reply.headers.location);
    const saved = await row(invoice);
    assert.deepEqual([saved.status, saved.order_id, saved.customer_name, saved.inclusive, saved.total], ["draft", id, "Test Buyer", 1, 18000]);
    assert.ok(String(saved.customer_address).includes("2 Sample Lane") && String(saved.customer_address).includes("Sample City"));
    const lines = await site.db.all<{ description: string; qty: number; unit: number }>("SELECT description, qty, unit FROM invoice_lines WHERE invoice_id = ? ORDER BY position", invoice);
    assert.deepEqual(lines.map((l) => [l.description, l.qty, l.unit]), [["Sample Shirt (Blue)", 200, 10000], ["Sample Cap", 100, 3000], [ui(language, "invDelivery"), 100, 5000], [`${ui(language, "invDiscount")} (TEST10)`, 100, -10000]]);
    assert.ok((await owner.send(`/admin/store-orders/${id}`)).body.includes(`/admin/invoices/${invoice}`));
  });

  test("pressing again gives the same invoice; a cancelled invoice can be written again", async (t) => {
    if (!(await hasStore())) return t.skip("this website has no online store");
    await site.db.run("DELETE FROM store_orders");
    const id = await order();
    const first = idOf((await press(id)).headers.location);
    assert.equal(idOf((await press(id)).headers.location), first);
    assert.equal((await site.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM invoices WHERE order_id = ?", id))?.n, 1);
    await act(first, "issue");
    await act(first, "void", { reason: "Sample reason" });
    const second = idOf((await press(id)).headers.location);
    assert.notEqual(second, first);
  });

  test("a cancelled order, a missing order and a staff member without the permission get nothing", async (t) => {
    if (!(await hasStore())) return t.skip("this website has no online store");
    await site.db.run("DELETE FROM store_orders");
    assert.equal((await press(await order("cancelled"))).status, 409);
    assert.equal((await post(owner, "/admin/invoices/new", "/admin/invoices/from-order/9999")).status, 404);
    const employee = await site.signedIn("employee");
    const id = await order();
    assert.equal((await employee.send(`/admin/invoices/from-order/${id}`, { method: "POST", form: { _csrf: "x" } })).status, 403);
  });
});
