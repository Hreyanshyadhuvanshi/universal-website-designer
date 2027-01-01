/** "Find a customer": everything about a person on one page, and only what the role may see. */
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { peopleOf, roleMay } from "../../contract";
import { hasModule, startTestServer, type TestServer } from "../../testing/harness";

const skip = hasModule("enquiry-management") ? false : "this website has no contact form";

describe("find a customer", () => {
  let site: TestServer;
  before(async () => {
    site = await startTestServer();
  });
  after(() => site.close());
  const add = (name: string, phone: string, email = "") =>
    site.db.run("INSERT INTO enquiries (created_at, updated_at, name, phone, email, message, locale, status) VALUES (?, ?, ?, ?, ?, 'm', 'en', 'new')", site.clock.now, site.clock.now, name, phone, email);

  test("by a part of the name, and by the phone however it is written", { skip }, async () => {
    await add("Sample Asha", "+91 00000 12345");
    await add("Sample Ravi", "(000) 006-7890", "Shop_1@example.com");
    await add("<b>100%</b>", "00000 99999");
    const staff = await site.signedIn("employee");
    const find = async (q: string) => (await staff.send(`/admin/find?${new URLSearchParams({ q })}`)).body;
    const asha = await find("asha");
    assert.match(asha, /<a href="\/admin\/enquiries\/\d+">Sample Asha<\/a>/);
    assert.ok(!asha.includes("Sample Ravi"));
    for (const phone of ["0000012345", "+91 00000-12345", "12345", "+910000012345"]) assert.ok((await find(phone)).includes("Sample Asha"), phone);
    assert.ok((await find("0000067890")).includes("Sample Ravi"));
    const odd = await find("100%");
    assert.ok(odd.includes("&lt;b&gt;100%&lt;/b&gt;") && !odd.includes("<b>100%"), "a name is never read as HTML");
    assert.ok(!(await find("%%")).includes("Sample Asha"), "% is an ordinary character");
    assert.ok((await find("nobody of this name")).includes("Nothing found"));
    for (const mail of ["shop_1@example.com", "SHOP_1"]) assert.ok((await find(mail)).includes("Sample Ravi"), mail);
    assert.ok(!(await find("shopx1@")).includes("Sample Ravi"), "_ is an ordinary character");
    assert.ok((await find("123")).includes("Type at least 2 letters"));
    for (let i = 0; i < 21; i++) await add(`Sample Twin ${i}.`, "00000 55555");
    const many = await find("Sample Twin");
    assert.ok(many.includes("only the newest 20") && many.includes("Sample Twin 20.") && !many.includes("Sample Twin 0."));
    const home = await staff.send("/admin");
    assert.ok(home.body.includes('action="/admin/find"') && home.body.includes('href="/admin/find"'));
  });

  test("an invoice by its number, and a draft has none yet", { skip: hasModule("invoicing") ? false : "this website has no invoices" }, async () => {
    const invoice = (name: string, seq: number | null) =>
      site.db.run("INSERT INTO invoices (created_at, updated_at, status, seq, prefix, customer_name, currency, locale, issue_date, due_date) VALUES (?, ?, ?, ?, ?, ?, 'INR', 'en', '2027-01-01', '2027-01-15')", site.clock.now, site.clock.now, seq ? "issued" : "draft", seq, seq ? "INV-" : "", name);
    await invoice("Sample Meera", 12);
    await invoice("Sample Kabir", 112);
    await invoice("Sample Draft", null);
    const owner = await site.signedIn("owner");
    for (const q of ["INV-0012", "inv-0012", "12", "#12", "0012"]) {
      const { body } = await owner.send(`/admin/find?${new URLSearchParams({ q })}`);
      assert.ok(body.includes("Sample Meera") && body.includes("INV-0012") && !body.includes("Sample Kabir"), q);
    }
    for (const q of ["0", "0000"]) assert.ok(!(await owner.send(`/admin/find?q=${q}`)).body.includes("Sample Draft"), q);
  });

  test("only for staff who are signed in", async () => {
    const reply = await site.browser().send("/admin/find?q=asha");
    assert.equal(reply.status, 303);
    assert.equal(reply.headers.location, "/admin/login");
  });

  test("every module names real columns and its own list, and a role finds only what it may open", async () => {
    for (const module of site.app.modules) {
      if (!module.people) continue;
      const { table, who, path, day = "created_at", phone = true, email = "email", number, shortNumber } = module.people;
      await site.db.all(`SELECT id, ${who}, ${phone ? "phone" : "''"}, ${day}, ${email || "''"}, ${number ?? "''"}, ${shortNumber ?? "''"}, status FROM ${table} LIMIT 1`);
      assert.ok(module.routes.some((r) => r.method === "GET" && r.path === `${path}/:id`), `${module.id}: ${path}/:id`);
      const link = module.adminLinks?.find((l) => l.path === path);
      assert.ok(link, `${module.id}: ${path} is in the menu`);
      for (const role of ["owner", "manager", "employee"] as const) assert.equal(peopleOf(site.app.modules, role).some((p) => p.path === path), roleMay(site.app.modules, role, link.permission));
    }
  });
});
