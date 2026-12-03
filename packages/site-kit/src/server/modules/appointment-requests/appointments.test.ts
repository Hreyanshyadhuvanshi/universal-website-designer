/** Appointment requests: validation, limits, authorisation and the confirmation steps. */
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, test } from "node:test";
import { ui } from "../../../i18n";
import { type Browser, siteConfig, startTestServer, type TestServer } from "../../testing/harness";

let site: TestServer;
before(async () => {
  site = await startTestServer();
});
after(() => site.close());
beforeEach(async () => {
  await site.db.run("DELETE FROM rate_limits");
  await site.db.run("DELETE FROM appointment_requests");
  // A fixed moment: 10:00 in India on 3 December 2026.
  site.clock.now = Date.parse("2026-12-03T04:30:00Z");
});

// The tests run on every website, so they speak its own main language.
const language: string = siteConfig().locales.default;
const valid = { name: "Test Patient", phone: "+91 00000 00000", email: "", service: "", person: "", date: "2026-12-10", time: "morning", consent: "yes", locale: language, company_url: "" };
const send = (form: Record<string, string>) => site.browser().send("/appointment-request", { form });
const count = async () => (await site.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM appointment_requests"))?.n;

interface Row {
  id: number;
  status: string;
  confirmed_date: string;
  confirmed_time: string;
  service: string;
  person: string;
}
const row = async () => (await site.db.get<Row>("SELECT * FROM appointment_requests ORDER BY id DESC LIMIT 1")) as Row;

const appointmentPath = () => {
  const page = siteConfig().pages.find((p: { sections: { type: string }[] }) => p.sections.some((s) => s.type === "appointment"));
  return page.slug ? `/${page.slug}/` : "/";
};
const inDefaultLanguage = (value: string | Record<string, string>) => (typeof value === "string" ? value : (value[siteConfig().locales.default] ?? Object.values(value)[0] ?? ""));

async function act(browser: Browser, id: number, action: string, form: Record<string, string>) {
  const token = await browser.field(`/admin/appointments/${id}`);
  return browser.send(`/admin/appointments/${id}/${action}`, { form: { _csrf: token, ...form } });
}

describe("public form", () => {
  test("is on the appointment page and says that nothing is confirmed yet", async () => {
    const page = await site.browser().send(appointmentPath());
    assert.equal(page.status, 200);
    assert.match(page.body, /<form action="(\.\.\/)*appointment-request" method="post">/);
    assert.ok(page.body.includes(ui(language, "apptNotConfirmed")));
    assert.ok(!page.body.includes("<textarea"), "no free text field that could collect medical details");
  });

  test("stores a request with the chosen service and person", async () => {
    const { services, team } = siteConfig().content;
    const service = services[0] ? inDefaultLanguage(services[0].name) : "";
    const person = team[0] ? inDefaultLanguage(team[0].name) : "";
    const reply = await send({ ...valid, service, person });
    assert.equal(reply.status, 303);
    assert.equal(reply.headers.location, `/appointment-request/sent?lang=${language}`);
    const stored = await row();
    assert.deepEqual([stored.status, stored.service, stored.person, stored.confirmed_date], ["new", service, person, ""]);
    assert.ok((await site.browser().send(`/appointment-request/sent?lang=${language}`)).body.includes(ui(language, "apptSentText")));
  });

  test("accepts a plan of the business as the choice", async () => {
    const plan = siteConfig().content.plans?.[0];
    if (!plan) return;
    assert.equal((await send({ ...valid, service: inDefaultLanguage(plan.name) })).status, 303);
    assert.equal((await row()).service, inDefaultLanguage(plan.name));
  });

  test("refuses wrong dates, unknown choices and missing consent", async () => {
    for (const change of [{ date: "2026-12-02" }, { date: "2027-06-01" }, { date: "2026-02-30" }, { date: "tomorrow" }, { time: "midnight" }, { consent: "" }, { service: "Something not offered" }, { person: "Nobody" }, { name: "  " }, { phone: "abc" }]) {
      assert.equal((await send({ ...valid, ...change })).status, 400, JSON.stringify(change));
    }
    const reply = await send({ ...valid, name: '"><script>alert(1)</script>', phone: "" });
    assert.ok(!reply.body.includes("<script>alert"));
    assert.equal(await count(), 0);
  });

  test("uses the business's own calendar day", async () => {
    // 20:00 UTC on 3 December is already 4 December in India.
    site.clock.now = Date.parse("2026-12-03T20:00:00Z");
    assert.equal((await send({ ...valid, date: "2026-12-03" })).status, 400);
    assert.equal((await send({ ...valid, date: "2026-12-04" })).status, 303);
  });

  test("accepts the form only from the website itself, drops form fillers and limits repeats", async () => {
    assert.equal((await site.browser().send("/appointment-request", { form: valid, origin: "https://evil.example" })).status, 403);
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
    for (const path of ["/admin/appointments", `/admin/appointments/${id}`]) assert.equal((await visitor.send(path)).headers.location, "/admin/login");
    for (const action of ["confirm", "status", "delete"]) assert.equal((await visitor.send(`/admin/appointments/${id}/${action}`, { form: { confirm: "yes" } })).status, 401);
    assert.equal((await row()).status, "new");
  });

  test("confirms, completes and reopens in the allowed order", async () => {
    await send(valid);
    const { id } = await row();
    const staff = await site.signedIn("employee");
    assert.equal((await act(staff, id, "status", { status: "completed" })).status, 409);
    assert.equal((await act(staff, id, "confirm", { date: "2026-12-01", time: "11:00" })).status, 400);
    assert.equal((await act(staff, id, "confirm", { date: "2026-12-10", time: "25:00" })).status, 400);
    assert.equal((await act(staff, id, "confirm", { date: "2026-12-10", time: "11:00" })).status, 303);
    assert.deepEqual([(await row()).status, (await row()).confirmed_time], ["confirmed", "11:00"]);
    const shown = await staff.send(`/admin/appointments/${id}`);
    assert.match(shown.body, /https:\/\/wa\.me\/910000000000\?text=/);
    assert.match((await staff.send("/admin/appointments?view=upcoming")).body, /Test Patient/);
    assert.equal((await act(staff, id, "status", { status: "completed" })).status, 303);
    assert.equal((await act(staff, id, "confirm", { date: "2026-12-11", time: "11:00" })).status, 409);
    assert.equal((await act(staff, id, "status", { status: "new" })).status, 303);
    assert.deepEqual([(await row()).status, (await row()).confirmed_date], ["new", ""]);
  });

  test("warns about two appointments at the same moment", async () => {
    await send(valid);
    const first = (await row()).id;
    await send({ ...valid, name: "Second Patient" });
    const second = (await row()).id;
    const owner = await site.signedIn("owner");
    for (const id of [first, second]) await act(owner, id, "confirm", { date: "2026-12-10", time: "11:00" });
    assert.match((await owner.send(`/admin/appointments/${second}`)).body, /same date and time/);
  });

  test("lets only the owner delete", async () => {
    await send(valid);
    const { id } = await row();
    const manager = await site.signedIn("manager");
    assert.equal((await act(manager, id, "delete", { confirm: "yes" })).status, 403);
    const owner = await site.signedIn("owner");
    assert.equal((await act(owner, id, "delete", {})).status, 400);
    assert.equal((await act(owner, id, "delete", { confirm: "yes" })).status, 303);
    assert.equal(await count(), 0);
    assert.equal((await owner.send(`/admin/appointments/${id}`)).status, 404);
    assert.equal((await owner.send("/admin/appointments?view=new%27%20OR%201=1")).status, 200);
  });
});
