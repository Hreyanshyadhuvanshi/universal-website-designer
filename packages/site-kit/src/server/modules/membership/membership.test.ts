/** Membership: who may see and change members, validation, what is due, renewing and deleting. */
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, test } from "node:test";
import { type Browser, startTestServer, type TestServer } from "../../testing/harness";
import { addMonths } from "./index";

let site: TestServer;
before(async () => {
  site = await startTestServer();
});
after(() => site.close());
beforeEach(async () => {
  await site.db.run("DELETE FROM members");
  // A fixed moment: 10:00 in India on 3 December 2026.
  site.clock.now = Date.parse("2026-12-03T04:30:00Z");
});

const valid = { name: "Test Member", phone: "+91 00000 00000", email: "", plan: "Monthly", starts: "2026-12-01", ends: "2027-01-01", note: "" };
interface Row {
  id: number;
  name: string;
  status: string;
  starts: string;
  ends: string;
  note: string;
}
const rows = () => site.db.all<Row>("SELECT * FROM members ORDER BY id");
const last = async () => (await rows()).at(-1) as Row;
async function post(browser: Browser, path: string, form: Record<string, string>, tokenFrom = path) {
  const token = await browser.field(tokenFrom, "_csrf");
  return browser.send(path, { form: { _csrf: token, ...form } });
}
const add = (browser: Browser, change: Record<string, string> = {}) => post(browser, "/admin/members", { ...valid, ...change }, "/admin/members/new");

describe("access", () => {
  test("is closed to visitors", async () => {
    const visitor = site.browser();
    for (const path of ["/admin/members", "/admin/members/new", "/admin/members/1"]) assert.equal((await visitor.send(path)).headers.location, "/admin/login");
    for (const path of ["/admin/members", "/admin/members/1/edit", "/admin/members/1/renew", "/admin/members/1/status", "/admin/members/1/delete"]) assert.equal((await visitor.send(path, { form: {} })).status, 401);
    assert.equal((await rows()).length, 0);
  });

  test("lets staff add and change members but only the owner delete", async () => {
    const staff = await site.signedIn("employee");
    assert.equal((await add(staff)).status, 303);
    const { id } = await last();
    assert.equal((await post(staff, `/admin/members/${id}/delete`, { confirm: "yes" }, `/admin/members/${id}`)).status, 403);
    const owner = await site.signedIn("owner");
    assert.equal((await post(owner, `/admin/members/${id}/delete`, {}, `/admin/members/${id}`)).status, 400);
    assert.equal((await post(owner, `/admin/members/${id}/delete`, { confirm: "yes" }, `/admin/members/${id}`)).status, 303);
    assert.equal((await rows()).length, 0);
    assert.equal((await owner.send(`/admin/members/${id}`)).status, 404);
  });
});

describe("adding and changing", () => {
  test("refuses wrong values and keeps what was typed", async () => {
    const staff = await site.signedIn("manager");
    const changes: Record<string, string>[] = [{ name: "  " }, { phone: "abc" }, { phone: "" }, { email: "wrong" }, { starts: "2026-02-30" }, { ends: "" }, { ends: "2026-11-30" }, { plan: "x".repeat(101) }, { note: "x".repeat(1001) }];
    for (const change of changes) assert.equal((await add(staff, change)).status, 400, JSON.stringify(change));
    const reply = await add(staff, { name: '"><script>alert(1)</script>', phone: "" });
    assert.ok(!reply.body.includes("<script>alert"));
    assert.ok(reply.body.includes("&lt;script&gt;"), "the typed text is kept, made safe");
    assert.equal((await rows()).length, 0);
  });

  test("stores a member and shows it safely", async () => {
    const staff = await site.signedIn("manager");
    assert.equal((await add(staff, { name: "<b>Bold</b> Name", note: "Line one\r\nline two" })).status, 303);
    const row = await last();
    assert.equal(row.status, "active");
    assert.equal(row.note, "Line one\nline two");
    const page = (await staff.send(`/admin/members/${row.id}`)).body;
    assert.ok(!page.includes("<b>Bold"));
    assert.match(page, /https:\/\/wa\.me\/910000000000\?text=/);
  });

  test("does not let one window overwrite another", async () => {
    const [first, second] = [await site.signedIn("owner"), await site.signedIn("manager")];
    await add(first);
    const { id } = await last();
    const page = `/admin/members/${id}`;
    const [a, b] = [await first.field(page, "version"), await second.field(page, "version")];
    const edit = (browser: Browser, version: string, name: string) => post(browser, `${page}/edit`, { ...valid, name, version }, page);
    assert.equal((await edit(first, a, "First name")).status, 303);
    const conflict = await edit(second, b, "Second name");
    assert.equal(conflict.status, 409);
    assert.match(conflict.body, /Second name/, "the typed text is not lost");
    assert.equal((await last()).name, "First name");
  });
});

describe("what is due", () => {
  test("lists what ends within a week or has run out, and finds people by name or phone", async () => {
    const staff = await site.signedIn("employee");
    for (const [name, ends] of [["Far Person", "2027-03-01"], ["Soon Person", "2026-12-08"], ["Late Person", "2026-12-02"], ["Today Person", "2026-12-03"]] as const) await add(staff, { name, ends });
    const view = async (query: string) => (await staff.send(`/admin/members${query}`)).body;
    const soon = await view("?view=expiring");
    assert.ok(soon.includes("Soon Person") && soon.includes("Today Person") && !soon.includes("Late Person") && !soon.includes("Far Person"));
    const late = await view("?view=expired");
    assert.ok(late.includes("Late Person") && !late.includes("Soon Person"));
    assert.ok((await view("?q=far")).includes("Far Person"));
    assert.ok(!(await view("?q=far")).includes("Soon Person"));
    assert.ok(!(await view("?q=%25")).includes("Far Person"), "a percent sign is only a percent sign");
    assert.equal((await staff.send("/admin/members?view=x%27%20OR%201=1")).status, 200);
    site.clock.now = Date.parse("2026-12-09T04:30:00Z");
    // A week later the earlier sign-in has expired.
    const later = await site.signedIn("employee");
    assert.ok((await later.send("/admin/members?view=expired")).body.includes("Soon Person"), "a week later it has run out");
  });
});

describe("renewing", () => {
  test("counts from the end date, or from today when it already ran out, and makes it active", async () => {
    const staff = await site.signedIn("employee");
    await add(staff, { ends: "2026-12-20" });
    const { id } = await last();
    const renew = (months: string) => post(staff, `/admin/members/${id}/renew`, { months }, `/admin/members/${id}`);
    assert.equal((await renew("2")).status, 400);
    assert.equal((await renew("1")).status, 303);
    assert.equal((await last()).ends, "2027-01-20");
    await post(staff, `/admin/members/${id}/status`, { status: "ended" }, `/admin/members/${id}`);
    site.clock.now = Date.parse("2027-03-10T04:30:00Z");
    const later = await site.signedIn("employee");
    const renewLater = (months: string) => post(later, `/admin/members/${id}/renew`, { months }, `/admin/members/${id}`);
    assert.equal((await renewLater("3")).status, 303);
    assert.deepEqual([(await last()).ends, (await last()).status], ["2027-06-10", "active"]);
  });

  test("clamps the end of a short month", () => {
    assert.equal(addMonths("2026-01-31", 1), "2026-02-28");
    assert.equal(addMonths("2028-01-31", 1), "2028-02-29");
    assert.equal(addMonths("2026-11-30", 3), "2027-02-28");
    assert.equal(addMonths("2026-12-15", 12), "2027-12-15");
  });

  test("pauses, ends and rejects an unknown status", async () => {
    const staff = await site.signedIn("employee");
    await add(staff);
    const { id } = await last();
    const set = (status: string) => post(staff, `/admin/members/${id}/status`, { status }, `/admin/members/${id}`);
    assert.equal((await set("gone")).status, 400);
    assert.equal((await set("paused")).status, 303);
    assert.equal((await last()).status, "paused");
    assert.ok(!(await staff.send("/admin/members?view=expiring")).body.includes("Test Member"));
  });
});
