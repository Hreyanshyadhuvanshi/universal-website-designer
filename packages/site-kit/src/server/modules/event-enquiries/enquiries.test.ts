/** Event and project enquiries: validation, limits, authorisation, holding and booking days and notes. */
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, test } from "node:test";
import { pick, ui } from "../../../i18n";
import type { SiteConfig } from "../../../schema";
import { offeredEnquiries } from "../../../sections/eventenquiry";
import { type Browser, siteConfig, startTestServer, type TestServer } from "../../testing/harness";

let site: TestServer;
before(async () => {
  site = await startTestServer();
});
after(() => site.close());
const reset = async () => {
  await site.db.run("DELETE FROM rate_limits");
  await site.db.run("DELETE FROM event_enquiries");
};
beforeEach(async () => {
  await reset();
  // A fixed moment: 10:00 in India on 3 December 2026.
  site.clock.now = Date.parse("2026-12-03T04:30:00Z");
});

// The tests run on every website, so they use its own language, forms and services.
const config: SiteConfig = siteConfig();
const language: string = config.locales.default;
const kinds = offeredEnquiries(config);
const kind = kinds[0] ?? "event";
const event = kind === "event";
const service = config.content.services[0];
const inLanguage = (value: SiteConfig["content"]["services"][number]["name"]) => pick(value, language, language);
const valid = { kind, name: "Test Visitor", phone: "+91 00000 00000", email: "", service: service?.id ?? "", date: "2026-12-10", endDate: event ? "2026-12-12" : "", place: event ? "Test Hall" : "", guests: event ? "150" : "", details: "First line\r\nsecond line", consent: "yes", locale: language, company_url: "" };
const send = (form: Record<string, string>) => site.browser().send("/event-enquiry", { form });
const count = async () => (await site.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM event_enquiries"))?.n;

interface Row {
  id: number;
  kind: string;
  status: string;
  service_id: string;
  service_name: string;
  event_date: string;
  end_date: string;
  place: string;
  guests: number;
  details: string;
  held_from: string;
  held_to: string;
  staff_note: string;
}
const row = async () => (await site.db.get<Row>("SELECT * FROM event_enquiries ORDER BY id DESC LIMIT 1")) as Row;

const enquiryPage = () => {
  const page = config.pages.find((p) => p.sections.some((s) => s.type === "eventenquiry" && s.variant === kind));
  return page?.slug ? `/${page.slug}/` : "/";
};

async function act(browser: Browser, id: number, action: string, form: Record<string, string>) {
  const token = await browser.field(`/admin/events/${id}`);
  return browser.send(`/admin/events/${id}/${action}`, { form: { _csrf: token, ...form } });
}

describe("public pages and form", () => {
  test("the page says that nothing is booked and asks for no identity, files or payment details", async () => {
    const page = await site.browser().send(enquiryPage());
    assert.equal(page.status, 200);
    assert.match(page.body, /<form action="(\.\.\/)*event-enquiry" method="post">/);
    assert.ok(page.body.includes(ui(language, event ? "eventNote" : "projectNote")));
    assert.ok(!/type="file"|name="(aadhaar|pan|passport|idproof|card|account|income|dob)/i.test(page.body));
  });

  test("stores an enquiry", async () => {
    const reply = await send(valid);
    assert.equal(reply.status, 303);
    assert.equal(reply.headers.location, `/event-enquiry/sent?lang=${language}`);
    const stored = await row();
    assert.deepEqual(
      [stored.kind, stored.status, stored.service_id, stored.service_name, stored.event_date, stored.end_date, stored.place, stored.guests, stored.details, stored.held_from],
      [kind, "new", valid.service, service ? inLanguage(service.name) : "", valid.date, valid.endDate, valid.place, Number(valid.guests || 0), "First line\nsecond line", ""],
    );
    assert.ok((await site.browser().send(`/event-enquiry/sent?lang=${language}`)).body.includes(ui(language, "eventSent")));
    // A single day is stored once; an event may leave the words to the chosen service.
    assert.equal((await send({ ...valid, endDate: event ? valid.date : "", guests: "", details: event && service ? "" : "Words" })).status, 303);
    assert.deepEqual([(await row()).end_date, (await row()).guests], ["", 0]);
    if (!event) {
      assert.equal((await send({ ...valid, date: "" })).status, 303, "a project needs no date");
      assert.equal((await row()).event_date, "");
    }
  });

  test("refuses wrong dates, choices and numbers, missing words and missing consent", async () => {
    const changes: Record<string, string>[] = [
      { name: " " },
      { phone: "abc" },
      { email: "wrong" },
      { consent: "" },
      { service: "no-such-service" },
      { service: "", details: "  " },
      { details: "x".repeat(1001) },
      { date: "2026-12-02", endDate: "" },
      { date: "2029-12-03", endDate: "" },
      { date: "2026-02-30", endDate: "" },
    ];
    if (event) changes.push({ date: "", endDate: "" }, { endDate: "2026-12-09" }, { endDate: "2027-02-10" }, { endDate: "soon" }, { place: "x".repeat(151) }, { guests: "0" }, { guests: "many" }, { guests: "100001" });
    else changes.push({ details: " " });
    for (const change of changes) {
      await reset();
      assert.equal((await send({ ...valid, ...change })).status, 400, JSON.stringify(change));
    }
    if (event) assert.ok((await send({ ...valid, endDate: "2026-12-09" })).body.includes(ui(language, "errEndDate")));
    const reply = await send({ ...valid, name: '"><script>alert(1)</script>', phone: "" });
    assert.ok(!reply.body.includes("<script>alert"));
    assert.ok(reply.body.includes("second line"), "the typed text is kept");
    assert.equal(await count(), 0);
  });

  test("takes only the kinds of enquiry the website offers", async () => {
    for (const other of ["event", "project", "", "unknown"].filter((k) => !(kinds as readonly string[]).includes(k))) {
      assert.equal((await send({ ...valid, kind: other })).status, 400, other);
    }
    assert.equal(await count(), 0);
  });

  test("accepts the form only from the website itself, drops form fillers and limits repeats", async () => {
    assert.equal((await site.browser().send("/event-enquiry", { form: valid, origin: "https://evil.example" })).status, 403);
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
    for (const path of ["/admin/events", `/admin/events/${id}`]) assert.equal((await visitor.send(path)).headers.location, "/admin/login");
    for (const action of ["dates", "note", "status", "delete"]) assert.equal((await visitor.send(`/admin/events/${id}/${action}`, { form: { confirm: "yes", note: "x" } })).status, 401);
    assert.deepEqual([(await row()).status, (await row()).staff_note], ["new", ""]);
  });

  test("books days, shows what else is taken then, keeps a private note and prepares a message", async () => {
    await send(valid);
    const first = (await row()).id;
    const staff = await site.signedIn("employee");
    assert.equal((await act(staff, first, "dates", { from: "2026-12-02", as: "booked" })).status, 400);
    assert.equal((await act(staff, first, "dates", { from: "", as: "booked" })).status, 400);
    if (event) {
      assert.equal((await act(staff, first, "dates", { from: "2026-12-10", to: "2026-12-09", as: "booked" })).status, 400);
      assert.equal((await act(staff, first, "dates", { from: "2026-12-10", to: "2027-02-10", as: "booked" })).status, 400);
    }
    assert.equal((await act(staff, first, "dates", { from: "2026-12-10", to: "2026-12-11", as: "booked" })).status, 303);
    assert.equal((await act(staff, first, "note", { note: "Private words about the money" })).status, 303);
    assert.equal((await act(staff, first, "note", { note: "x".repeat(2001) })).status, 400);
    const stored = await row();
    assert.deepEqual([stored.status, stored.held_from, stored.held_to, stored.staff_note], ["booked", "2026-12-10", event ? "2026-12-11" : "2026-12-10", "Private words about the money"]);
    const detail = (await staff.send(`/admin/events/${first}`)).body;
    const message = decodeURIComponent(/https:\/\/wa\.me\/910000000000\?text=([^"]*)/.exec(detail)?.[1] ?? "");
    assert.ok(message.includes(ui(language, "eventWaBooked")), "a message is prepared");
    for (const secret of ["Private words", "Test Hall", "second line"]) assert.ok(!message.includes(secret), `${secret} is not in the message`);
    assert.match((await staff.send("/admin/events?view=upcoming")).body, /Test Visitor/);

    // A second enquiry for the same day is told what is already taken; staff decide.
    await send({ ...valid, name: "Second Visitor" });
    const second = (await row()).id;
    assert.match((await staff.send(`/admin/events/${second}`)).body, /Test Visitor<\/a>/);
    site.clock.now = Date.parse("2026-12-20T04:30:00Z");
    const later = await site.signedIn("employee");
    assert.ok(!(await later.send("/admin/events?view=upcoming")).body.includes("Test Visitor"), "past work is not upcoming");
    const log = await site.db.all<{ detail: string }>("SELECT detail FROM audit_log");
    assert.ok(!log.some((entry) => entry.detail.includes("Private words")), "the note stays out of the activity log");
  });

  test("holds, releases and follows an enquiry through sensible states, and lets only the owner delete", async () => {
    await send(valid);
    const { id } = await row();
    const manager = await site.signedIn("manager");
    // Nothing can be completed before it is booked.
    assert.equal((await act(manager, id, "status", { status: "completed" })).status, 409);
    if (event) {
      assert.equal((await act(manager, id, "dates", { from: "2026-12-10", as: "held" })).status, 303);
      assert.deepEqual([(await row()).status, (await row()).held_from], ["held", "2026-12-10"]);
      assert.equal((await act(manager, id, "status", { status: "replied" })).status, 303);
      assert.deepEqual([(await row()).status, (await row()).held_from, (await row()).held_to], ["replied", "", ""]);
    } else {
      assert.equal((await act(manager, id, "dates", { from: "2026-12-10", as: "held" })).status, 409, "projects are not held");
      assert.equal((await act(manager, id, "status", { status: "replied" })).status, 303);
    }
    assert.equal((await act(manager, id, "dates", { from: "2026-12-10", as: "booked" })).status, 303);
    assert.equal((await act(manager, id, "dates", { from: "2026-12-10", as: "held" })).status, 409, "a booking does not become a hold");
    assert.equal((await act(manager, id, "status", { status: "completed" })).status, 303);
    assert.deepEqual([(await row()).status, (await row()).held_from], ["completed", "2026-12-10"], "finished work keeps its days");
    assert.equal((await act(manager, id, "dates", { from: "2026-12-11", as: "booked" })).status, 409);
    assert.equal((await act(manager, id, "status", { status: "new" })).status, 303);
    assert.deepEqual([(await row()).status, (await row()).held_from], ["new", ""]);
    assert.equal((await act(manager, id, "status", { status: "closed" })).status, 303);
    assert.equal((await act(manager, id, "delete", { confirm: "yes" })).status, 403);
    const owner = await site.signedIn("owner");
    assert.equal((await act(owner, id, "delete", {})).status, 400);
    assert.equal((await act(owner, id, "delete", { confirm: "yes" })).status, 303);
    assert.equal(await count(), 0);
    assert.equal((await owner.send(`/admin/events/${id}`)).status, 404);
    assert.equal((await owner.send("/admin/events?view=new%27%20OR%201=1")).status, 200);
  });
});
