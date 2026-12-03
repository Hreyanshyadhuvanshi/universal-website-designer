/** Site visit requests: validation, limits, authorisation, confirmation and notes. */
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, test } from "node:test";
import { ui } from "../../../i18n";
import { isGone, propertySlug, propertyTitle, visitable } from "../../../sections/properties";
import type { SiteConfig } from "../../../schema";
import { type Browser, siteConfig, startTestServer, type TestServer } from "../../testing/harness";

let site: TestServer;
before(async () => {
  site = await startTestServer();
});
after(() => site.close());
const reset = async () => {
  await site.db.run("DELETE FROM rate_limits");
  await site.db.run("DELETE FROM site_visits");
};
beforeEach(async () => {
  await reset();
  // A fixed moment: 10:00 in India on 3 December 2026.
  site.clock.now = Date.parse("2026-12-03T04:30:00Z");
});

// The tests run on every website, so they use its own language and its own listings.
const config: SiteConfig = siteConfig();
const language: string = config.locales.default;
const available = visitable(config);
const listing = available[0];
const valid = { name: "Test Visitor", phone: "+91 00000 00000", email: "", property: listing?.id ?? "", date: "2026-12-10", time: "morning", note: "First line\r\nsecond line", consent: "yes", locale: language, company_url: "" };
const send = (form: Record<string, string>) => site.browser().send("/visit-request", { form });
const count = async () => (await site.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM site_visits"))?.n;

interface Row {
  id: number;
  status: string;
  property_id: string;
  property_name: string;
  note: string;
  confirmed_date: string;
  confirmed_time: string;
  staff_note: string;
}
const row = async () => (await site.db.get<Row>("SELECT * FROM site_visits ORDER BY id DESC LIMIT 1")) as Row;

const visitPage = () => {
  const page = config.pages.find((p) => p.sections.some((s) => s.type === "properties" && s.variant === "visit"));
  return page?.slug ? `/${page.slug}/` : "/";
};

async function act(browser: Browser, id: number, action: string, form: Record<string, string>) {
  const token = await browser.field(`/admin/visits/${id}`);
  return browser.send(`/admin/visits/${id}/${action}`, { form: { _csrf: token, ...form } });
}

describe("public pages and form", () => {
  test("the visit page says that nothing is confirmed and asks for no identity or payment details", async () => {
    const page = await site.browser().send(visitPage());
    assert.equal(page.status, 200);
    assert.match(page.body, /<form action="(\.\.\/)*visit-request" method="post">/);
    assert.ok(page.body.includes(ui(language, "visitNote")));
    assert.ok(!/name="(aadhaar|pan|passport|idproof|card|income|dob)/i.test(page.body));
  });

  test("each property has a page; only what is available can be asked about", async () => {
    for (const property of config.content.properties) {
      const page = await site.browser().send(`/${propertySlug(property)}/`);
      assert.equal(page.status, 200, property.id);
      assert.equal(page.body.includes(`name="property" value="${property.id}"`), !isGone(property), property.id);
      if (isGone(property)) assert.ok(page.body.includes(ui(language, "propGone")));
    }
    assert.equal((await site.browser().send("/property/no-such-listing/")).status, 404);
  });

  test("stores a request with the property it is about, and one without", async () => {
    const reply = await send(valid);
    assert.equal(reply.status, 303);
    assert.equal(reply.headers.location, `/visit-request/sent?lang=${language}`);
    const stored = await row();
    assert.deepEqual([stored.status, stored.property_id, stored.property_name, stored.note], ["new", valid.property, listing ? propertyTitle(config, listing) : "", "First line\nsecond line"]);
    assert.ok((await site.browser().send(`/visit-request/sent?lang=${language}`)).body.includes(ui(language, "visitSent")));
    assert.equal((await send({ ...valid, property: "" })).status, 303);
    assert.equal((await row()).property_name, "");
  });

  test("refuses wrong dates, choices, sold or unknown properties and missing consent", async () => {
    const gone = config.content.properties.find(isGone);
    const changes: Record<string, string>[] = [
      { name: " " },
      { phone: "abc" },
      { email: "wrong" },
      { consent: "" },
      { property: "no-such-listing" },
      ...(gone ? [{ property: gone.id }] : []),
      { date: "2026-12-02" },
      { date: "2027-12-03" },
      { date: "2026-02-30" },
      { time: "midnight" },
      { note: "x".repeat(501) },
    ];
    for (const change of changes) {
      await reset();
      assert.equal((await send({ ...valid, ...change })).status, 400, JSON.stringify(change));
    }
    const reply = await send({ ...valid, name: '"><script>alert(1)</script>', phone: "" });
    assert.ok(!reply.body.includes("<script>alert"));
    assert.ok(reply.body.includes("second line"), "the typed text is kept");
    assert.equal(await count(), 0);
  });

  test("accepts the form only from the website itself, drops form fillers and limits repeats", async () => {
    assert.equal((await site.browser().send("/visit-request", { form: valid, origin: "https://evil.example" })).status, 403);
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
    for (const path of ["/admin/visits", `/admin/visits/${id}`]) assert.equal((await visitor.send(path)).headers.location, "/admin/login");
    for (const action of ["confirm", "note", "status", "delete"]) assert.equal((await visitor.send(`/admin/visits/${id}/${action}`, { form: { confirm: "yes", note: "x" } })).status, 401);
    assert.deepEqual([(await row()).status, (await row()).staff_note], ["new", ""]);
  });

  test("confirms a time, shows the same day, keeps a private note and prepares a message", async () => {
    await send(valid);
    const first = (await row()).id;
    const staff = await site.signedIn("employee");
    assert.equal((await act(staff, first, "confirm", { date: "2026-12-02", time: "11:00" })).status, 400);
    assert.equal((await act(staff, first, "confirm", { date: "2026-12-10", time: "26:00" })).status, 400);
    assert.equal((await act(staff, first, "confirm", { date: "2026-12-10", time: "11:00" })).status, 303);
    assert.equal((await act(staff, first, "note", { note: "Private words about the buyer" })).status, 303);
    assert.equal((await act(staff, first, "note", { note: "x".repeat(2001) })).status, 400);
    const stored = await row();
    assert.deepEqual([stored.status, stored.confirmed_date, stored.confirmed_time, stored.staff_note], ["confirmed", "2026-12-10", "11:00", "Private words about the buyer"]);
    const detail = (await staff.send(`/admin/visits/${first}`)).body;
    const message = /https:\/\/wa\.me\/910000000000\?text=([^"]*)/.exec(detail)?.[1] ?? "";
    assert.ok(message, "a message is prepared");
    assert.ok(!decodeURIComponent(message).includes("Private words"), "the note is not in the message");
    assert.match((await staff.send("/admin/visits?view=upcoming")).body, /Test Visitor/);
    if (listing) {
      assert.match((await staff.send(`/admin/visits?property=${listing.id}`)).body, /Test Visitor/);
      assert.ok(!(await staff.send("/admin/visits?property=another-one")).body.includes("Test Visitor"));
    }

    await send({ ...valid, name: "Second Visitor" });
    const second = (await row()).id;
    assert.match((await staff.send(`/admin/visits/${second}`)).body, /Test Visitor/, "the same day is shown");
    const log = await site.db.all<{ detail: string }>("SELECT detail FROM audit_log");
    assert.ok(!log.some((entry) => entry.detail.includes("Private words")), "the note stays out of the activity log");
  });

  test("moves only between sensible states and lets only the owner delete", async () => {
    await send(valid);
    const { id } = await row();
    const manager = await site.signedIn("manager");
    assert.equal((await act(manager, id, "status", { status: "completed" })).status, 409);
    assert.equal((await act(manager, id, "status", { status: "declined" })).status, 303);
    assert.equal((await act(manager, id, "confirm", { date: "2026-12-10", time: "11:00" })).status, 409);
    assert.equal((await act(manager, id, "delete", { confirm: "yes" })).status, 403);
    const owner = await site.signedIn("owner");
    assert.equal((await act(owner, id, "delete", {})).status, 400);
    assert.equal((await act(owner, id, "delete", { confirm: "yes" })).status, 303);
    assert.equal(await count(), 0);
    assert.equal((await owner.send(`/admin/visits/${id}`)).status, 404);
    assert.equal((await owner.send("/admin/visits?view=new%27%20OR%201=1&property=%27%20OR%201=1")).status, 200);
  });
});
