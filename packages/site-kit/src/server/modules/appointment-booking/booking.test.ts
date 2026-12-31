/** Appointment booking: free times, one time for one person, limits, the private link and the staff screens. */
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, test } from "node:test";
import { ui } from "../../../i18n";
import { bookingSchema } from "../../../schema";
import { digest } from "../../security";
import { type Browser, siteConfig, startTestServer, type TestServer } from "../../testing/harness";
import { freeTimes, moment, toMinutes, wallClock } from "./slots";
import { type BookingRow, fileSetup, fingerprint } from "./store";

// The tests run on every website, so they speak its own main language and book its own first service.
const language: string = siteConfig().locales.default;
const SERVICE: string = siteConfig().content.services[0]?.id ?? "";
const skip = SERVICE ? false : "this website lists no service";

// A fixed moment: Thursday 3 December 2026, 10:00 in India.
const NOW = Date.parse("2026-12-03T04:30:00Z");
const everyDay = (from: string, to: string) => [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, from, to }));
const rules = (change: Record<string, unknown> = {}) =>
  bookingSchema.parse({
    services: [{ service: SERVICE || "service", minutes: 30, buffer: 15 }],
    people: [
      { id: "person-1", name: "Test Person One", hours: everyDay("10:00", "13:00") },
      { id: "person-2", name: "Test Person Two", hours: everyDay("10:00", "13:00") },
    ],
    closed: [{ from: "2026-12-07", to: "2026-12-07" }],
    ...change,
  });

async function useRules(server: TestServer, change: Record<string, unknown> = {}) {
  await server.db.run("DELETE FROM booking_setup");
  await server.db.run("INSERT INTO booking_setup (created_at, base, setup) VALUES (?, ?, ?)", NOW, fingerprint(fileSetup(server.app)), JSON.stringify(rules(change)));
}

async function reset(server: TestServer) {
  await server.db.run("DELETE FROM rate_limits");
  await server.db.run("DELETE FROM bookings");
  await useRules(server);
  server.clock.now = NOW;
}

let site: TestServer;
before(async () => {
  site = await startTestServer();
});
after(() => site.close());
beforeEach(() => reset(site));

const valid = { service: SERVICE, person: "person-1", date: "2026-12-04", time: "11:00", name: "Test Visitor", phone: "+91 00000 00001", email: "", consent: "yes", locale: language, company_url: "" };
const send = (change: Record<string, string> = {}, server = site) => server.browser().send("/book", { form: { ...valid, ...change } });
const rows = (server = site) => server.db.all<BookingRow & { key_digest: string }>("SELECT * FROM bookings ORDER BY id");
const last = async () => (await rows()).at(-1) as BookingRow & { key_digest: string };
const offered = async (date: string, person = "person-1") => {
  const page = await site.browser().send(`/book/times?service=${SERVICE}&person=${person}&date=${date}&lang=${language}`);
  assert.equal(page.status, 200);
  return { body: page.body, times: [...page.body.matchAll(/name="time" value="(\d\d:\d\d)"/g)].map((m) => m[1]) };
};
/** Book and return the private address */
async function booked(change: Record<string, string> = {}): Promise<string> {
  const reply = await send(change);
  assert.equal(reply.status, 303, reply.body.slice(0, 300));
  return reply.headers.location as string;
}
const keyOf = (location: string) => new URL(location, "http://x").searchParams.get("key") as string;

describe("free times", () => {
  test("follow the working hours, breaks, the gap after a visit and the notice needed", () => {
    const setup = rules({ stepMinutes: 30, people: [{ id: "person-1", name: "One", hours: [{ day: 4, from: "10:00", to: "11:00" }, { day: 4, from: "14:00", to: "15:00" }] }], closed: [] });
    const offer = setup.services[0] as (typeof setup.services)[number];
    const free = (busy: { person: string; date: string; start: number; until: number }[], earliest = 0) => [...freeTimes(setup, offer, setup.people, "2026-12-03", busy, earliest).keys()];
    assert.deepEqual(free([]), ["10:00", "10:30", "14:00", "14:30"].map(toMinutes));
    assert.deepEqual(free([{ person: "person-1", date: "2026-12-03", start: toMinutes("10:30"), until: toMinutes("11:15") }]), ["14:00", "14:30"].map(toMinutes));
    assert.deepEqual(free([], moment("2026-12-03", toMinutes("10:15"))), ["10:30", "14:00", "14:30"].map(toMinutes));
    assert.deepEqual(wallClock("Asia/Kolkata", Date.parse("2026-12-03T20:00:00Z")), { date: "2026-12-04", minutes: 90 });
  });
});

describe("booking on the website", { skip }, () => {
  test("offers only times that can really be had", async () => {
    assert.deepEqual((await offered("2026-12-04")).times, ["10:00", "10:30", "11:00", "11:30", "12:00", "12:30"]);
    // Today, two hours' notice is needed.
    assert.deepEqual((await offered("2026-12-03")).times, ["12:00", "12:30"]);
    const closed = await offered("2026-12-07");
    assert.ok(!closed.body.includes("date=2026-12-07"), "a closed day is not offered");
    assert.equal((await site.browser().send(`/book?lang=${language}`)).status, 200);
    assert.equal((await site.browser().send("/book/times?service=nothing")).status, 400);
  });

  test("holds the time for staff to confirm and keeps only a fingerprint of the private address", async () => {
    const location = await booked();
    assert.match(location, /^\/book\/mine\?key=[\w-]{30,}&new=1/);
    const row = await last();
    assert.deepEqual([row.status, row.source, row.date, row.start, row.until, row.person_id], ["pending", "website", "2026-12-04", 660, 705, "person-1"]);
    assert.equal(row.key_digest, digest(keyOf(location)));
    assert.ok(!JSON.stringify(row).includes(keyOf(location)));
    const page = await site.browser().send(location);
    assert.ok(page.body.includes(ui(language, "bookPendingTitle")) && page.body.includes("Test Visitor"));
    assert.deepEqual((await offered("2026-12-04")).times, ["10:00", "12:00", "12:30"]);
  });

  test("never gives the same time twice, and finds another person when anyone will do", async () => {
    await booked();
    for (const time of ["11:00", "10:30", "11:30"]) {
      const reply = await send({ time, phone: "+91 00000 00002" });
      assert.equal(reply.status, 409, time);
      assert.ok(reply.body.includes(ui(language, "bookTaken")));
    }
    await booked({ person: "", phone: "+91 00000 00002" });
    assert.equal((await last()).person_id, "person-2");
    assert.equal((await send({ person: "", phone: "+91 00000 00003" })).status, 409);
    assert.equal((await rows()).length, 2);
  });

  test("gives a time to exactly one of many people asking at the same moment", async () => {
    const busy = await startTestServer({ BOOKING_LIMIT_PER_HOUR: "100" });
    try {
      await reset(busy);
      const replies = await Promise.all(Array.from({ length: 8 }, (_, n) => send({ phone: `+91 00000 001${n}0` }, busy)));
      assert.deepEqual(replies.map((r) => r.status).sort(), [303, ...Array(7).fill(409)]);
      assert.equal((await rows(busy)).length, 1);
    } finally {
      await busy.close();
    }
  });

  test("refuses wrong days, times, people and missing details", async () => {
    for (const change of [{ date: "2026-12-02" }, { date: "2026-12-07" }, { date: "2027-03-01" }, { date: "tomorrow" }, { time: "09:00" }, { time: "11:10" }, { date: "2026-12-03", time: "11:00" }] as Record<string, string>[]) {
      assert.equal((await send(change)).status, 409, JSON.stringify(change));
    }
    for (const change of [{ consent: "" }, { name: "  " }, { phone: "abc" }, { time: "" }, { email: "not-an-address" }, { service: "nothing" }, { person: "nobody" }] as Record<string, string>[]) {
      assert.equal((await send(change)).status, 400, JSON.stringify(change));
    }
    const reply = await send({ name: '"><script>alert(1)</script>', phone: "" });
    assert.ok(!reply.body.includes("<script>alert"));
    assert.equal((await rows()).length, 0);
  });

  test("accepts the form only from the website itself, drops form fillers and limits repeats", async () => {
    assert.equal((await site.browser().send("/book", { form: valid, origin: "https://evil.example" })).status, 403);
    assert.equal((await send({ company_url: "https://spam.example" })).status, 303);
    assert.equal((await rows()).length, 0);
    for (const [n, day] of ["04", "05", "06", "08", "09"].entries()) await booked({ date: `2026-12-${day}`, phone: `+91 00000 0002${n}` });
    assert.equal((await send({ date: "2026-12-10", phone: "+91 00000 00030" })).status, 429);
    assert.equal((await rows()).length, 5);
  });

  test("limits the open appointments of one phone number, however it is written", async () => {
    for (const day of ["04", "05", "06"]) await booked({ date: `2026-12-${day}` });
    const reply = await send({ date: "2026-12-08", phone: "00000-00001" });
    assert.equal(reply.status, 429);
    assert.ok(reply.body.includes(ui(language, "bookMany")));
    assert.equal((await rows()).length, 3);
  });

  test("lets the holder of the private address cancel, which frees the time", async () => {
    const location = await booked();
    const key = keyOf(location);
    const cancel = (form: Record<string, string>) => site.browser().send("/book/cancel", { form: { key, lang: language, ...form } });
    assert.equal((await cancel({})).status, 400);
    assert.equal((await site.browser().send("/book/cancel", { form: { key, confirm: "yes" }, origin: "https://evil.example" })).status, 403);
    assert.equal((await cancel({ confirm: "yes" })).status, 303);
    assert.equal((await last()).status, "cancelled");
    assert.ok((await site.browser().send(location)).body.includes(ui(language, "bookCancelledTitle")));
    assert.equal((await cancel({ confirm: "yes" })).status, 409);
    assert.ok((await offered("2026-12-04")).times.includes("11:00"));
    for (const wrong of ["", "short", "x".repeat(43)]) {
      assert.equal((await site.browser().send(`/book/mine?key=${wrong}`)).status, 404);
      const page = await site.browser().send(`/book/mine?key=${wrong}`, { headers: { accept: "text/html" } });
      assert.equal(page.status, 404);
      assert.ok(page.body.includes("<h1>") && page.body.includes("/assets/site.css"), "a person sees a page of the website, not bare words");
      assert.equal((await site.browser().send("/book/cancel", { form: { key: wrong, confirm: "yes" } })).status, 404);
    }
  });

  test("keeps the business's rule for late cancelling and shows its own words", async () => {
    await useRules(site, { cancelHours: 48, policy: "Please call us if plans change." });
    const location = await booked();
    const page = await site.browser().send(location);
    assert.ok(page.body.includes(ui(language, "bookCancelLate")) && page.body.includes("Please call us if plans change."));
    assert.equal((await site.browser().send("/book/cancel", { form: { key: keyOf(location), confirm: "yes" } })).status, 409);
    assert.equal((await last()).status, "pending");
    site.clock.now = Date.parse("2026-12-05T04:30:00Z");
    assert.ok((await site.browser().send(location)).body.includes(ui(language, "bookPastTitle")));
  });

  test("confirms at once when the owner chose that", async () => {
    await useRules(site, { mode: "instant" });
    const location = await booked();
    assert.equal((await last()).status, "confirmed");
    assert.ok((await site.browser().send(location)).body.includes(ui(language, "bookConfirmedTitle")));
  });
});

const LIST = "/admin/appointment-bookings";
async function act(browser: Browser, id: number, action: string, form: Record<string, string>) {
  const token = await browser.field(`${LIST}/${id}`);
  return browser.send(`${LIST}/${id}/${action}`, { form: { _csrf: token, ...form } });
}

describe("staff screens", { skip }, () => {
  test("are closed to visitors", async () => {
    await booked();
    const { id } = await last();
    const visitor = site.browser();
    for (const path of [LIST, `${LIST}/${id}`, `${LIST}/calendar`, `${LIST}/new`, "/admin/booking-setup"]) assert.equal((await visitor.send(path)).headers.location, "/admin/login", path);
    for (const path of [`${LIST}/${id}/status`, `${LIST}/${id}/move`, `${LIST}/${id}/note`, `${LIST}/${id}/delete`, `${LIST}/new`, "/admin/booking-setup", "/admin/booking-setup/reset"]) {
      assert.equal((await visitor.send(path, { form: { status: "confirmed", confirm: "yes" } })).status, 401, path);
    }
    assert.equal((await last()).status, "pending");
  });

  test("confirm, move, complete, cancel and restore without ever doubling a time", async () => {
    await booked({ date: "2026-12-10" });
    const first = (await last()).id;
    await booked({ date: "2026-12-10", time: "12:00", name: "Second Visitor", phone: "+91 00000 00002" });
    const staff = await site.signedIn("employee");
    assert.match((await staff.send(`${LIST}?view=waiting`)).body, /Test Visitor/);
    assert.equal((await act(staff, first, "status", { status: "completed" })).status, 409);
    assert.equal((await act(staff, first, "status", { status: "confirmed" })).status, 303);
    assert.match((await staff.send(`${LIST}/${first}`)).body, /https:\/\/wa\.me\/910000000001\?text=/);
    // The day has not come, so it cannot be marked as done.
    assert.equal((await act(staff, first, "status", { status: "completed" })).status, 409);
    assert.equal((await act(staff, first, "move", { date: "2026-12-10", time: "12:15", person: "person-1" })).status, 409);
    assert.equal((await act(staff, first, "move", { date: "2026-12-01", time: "12:00", person: "person-1" })).status, 400);
    assert.equal((await act(staff, first, "move", { date: "2026-12-10", time: "11:00", person: "person-2" })).status, 303);
    assert.equal((await rows())[0]?.person_id, "person-2");
    assert.match((await staff.send(`${LIST}/${first}`)).body, /moved from/);
    assert.equal((await act(staff, first, "status", { status: "cancelled" })).status, 303);
    await booked({ date: "2026-12-10", person: "person-2", name: "Third Visitor", phone: "+91 00000 00003" });
    const restore = await act(staff, first, "status", { status: "confirmed" });
    assert.equal(restore.status, 409);
    assert.equal((await rows())[0]?.status, "cancelled");
    const third = (await last()).id;
    await act(staff, third, "status", { status: "confirmed" });
    site.clock.now = Date.parse("2026-12-10T10:30:00Z");
    // A week later the earlier sign-in has expired.
    assert.equal((await act(await site.signedIn("employee"), third, "status", { status: "completed" })).status, 303);
    assert.equal((await last()).status, "completed");
  });

  test("take a booking over the phone, outside hours too, but never on top of another", async () => {
    const staff = await site.signedIn("employee");
    const free = await staff.send(`${LIST}/new?service=${SERVICE}&person=person-1&date=2026-12-12`);
    assert.match(free.body, /Free within working hours/);
    const token = await staff.field(`${LIST}/new?service=${SERVICE}&date=2026-12-12`);
    const add = (change: Record<string, string>) => staff.send(`${LIST}/new`, { form: { _csrf: token, service: SERVICE, person: "person-1", date: "2026-12-12", time: "18:00", name: "Phone Caller", phone: "+91 00000 00009", email: "", ...change } });
    assert.equal((await add({ date: "2026-12-01" })).status, 400);
    assert.equal((await add({ name: "" })).status, 400);
    assert.equal((await add({})).status, 303);
    const row = await last();
    assert.deepEqual([row.status, row.source, row.start, row.key_digest], ["confirmed", "staff", 1080, ""]);
    assert.equal((await add({ time: "18:30" })).status, 409);
    assert.match((await staff.send(`${LIST}/calendar?view=week&date=2026-12-10`)).body, /Phone Caller/);
    assert.match((await staff.send(`${LIST}/calendar?view=day&date=2026-12-12`)).body, /Phone Caller/);
    assert.equal((await staff.send(`${LIST}?view=all%27%20OR%201=1&page=-4`)).status, 200);
    assert.equal((await staff.send(`${LIST}/calendar?date=nonsense`)).status, 200);
  });

  test("keep a private note and let only the owner delete", async () => {
    await booked();
    const { id } = await last();
    const manager = await site.signedIn("manager");
    assert.equal((await act(manager, id, "note", { note: "Prefers mornings" })).status, 303);
    assert.equal((await last()).staff_note, "Prefers mornings");
    assert.equal((await act(manager, id, "delete", { confirm: "yes" })).status, 403);
    const owner = await site.signedIn("owner");
    assert.equal((await act(owner, id, "delete", {})).status, 400);
    assert.equal((await act(owner, id, "delete", { confirm: "yes" })).status, 303);
    assert.equal((await rows()).length, 0);
    assert.equal((await owner.send(`${LIST}/${id}`)).status, 404);
  });
});

describe("booking settings", { skip }, () => {
  const SETUP = "/admin/booking-setup";
  const form = async (browser: Browser, change: Record<string, string> = {}) => ({
    _csrf: await browser.field(SETUP),
    version: await browser.field(SETUP, "version"),
    mode: "approval",
    stepMinutes: "30",
    noticeHours: "2",
    cancelHours: "0",
    daysAhead: "30",
    [`s.${SERVICE}.on`]: "yes",
    [`s.${SERVICE}.minutes`]: "20",
    [`s.${SERVICE}.buffer`]: "",
    people: "1",
    "p0.id": "person-1",
    [`p0.name.${language}`]: "Test Person One",
    "p0.h5.from1": "09:00",
    "p0.h5.to1": "11:00",
    closed: "1",
    ...change,
  });
  const saved = async () => (await site.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM booking_setup"))?.n;

  test("are for the owner and manager only", async () => {
    const employee = await site.signedIn("employee");
    assert.equal((await employee.send(SETUP)).status, 403);
    assert.equal((await (await site.signedIn("owner")).send(SETUP)).status, 200);
  });

  test("change the free times at once", async () => {
    const manager = await site.signedIn("manager");
    assert.equal((await manager.send(SETUP, { form: await form(manager) })).status, 303);
    assert.deepEqual((await offered("2026-12-04")).times, ["09:00", "09:30", "10:00", "10:30"]);
  });

  test("refuse mistakes and an out-of-date form, saving nothing", async () => {
    const manager = await site.signedIn("manager");
    const before = await saved();
    for (const change of [{ "p0.h5.to1": "08:00" }, { "p0.h5.to1": "" }, { [`s.${SERVICE}.minutes`]: "1" }, { stepMinutes: "" }, { "c0.from": "2026-12-20", "c0.to": "2026-12-19" }, { [`p0.name.${language}`]: "" }] as Record<string, string>[]) {
      const reply = await manager.send(SETUP, { form: await form(manager, change) });
      assert.equal(reply.status, 400, JSON.stringify(change));
      assert.match(reply.body, /Not saved/);
    }
    assert.equal((await manager.send(SETUP, { form: await form(manager, { version: "old" }) })).status, 409);
    assert.equal(await saved(), before);
  });

  test("point out booked appointments on a new holiday without cancelling them, and can be undone", async () => {
    await booked({ date: "2026-12-11" });
    const owner = await site.signedIn("owner");
    assert.equal((await owner.send(SETUP, { form: await form(owner, { "c0.from": "2026-12-11", cancelHours: "37" }) })).status, 303);
    assert.equal(site.app.website.current().booking?.cancelHours, 37, "the pages tell the rule that holds");
    assert.match((await owner.send(SETUP)).body, /Nothing was cancelled/);
    assert.equal((await last()).status, "pending");
    const token = await owner.field(SETUP);
    assert.equal((await owner.send(`${SETUP}/reset`, { form: { _csrf: token } })).status, 400);
    assert.equal((await owner.send(`${SETUP}/reset`, { form: { _csrf: token, confirm: "yes" } })).status, 303);
    assert.deepEqual(site.app.website.current().booking, site.app.website.base.booking);
    assert.equal(await saved(), 0);
  });
});
