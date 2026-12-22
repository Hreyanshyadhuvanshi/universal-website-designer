/** Admission enquiries: validation, limits, authorisation and follow-up. */
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, test } from "node:test";
import { ui } from "../../../i18n";
import { batchChoices, courseChoices, seatedBatches } from "../../../sections/admission";
import { type Browser, siteConfig, startTestServer, type TestServer } from "../../testing/harness";

let site: TestServer;
before(async () => {
  site = await startTestServer();
});
after(() => site.close());
const reset = async () => {
  await site.db.run("DELETE FROM rate_limits");
  await site.db.run("DELETE FROM admission_enquiries");
};
beforeEach(async () => {
  await reset();
  // A fixed moment: 10:00 in India on 3 December 2026.
  site.clock.now = Date.parse("2026-12-03T04:30:00Z");
});

// The tests run on every website, so they speak its own main language.
const language: string = siteConfig().locales.default;
const valid = { student: "Test Student", guardian: "Test Parent", phone: "+91 00000 00000", email: "", course: "", batch: "", level: "", message: "First line\r\nsecond line", consent: "yes", locale: language, company_url: "" };
const send = (form: Record<string, string>) => site.browser().send("/admission-enquiry", { form });
const count = async () => (await site.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM admission_enquiries"))?.n;

interface Row {
  id: number;
  status: string;
  course: string;
  batch: string;
  message: string;
  follow_up: string;
  note: string;
}
const row = async () => (await site.db.get<Row>("SELECT * FROM admission_enquiries ORDER BY id DESC LIMIT 1")) as Row;

const admissionPath = () => {
  const page = siteConfig().pages.find((p: { sections: { type: string }[] }) => p.sections.some((s) => s.type === "admission"));
  return page.slug ? `/${page.slug}/` : "/";
};

async function act(browser: Browser, id: number, action: string, form: Record<string, string>) {
  const token = await browser.field(`/admin/admissions/${id}`);
  return browser.send(`/admin/admissions/${id}/${action}`, { form: { _csrf: token, ...form } });
}

describe("public form", () => {
  test("is on the admission page, says that no seat is reserved and asks for no sensitive details", async () => {
    const page = await site.browser().send(admissionPath());
    assert.equal(page.status, 200);
    assert.match(page.body, /<form action="(\.\.\/)*admission-enquiry" method="post">/);
    assert.ok(page.body.includes(ui(language, "admNote")));
    assert.ok(!/name="(dob|birth|aadhaar|marks|file)/i.test(page.body));
  });

  test("stores an enquiry with the chosen course and batch", async () => {
    const course = courseChoices(siteConfig())[0]?.value ?? "";
    const batch = batchChoices(siteConfig())[0]?.value ?? "";
    const reply = await send({ ...valid, course, batch });
    assert.equal(reply.status, 303);
    assert.equal(reply.headers.location, `/admission-enquiry/sent?lang=${language}`);
    const stored = await row();
    assert.deepEqual([stored.status, stored.course, stored.batch, stored.message], ["new", course, batch, "First line\nsecond line"]);
    assert.ok((await site.browser().send(`/admission-enquiry/sent?lang=${language}`)).body.includes(ui(language, "admSentText")));
  });

  test("refuses missing names, wrong values, unknown choices and missing consent", async () => {
    const changes: Record<string, string>[] = [{ student: "  " }, { phone: "abc" }, { phone: "" }, { email: "wrong" }, { consent: "" }, { course: "Something not offered" }, { batch: "No such batch" }, { level: "x".repeat(101) }, { message: "x".repeat(501) }, { guardian: "x".repeat(101) }];
    for (const change of changes) {
      await reset();
      assert.equal((await send({ ...valid, ...change })).status, 400, JSON.stringify(change));
    }
    const reply = await send({ ...valid, student: '"><script>alert(1)</script>', phone: "" });
    assert.ok(!reply.body.includes("<script>alert"));
    assert.ok(reply.body.includes("second line"), "the typed text is kept");
    assert.equal(await count(), 0);
  });

  test("accepts the form only from the website itself, drops form fillers and limits repeats", async () => {
    assert.equal((await site.browser().send("/admission-enquiry", { form: valid, origin: "https://evil.example" })).status, 403);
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
    for (const path of ["/admin/admissions", `/admin/admissions/${id}`]) assert.equal((await visitor.send(path)).headers.location, "/admin/login");
    for (const action of ["status", "followup", "delete"]) assert.equal((await visitor.send(`/admin/admissions/${id}/${action}`, { form: { confirm: "yes" } })).status, 401);
    assert.equal((await row()).status, "new");
  });

  test("records the status and a follow-up that becomes due", async () => {
    await send(valid);
    const { id } = await row();
    const staff = await site.signedIn("employee");
    assert.equal((await act(staff, id, "status", { status: "enrolled" })).status, 400);
    assert.equal((await act(staff, id, "status", { status: "contacted" })).status, 303);
    const page = `/admin/admissions/${id}`;
    const save = async (change: Record<string, string>) => act(staff, id, "followup", { version: await staff.field(page, "version"), follow_up: "2026-12-05", note: "Call after school", ...change });
    assert.equal((await save({ follow_up: "2026-02-30" })).status, 400);
    assert.equal((await save({ note: "x".repeat(1001) })).status, 400);
    assert.equal((await save({})).status, 303);
    assert.deepEqual([(await row()).status, (await row()).follow_up, (await row()).note], ["contacted", "2026-12-05", "Call after school"]);
    assert.ok(!(await staff.send("/admin/admissions?view=due")).body.includes("Test Student"), "not due yet");
    site.clock.now = Date.parse("2026-12-05T04:30:00Z");
    // Two days later the earlier sign-in has expired.
    const later = await site.signedIn("employee");
    assert.match((await later.send("/admin/admissions?view=due")).body, /Test Student/);
    assert.equal((await act(later, id, "status", { status: "admitted" })).status, 303);
    assert.ok(!(await later.send("/admin/admissions?view=due")).body.includes("Test Student"), "finished enquiries are not due");
    assert.match((await later.send(page)).body, /https:\/\/wa\.me\/910000000000\?text=/);
  });

  test("does not let one window overwrite another's note", async () => {
    await send(valid);
    const { id } = await row();
    const [first, second] = [await site.signedIn("owner"), await site.signedIn("manager")];
    const page = `/admin/admissions/${id}`;
    const [a, b] = [await first.field(page, "version"), await second.field(page, "version")];
    assert.equal((await act(first, id, "followup", { version: a, follow_up: "", note: "First note" })).status, 303);
    const conflict = await act(second, id, "followup", { version: b, follow_up: "", note: "Second note" });
    assert.equal(conflict.status, 409);
    assert.match(conflict.body, /Second note/, "the typed text is not lost");
    assert.equal((await row()).note, "First note");
  });

  // Only a website whose batches have a limit of seats can show this; the others have nothing to check.
  const limited = seatedBatches(siteConfig())[0];
  test("does not admit more students than the seats of a batch", { skip: !limited }, async () => {
    const staff = await site.signedIn("manager");
    const admit = async () => {
      // Many seats mean many enquiries: the hourly limit of one visitor is not what is tested here.
      await site.db.run("DELETE FROM rate_limits");
      await send({ ...valid, batch: limited?.value ?? "" });
      const { id } = await row();
      return { id, reply: await act(staff, id, "status", { status: "admitted" }) };
    };
    for (let n = 1; n <= (limited?.seats ?? 0); n++) assert.equal((await admit()).reply.status, 303);
    const extra = await admit();
    assert.equal(extra.reply.headers.location, `/admin/admissions/${extra.id}?full=1`);
    assert.equal((await row()).status, "new", "the student stays as asked");
    assert.match((await staff.send(`/admin/admissions/${extra.id}?full=1`)).body, /This batch is full/);
    assert.match((await staff.send("/admin/admissions")).body, /full/);
    // Another status is still allowed, and a finished student frees a seat.
    assert.equal((await act(staff, extra.id, "status", { status: "contacted" })).status, 303);
    const first = await site.db.get<{ id: number }>("SELECT id FROM admission_enquiries WHERE status = 'admitted' ORDER BY id LIMIT 1");
    assert.equal((await act(staff, first?.id ?? 0, "status", { status: "closed" })).status, 303);
    assert.equal((await act(staff, extra.id, "status", { status: "admitted" })).headers.location, `/admin/admissions/${extra.id}?saved=1`);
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
    assert.equal((await owner.send(`/admin/admissions/${id}`)).status, 404);
    assert.equal((await owner.send("/admin/admissions?view=new%27%20OR%201=1")).status, 200);
  });
});
