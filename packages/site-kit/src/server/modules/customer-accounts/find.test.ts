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
  const add = (name: string, phone: string) =>
    site.db.run("INSERT INTO enquiries (created_at, updated_at, name, phone, email, message, locale, status) VALUES (?, ?, ?, ?, '', 'm', 'en', 'new')", site.clock.now, site.clock.now, name, phone);

  test("by a part of the name, and by the phone however it is written", { skip }, async () => {
    await add("Sample Asha", "+91 00000 12345");
    await add("Sample Ravi", "(000) 006-7890");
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
    assert.ok((await find("nobody of this name")).includes("Nobody found"));
    assert.ok((await find("123")).includes("Type at least 2 letters"));
    for (let i = 0; i < 21; i++) await add(`Sample Twin ${i}.`, "00000 55555");
    const many = await find("Sample Twin");
    assert.ok(many.includes("only the newest 20") && many.includes("Sample Twin 20.") && !many.includes("Sample Twin 0."));
    const home = await staff.send("/admin");
    assert.ok(home.body.includes('action="/admin/find"') && home.body.includes('href="/admin/find"'));
  });

  test("only for staff who are signed in", async () => {
    const reply = await site.browser().send("/admin/find?q=asha");
    assert.equal(reply.status, 303);
    assert.equal(reply.headers.location, "/admin/login");
  });

  test("every module names real columns and its own list, and a role finds only what it may open", async () => {
    for (const module of site.app.modules) {
      if (!module.people) continue;
      const { table, who, path, day = "created_at", phone = true } = module.people;
      await site.db.all(`SELECT id, ${who}, ${phone ? "phone" : "''"}, ${day}, status FROM ${table} LIMIT 1`);
      assert.ok(module.routes.some((r) => r.method === "GET" && r.path === `${path}/:id`), `${module.id}: ${path}/:id`);
      const link = module.adminLinks?.find((l) => l.path === path);
      assert.ok(link, `${module.id}: ${path} is in the menu`);
      for (const role of ["owner", "manager", "employee"] as const) assert.equal(peopleOf(site.app.modules, role).some((p) => p.path === path), roleMay(site.app.modules, role, link.permission));
    }
  });
});
