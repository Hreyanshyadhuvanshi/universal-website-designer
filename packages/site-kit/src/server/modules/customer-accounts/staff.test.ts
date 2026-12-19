/** Staff accounts and the activity log: who may use them, and what cannot be done to the last owner. */
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { type Browser, startTestServer, type TestServer } from "../../testing/harness";

let site: TestServer;
let owner: Browser;
let ownerId: number;
before(async () => {
  site = await startTestServer();
  owner = await site.signedIn("owner");
});
after(() => site.close());

const STRONG = "a-long-test-password-1";
const post = async (browser: Browser, page: string, action: string, form: Record<string, string> = {}) => browser.send(action, { form: { _csrf: await browser.field(page), ...form } });
const idOf = async (email: string) => (await site.db.get<{ id: number }>("SELECT id FROM users WHERE email = ?", email))?.id as number;
const make = (email: string, role = "employee", extra: Record<string, string> = {}) => post(owner, "/admin/staff", "/admin/staff/create", { name: "Test Person", email, role, password: STRONG, ...extra });

const NEXT_ONE = "another-long-test-phrase-2";

describe("staff accounts", () => {
  test("the owner creates an account that can sign in, and it is in the activity log", async () => {
    ownerId = await idOf((await site.db.get<{ email: string }>("SELECT email FROM users WHERE role = 'owner' LIMIT 1"))?.email ?? "");
    const reply = await make("helper@example.test", "manager");
    assert.equal(reply.status, 303, reply.body.slice(0, 300));
    const row = await site.db.get<{ role: string; active: number }>("SELECT role, active FROM users WHERE email = 'helper@example.test'");
    assert.deepEqual([row?.role, row?.active], ["manager", 1]);
    const helper = site.browser();
    assert.equal((await helper.signIn("helper@example.test", STRONG)).status, 303);
    assert.equal((await helper.send("/admin")).status, 200);
    assert.ok((await owner.send("/admin/activity")).body.includes("staff.created"));
  });

  test("wrong details are refused with a reason and nothing is created", async () => {
    for (const [change, text] of [
      [{ password: "short" }, "12"],
      [{ role: "king" }, "Role must be"],
      [{ name: "" }, "name"],
    ] as const) {
      const reply = await make("other@example.test", "employee", change);
      assert.equal(reply.status, 400);
      assert.ok(reply.body.includes(text), text);
    }
    assert.equal((await make("helper@example.test")).status, 400, "an email address is used once");
    assert.equal(await idOf("other@example.test"), undefined);
  });

  test("a changed role applies at once, and a switched-off account is signed out", async () => {
    await make("temp@example.test", "manager");
    const temp = site.browser();
    await temp.signIn("temp@example.test", STRONG);
    assert.ok((await temp.send("/admin")).body.includes("(manager)"));
    const id = await idOf("temp@example.test");
    await post(owner, `/admin/staff/${id}`, `/admin/staff/${id}/save`, { name: "Temp", role: "employee" });
    assert.ok((await temp.send("/admin")).body.includes("(employee)"), "the role is read on every request");
    await post(owner, `/admin/staff/${id}`, `/admin/staff/${id}/active`, { active: "no" });
    assert.equal((await temp.send("/admin")).status, 303);
    assert.equal((await site.browser().signIn("temp@example.test", STRONG)).status, 401);
    await post(owner, `/admin/staff/${id}`, `/admin/staff/${id}/active`, { active: "yes" });
    assert.equal((await site.browser().signIn("temp@example.test", STRONG)).status, 303);
  });

  test("a new password signs the person out everywhere", async () => {
    const id = await idOf("helper@example.test");
    const old = site.browser();
    await old.signIn("helper@example.test", STRONG);
    assert.equal((await post(owner, `/admin/staff/${id}`, `/admin/staff/${id}/password`, { password: NEXT_ONE })).status, 303);
    assert.equal((await old.send("/admin")).status, 303);
    assert.equal((await site.browser().signIn("helper@example.test", NEXT_ONE)).status, 303);
    assert.equal((await post(owner, `/admin/staff/${id}`, `/admin/staff/${id}/password`, { password: "short" })).status, 400);
  });

  test("the only owner cannot be switched off, made a manager, or switch off themselves", async () => {
    const page = `/admin/staff/${ownerId}`;
    assert.equal((await post(owner, page, `${page}/save`, { name: "Owner", role: "manager" })).status, 400);
    assert.equal((await post(owner, page, `${page}/active`, { active: "no" })).status, 400);
    assert.equal((await site.db.get<{ role: string; active: number }>("SELECT role, active FROM users WHERE id = ?", ownerId))?.role, "owner");
    // with a second owner the first may become a manager
    await make("second@example.test", "owner");
    assert.equal((await post(owner, page, `${page}/save`, { name: "Owner", role: "manager" })).status, 303);
    await site.db.run("UPDATE users SET role = 'owner' WHERE id = ?", ownerId);
  });

  test("only owners see staff and the activity log", async () => {
    for (const role of ["manager", "employee"] as const) {
      const other = await site.signedIn(role);
      for (const path of ["/admin/staff", `/admin/staff/${ownerId}`, "/admin/activity"]) assert.equal((await other.send(path)).status, 403, `${role} ${path}`);
      assert.equal((await other.send("/admin/staff/create", { form: { _csrf: "x" } })).status, 403);
    }
    assert.equal((await site.browser().send("/admin/staff")).status, 303);
  });
});

describe("activity log", () => {
  test("shows who did what, newest first, in pages", async () => {
    for (let i = 0; i < 55; i++) await site.db.run("INSERT INTO audit_log (at, user_id, action, detail) VALUES (?, NULL, 'test.entry', ?)", 1_800_000_000_000 + i, `entry-${i}`);
    const first = (await owner.send("/admin/activity")).body;
    assert.ok(first.includes("entry-54") && !first.includes("entry-0<"), "newest on the first page");
    const second = (await owner.send("/admin/activity?page=2")).body;
    assert.ok(second.includes("Newer") && second.includes("entry-0<"));
  });
});
