/** Service requests: validation, limits, authorisation, fixing the day, following the job and notes. */
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, test } from "node:test";
import { pick, ui } from "../../../i18n";
import type { SiteConfig } from "../../../schema";
import { areaNames, offeredKinds } from "../../../sections/servicerequest";
import { type Browser, siteConfig, startTestServer, type TestServer } from "../../testing/harness";

let site: TestServer;
before(async () => {
  site = await startTestServer();
});
after(() => site.close());
const reset = async () => {
  await site.db.run("DELETE FROM rate_limits");
  await site.db.run("DELETE FROM service_requests");
};
beforeEach(async () => {
  await reset();
  // A fixed moment: 10:00 in India on 3 December 2026.
  site.clock.now = Date.parse("2026-12-03T04:30:00Z");
});

// The tests run on every website, so they use its own language, forms, services and areas.
const config: SiteConfig = siteConfig();
const language: string = config.locales.default;
const kinds = offeredKinds(config);
const kind = kinds[0] ?? "job";
const move = kind === "move";
const service = config.content.services[0];
const area = areaNames(config)[0] ?? "Test locality";
const inLanguage = (value: SiteConfig["content"]["services"][number]["name"]) => pick(value, language, language);
const valid = { kind, name: "Test Visitor", phone: "+91 00000 00000", email: "", service: service?.id ?? "", area: move ? "" : area, address: "1 Test Street\r\nTest Nagar", destination: move ? "2 Other Street" : "", details: "First line\r\nsecond line", date: "2026-12-10", time: "morning", consent: "yes", locale: language, company_url: "" };
const send = (form: Record<string, string>) => site.browser().send("/service-request", { form });
const count = async () => (await site.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM service_requests"))?.n;

interface Row {
  id: number;
  kind: string;
  status: string;
  service_id: string;
  service_name: string;
  area: string;
  address: string;
  destination: string;
  details: string;
  scheduled_date: string;
  scheduled_time: string;
  assigned_to: string;
  staff_note: string;
}
const row = async () => (await site.db.get<Row>("SELECT * FROM service_requests ORDER BY id DESC LIMIT 1")) as Row;

const requestPage = () => {
  const page = config.pages.find((p) => p.sections.some((s) => s.type === "servicerequest" && s.variant === kind));
  return page?.slug ? `/${page.slug}/` : "/";
};

async function act(browser: Browser, id: number, action: string, form: Record<string, string>) {
  const token = await browser.field(`/admin/jobs/${id}`);
  return browser.send(`/admin/jobs/${id}/${action}`, { form: { _csrf: token, ...form } });
}

describe("public pages and form", () => {
  test("the page says that nothing is confirmed and asks for no identity, files or payment details", async () => {
    const page = await site.browser().send(requestPage());
    assert.equal(page.status, 200);
    assert.match(page.body, /<form action="(\.\.\/)*service-request" method="post">/);
    assert.ok(page.body.includes(ui(language, move ? "moveNote" : "jobNote")));
    assert.ok(page.body.includes(ui(language, "jobDanger")));
    assert.ok(!/type="file"|name="(aadhaar|pan|passport|idproof|card|account|income|dob)/i.test(page.body));
  });

  test("stores a request with its address", async () => {
    const reply = await send(valid);
    assert.equal(reply.status, 303);
    assert.equal(reply.headers.location, `/service-request/sent?lang=${language}`);
    const stored = await row();
    assert.deepEqual(
      [stored.kind, stored.status, stored.service_id, stored.service_name, stored.area, stored.address, stored.destination, stored.details],
      [kind, "new", valid.service, service ? inLanguage(service.name) : "", valid.area, "1 Test Street\nTest Nagar", valid.destination, "First line\nsecond line"],
    );
    assert.ok((await site.browser().send(`/service-request/sent?lang=${language}`)).body.includes(ui(language, "jobSent")));
    assert.equal((await send({ ...valid, service: "", area: "" })).status, 303);
    assert.deepEqual([(await row()).service_name, (await row()).area], ["", ""]);
  });

  test("refuses wrong dates and choices, missing addresses and missing consent", async () => {
    const changes: Record<string, string>[] = [
      { name: " " },
      { phone: "abc" },
      { email: "wrong" },
      { consent: "" },
      { service: "no-such-service" },
      { address: "  " },
      { address: "x".repeat(301) },
      { details: "" },
      { details: "x".repeat(1001) },
      { date: "2026-12-02" },
      { date: "2027-12-03" },
      { date: "2026-02-30" },
      { time: "midnight" },
    ];
    if (move) changes.push({ destination: " " });
    // Where areas are listed, only those can be chosen; otherwise the visitor writes one.
    else changes.push({ area: areaNames(config).length ? "A place not listed" : "x".repeat(101) });
    for (const change of changes) {
      await reset();
      assert.equal((await send({ ...valid, ...change })).status, 400, JSON.stringify(change));
    }
    assert.ok((await send({ ...valid, address: "" })).body.includes(ui(language, "errAddress")));
    const reply = await send({ ...valid, name: '"><script>alert(1)</script>', phone: "" });
    assert.ok(!reply.body.includes("<script>alert"));
    assert.ok(reply.body.includes("second line"), "the typed text is kept");
    assert.equal(await count(), 0);
  });

  test("takes only the kinds of request the website offers", async () => {
    for (const other of ["job", "move", "", "unknown"].filter((k) => !(kinds as readonly string[]).includes(k))) {
      assert.equal((await send({ ...valid, kind: other, destination: "2 Other Street" })).status, 400, other);
    }
    assert.equal(await count(), 0);
  });

  test("accepts the form only from the website itself, drops form fillers and limits repeats", async () => {
    assert.equal((await site.browser().send("/service-request", { form: valid, origin: "https://evil.example" })).status, 403);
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
    for (const path of ["/admin/jobs", `/admin/jobs/${id}`]) assert.equal((await visitor.send(path)).headers.location, "/admin/login");
    for (const action of ["schedule", "note", "status", "delete"]) assert.equal((await visitor.send(`/admin/jobs/${id}/${action}`, { form: { confirm: "yes", note: "x" } })).status, 401);
    assert.deepEqual([(await row()).status, (await row()).staff_note], ["new", ""]);
  });

  test("fixes a day and a person, keeps a private note and prepares a message", async () => {
    await send(valid);
    const first = (await row()).id;
    const staff = await site.signedIn("employee");
    assert.equal((await act(staff, first, "schedule", { date: "2026-12-02", time: "11:00" })).status, 400);
    assert.equal((await act(staff, first, "schedule", { date: "2026-12-10", time: "26:00" })).status, 400);
    assert.equal((await act(staff, first, "schedule", { date: "2026-12-10", time: "11:00", assigned: "x".repeat(101) })).status, 400);
    assert.equal((await act(staff, first, "schedule", { date: "2026-12-10", time: "11:00", assigned: "Test Worker" })).status, 303);
    assert.equal((await act(staff, first, "note", { note: "Private words about the job" })).status, 303);
    assert.equal((await act(staff, first, "note", { note: "x".repeat(2001) })).status, 400);
    const stored = await row();
    assert.deepEqual([stored.status, stored.scheduled_date, stored.scheduled_time, stored.assigned_to, stored.staff_note], ["scheduled", "2026-12-10", "11:00", "Test Worker", "Private words about the job"]);
    const detail = (await staff.send(`/admin/jobs/${first}`)).body;
    const message = decodeURIComponent(/https:\/\/wa\.me\/910000000000\?text=([^"]*)/.exec(detail)?.[1] ?? "");
    assert.ok(message.includes(ui(language, move ? "moveWaConfirm" : "jobWaConfirm")), "a message is prepared");
    for (const secret of ["Private words", "Test Worker", "Test Street"]) assert.ok(!message.includes(secret), `${secret} is not in the message`);
    assert.match((await staff.send("/admin/jobs?view=upcoming")).body, /Test Visitor/);
    assert.ok(!(await staff.send("/admin/jobs?view=today")).body.includes("Test Visitor"));
    if (!move) {
      assert.match((await staff.send(`/admin/jobs?area=${encodeURIComponent(area)}`)).body, /Test Visitor/);
      assert.ok(!(await staff.send("/admin/jobs?area=Nowhere")).body.includes("Test Visitor"));
    }

    await send({ ...valid, name: "Second Visitor" });
    const second = (await row()).id;
    assert.match((await staff.send(`/admin/jobs/${second}`)).body, /Test Visitor/, "the other work of that day is shown");
    site.clock.now = Date.parse("2026-12-10T04:30:00Z");
    const later = await site.signedIn("employee");
    assert.match((await later.send("/admin/jobs?view=today")).body, /Test Visitor/);
    const log = await site.db.all<{ detail: string }>("SELECT detail FROM audit_log");
    assert.ok(!log.some((entry) => entry.detail.includes("Private words")), "the note stays out of the activity log");
  });

  test("follows a job through sensible states and lets only the owner delete", async () => {
    await send(valid);
    const { id } = await row();
    const manager = await site.signedIn("manager");
    // Work cannot start before a day is fixed.
    assert.equal((await act(manager, id, "status", { status: "working" })).status, 409);
    assert.equal((await act(manager, id, "schedule", { date: "2026-12-10", time: "11:00", assigned: "Test Worker" })).status, 303);
    for (const status of ["working", "waiting", "working", "done"]) {
      assert.equal((await act(manager, id, "status", { status })).status, 303, status);
      assert.equal((await row()).status, status);
    }
    assert.equal((await act(manager, id, "schedule", { date: "2026-12-11", time: "11:00" })).status, 409);
    assert.equal((await act(manager, id, "status", { status: "new" })).status, 303);
    assert.deepEqual([(await row()).status, (await row()).scheduled_date, (await row()).assigned_to], ["new", "", ""]);
    assert.equal((await act(manager, id, "status", { status: "declined" })).status, 303);
    assert.equal((await act(manager, id, "delete", { confirm: "yes" })).status, 403);
    const owner = await site.signedIn("owner");
    assert.equal((await act(owner, id, "delete", {})).status, 400);
    assert.equal((await act(owner, id, "delete", { confirm: "yes" })).status, 303);
    assert.equal(await count(), 0);
    assert.equal((await owner.send(`/admin/jobs/${id}`)).status, 404);
    assert.equal((await owner.send("/admin/jobs?view=new%27%20OR%201=1&area=%27%20OR%201=1")).status, 200);
  });
});
