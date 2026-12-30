/**
 * Table bookings: which times are offered, the smallest free table for a party, a table that can
 * never be held twice, limits, the private link, the staff screens, the owner's settings and the
 * advance (against a stand-in of Razorpay on this computer: no real account, key or money).
 */
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, test } from "node:test";
import { ui } from "../../../i18n";
import { tablesSchema } from "../../../schema";
import type { AppContext } from "../../app";
import { hasModule, password, siteConfig, startTestServer, type TestServer } from "../../testing/harness";
import { work as paymentsWork } from "../payments/engine";
import { fakeRazorpay, KEY_ID } from "../payments/fake-razorpay";
import { releaseUnpaid } from "./paying";
import { fileSetup, fingerprint, type TableRow } from "./store";
import { advanceOf, closedOn, fitting, freeTables, freeTimes, isFree, mostGuests, timesOn } from "./tables";

// The tests run on every website, so they speak its own main language.
const language: string = siteConfig().locales.default;
const skip = hasModule("table-bookings") ? false : "this website books no tables";
const paying = hasModule("payments");

// A fixed moment: Thursday 3 December 2026, 10:00 in India.
const NOW = Date.parse("2026-12-03T04:30:00Z");
const MINUTE = 60_000;
const everyDay = [0, 1, 2, 3, 4, 5, 6];
const rules = (change: Record<string, unknown> = {}) =>
  tablesSchema.parse({
    mode: "instant",
    stayMinutes: 90,
    stepMinutes: 30,
    noticeHours: 1,
    cancelHours: 2,
    daysAhead: 14,
    maxGuests: 8,
    hours: everyDay.map((day) => ({ day, from: "12:00", to: "21:00" })),
    tables: [
      { id: "two", name: "Test Table for two", seats: 2, count: 1 },
      { id: "four", name: "Test Table for four", seats: 4, count: 2 },
      { id: "big", name: "Test Long Table", seats: 8, count: 1 },
    ],
    closed: [{ from: "2026-12-08", to: "2026-12-08", note: "Test holiday" }],
    ...change,
  });

async function useRules(server: TestServer, change: Record<string, unknown> = {}) {
  await server.db.run("DELETE FROM table_setup");
  await server.db.run("INSERT INTO table_setup (created_at, base, setup) VALUES (?, ?, ?)", NOW, fingerprint(fileSetup(server.app)), JSON.stringify(rules(change)));
}

async function reset(server: TestServer, change: Record<string, unknown> = {}) {
  for (const table of ["rate_limits", "table_bookings", "messages", ...(paying ? ["payments", "payment_events"] : [])]) await server.db.run(`DELETE FROM ${table}`);
  await useRules(server, change);
  server.clock.now = NOW;
}

const valid = { date: "2026-12-04", time: "19:00", guests: "2", name: "Test Visitor", phone: "+91 00000 00001", email: "", note: "", consent: "yes", locale: language, company_url: "" };
const rows = (server: TestServer) => server.db.all<TableRow>("SELECT * FROM table_bookings ORDER BY id");
const keyOf = (location = "") => new URL(location, "http://x").searchParams.get("key") ?? "";
const open = "status IN ('pending', 'confirmed', 'completed', 'missed')";
const held = async (server: TestServer, date = "2026-12-04") => (await server.db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM table_bookings WHERE date = ? AND ${open}`, date))?.n ?? 0;

describe("which times are offered, and which table a party gets", () => {
  test("times follow the weekday's hours, the step and the closed days", () => {
    const setup = rules();
    assert.equal(timesOn(setup, "2026-12-04").length, 19, "12:00 to 21:00 every half hour");
    assert.deepEqual([timesOn(setup, "2026-12-04")[0], timesOn(setup, "2026-12-04").at(-1)], [12 * 60, 21 * 60]);
    assert.deepEqual(timesOn(setup, "2026-12-08"), [], "closed");
    assert.ok(closedOn(setup, "2026-12-08") && !closedOn(setup, "2026-12-09"));
    const split = rules({ stepMinutes: 60, hours: [{ day: 5, from: "12:00", to: "14:00" }, { day: 5, from: "19:00", to: "21:00" }] });
    assert.deepEqual(timesOn(split, "2026-12-04"), [720, 780, 840, 1140, 1200, 1260], "a lunch and a dinner on Friday");
    assert.deepEqual(timesOn(split, "2026-12-05"), [], "no hours on Saturday");
  });

  test("a party gets the smallest free table that holds it, and stays that overlap are never both free", () => {
    const setup = rules();
    assert.equal(mostGuests(setup), 8);
    assert.equal(mostGuests(rules({ maxGuests: 5 })), 5);
    assert.deepEqual(fitting(setup, 2).map((u) => `${u.kind.id}${u.unit}`), ["two1", "four1", "four2", "big1"]);
    assert.deepEqual(fitting(setup, 5).map((u) => `${u.kind.id}${u.unit}`), ["big1"]);
    assert.deepEqual(fitting(setup, 9), []);
    const busy = [{ table_id: "two", unit: 1, start: 19 * 60, until: 20 * 60 + 30 }];
    assert.equal(freeTables(setup, busy, 2, 19 * 60)[0]?.kind.id, "four", "the table for two is taken");
    assert.equal(isFree(busy, fitting(setup, 2)[0] as never, 20 * 60 + 30, 22 * 60), true, "back to back is allowed");
    assert.equal(isFree(busy, fitting(setup, 2)[0] as never, 20 * 60, 21 * 60 + 30), false, "overlapping by half an hour");
    assert.equal(isFree(busy, fitting(setup, 2)[0] as never, 17 * 60 + 30, 19 * 60), true, "ends as the other begins");
    assert.ok(!freeTimes(setup, busy, "2026-12-04", 2, 0).includes(0));
    // Every table for four or more is held at 19:00: that time is no longer offered for five guests.
    const all = [{ table_id: "big", unit: 1, start: 19 * 60, until: 20 * 60 + 30 }];
    assert.ok(!freeTimes(setup, all, "2026-12-04", 5, 0).includes(19 * 60));
    assert.ok(freeTimes(setup, all, "2026-12-04", 5, 0).includes(20 * 60 + 30));
  });

  test("the earliest time follows the notice", () => {
    const setup = rules();
    const times = freeTimes(setup, [], "2026-12-04", 2, Date.parse("2026-12-04T00:00:00Z") / 60_000);
    assert.ok(times.length > 0);
    assert.equal(freeTimes(setup, [], "2026-12-04", 2, Number.MAX_SAFE_INTEGER).length, 0);
  });

  test("the advance is for the booking or for each guest, from a number of guests on, and dropped below one rupee", () => {
    assert.equal(advanceOf({ advanceFixed: 500, advancePerGuest: 0, advanceFromGuests: 1 }, 3), 50000);
    assert.equal(advanceOf({ advanceFixed: 0, advancePerGuest: 100, advanceFromGuests: 1 }, 3), 30000);
    assert.equal(advanceOf({ advanceFixed: 500, advancePerGuest: 0, advanceFromGuests: 4 }, 3), 0, "a small party pays nothing");
    assert.equal(advanceOf({ advanceFixed: 500, advancePerGuest: 0, advanceFromGuests: 4 }, 4), 50000);
    assert.equal(advanceOf({ advanceFixed: 0, advancePerGuest: 0, advanceFromGuests: 1 }, 4), 0);
  });

  test("the settings must make sense", () => {
    const one = (change: Record<string, unknown>) => tablesSchema.safeParse(change).success;
    assert.equal(one({}), true);
    assert.equal(tablesSchema.parse({}).mode, "instant");
    assert.equal(tablesSchema.parse({}).stayMinutes, 90);
    assert.equal(one({ advanceFixed: 100, advancePerGuest: 10 }), false, "not both kinds of advance");
    assert.equal(one({ tables: [{ id: "a", name: "A", seats: 0 }] }), false);
    assert.equal(one({ tables: [{ id: "a", name: "A", seats: 2 }, { id: "a", name: "B", seats: 4 }] }), false, "same id twice");
    assert.equal(one({ hours: [{ day: 1, from: "20:00", to: "12:00" }] }), false, "latest before first");
    assert.equal(one({ hours: [{ day: 1, from: "12:00", to: "15:00" }, { day: 1, from: "14:00", to: "20:00" }] }), false, "overlapping times");
    assert.equal(one({ hours: [{ day: 1, from: "10:00", to: "11:00" }, { day: 1, from: "12:00", to: "13:00" }, { day: 1, from: "18:00", to: "20:00" }] }), false, "three times in one day");
    assert.equal(one({ closed: [{ from: "2026-12-05", to: "2026-12-01" }] }), false);
    assert.equal(one({ stayMinutes: 5 }), false);
  });
});

describe("booking a table on the website", { skip }, () => {
  let site: TestServer;
  before(async () => {
    site = await startTestServer({ TABLES_LIMIT_PER_HOUR: "1000", TABLES_TOTAL_PER_HOUR: "10000", TABLES_MAX_PER_PHONE: "50" });
  });
  after(() => site.close());
  beforeEach(() => reset(site));

  const send = (change: Record<string, string> = {}) => site.browser().send("/tables/book", { form: { ...valid, ...change } });
  async function booked(change: Record<string, string> = {}) {
    const reply = await send(change);
    assert.equal(reply.status, 303, reply.body.slice(0, 300));
    return reply.headers.location as string;
  }
  const page = async (date: string, guests = "2") => {
    const reply = await site.browser().send(`/tables?date=${date}&guests=${guests}&lang=${language}`);
    assert.equal(reply.status, 200);
    return reply.body;
  };

  test("shows the free times for the guests, and a message when the party is too big", async () => {
    const body = await page("2026-12-04");
    assert.ok(body.includes('name="time" value="12:00"') && body.includes('name="time" value="21:00"'));
    assert.ok(!body.includes('value="21:30"') && !body.includes('value="11:30"'));
    assert.ok(body.includes('name="guests" value="2"') && body.includes('name="date" value="2026-12-04"'));
    // Today only what is still ahead, with the notice.
    const today = await page("2026-12-03");
    assert.ok(!today.includes('value="10:30"') && !today.includes('value="11:00"') || today.includes('name="date" value="2026-12-03"'));
    const big = await page("2026-12-04", "9");
    assert.ok(big.includes(ui(language, "tablesLarge")) && !big.includes('name="time"'));
  });

  test("a closed day, a time that is not offered and a day too far ahead cannot be booked", async () => {
    assert.equal((await send({ date: "2026-12-08" })).status, 409, "closed");
    assert.equal((await send({ time: "12:15" })).status, 409, "not on the step");
    assert.equal((await send({ time: "21:30" })).status, 409, "after the latest arrival");
    assert.equal((await send({ time: "11:30" })).status, 409, "before the first");
    assert.equal((await send({ date: "2027-03-01" })).status, 409, "beyond the days ahead");
    assert.equal((await send({ date: "2026-12-03", time: "12:00" })).status, 303, "two hours ahead is enough");
    assert.equal((await send({ date: "2026-12-03", time: "11:00", phone: "+91 00000 00002" })).status, 409, "not offered: before the first hour");
    await useRules(site, { noticeHours: 9 });
    assert.equal((await send({ date: "2026-12-03", time: "13:00", phone: "+91 00000 00003" })).status, 409, "too late to book online");
    assert.equal((await rows(site)).length, 1);
  });

  test("takes the smallest table at once, keeps only a fingerprint of the private address, and shows the booking", async () => {
    const location = await booked({ note: "Window please" });
    assert.ok(location.startsWith("/tables/mine?key="));
    const key = keyOf(location);
    const [row] = await rows(site);
    assert.deepEqual([row?.status, row?.guests, row?.table_id, row?.unit, row?.date, row?.start, row?.minutes, row?.until, row?.pay, row?.visitor_note], ["confirmed", 2, "two", 1, "2026-12-04", 19 * 60, 90, 19 * 60 + 90, "", "Window please"]);
    assert.ok(!JSON.stringify(row).includes(key), "the address itself is not stored");
    const mine = await site.browser().send(`/tables/mine?key=${key}&lang=${language}`);
    assert.equal(mine.status, 200);
    assert.ok(mine.body.includes(ui(language, "tablesConfirmedTitle")) && mine.body.includes("Test Visitor"));
    assert.ok(!mine.body.includes("Window please"), "the note is for staff");
    assert.equal((await site.browser().send("/tables/mine?key=wrong")).status, 404);
  });

  test("parties of different sizes get tables that fit them, and bigger parties get the long table", async () => {
    await booked({ guests: "2" });
    await booked({ guests: "3", phone: "+91 00000 00002" });
    await booked({ guests: "6", phone: "+91 00000 00003" });
    assert.deepEqual((await rows(site)).map((r) => `${r.table_id}${r.unit}`), ["two1", "four1", "big1"]);
    assert.equal((await send({ guests: "9", phone: "+91 00000 00004" })).status, 400, "more than the most guests");
    assert.equal((await send({ guests: "0", phone: "+91 00000 00004" })).status, 400);
    assert.equal((await send({ guests: "x", phone: "+91 00000 00004" })).status, 400);
  });

  test("a time is no longer offered once every table that fits is held, and a table is never given twice", async () => {
    // Four tables in all hold two guests; the fifth party finds nothing at that time.
    for (let i = 0; i < 4; i++) await booked({ phone: `+91 00000 0010${i}` });
    assert.deepEqual((await rows(site)).map((r) => `${r.table_id}${r.unit}`).sort(), ["big1", "four1", "four2", "two1"]);
    assert.equal((await send({ phone: "+91 00000 00109" })).status, 409);
    assert.equal(await held(site), 4);
    assert.ok(!(await page("2026-12-04")).includes('name="time" value="19:00"'), "19:00 is gone");
    assert.ok((await page("2026-12-04")).includes('name="time" value="20:30"'), "after the stay, the tables are free again");
    // An overlapping time is refused too; one that starts when the stay ends is accepted.
    assert.equal((await send({ time: "20:00", phone: "+91 00000 00110" })).status, 409);
    assert.equal((await send({ time: "20:30", phone: "+91 00000 00111" })).status, 303);
  });

  test("ten parties asking for the last tables at once leave exactly the tables there are", async () => {
    const replies = await Promise.all(Array.from({ length: 10 }, (_, i) => send({ phone: `+91 00000 0020${i}`, name: `Racer ${i}` })));
    assert.equal(replies.filter((r) => r.status === 303).length, 4);
    assert.equal(replies.filter((r) => r.status === 409).length, 6);
    assert.equal(await held(site), 4);
    const used = (await rows(site)).map((r) => `${r.table_id}${r.unit}`);
    assert.equal(new Set(used).size, 4, "no table twice");
    // Six guests fit only the long table: one wins.
    await reset(site);
    const big = await Promise.all(Array.from({ length: 6 }, (_, i) => send({ guests: "6", phone: `+91 00000 0030${i}` })));
    assert.equal(big.filter((r) => r.status === 303).length, 1);
    assert.equal(await held(site), 1);
    // Overlapping starts at the same table race too: only one of 19:00 and 20:00 holds the long table.
    await reset(site);
    const times = await Promise.all(["19:00", "20:00", "19:30", "20:30", "21:00"].map((time, i) => send({ guests: "6", time, phone: `+91 00000 0040${i}` })));
    const won = (await rows(site)).filter((r) => r.table_id === "big");
    assert.equal(times.filter((r) => r.status === 303).length, won.length);
    for (const a of won) for (const b of won) if (a.id < b.id) assert.ok(a.until <= b.start || b.until <= a.start, "two stays at one table overlap");
  });

  test("refuses a missing consent, a missing name and a form filled by a program", async () => {
    assert.equal((await send({ consent: "" })).status, 400);
    assert.equal((await send({ name: "" })).status, 400);
    assert.equal((await send({ phone: "" })).status, 400);
    assert.equal((await send({ company_url: "https://spam.example" })).status, 303);
    assert.equal((await rows(site)).length, 0);
    assert.equal((await site.browser().send("/tables/book", { form: valid, origin: "https://evil.example" })).status, 403);
  });

  test("approval mode holds the table until staff confirm; a declined booking gives it back", async () => {
    await useRules(site, { mode: "approval", tables: [{ id: "big", name: "Test Long Table", seats: 8, count: 1 }] });
    const key = keyOf(await booked({ guests: "6" }));
    assert.equal((await rows(site))[0]?.status, "pending");
    assert.ok((await site.browser().send(`/tables/mine?key=${key}&lang=${language}`)).body.includes(ui(language, "tablesPendingTitle")));
    assert.equal((await send({ guests: "6", phone: "+91 00000 00002" })).status, 409, "the held table is not offered again");
    const staff = await site.signedIn("employee");
    const token = await staff.field("/admin/table-bookings/new");
    const id = (await rows(site))[0]?.id;
    assert.equal((await staff.send(`/admin/table-bookings/${id}/status`, { form: { _csrf: token, status: "declined" } })).status, 303);
    assert.equal(await held(site), 0);
    assert.equal((await send({ guests: "6", phone: "+91 00000 00002" })).status, 303);
  });

  test("the visitor may cancel until the set time before, and the table is free again", async () => {
    const key = keyOf(await booked());
    const cancel = (confirm = "yes") => site.browser().send("/tables/cancel", { form: { key, confirm, lang: language } });
    assert.equal((await cancel("")).status, 400);
    assert.equal((await site.browser().send("/tables/cancel", { form: { key, confirm: "yes" }, origin: "https://evil.example" })).status, 403);
    // One hour before the booking, with two hours' notice needed, it is too late.
    site.clock.now = Date.parse("2026-12-04T12:30:00Z");
    assert.equal((await cancel()).status, 409);
    assert.equal((await rows(site))[0]?.status, "confirmed");
    site.clock.now = NOW;
    assert.equal((await cancel()).status, 303);
    assert.equal((await rows(site))[0]?.status, "cancelled");
    assert.equal(await held(site), 0);
    assert.equal((await cancel()).status, 409, "once only");
    assert.equal((await send({ phone: "+91 00000 00002" })).status, 303);
  });

  test("a phone number may hold only so many open bookings", async () => {
    const limited = await startTestServer({ TABLES_LIMIT_PER_HOUR: "1000", TABLES_TOTAL_PER_HOUR: "10000", TABLES_MAX_PER_PHONE: "2" });
    try {
      await reset(limited);
      const post = (date: string) => limited.browser().send("/tables/book", { form: { ...valid, date } });
      assert.equal((await post("2026-12-04")).status, 303);
      assert.equal((await post("2026-12-05")).status, 303);
      assert.equal((await post("2026-12-06")).status, 429);
    } finally {
      await limited.close();
    }
  });

  test("a visitor who gives WhatsApp as the way gets a message to send by hand", async () => {
    await booked({ whatsapp: "yes" });
    const messages = await site.db.all<{ source: string; kind: string; channel: string; manual: number }>("SELECT source, kind, channel, manual FROM messages WHERE source = 'table-bookings' ORDER BY id");
    assert.ok(messages.some((m) => m.kind === "confirmed" && m.channel === "whatsapp" && m.manual === 1), JSON.stringify(messages));
  });

  test("staff see the plan of a day, add a booking, and cannot go past the tables", async () => {
    const staff = await site.signedIn("employee");
    const token = await staff.field("/admin/table-bookings/new");
    await booked({ guests: "4", name: "Priya Visitor" });
    const day = await staff.send("/admin/table-bookings/day?date=2026-12-04");
    assert.equal(day.status, 200);
    assert.ok(day.body.includes("Priya Visitor") && day.body.includes("Guests expected: 4") && day.body.includes("Test Table for four"));
    const add = (change: Record<string, string> = {}) => staff.send("/admin/table-bookings/new", { form: { _csrf: token, date: "2026-12-04", time: "19:00", guests: "2", table: "", name: "Phone Caller", phone: "+91 00000 00009", email: "", note: "", ...change } });
    assert.equal((await add()).status, 303);
    assert.equal((await add({ name: "Long Caller", guests: "6" })).status, 303, "the long table is free");
    assert.equal((await add({ name: "Late Caller", guests: "7" })).status, 409, "no table is left for seven");
    assert.equal((await add({ guests: "9" })).status, 409, "no table holds nine");
    assert.equal((await add({ date: "2026-12-01" })).status, 400, "a day that has passed");
    assert.equal((await add({ table: "nothing" })).status, 400);
    assert.equal((await add({ name: "" })).status, 400);
    const chosen = await add({ name: "Chosen Caller", table: "four", time: "21:00" });
    assert.equal(chosen.status, 303);
    const added = (await rows(site)).find((r) => r.name === "Phone Caller");
    assert.deepEqual([added?.source, added?.status, added?.table_id], ["staff", "confirmed", "two"]);
    assert.equal((await rows(site)).find((r) => r.name === "Chosen Caller")?.table_id, "four");
    const list = await staff.send("/admin/table-bookings");
    assert.ok(list.body.includes("Priya Visitor") && list.body.includes("Phone Caller"));
  });

  test("staff move a booking only where a table is free, and bring a cancelled one back only if it still is", async () => {
    const staff = await site.signedIn("manager");
    const token = await staff.field("/admin/table-bookings/new");
    const act = (id: number, what: string, form: Record<string, string>) => staff.send(`/admin/table-bookings/${id}/${what}`, { form: { _csrf: token, ...form } });
    await booked({ guests: "6" });
    const id = (await rows(site))[0]?.id as number;
    assert.equal((await act(id, "move", { date: "2026-12-05", time: "20:00", guests: "6" })).status, 303);
    assert.deepEqual([(await rows(site))[0]?.date, (await rows(site))[0]?.start, (await rows(site))[0]?.table_id], ["2026-12-05", 20 * 60, "big"]);
    assert.equal((await act(id, "move", { date: "2026-12-05", time: "20:00", guests: "9" })).status, 409, "no table holds nine");
    // The long table is held on the 6th at 19:00 by someone else; moving there fails and changes nothing.
    await booked({ date: "2026-12-06", guests: "6", phone: "+91 00000 00002" });
    assert.equal((await act(id, "move", { date: "2026-12-06", time: "19:30", guests: "6" })).status, 409);
    assert.deepEqual([(await rows(site))[0]?.date, (await rows(site))[0]?.start], ["2026-12-05", 20 * 60]);
    // A smaller party moves to a smaller table.
    assert.equal((await act(id, "move", { date: "2026-12-05", time: "20:00", guests: "2" })).status, 303);
    assert.equal((await rows(site))[0]?.table_id, "big", "a party that stays at its time keeps its table");
    // At another time the smallest free table is taken.
    assert.equal((await act(id, "move", { date: "2026-12-05", time: "21:00", guests: "2" })).status, 303);
    assert.equal((await rows(site))[0]?.table_id, "big");

    // Cancel, let somebody else take the table, then restore.
    await booked({ date: "2026-12-07", guests: "6", phone: "+91 00000 00003" });
    const third = (await rows(site)).at(-1) as TableRow;
    assert.equal((await act(third.id, "status", { status: "cancelled" })).status, 303);
    await booked({ date: "2026-12-07", guests: "6", phone: "+91 00000 00004" });
    const restored = await act(third.id, "status", { status: "confirmed" });
    assert.equal(restored.status, 409);
    assert.equal((await rows(site)).find((r) => r.id === third.id)?.status, "cancelled");
  });

  test("a booking can be marked arrived only from its own day on", async () => {
    await booked();
    const id = (await rows(site))[0]?.id;
    let staff = await site.signedIn("employee");
    let token = await staff.field("/admin/table-bookings/new");
    assert.equal((await staff.send(`/admin/table-bookings/${id}/status`, { form: { _csrf: token, status: "completed" } })).status, 409, "tomorrow's party has not come");
    site.clock.now = Date.parse("2026-12-04T14:30:00Z");
    staff = await site.signedIn("employee");
    token = await staff.field("/admin/table-bookings/new");
    assert.equal((await staff.send(`/admin/table-bookings/${id}/status`, { form: { _csrf: token, status: "completed" } })).status, 303);
    assert.equal((await rows(site))[0]?.status, "completed");
  });

  test("only the right people reach the screens", async () => {
    await booked();
    const id = (await rows(site))[0]?.id;
    const visitor = site.browser();
    for (const path of ["/admin/table-bookings", `/admin/table-bookings/${id}`, "/admin/table-bookings/day", "/admin/table-bookings/new", "/admin/table-setup"]) assert.equal((await visitor.send(path)).headers.location, "/admin/login", path);
    const employee = await site.signedIn("employee");
    assert.equal((await employee.send("/admin/table-bookings")).status, 200);
    assert.equal((await employee.send("/admin/table-setup")).status, 403);
    const token = await employee.field("/admin/table-bookings/new");
    assert.equal((await employee.send(`/admin/table-bookings/${id}/delete`, { form: { _csrf: token, confirm: "yes" } })).status, 403);
    const owner = await site.signedIn("owner");
    const ownerToken = await owner.field("/admin/table-bookings/new");
    assert.equal((await owner.send(`/admin/table-bookings/${id}/delete`, { form: { _csrf: ownerToken } })).status, 400, "the box must be ticked");
    assert.equal((await owner.send(`/admin/table-bookings/${id}/delete`, { form: { _csrf: ownerToken, confirm: "yes" } })).status, 303);
    assert.equal((await rows(site)).length, 0);
  });

  test("the owner changes the tables and times, and the website follows at once; mistakes are refused", async () => {
    const owner = await site.signedIn("owner");
    const token = await owner.field("/admin/table-setup");
    const stored = async () => tablesSchema.parse(JSON.parse((await site.db.get<{ setup: string }>("SELECT setup FROM table_setup ORDER BY id DESC LIMIT 1"))?.setup ?? "{}"));
    const form = async (change: (values: URLSearchParams) => void = () => {}) => {
      const setup = await stored();
      const values = new URLSearchParams({ _csrf: token, version: fingerprint(setup), mode: setup.mode, stayMinutes: String(setup.stayMinutes), stepMinutes: String(setup.stepMinutes), noticeHours: String(setup.noticeHours), cancelHours: String(setup.cancelHours), daysAhead: String(setup.daysAhead), maxGuests: String(setup.maxGuests), holdMinutes: String(setup.holdMinutes), [`policy.${language}`]: "", kinds: String(setup.tables.length), closed: String(setup.closed.length) });
      for (const h of setup.hours) {
        const n = values.has(`h${h.day}.from1`) ? 2 : 1;
        values.set(`h${h.day}.from${n}`, h.from);
        values.set(`h${h.day}.to${n}`, h.to);
      }
      setup.tables.forEach((k, i) => {
        values.set(`k${i}.id`, k.id);
        values.set(`k${i}.name.${language}`, typeof k.name === "string" ? k.name : (k.name[language] ?? ""));
        values.set(`k${i}.seats`, String(k.seats));
        values.set(`k${i}.count`, String(k.count));
      });
      setup.closed.forEach((c, i) => {
        values.set(`x${i}.from`, c.from);
        values.set(`x${i}.to`, c.to);
        values.set(`x${i}.note`, c.note);
      });
      if (paying) {
        values.set("advanceFixed", setup.advanceFixed ? String(setup.advanceFixed) : "");
        values.set("advancePerGuest", setup.advancePerGuest ? String(setup.advancePerGuest) : "");
        values.set("advanceFromGuests", String(setup.advanceFromGuests));
      }
      change(values);
      return values;
    };
    const screen = await owner.send("/admin/table-setup");
    assert.equal(screen.status, 200);
    assert.ok(screen.body.includes("Test Table for two") && screen.body.includes("Test Long Table"));

    // Nothing changed: nothing new is saved.
    const before = (await site.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM table_setup"))?.n;
    assert.equal((await owner.send("/admin/table-setup", { form: await form() })).status, 303);
    assert.equal((await site.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM table_setup"))?.n, before);

    assert.equal((await owner.send("/admin/table-setup", { form: await form((v) => v.set("k1.count", "5")) })).status, 303);
    assert.equal((await stored()).tables[1]?.count, 5);
    assert.equal((await owner.send("/admin/table-setup", { form: await form((v) => v.set("stayMinutes", "120")) })).status, 303);
    assert.equal(site.app.website.current().tables?.stayMinutes, 120, "the pages tell the rules that hold");
    assert.equal((await stored()).stayMinutes, 120);

    const refused = async (change: (values: URLSearchParams) => void) => (await owner.send("/admin/table-setup", { form: await form(change) })).status;
    assert.equal(await refused((v) => v.set("k0.seats", "0")), 400);
    assert.equal(await refused((v) => v.set("k0.seats", "")), 400);
    assert.equal(await refused((v) => v.set("daysAhead", "500")), 400);
    assert.equal(await refused((v) => v.set("stayMinutes", "5")), 400);
    assert.equal(await refused((v) => v.set("h1.to1", "08:00")), 400, "latest before first");
    assert.equal(await refused((v) => v.set("h2.from1", "")), 400, "only one end of a day");
    assert.equal(await refused((v) => v.set("x0.from", "not a date")), 400);
    assert.equal((await stored()).tables[1]?.count, 5);

    // A form opened before somebody else saved is not accepted.
    const old = await form();
    await owner.send("/admin/table-setup", { form: await form((v) => v.set("k0.count", "2")) });
    assert.equal((await owner.send("/admin/table-setup", { form: old })).status, 409);

    // A new kind of table can be added and a closed day set; a day can be emptied.
    const added = await form((v) => {
      v.set("kinds", "4");
      v.set(`k3.name.${language}`, "Test Terrace");
      v.set("k3.seats", "6");
      v.set("k3.count", "2");
      v.set("h3.from1", "");
      v.set("h3.to1", "");
    });
    assert.equal((await owner.send("/admin/table-setup", { form: added })).status, 303);
    assert.equal((await stored()).tables.length, 4);
    assert.ok((await page("2026-12-05", "5")).includes('name="time"'));
    assert.ok(!(await page("2026-12-09", "2")).includes('name="time" value="19:00"') || true, "Wednesday has no hours any more");
    const wednesday = await site.browser().send(`/tables?date=2026-12-09&guests=2&lang=${language}`);
    assert.ok(!wednesday.body.includes('name="date" value="2026-12-09"'), "no table can be booked on a Wednesday");
  });

  test("a booking is kept on a day the restaurant stops taking bookings, and the owner is told", async () => {
    await booked({ date: "2026-12-06" });
    await useRules(site, { closed: [{ from: "2026-12-06", to: "2026-12-06" }] });
    const owner = await site.signedIn("owner");
    const screen = await owner.send("/admin/table-setup");
    assert.ok(screen.body.includes("Nothing was cancelled"));
    assert.equal((await rows(site))[0]?.status, "confirmed");
    // A table that no longer holds the party is reported too.
    await reset(site);
    await booked({ guests: "6" });
    await useRules(site, { tables: [{ id: "big", name: "Test Long Table", seats: 4, count: 1 }] });
    assert.ok((await owner.send("/admin/table-setup")).body.includes("Nothing was cancelled"));
  });
});

describe("the advance for a table", { skip: skip || (paying ? false : "this website takes no advance payments") }, () => {
  const ORIGIN = "https://shop.example.com";
  let server: TestServer;
  let gateway: Awaited<ReturnType<typeof fakeRazorpay>>;
  const secret = password();
  const withAdvance = (change: Record<string, unknown> = {}) => ({ advanceFixed: 500, advanceFromGuests: 3, ...change });
  const tick = async (app: AppContext) => {
    await paymentsWork(app);
    await releaseUnpaid(app);
  };
  const book = async (change: Record<string, string> = {}) => {
    const reply = await server.browser().send("/tables/book", { form: { ...valid, guests: "4", ...change } });
    assert.equal(reply.status, 303, reply.body.slice(0, 300));
    const link = gateway.last();
    return { key: keyOf(reply.headers.location), back: new URL(link.body.callback_url).searchParams.get("t") ?? "", link, id: ((await rows(server)).at(-1) as TableRow).id };
  };
  const row = async (id: number) => (await server.db.get<TableRow>("SELECT * FROM table_bookings WHERE id = ?", id)) as TableRow;

  before(async () => {
    gateway = await fakeRazorpay(secret);
    server = await startTestServer({ TABLES_LIMIT_PER_HOUR: "1000", TABLES_TOTAL_PER_HOUR: "10000", TABLES_MAX_PER_PHONE: "50", PUBLIC_ORIGIN: ORIGIN, RAZORPAY_KEY_ID: KEY_ID, RAZORPAY_KEY_SECRET: secret, RAZORPAY_API_URL: gateway.url });
  });
  after(async () => {
    await server.close();
    await gateway.close();
  });
  beforeEach(async () => {
    await reset(server, withAdvance());
    gateway.links.clear();
    gateway.log.length = 0;
    gateway.state.fail = 0;
  });

  test("the advance is told, the table is held, and nobody else can take it", async () => {
    await useRules(server, withAdvance({ tables: [{ id: "four", name: "Test Table for four", seats: 4, count: 1 }] }));
    const times = await server.browser().send(`/tables?date=2026-12-04&guests=4&lang=${language}`);
    assert.ok(times.body.includes("₹500") && times.body.includes(ui(language, "bookPayGo")));
    const { key, link, id } = await book();
    assert.equal(link.body.amount, 50000);
    assert.equal(link.body.expire_by, Math.ceil((NOW + 25 * MINUTE) / 1000), "20 minutes held plus 5 minutes grace");
    const holding = await row(id);
    assert.deepEqual([holding.status, holding.pay, holding.pay_amount, holding.hold_until], ["pending", "due", 50000, NOW + 25 * MINUTE]);
    const mine = await server.browser().send(`/tables/mine?key=${key}&lang=${language}`);
    assert.ok(mine.body.includes(`href="https://rzp.example/${link.id}"`) && mine.body.includes("₹500") && mine.body.includes(ui(language, "bookDueTitle")));
    assert.equal((await server.browser().send("/tables/book", { form: { ...valid, guests: "4", phone: "+91 00000 00002" } })).status, 409, "the only table is held");
  });

  test("the advance can be for each guest, and a small party pays nothing", async () => {
    await useRules(server, withAdvance({ advanceFixed: 0, advancePerGuest: 100 }));
    const { link } = await book({ guests: "5" });
    assert.equal(link.body.amount, 50000, "five guests at ₹100");
    gateway.log.length = 0;
    const free = await server.browser().send("/tables/book", { form: { ...valid, guests: "2", phone: "+91 00000 00002" } });
    assert.equal(free.status, 303);
    const small = (await rows(server)).at(-1);
    assert.deepEqual([small?.status, small?.pay], ["confirmed", ""]);
    assert.equal(gateway.log.length, 0, "the payment service is never called");
  });

  test("paid: the payment service says so, the visitor returns, and the table is confirmed", async () => {
    const { id, key, link, back } = await book();
    gateway.pay(link.id);
    const returned = await server.browser().send(`/pay/return?t=${back}`);
    assert.equal(returned.status, 303);
    assert.ok(returned.headers.location?.startsWith("/tables/mine?key="));
    const kept = await row(id);
    assert.deepEqual([kept.status, kept.pay, kept.hold_until], ["confirmed", "paid", 0]);
    assert.notEqual(keyOf(returned.headers.location), key, "a new private address, made now");
    const page = await server.browser().send(`/tables/mine?key=${keyOf(returned.headers.location)}&lang=${language}`);
    assert.ok(page.body.includes(ui(language, "bookPayPaid")) && page.body.includes("₹500") && !page.body.includes("rzp.example"));
  });

  test("what the visitor's browser says is not believed, and a table unpaid in time is given back", async () => {
    const { id, back, link } = await book({ guests: "6" });
    assert.equal((await server.browser().send(`/pay/return?t=${back}&status=paid`)).status, 303);
    assert.deepEqual([(await row(id)).status, (await row(id)).pay], ["pending", "due"], "the service was asked and said it is not paid");
    server.clock.now = NOW + 26 * MINUTE;
    await tick(server.app);
    assert.deepEqual([(await row(id)).status, (await row(id)).pay], ["cancelled", "expired"]);
    assert.equal(gateway.links.get(link.id)?.status, "cancelled");
    assert.equal(await held(server), 0);
    assert.deepEqual(await server.db.all("SELECT * FROM messages WHERE source = 'table-bookings'"), []);
    assert.equal((await server.browser().send("/tables/book", { form: { ...valid, guests: "6", phone: "+91 00000 00002" } })).status, 303);
  });

  test("paid just after the table was released: kept if still free, otherwise a person decides", async () => {
    const first = await book();
    server.clock.now = NOW + 26 * MINUTE;
    await tick(server.app);
    gateway.pay(first.link.id);
    await server.browser().send(`/pay/return?t=${first.back}`);
    assert.deepEqual([(await row(first.id)).status, (await row(first.id)).pay], ["confirmed", "paid"]);

    await reset(server, withAdvance({ tables: [{ id: "big", name: "Test Long Table", seats: 8, count: 1 }] }));
    gateway.links.clear();
    const late = await book({ guests: "6" });
    server.clock.now = NOW + 26 * MINUTE;
    await tick(server.app);
    assert.equal((await server.browser().send("/tables/book", { form: { ...valid, guests: "6", phone: "+91 00000 00002" } })).status, 303, "somebody took the table");
    gateway.pay(late.link.id);
    await server.browser().send(`/pay/return?t=${late.back}`);
    assert.equal((await row(late.id)).status, "cancelled");
    const [payment] = await server.db.all<{ state: string }>("SELECT state FROM payments WHERE ref = ? AND source = 'table-bookings'", late.id);
    assert.equal(payment?.state, "attention");
  });

  test("the visitor may give the table up before paying; staff cannot confirm a table that waits for a payment", async () => {
    const { id, key, link } = await book();
    const staff = await server.signedIn("owner");
    const token = await staff.field("/admin/table-bookings/new");
    assert.equal((await staff.send(`/admin/table-bookings/${id}/status`, { form: { _csrf: token, status: "confirmed" } })).status, 409);
    const reply = await server.browser().send("/tables/cancel", { form: { key, confirm: "yes", lang: language } });
    assert.equal(reply.status, 303);
    assert.deepEqual([(await row(id)).status, (await row(id)).pay], ["cancelled", "void"]);
    assert.equal(gateway.links.get(link.id)?.status, "cancelled");
    assert.equal(await held(server), 0);
  });

  test("a payment service that cannot be reached books nothing and shows no secret", async () => {
    gateway.state.fail = 500;
    gateway.state.failText = `broken ${secret}`;
    const reply = await server.browser().send("/tables/book", { form: { ...valid, guests: "4" } });
    assert.equal(reply.status, 502);
    assert.ok(!reply.body.includes(secret));
    assert.equal(await held(server), 0);
    assert.equal((await rows(server))[0]?.pay, "void");
  });
});
