/** Consultation requests: validation, limits, authorisation, confirmation, documents and notes. */
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, test } from "node:test";
import { pick, ui } from "../../../i18n";
import type { SiteConfig } from "../../../schema";
import { withDocuments } from "../../../sections/consultation";
import { type Browser, siteConfig, startTestServer, type TestServer } from "../../testing/harness";

let site: TestServer;
before(async () => {
  site = await startTestServer();
});
after(() => site.close());
const reset = async () => {
  await site.db.run("DELETE FROM rate_limits");
  await site.db.run("DELETE FROM consultation_requests");
};
beforeEach(async () => {
  await reset();
  // A fixed moment: 10:00 in India on 3 December 2026.
  site.clock.now = Date.parse("2026-12-03T04:30:00Z");
});

// The tests run on every website, so they use its own language and its own services.
const config: SiteConfig = siteConfig();
const language: string = config.locales.default;
const service = withDocuments(config)[0] ?? config.content.services[0];
const inLanguage = (value: SiteConfig["content"]["services"][number]["name"]) => pick(value, language, language);
const valid = { name: "Test Visitor", phone: "+91 00000 00000", email: "", organisation: "", service: service?.id ?? "", meeting: "phone", date: "2026-12-10", time: "morning", matter: "First line\r\nsecond line", consent: "yes", locale: language, company_url: "" };
const send = (form: Record<string, string>) => site.browser().send("/consultation-request", { form });
const count = async () => (await site.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM consultation_requests"))?.n;

interface Row {
  id: number;
  status: string;
  service_id: string;
  service_name: string;
  meeting: string;
  matter: string;
  confirmed_date: string;
  confirmed_time: string;
  staff_note: string;
}
const row = async () => (await site.db.get<Row>("SELECT * FROM consultation_requests ORDER BY id DESC LIMIT 1")) as Row;

const requestPage = () => {
  const page = config.pages.find((p) => p.sections.some((s) => s.type === "consultation" && s.variant === "request"));
  return page?.slug ? `/${page.slug}/` : "/";
};

async function act(browser: Browser, id: number, action: string, form: Record<string, string>) {
  const token = await browser.field(`/admin/consultations/${id}`);
  return browser.send(`/admin/consultations/${id}/${action}`, { form: { _csrf: token, ...form } });
}

describe("public pages and form", () => {
  test("the page says that nothing is confirmed and asks for no documents, identity or payment details", async () => {
    const page = await site.browser().send(requestPage());
    assert.equal(page.status, 200);
    assert.match(page.body, /<form action="(\.\.\/)*consultation-request" method="post">/);
    assert.ok(page.body.includes(ui(language, "consultNote")));
    assert.ok(page.body.includes(ui(language, "consultPrivacy")));
    assert.ok(!/type="file"|name="(aadhaar|pan|passport|idproof|card|account|income|dob)/i.test(page.body));
    // The papers are shown only where the business listed some.
    assert.equal(page.body.includes(ui(language, "docsTitle")), withDocuments(config).length > 0);
  });

  test("stores a request about a service, and one described only in words", async () => {
    const reply = await send(valid);
    assert.equal(reply.status, 303);
    assert.equal(reply.headers.location, `/consultation-request/sent?lang=${language}`);
    const stored = await row();
    assert.deepEqual([stored.status, stored.service_id, stored.service_name, stored.meeting, stored.matter], ["new", valid.service, service ? inLanguage(service.name) : "", "phone", "First line\nsecond line"]);
    assert.ok((await site.browser().send(`/consultation-request/sent?lang=${language}`)).body.includes(ui(language, "consultSent")));
    assert.equal((await send({ ...valid, service: "", meeting: "" })).status, 303);
    assert.deepEqual([(await row()).service_name, (await row()).meeting], ["", ""]);
  });

  test("refuses wrong dates and choices, an empty request and missing consent", async () => {
    const changes: Record<string, string>[] = [
      { name: " " },
      { phone: "abc" },
      { email: "wrong" },
      { consent: "" },
      { service: "no-such-service" },
      { meeting: "telepathy" },
      { service: "", matter: "  " },
      { date: "2026-12-02" },
      { date: "2027-12-03" },
      { date: "2026-02-30" },
      { time: "midnight" },
      { organisation: "x".repeat(101) },
      { matter: "x".repeat(501) },
    ];
    for (const change of changes) {
      await reset();
      assert.equal((await send({ ...valid, ...change })).status, 400, JSON.stringify(change));
    }
    assert.ok((await send({ ...valid, service: "", matter: "" })).body.includes(ui(language, "errNeedMatter")));
    const reply = await send({ ...valid, name: '"><script>alert(1)</script>', phone: "" });
    assert.ok(!reply.body.includes("<script>alert"));
    assert.ok(reply.body.includes("second line"), "the typed text is kept");
    assert.equal(await count(), 0);
  });

  test("accepts the form only from the website itself, drops form fillers and limits repeats", async () => {
    assert.equal((await site.browser().send("/consultation-request", { form: valid, origin: "https://evil.example" })).status, 403);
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
    for (const path of ["/admin/consultations", `/admin/consultations/${id}`]) assert.equal((await visitor.send(path)).headers.location, "/admin/login");
    for (const action of ["confirm", "note", "status", "delete"]) assert.equal((await visitor.send(`/admin/consultations/${id}/${action}`, { form: { confirm: "yes", note: "x" } })).status, 401);
    assert.deepEqual([(await row()).status, (await row()).staff_note], ["new", ""]);
  });

  test("confirms a time, shows the same day, keeps a private note and prepares a message with the documents", async () => {
    await send(valid);
    const first = (await row()).id;
    const staff = await site.signedIn("employee");
    assert.equal((await act(staff, first, "confirm", { date: "2026-12-02", time: "11:00" })).status, 400);
    assert.equal((await act(staff, first, "confirm", { date: "2026-12-10", time: "26:00" })).status, 400);
    assert.equal((await act(staff, first, "confirm", { date: "2026-12-10", time: "11:00" })).status, 303);
    assert.equal((await act(staff, first, "note", { note: "Private words about the client" })).status, 303);
    assert.equal((await act(staff, first, "note", { note: "x".repeat(2001) })).status, 400);
    const stored = await row();
    assert.deepEqual([stored.status, stored.confirmed_date, stored.confirmed_time, stored.staff_note], ["confirmed", "2026-12-10", "11:00", "Private words about the client"]);
    const detail = (await staff.send(`/admin/consultations/${first}`)).body;
    const message = decodeURIComponent(/https:\/\/wa\.me\/910000000000\?text=([^"]*)/.exec(detail)?.[1] ?? "");
    assert.ok(message.includes(ui(language, "consultWaConfirm")), "a message is prepared");
    assert.ok(!message.includes("Private words"), "the note is not in the message");
    const paper = service ? inLanguage(service.documents).split("\n")[0]?.trim() : "";
    assert.equal(message.includes(ui(language, "consultWaBring")), !!paper);
    if (paper) assert.ok(message.includes(`• ${paper}`), "the listed documents are in the message");
    assert.match((await staff.send("/admin/consultations?view=upcoming")).body, /Test Visitor/);
    if (service) {
      assert.match((await staff.send(`/admin/consultations?service=${service.id}`)).body, /Test Visitor/);
      assert.ok(!(await staff.send("/admin/consultations?service=another-one")).body.includes("Test Visitor"));
    }

    await send({ ...valid, name: "Second Visitor" });
    const second = (await row()).id;
    assert.match((await staff.send(`/admin/consultations/${second}`)).body, /Test Visitor/, "the same day is shown");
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
    assert.equal((await owner.send(`/admin/consultations/${id}`)).status, 404);
    assert.equal((await owner.send("/admin/consultations?view=new%27%20OR%201=1&service=%27%20OR%201=1")).status, 200);
  });
});
