/** Public form and admin list: validation, limits and authorisation. */
import assert from "node:assert/strict";
import { join } from "node:path";
import { after, before, beforeEach, describe, test } from "node:test";
import { ui } from "../../../i18n";
import { openSqlite } from "../../db";
import { siteConfig, startTestServer, type TestServer } from "../../testing/harness";

let site: TestServer;
before(async () => {
  site = await startTestServer();
});
after(() => site.close());
beforeEach(async () => {
  await site.db.run("DELETE FROM rate_limits");
  await site.db.run("DELETE FROM enquiries");
});

// The tests run on every website, so they speak its own main language.
const language: string = siteConfig().locales.default;
const valid = { name: "Test Visitor", phone: "+91 00000 00000", email: "visitor@example.test", message: "A fictional question.", locale: language, company_url: "" };
const count = async () => (await site.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM enquiries"))?.n;
const send = (form: Record<string, string>) => site.browser().send("/enquiry", { form });
const contactPath = () => {
  const page = siteConfig().pages.find((p: { sections: { type: string }[] }) => p.sections.some((s) => s.type === "contact"));
  return page.slug ? `/${page.slug}/` : "/";
};

describe("public form", () => {
  test("is on the contact page and posts to this website", async () => {
    const page = await site.browser().send(contactPath());
    assert.equal(page.status, 200);
    assert.match(page.body, /<form action="(\.\.\/)*enquiry" method="post">/);
    assert.match(page.body, /name="company_url"/);
  });

  test("stores a valid enquiry and answers with a thank-you page", async () => {
    const reply = await send(valid);
    assert.equal(reply.status, 303);
    assert.equal(reply.headers.location, `/enquiry/sent?lang=${language}`);
    assert.equal(await count(), 1);
    const thanks = await site.browser().send(`/enquiry/sent?lang=${language}`);
    assert.equal(thanks.status, 200);
    assert.ok(thanks.body.includes(ui(language, "enquirySentTitle")));
  });

  test("refuses incomplete or wrong input and keeps the typed text, safely", async () => {
    const reply = await send({ ...valid, name: "", phone: "abc", email: "not-an-address", message: '"><script>alert(1)</script>' });
    assert.equal(reply.status, 400);
    for (const key of ["errName", "errPhone", "errEmail"] as const) assert.ok(reply.body.includes(ui(language, key)), key);
    assert.ok(!reply.body.includes("<script>alert"));
    assert.match(reply.body, /&lt;script&gt;alert/);
    assert.equal((await send({ ...valid, message: "x".repeat(2001) })).status, 400);
    assert.equal(await count(), 0);
  });

  test("accepts the form only from the website itself", async () => {
    const visitor = site.browser();
    assert.equal((await visitor.send("/enquiry", { form: valid, origin: "https://evil.example" })).status, 403);
    assert.equal((await visitor.send("/enquiry", { form: valid, origin: null })).status, 403);
    assert.equal((await visitor.send("/enquiry", { form: valid, headers: { "content-type": "text/plain" } })).status, 415);
    assert.equal((await send({ ...valid, message: "x".repeat(40_000) })).status, 413);
    assert.equal((await visitor.send("/enquiry")).status, 405);
    assert.equal(await count(), 0);
  });

  test("an accepted enquiry is on the disk before the visitor is thanked", async () => {
    const settle = site.db.settle;
    const seen: number[] = [];
    site.db.settle = async () => {
      seen.push((await count()) ?? 0);
      await settle();
    };
    try {
      assert.equal((await send(valid)).status, 303);
      assert.deepEqual(seen, [1], "stored first, then written to the disk, once");
      assert.deepEqual(await site.db.get("PRAGMA synchronous"), { synchronous: 1 }, "the other writes stay fast");
    } finally {
      site.db.settle = settle;
    }
  });

  test("says in the log when a proxy is used but not set up", async () => {
    const proxied = await startTestServer({ PUBLIC_ORIGIN: "https://www.example.test" });
    try {
      for (let i = 0; i < 2; i++) await proxied.browser().send("/admin/login", { headers: { "x-forwarded-for": "203.0.113.9" } });
      assert.equal(proxied.logs.filter((line) => line.includes("TRUST_PROXY=1")).length, 1, "once, not for every visitor");
    } finally {
      await proxied.close();
    }
  });

  test("silently drops automatic form fillers", async () => {
    assert.equal((await send({ ...valid, company_url: "https://spam.example" })).status, 303);
    assert.equal(await count(), 0);
  });

  test("limits how many enquiries one visitor can send", async () => {
    for (let i = 0; i < 5; i++) assert.equal((await send(valid)).status, 303);
    const blocked = await send(valid);
    assert.equal(blocked.status, 429);
    assert.ok(Number(blocked.headers["retry-after"]) > 0);
    // A forged forwarding header does not give a new identity.
    assert.equal((await site.browser().send("/enquiry", { form: valid, headers: { "x-forwarded-for": "203.0.113.9" } })).status, 429);
    assert.equal(await count(), 5);
    site.clock.now += 61 * 60_000;
    assert.equal((await send(valid)).status, 303);
  });

  test("also limits repeated invalid attempts", async () => {
    let last = 0;
    for (let i = 0; i < 31; i++) last = (await send({ ...valid, name: "" })).status;
    assert.equal(last, 429);
  });
});

describe("admin list", () => {
  test("is closed to visitors", async () => {
    await send(valid);
    const visitor = site.browser();
    for (const path of ["/admin/enquiries", "/admin/enquiries/1"]) {
      const reply = await visitor.send(path);
      assert.equal(reply.status, 303, path);
      assert.ok(!reply.body.includes("Test Visitor"));
    }
    const id = (await site.db.get<{ id: number }>("SELECT id FROM enquiries"))?.id;
    assert.equal((await visitor.send(`/admin/enquiries/${id}/delete`, { form: { confirm: "yes" } })).status, 401);
    assert.equal((await visitor.send(`/admin/enquiries/${id}/status`, { form: { status: "closed" } })).status, 401);
    assert.equal(await count(), 1);
  });

  test("shows enquiries with customer text escaped and stored literally", async () => {
    const message = "<img src=x onerror=alert(1)> '; DROP TABLE enquiries; --";
    await send({ ...valid, message });
    const row = await site.db.get<{ id: number; message: string }>("SELECT id, message FROM enquiries");
    assert.equal(row?.message, message);
    const owner = await site.signedIn("owner");
    for (const path of ["/admin/enquiries", `/admin/enquiries/${row?.id}`]) {
      const page = await owner.send(path);
      assert.equal(page.status, 200);
      assert.ok(!page.body.includes("<img src=x"));
      assert.match(page.body, /&lt;img src=x/);
    }
    assert.equal((await owner.send("/admin/enquiries?status=new%27%20OR%201=1")).status, 200);
    assert.equal((await owner.send("/admin/enquiries/999999")).status, 404);
    assert.equal((await owner.send("/admin/enquiries/1%20OR%201")).status, 404);
  });

  test("lets staff mark enquiries but only the owner delete them", async () => {
    await send(valid);
    const id = (await site.db.get<{ id: number }>("SELECT id FROM enquiries"))?.id as number;
    const path = `/admin/enquiries/${id}`;
    const employee = await site.signedIn("employee");
    const token = await employee.field(path);
    assert.ok(!(await employee.send(path)).body.includes(`${path}/delete`));
    assert.equal((await employee.send(`${path}/status`, { form: { _csrf: "", status: "read" } })).status, 403);
    assert.equal((await employee.send(`${path}/status`, { form: { _csrf: token, status: "nonsense" } })).status, 400);
    assert.equal((await employee.send(`${path}/status`, { form: { _csrf: token, status: "read" } })).status, 303);
    assert.equal((await site.db.get<{ status: string }>("SELECT status FROM enquiries"))?.status, "read");
    assert.equal((await employee.send(`${path}/delete`, { form: { _csrf: token, confirm: "yes" } })).status, 403);

    const manager = await site.signedIn("manager");
    assert.equal((await manager.send(`${path}/delete`, { form: { _csrf: await manager.field(path), confirm: "yes" } })).status, 403);
    assert.equal(await count(), 1);

    const owner = await site.signedIn("owner");
    const ownerToken = await owner.field(path);
    assert.equal((await owner.send(`${path}/delete`, { form: { _csrf: ownerToken } })).status, 400);
    assert.equal((await owner.send(`${path}/delete`, { form: { _csrf: ownerToken, confirm: "yes" } })).status, 303);
    assert.equal(await count(), 0);
    const log = await site.db.all<{ action: string }>("SELECT action FROM audit_log WHERE action LIKE 'enquiry.%'");
    assert.deepEqual(log.map((l) => l.action).sort(), ["enquiry.deleted", "enquiry.status"]);
  });

  test("keeps enquiries across a restart and in a backup", async () => {
    await send(valid);
    await site.restart();
    assert.equal(await count(), 1);
    const target = join(site.dir, "copy.db");
    await site.db.backupTo(target);
    const copy = openSqlite(target);
    assert.equal((await copy.get<{ name: string }>("SELECT name FROM enquiries"))?.name, "Test Visitor");
    await copy.close();
  });
});
