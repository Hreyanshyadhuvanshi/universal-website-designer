/** Quotations: writing, numbering, locking, accepting, printing, a draft invoice from an accepted one, and permissions. */
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, test } from "node:test";
import { ui } from "../../../i18n";
import { type Browser, hasModule, siteConfig, startTestServer, type TestServer } from "../../testing/harness";

const language: string = siteConfig().locales.default;
let site: TestServer;
let owner: Browser;
before(async () => {
  site = await startTestServer();
  owner = await site.signedIn("owner");
});
after(() => site.close());
beforeEach(async () => {
  await site.db.run("DELETE FROM quotations");
  await site.db.run("DELETE FROM invoices");
  // 10:00 in India on 3 December 2026
  site.clock.now = Date.parse("2026-12-03T04:30:00Z");
});

const post = (browser: Browser, page: string, action: string, form: Record<string, string> = {}) => browser.field(page).then((token) => browser.send(action, { form: { _csrf: token, ...form } }));
const goodForm = (extra: Record<string, string> = {}): Record<string, string> => ({
  customer_name: "Test Customer",
  customer_address: "1 Example Road\nSample Town",
  customer_email: "",
  customer_tax_number: "",
  issue_date: "2026-12-03",
  valid_until: "2026-12-17",
  locale: language,
  note: "Delivery is not included",
  desc0: "Sample work",
  qty0: "3",
  unit0: "3.33",
  rate0: "18",
  ...extra,
});
const idOf = (location: string | undefined) => Number(/\/admin\/quotations\/(\d+)/.exec(location ?? "")?.[1]);
const draft = async (extra: Record<string, string> = {}, browser: Browser = owner) => {
  const reply = await post(browser, "/admin/quotations/new", "/admin/quotations/create", goodForm(extra));
  assert.equal(reply.status, 303, reply.body.slice(0, 400));
  return idOf(reply.headers.location);
};
const act = (id: number, action: string, form: Record<string, string> = {}, browser: Browser = owner) => post(browser, `/admin/quotations/${id}`, `/admin/quotations/${id}/${action}`, form);
const row = async (id: number) => (await site.db.get<Record<string, string | number | null>>("SELECT * FROM quotations WHERE id = ?", id)) ?? {};

describe("writing and issuing", () => {
  test("a draft keeps its lines and totals, and has no number", async () => {
    const id = await draft();
    const saved = await row(id);
    assert.deepEqual([saved.status, saved.seq, saved.net, saved.tax, saved.total], ["draft", null, 999, 180, 1179]);
    const page = (await owner.send(`/admin/quotations/${id}`)).body;
    assert.ok(page.includes("Sample work") && page.includes("Draft quotation"));
  });

  test("a wrong form is refused with what to fix, and nothing is stored", async () => {
    const reply = await post(owner, "/admin/quotations/new", "/admin/quotations/create", goodForm({ customer_name: "", qty0: "0", unit0: "1.234", rate0: "101", valid_until: "2026-12-01" }));
    assert.equal(reply.status, 400);
    for (const text of ["customer's name", "Line 1: the quantity", "Line 1: the price", "Line 1: the tax", "last day"]) assert.ok(reply.body.includes(text), text);
    assert.equal((await site.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM quotations"))?.n, 0);
    assert.ok(reply.body.includes("Sample work"), "what was typed is given back");
  });

  test("a draft can be changed and then issued with the next number, and is locked", async () => {
    const id = await draft();
    const save = await post(owner, `/admin/quotations/${id}/edit`, `/admin/quotations/${id}/save`, goodForm({ customer_name: "Changed Name" }));
    assert.equal(save.status, 303);
    assert.equal((await row(id)).customer_name, "Changed Name");
    assert.equal((await act(id, "issue")).status, 303);
    const issued = await row(id);
    assert.deepEqual([issued.status, issued.seq, issued.prefix], ["issued", 1, "QUO-"]);
    assert.ok(String(issued.seller).includes('"name"'), "the seller details are kept as they were");
    const second = await draft();
    await act(second, "issue");
    assert.equal((await row(second)).seq, 2);
    assert.equal((await owner.send(`/admin/quotations/${id}/edit`)).status, 409);
    assert.equal((await post(owner, `/admin/quotations/${id}`, `/admin/quotations/${id}/save`, goodForm())).status, 409);
    assert.equal((await act(id, "delete", { confirm: "yes" })).status, 409, "only a draft is deleted");
  });

  test("an empty draft is not issued", async () => {
    const id = await draft({ desc0: "", qty0: "", unit0: "", rate0: "" });
    assert.equal((await act(id, "issue")).status, 400);
    assert.equal((await row(id)).status, "draft");
  });

  test("a draft is deleted only when the box is ticked", async () => {
    const id = await draft();
    assert.equal((await act(id, "delete")).status, 400);
    assert.equal((await act(id, "delete", { confirm: "yes" })).status, 303);
    assert.equal((await owner.send(`/admin/quotations/${id}`)).status, 404);
  });
});

describe("the answer of the customer", () => {
  test("is accepted or declined once, and one past its last day reads as expired", async () => {
    const id = await draft();
    assert.equal((await act(id, "accept")).status, 409, "a draft is not accepted");
    await act(id, "issue");
    assert.equal((await act(id, "accept")).status, 303);
    assert.equal((await row(id)).status, "accepted");
    assert.equal((await act(id, "decline")).status, 409);
    const other = await draft();
    await act(other, "issue");
    assert.match((await owner.send("/admin/quotations?view=issued")).body, /Test Customer/);
    site.clock.now = Date.parse("2026-12-18T04:30:00Z");
    const later = await site.signedIn("owner");
    assert.match((await later.send("/admin/quotations?view=expired")).body, /Test Customer/);
    assert.ok(!(await later.send("/admin/quotations?view=issued")).body.includes("Test Customer"));
    assert.equal((await post(later, `/admin/quotations/${other}`, `/admin/quotations/${other}/decline`)).status, 303);
    assert.equal((await row(other)).status, "declined");
  });

  test("an accepted one becomes one draft invoice with the same lines", { skip: !hasModule("invoicing") }, async () => {
    const id = await draft({ inclusive: "yes" });
    assert.equal((await act(id, "invoice")).status, 409, "only an accepted quotation");
    await act(id, "issue");
    await act(id, "accept");
    const made = await act(id, "invoice");
    assert.equal(made.status, 303);
    const invoiceId = Number(/\/admin\/invoices\/(\d+)/.exec(made.headers.location ?? "")?.[1]);
    const invoice = await site.db.get<Record<string, string | number | null>>("SELECT * FROM invoices WHERE id = ?", invoiceId);
    assert.deepEqual([invoice?.status, invoice?.seq, invoice?.customer_name, invoice?.inclusive, invoice?.total], ["draft", null, "Test Customer", 1, (await row(id)).total]);
    const lines = await site.db.all<{ description: string }>("SELECT description FROM invoice_lines WHERE invoice_id = ?", invoiceId);
    assert.deepEqual(lines.map((l) => l.description), ["Sample work"]);
    // pressing again leads to the same invoice
    assert.equal((await act(id, "invoice")).headers.location, `/admin/invoices/${invoiceId}`);
    assert.equal((await site.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM invoices"))?.n, 1);
  });
});

describe("printing and access", () => {
  test("the printable page speaks the language of the quotation, without a way to pay", async () => {
    const id = await draft();
    assert.ok((await owner.send(`/admin/quotations/${id}/print`)).body.includes("DRAFT"));
    await act(id, "issue");
    const page = (await owner.send(`/admin/quotations/${id}/print`)).body;
    for (const text of [ui(language, "quoWord"), `${ui(language, "quoNumber")} QUO-0001`, ui(language, "quoValid"), ui(language, "quoPreparedFor"), "Delivery is not included"]) assert.ok(page.includes(text), text);
    assert.ok(!page.includes(ui(language, "invHowToPay")));
  });

  test("is closed to visitors and to employees", async () => {
    const id = await draft();
    const visitor = site.browser();
    for (const path of ["/admin/quotations", "/admin/quotations/new", `/admin/quotations/${id}`, `/admin/quotations/${id}/print`]) assert.equal((await visitor.send(path)).headers.location, "/admin/login");
    for (const action of ["issue", "accept", "decline", "invoice", "delete", "save"]) assert.equal((await visitor.send(`/admin/quotations/${id}/${action}`, { form: {} })).status, 401);
    const employee = await site.signedIn("employee");
    assert.equal((await employee.send("/admin/quotations")).status, 403);
    assert.equal((await post(owner, `/admin/quotations/${id}`, `/admin/quotations/${id}/issue`)).status, 303);
    const manager = await site.signedIn("manager");
    assert.equal((await manager.send("/admin/quotations")).status, 200);
  });

  test("escapes what was typed and finds a quotation by customer or number", async () => {
    const id = await draft({ customer_name: '"><script>alert(1)</script>' });
    await act(id, "issue");
    const page = (await owner.send(`/admin/quotations/${id}`)).body;
    assert.ok(!page.includes("<script>alert"));
    assert.match((await owner.send("/admin/quotations?q=QUO-0001")).body, /QUO-0001/);
    assert.ok(!(await owner.send("/admin/quotations?q=%25")).body.includes("QUO-0001"), "a percent sign is only a percent sign");
    assert.equal((await owner.send("/admin/quotations?view=x%27%20OR%201=1")).status, 200);
  });
});

test("fills the customer into a new quotation without saving anything", async () => {
  const reply = await post(owner, "/admin/quotations/new", "/admin/quotations/start", { customer_name: "Filled Customer", customer_email: "filled@example.test" });
  assert.equal(reply.status, 200);
  assert.ok(reply.body.includes('value="Filled Customer"') && reply.body.includes('value="filled@example.test"'));
  assert.equal((await site.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM quotations"))?.n, 0);
  const employee = await site.signedIn("employee");
  assert.equal((await employee.send("/admin/quotations/new")).status, 403);
});
