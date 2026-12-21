/** Reviews: the public form, the approval by staff, and what the public page shows. Runs on every website that has the reviews module. */
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, test } from "node:test";
import { siteConfig, startTestServer, type TestServer } from "../../testing/harness";

const main: string = siteConfig().locales.default;

let site: TestServer;
before(async () => {
  site = await startTestServer({ REVIEW_LIMIT_PER_HOUR: "3" });
});
after(async () => {
  await site.close();
});
beforeEach(async () => {
  await site.db.run("DELETE FROM rate_limits");
  await site.db.run("DELETE FROM reviews");
});

const write = (extra: Record<string, string> = {}, headers: Record<string, string> = {}) =>
  site.browser().send("/reviews", { form: { name: "Test Visitor", rating: "5", body: "A fictional kind word.", consent: "yes", locale: main, company_url: "", ...extra }, headers });
const count = async (status?: string) => (await site.db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM reviews ${status ? "WHERE status = ?" : ""}`, ...(status ? [status] : [])))?.n;
const add = (name: string, rating: number, body: string, status: string) =>
  site.db.run("INSERT INTO reviews (created_at, updated_at, name, rating, body, locale, status) VALUES (?, ?, ?, ?, ?, ?, ?)", site.clock.now, site.clock.now, name, rating, body, main, status);

describe("public page", () => {
  test("shows nothing invented when there are no reviews, and a form that posts to this website", async () => {
    const page = await site.browser().send("/reviews");
    assert.equal(page.status, 200);
    assert.match(page.body, /action="\/reviews" method="post"/);
    assert.match(page.body, /name="company_url"/);
    assert.doesNotMatch(page.body, /<blockquote>/);
  });

  test("keeps a new review as waiting, and does not show it until staff approved it", async () => {
    const reply = await write({ body: "Waiting for approval" });
    assert.equal(reply.status, 303);
    assert.equal(reply.headers.location, `/reviews?sent=1&lang=${main}`);
    assert.equal(await count("pending"), 1);
    assert.doesNotMatch((await site.browser().send("/reviews")).body, /Waiting for approval/);
    assert.match((await site.browser().send(reply.headers.location as string)).body, /role="status"/);
  });

  test("lists only approved reviews, escaped, with the average of those", async () => {
    await add("Asha", 5, "Shown <b>as written</b>", "approved");
    await add("Ravi", 3, "Also shown", "approved");
    await add("Hidden One", 1, "Never shown", "hidden");
    await add("Waiting One", 1, "Not yet shown", "pending");
    const page = (await site.browser().send("/reviews")).body;
    assert.match(page, /Shown &lt;b&gt;as written&lt;\/b&gt;/);
    assert.ok(page.includes("Also shown"));
    assert.ok(!page.includes("Never shown") && !page.includes("Not yet shown"));
    assert.ok(page.includes("4.0 / 5"), "the average counts the approved ones only");
    assert.ok(page.includes("2 "), "two reviews are counted");
  });

  test("shows the form again, with what was typed, when something is wrong, and keeps nothing", async () => {
    const wrong: Record<string, string>[] = [{ name: "" }, { rating: "6" }, { rating: "x" }, { body: "no" }, { body: "x".repeat(1001) }, { consent: "" }];
    for (const bad of wrong) {
      const reply = await write(bad);
      assert.equal(reply.status, 400, JSON.stringify(bad).slice(0, 60));
      assert.match(reply.body, /field-error/);
    }
    const typed = await write({ rating: "9", name: "Kept <i>Name</i>" });
    assert.match(typed.body, /Kept &lt;i&gt;Name&lt;\/i&gt;/);
    assert.equal(await count(), 0);
  });

  test("refuses a stranger's origin and a robot, and limits one visitor", async () => {
    assert.equal((await site.browser().send("/reviews", { form: { name: "A", rating: "5", body: "A fictional kind word.", consent: "yes" }, origin: "https://evil.example" })).status, 403);
    assert.equal((await write({ company_url: "https://spam.example" })).status, 303);
    assert.equal(await count(), 0);
    for (let i = 0; i < 3; i++) assert.equal((await write({}, { "x-forwarded-for": "203.0.113.9" })).status, 303);
    assert.equal((await write({}, { "x-forwarded-for": "203.0.113.9" })).status, 429);
    assert.equal(await count(), 3);
  });

  test("closes the form when too many reviews are waiting", async () => {
    for (let i = 0; i < 500; i++) await add(`W${i}`, 4, "Waiting review text", "pending");
    assert.equal((await write({}, { "x-forwarded-for": "203.0.113.20" })).status, 429);
    assert.equal(await count(), 500);
  });
});

describe("staff screens", () => {
  const make = async () => (await add("Asha", 4, "A fictional kind word.", "pending")).lastId;

  test("need a sign-in; any staff member reads, and only manager or owner approves", async () => {
    const id = await make();
    assert.equal((await site.browser().send("/admin/reviews")).status, 303);
    const employee = await site.signedIn("employee");
    const list = await employee.send("/admin/reviews");
    assert.equal(list.status, 200);
    assert.ok(list.body.includes(`/admin/reviews/${id}`));
    assert.equal((await employee.send(`/admin/reviews/${id}`)).status, 200);
    assert.equal((await employee.send(`/admin/reviews/${id}/status`, { form: { _csrf: await employee.field(`/admin/reviews/${id}`), status: "approved" } })).status, 403);
    const manager = await site.signedIn("manager");
    const token = await manager.field(`/admin/reviews/${id}`);
    assert.equal((await manager.send(`/admin/reviews/${id}/status`, { form: { _csrf: token, status: "bad" } })).status, 400);
    assert.equal((await manager.send(`/admin/reviews/${id}/status`, { form: { _csrf: token, status: "approved" } })).status, 303);
    assert.match((await site.browser().send("/reviews")).body, /A fictional kind word\./);
    await manager.send(`/admin/reviews/${id}/status`, { form: { _csrf: token, status: "hidden" } });
    assert.doesNotMatch((await site.browser().send("/reviews")).body, /A fictional kind word\./);
  });

  test("cannot change the words of a review, only show or hide it", async () => {
    const id = await make();
    const owner = await site.signedIn("owner");
    const page = (await owner.send(`/admin/reviews/${id}`)).body;
    assert.doesNotMatch(page, /<textarea|name="body"/);
    const tried = await owner.send(`/admin/reviews/${id}`, { form: { _csrf: await owner.field(`/admin/reviews/${id}`), body: "changed" } });
    assert.ok([404, 405].includes(tried.status), `no way to post new words (${tried.status})`);
    assert.equal((await site.db.get<{ body: string }>("SELECT body FROM reviews WHERE id = ?", id))?.body, "A fictional kind word.");
  });

  test("only the owner deletes, and only with the box ticked", async () => {
    const id = await make();
    const manager = await site.signedIn("manager");
    assert.equal((await manager.send(`/admin/reviews/${id}/delete`, { form: { _csrf: await manager.field(`/admin/reviews/${id}`), confirm: "yes" } })).status, 403);
    const owner = await site.signedIn("owner");
    const token = await owner.field(`/admin/reviews/${id}`);
    assert.equal((await owner.send(`/admin/reviews/${id}/delete`, { form: { _csrf: token } })).status, 400);
    assert.equal((await owner.send(`/admin/reviews/${id}/delete`, { form: { _csrf: token, confirm: "yes" } })).status, 303);
    assert.equal(await count(), 0);
  });

  test("a hidden review may be cleared out when old requests are, an approved one never", async () => {
    const { serverModules } = await import("../index");
    assert.deepEqual(serverModules.reviews?.requests, { table: "reviews", done: ["hidden"] });
  });
});
