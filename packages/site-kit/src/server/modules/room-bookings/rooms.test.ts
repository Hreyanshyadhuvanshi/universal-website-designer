/**
 * Room bookings: which rooms are offered for a stay, a room that can never be held by two stays
 * on the same night, limits, the private link, the staff screens, the owner's settings and the
 * advance (against a stand-in of Razorpay on this computer: no real account, key or money).
 */
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, test } from "node:test";
import { ui } from "../../../i18n";
import { roomsSchema } from "../../../schema";
import type { AppContext } from "../../app";
import { hasModule, password, siteConfig, startTestServer, type TestServer } from "../../testing/harness";
import { work as paymentsWork } from "../payments/engine";
import { fakeRazorpay, KEY_ID } from "../payments/fake-razorpay";
import { nightsBetween } from "./clock";
import { releaseUnpaid } from "./paying";
import { advanceOf, available, closedFor, fitting, freeUnits, isFree, mostGuests, nightsOk, totalOf } from "./rooms";
import { fileSetup, fingerprint, type RoomRow } from "./store";

// The tests run on every website, so they speak its own main language.
const language: string = siteConfig().locales.default;
const skip = hasModule("room-bookings") ? false : "this website books no rooms";
const paying = hasModule("payments");

// A fixed moment: Thursday 3 December 2026, 10:00 in India.
const NOW = Date.parse("2026-12-03T04:30:00Z");
const MINUTE = 60_000;
const rules = (change: Record<string, unknown> = {}) =>
  roomsSchema.parse({
    mode: "instant",
    noticeDays: 1,
    cancelDays: 2,
    daysAhead: 60,
    minNights: 1,
    maxNights: 7,
    rooms: [
      { id: "double", name: "Test Double Room", guests: 2, count: 2, price: 3000 },
      { id: "family", name: "Test Family Room", guests: 4, count: 1, price: 5000 },
    ],
    closed: [
      { from: "2026-12-20", to: "2026-12-21", note: "Test holiday" },
      { from: "2026-12-25", to: "2026-12-25", room: "family", note: "Family room repairs" },
    ],
    ...change,
  });

async function useRules(server: TestServer, change: Record<string, unknown> = {}) {
  await server.db.run("DELETE FROM room_setup");
  await server.db.run("INSERT INTO room_setup (created_at, base, setup) VALUES (?, ?, ?)", NOW, fingerprint(fileSetup(server.app)), JSON.stringify(rules(change)));
}

async function reset(server: TestServer, change: Record<string, unknown> = {}) {
  for (const table of ["rate_limits", "room_bookings", "messages", ...(paying ? ["payments", "payment_events"] : [])]) await server.db.run(`DELETE FROM ${table}`);
  await useRules(server, change);
  server.clock.now = NOW;
}

const valid = { checkin: "2026-12-04", checkout: "2026-12-06", guests: "2", room: "double", name: "Test Visitor", phone: "+91 00000 00001", email: "", note: "", consent: "yes", locale: language, company_url: "" };
const rows = (server: TestServer) => server.db.all<RoomRow>("SELECT * FROM room_bookings ORDER BY id");
const keyOf = (location = "") => new URL(location, "http://x").searchParams.get("key") ?? "";
const open = "status IN ('pending', 'confirmed', 'completed', 'missed')";
const held = async (server: TestServer) => (await server.db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM room_bookings WHERE ${open}`))?.n ?? 0;

describe("which rooms are offered for a stay", () => {
  test("a stay holds the nights from check-in up to, not including, check-out", () => {
    assert.equal(nightsBetween("2026-12-04", "2026-12-06"), 2);
    assert.equal(nightsBetween("2026-12-31", "2027-01-02"), 2, "over the new year");
    assert.equal(nightsBetween("2027-02-28", "2027-03-01"), 1, "a month end");
    const busy = [{ room_id: "double", unit: 1, check_in: "2026-12-05", check_out: "2026-12-07" }];
    assert.equal(isFree(busy, "double", 1, "2026-12-07", "2026-12-09"), true, "arriving the day the others leave");
    assert.equal(isFree(busy, "double", 1, "2026-12-03", "2026-12-05"), true, "leaving the day the others arrive");
    assert.equal(isFree(busy, "double", 1, "2026-12-06", "2026-12-08"), false, "one night in common");
    assert.equal(isFree(busy, "double", 1, "2026-12-04", "2026-12-08"), false, "around the other stay");
    assert.equal(isFree(busy, "double", 1, "2026-12-05", "2026-12-06"), false, "inside the other stay");
    assert.equal(isFree(busy, "double", 2, "2026-12-05", "2026-12-07"), true, "another room of the kind");
    assert.equal(isFree(busy, "family", 1, "2026-12-05", "2026-12-07"), true, "another kind");
  });

  test("a room kind is offered only when it holds the party, is not closed and has a free room", () => {
    const setup = rules();
    assert.equal(mostGuests(setup), 4);
    assert.deepEqual(fitting(setup, 2).map((k) => k.id), ["double", "family"]);
    assert.deepEqual(fitting(setup, 3).map((k) => k.id), ["family"]);
    assert.deepEqual(fitting(setup, 5), []);
    const busy = [{ room_id: "double", unit: 1, check_in: "2026-12-05", check_out: "2026-12-07" }];
    assert.deepEqual(freeUnits(setup.rooms[0] as never, busy, "2026-12-05", "2026-12-06"), [2]);
    assert.deepEqual(available(setup, busy, 2, "2026-12-05", "2026-12-06").map((a) => `${a.kind.id}:${a.units.join(",")}`), ["double:2", "family:1"]);
    const both = [...busy, { room_id: "double", unit: 2, check_in: "2026-12-04", check_out: "2026-12-06" }];
    assert.deepEqual(available(setup, both, 2, "2026-12-05", "2026-12-06").map((a) => a.kind.id), ["family"], "no double room is left");
    // Closed nights: for all rooms, or for one kind; the morning of check-out does not count.
    assert.ok(closedFor(setup, "double", "2026-12-19", "2026-12-21"));
    assert.ok(!closedFor(setup, "double", "2026-12-18", "2026-12-20"), "leaves on the morning the closing starts");
    assert.ok(!closedFor(setup, "double", "2026-12-22", "2026-12-23"));
    assert.ok(closedFor(setup, "family", "2026-12-24", "2026-12-26"));
    assert.ok(!closedFor(setup, "double", "2026-12-24", "2026-12-26"), "only the family room is closed");
    assert.deepEqual(available(setup, [], 2, "2026-12-24", "2026-12-26").map((a) => a.kind.id), ["double"]);
  });

  test("the number of nights follows the rules, and the price follows the nights", () => {
    const setup = rules({ minNights: 2, maxNights: 5 });
    assert.equal(nightsOk(setup, "2026-12-04", "2026-12-05"), false, "one night is too few");
    assert.equal(nightsOk(setup, "2026-12-04", "2026-12-06"), true);
    assert.equal(nightsOk(setup, "2026-12-04", "2026-12-09"), true);
    assert.equal(nightsOk(setup, "2026-12-04", "2026-12-10"), false, "six nights is too many");
    const [double] = setup.rooms;
    assert.equal(totalOf(double as never, 3), 3000 * 100 * 3);
    assert.equal(totalOf({ price: 0 }, 3), 0, "no price entered");
  });

  test("the advance is an amount or a percentage of the stay, and dropped below one rupee", () => {
    assert.equal(advanceOf({ price: 3000, advanceFixed: 500, advancePercent: 0 }, 3), 50000);
    assert.equal(advanceOf({ price: 3000, advanceFixed: 0, advancePercent: 20 }, 3), 180000, "20% of three nights");
    assert.equal(advanceOf({ price: 3000, advanceFixed: 0, advancePercent: 0 }, 3), 0);
    assert.equal(advanceOf({ price: 1, advanceFixed: 0, advancePercent: 1 }, 1), 0, "a paisa is not worth a payment");
  });

  test("the settings must make sense", () => {
    const one = (change: Record<string, unknown>) => roomsSchema.safeParse(change).success;
    assert.equal(one({}), true);
    assert.equal(roomsSchema.parse({}).mode, "approval");
    assert.equal(roomsSchema.parse({}).maxNights, 14);
    assert.equal(one({ rooms: [{ id: "a", name: "A", guests: 0 }] }), false);
    assert.equal(one({ rooms: [{ id: "a", name: "A", guests: 2, advanceFixed: 100, advancePercent: 10, price: 500 }] }), false, "not both kinds of advance");
    assert.equal(one({ rooms: [{ id: "a", name: "A", guests: 2, advancePercent: 10 }] }), false, "a percentage needs a price");
    assert.equal(one({ rooms: [{ id: "a", name: "A", guests: 2 }, { id: "a", name: "B", guests: 4 }] }), false, "same id twice");
    assert.equal(one({ minNights: 5, maxNights: 2 }), false);
    assert.equal(one({ closed: [{ from: "2026-12-05", to: "2026-12-01" }] }), false);
    assert.equal(one({ closed: [{ from: "2026-12-05", to: "2026-12-06", room: "nothing" }] }), false, "a closed period names a room that is not listed");
    assert.equal(one({ rooms: [{ id: "a", name: "A", guests: 2 }], closed: [{ from: "2026-12-05", to: "2026-12-06", room: "a" }] }), true);
  });
});

describe("booking a room on the website", { skip }, () => {
  let site: TestServer;
  before(async () => {
    site = await startTestServer({ ROOMS_LIMIT_PER_HOUR: "1000", ROOMS_TOTAL_PER_HOUR: "10000", ROOMS_MAX_PER_PHONE: "50" });
  });
  after(() => site.close());
  beforeEach(() => reset(site));

  const send = (change: Record<string, string> = {}) => site.browser().send("/rooms/book", { form: { ...valid, ...change } });
  async function booked(change: Record<string, string> = {}) {
    const reply = await send(change);
    assert.equal(reply.status, 303, reply.body.slice(0, 300));
    return reply.headers.location as string;
  }
  const page = async (checkin: string, checkout: string, guests = "2") => {
    const reply = await site.browser().send(`/rooms?checkin=${checkin}&checkout=${checkout}&guests=${guests}&lang=${language}`);
    assert.equal(reply.status, 200);
    return reply.body;
  };
  const kinds = (body: string) => [...body.matchAll(/name="room" value="([^"]+)"/g)].map((m) => m[1]);

  test("shows the rooms that are free for the stay with their prices, and a message when nothing fits", async () => {
    const body = await page("2026-12-04", "2026-12-06");
    assert.deepEqual(kinds(body), ["double", "family"]);
    assert.ok(body.includes("₹3,000") && body.includes("₹6,000"), "the price of a night and of the two nights");
    assert.ok(body.includes('name="checkin" value="2026-12-04"') && body.includes('name="guests" value="2"'));
    assert.deepEqual(kinds(await page("2026-12-04", "2026-12-06", "3")), ["family"], "only the family room holds three");
    const big = await page("2026-12-04", "2026-12-06", "5");
    assert.ok(big.includes(ui(language, "roomsLarge")) && kinds(big).length === 0);
    assert.ok((await page("2026-12-20", "2026-12-22")).includes(ui(language, "roomsNoRooms")), "closed for everybody");
    assert.deepEqual(kinds(await page("2026-12-24", "2026-12-26")), ["double"], "the family room is closed");
    assert.ok((await page("2026-12-06", "2026-12-04")).includes(ui(language, "roomsBadDates")), "check-out before check-in");
    assert.ok((await page("2026-12-03", "2026-12-04")).includes(ui(language, "roomsBadDates")), "tonight is too soon");
  });

  test("a stay the rules do not allow cannot be booked", async () => {
    assert.equal((await send({ checkout: "2026-12-04" })).status, 400, "no night");
    assert.equal((await send({ checkout: "2026-12-03" })).status, 400, "before check-in");
    assert.equal((await send({ checkin: "2026-12-03", checkout: "2026-12-05" })).status, 400, "less than a day's notice");
    assert.equal((await send({ checkin: "2027-03-01", checkout: "2027-03-02" })).status, 400, "beyond the days ahead");
    assert.equal((await send({ checkout: "2026-12-12" })).status, 400, "eight nights, seven at most");
    assert.equal((await send({ checkin: "not", checkout: "date" })).status, 400);
    assert.equal((await send({ checkin: "2026-12-19", checkout: "2026-12-21" })).status, 409, "a night is closed");
    assert.equal((await send({ checkin: "2026-12-24", checkout: "2026-12-26", room: "family", guests: "3" })).status, 409, "the family room is closed");
    assert.equal((await send({ room: "nothing" })).status, 409, "a room that is not listed");
    assert.equal((await send({ room: "double", guests: "3" })).status, 409, "the double room holds two");
    assert.equal((await send({ guests: "5", room: "family" })).status, 400, "more than the biggest room holds");
    assert.equal((await send({ guests: "0" })).status, 400);
    assert.equal((await send({ guests: "x" })).status, 400);
    assert.equal(await held(site), 0);
    assert.equal((await send({ checkin: "2026-12-18", checkout: "2026-12-20" })).status, 303, "leaves the morning the closing starts");
    assert.equal((await send({ checkin: "2026-12-22", checkout: "2026-12-23", phone: "+91 00000 00002" })).status, 303, "arrives the morning after");
    await useRules(site, { minNights: 2 });
    assert.equal((await send({ checkin: "2026-12-10", checkout: "2026-12-11", phone: "+91 00000 00003" })).status, 400, "two nights at least");
  });

  test("keeps the lowest room at once, stores a fingerprint of the private address only, and shows the booking", async () => {
    const location = await booked({ note: "Quiet room please" });
    assert.ok(location.startsWith("/rooms/mine?key="));
    const key = keyOf(location);
    const [row] = await rows(site);
    assert.deepEqual([row?.status, row?.guests, row?.room_id, row?.unit, row?.check_in, row?.check_out, row?.nights, row?.total, row?.pay, row?.visitor_note], ["confirmed", 2, "double", 1, "2026-12-04", "2026-12-06", 2, 600000, "", "Quiet room please"]);
    assert.ok(!JSON.stringify(row).includes(key), "the address itself is not stored");
    const mine = await site.browser().send(`/rooms/mine?key=${key}&lang=${language}`);
    assert.equal(mine.status, 200);
    assert.ok(mine.body.includes(ui(language, "roomsConfirmedTitle")) && mine.body.includes("Test Visitor") && mine.body.includes("₹6,000"));
    assert.ok(!mine.body.includes("Quiet room please"), "the note is for staff");
    assert.equal((await site.browser().send("/rooms/mine?key=wrong")).status, 404);
  });

  test("a room is never given twice for one night, but stays can follow each other", async () => {
    await booked({ phone: "+91 00000 00101" });
    await booked({ phone: "+91 00000 00102" });
    assert.deepEqual((await rows(site)).map((r) => `${r.room_id}${r.unit}`), ["double1", "double2"], "the second double room");
    assert.equal((await send({ phone: "+91 00000 00103" })).status, 409, "both double rooms are held");
    assert.equal(await held(site), 2);
    assert.deepEqual(kinds(await page("2026-12-04", "2026-12-06")), ["family"], "only the family room is left");
    assert.equal((await send({ checkin: "2026-12-05", checkout: "2026-12-07", phone: "+91 00000 00104" })).status, 409, "one night in common");
    assert.equal((await send({ checkin: "2026-12-02", checkout: "2026-12-05", phone: "+91 00000 00105" })).status, 400, "that start is too soon anyway");
    assert.equal((await send({ checkin: "2026-12-04", checkout: "2026-12-09", phone: "+91 00000 00106" })).status, 409, "around the others");
    assert.equal((await send({ checkin: "2026-12-06", checkout: "2026-12-08", phone: "+91 00000 00107" })).status, 303, "arrives as the others leave");
    // The family room takes a party of two once the double rooms are gone.
    assert.equal((await send({ room: "family", phone: "+91 00000 00108" })).status, 303);
    assert.equal((await send({ room: "family", phone: "+91 00000 00109" })).status, 409);
  });

  test("ten parties asking for the last rooms at once leave exactly the rooms there are", async () => {
    const replies = await Promise.all(Array.from({ length: 10 }, (_, i) => send({ phone: `+91 00000 0020${i}`, name: `Racer ${i}` })));
    assert.equal(replies.filter((r) => r.status === 303).length, 2);
    assert.equal(replies.filter((r) => r.status === 409).length, 8);
    assert.equal(await held(site), 2);
    assert.equal(new Set((await rows(site)).map((r) => `${r.room_id}${r.unit}`)).size, 2, "no room twice");
    // One family room: of six parties, one wins.
    await reset(site);
    const family = await Promise.all(Array.from({ length: 6 }, (_, i) => send({ room: "family", guests: "3", phone: `+91 00000 0030${i}` })));
    assert.equal(family.filter((r) => r.status === 303).length, 1);
    assert.equal(await held(site), 1);
    // Overlapping stays race too: the stays that were given the room never share a night.
    await reset(site);
    const starts = ["2026-12-04", "2026-12-05", "2026-12-06", "2026-12-07", "2026-12-08", "2026-12-09"];
    const stays = await Promise.all(starts.map((checkin, i) => send({ room: "family", guests: "3", checkin, checkout: starts[i + 2] ?? "2026-12-11", phone: `+91 00000 0040${i}` })));
    const won = await rows(site);
    assert.equal(stays.filter((r) => r.status === 303).length, won.length);
    for (const a of won) for (const b of won) if (a.id < b.id) assert.ok(a.check_out <= b.check_in || b.check_out <= a.check_in, "two stays hold one room on the same night");
  });

  test("refuses a missing consent, a missing name and a form filled by a program", async () => {
    assert.equal((await send({ consent: "" })).status, 400);
    assert.equal((await send({ name: "" })).status, 400);
    assert.equal((await send({ phone: "" })).status, 400);
    assert.equal((await send({ room: "" })).status, 400);
    assert.equal((await send({ company_url: "https://spam.example" })).status, 303);
    assert.equal((await rows(site)).length, 0);
    assert.equal((await site.browser().send("/rooms/book", { form: valid, origin: "https://evil.example" })).status, 403);
  });

  test("approval mode holds the room until staff confirm; a declined booking gives it back", async () => {
    await useRules(site, { mode: "approval", rooms: [{ id: "family", name: "Test Family Room", guests: 4, count: 1, price: 5000 }] });
    const key = keyOf(await booked({ room: "family", guests: "3" }));
    assert.equal((await rows(site))[0]?.status, "pending");
    assert.ok((await site.browser().send(`/rooms/mine?key=${key}&lang=${language}`)).body.includes(ui(language, "roomsPendingTitle")));
    assert.equal((await send({ room: "family", guests: "3", phone: "+91 00000 00002" })).status, 409, "the held room is not offered again");
    const staff = await site.signedIn("employee");
    const token = await staff.field("/admin/room-bookings/new");
    const id = (await rows(site))[0]?.id;
    assert.equal((await staff.send(`/admin/room-bookings/${id}/status`, { form: { _csrf: token, status: "declined" } })).status, 303);
    assert.equal(await held(site), 0);
    assert.equal((await send({ room: "family", guests: "3", phone: "+91 00000 00002" })).status, 303);
  });

  test("the visitor may cancel until the set number of days before check-in, and the room is free again", async () => {
    const key = keyOf(await booked({ checkin: "2026-12-05", checkout: "2026-12-07" }));
    const cancel = (confirm = "yes") => site.browser().send("/rooms/cancel", { form: { key, confirm, lang: language } });
    assert.equal((await cancel("")).status, 400);
    assert.equal((await site.browser().send("/rooms/cancel", { form: { key, confirm: "yes" }, origin: "https://evil.example" })).status, 403);
    // Two days' notice needed: on the 4th it is too late for a stay that begins on the 5th.
    site.clock.now = Date.parse("2026-12-04T04:30:00Z");
    assert.equal((await cancel()).status, 409);
    assert.equal((await rows(site))[0]?.status, "confirmed");
    site.clock.now = NOW;
    assert.equal((await cancel()).status, 303);
    assert.equal((await rows(site))[0]?.status, "cancelled");
    assert.equal(await held(site), 0);
    assert.equal((await cancel()).status, 409, "once only");
    // A stay that begins tomorrow cannot be cancelled online at all.
    const soon = keyOf(await booked({ phone: "+91 00000 00003" }));
    assert.equal((await site.browser().send("/rooms/cancel", { form: { key: soon, confirm: "yes", lang: language } })).status, 409);
    assert.ok((await site.browser().send(`/rooms/mine?key=${soon}&lang=${language}`)).body.includes(ui(language, "roomsCancelLate")));
  });

  test("a phone number may hold only so many open bookings", async () => {
    const limited = await startTestServer({ ROOMS_LIMIT_PER_HOUR: "1000", ROOMS_TOTAL_PER_HOUR: "10000", ROOMS_MAX_PER_PHONE: "2" });
    try {
      await reset(limited);
      const post = (checkin: string, checkout: string) => limited.browser().send("/rooms/book", { form: { ...valid, checkin, checkout } });
      assert.equal((await post("2026-12-04", "2026-12-05")).status, 303);
      assert.equal((await post("2026-12-10", "2026-12-11")).status, 303);
      assert.equal((await post("2026-12-14", "2026-12-15")).status, 429);
    } finally {
      await limited.close();
    }
  });

  test("a visitor who gives WhatsApp as the way gets a message to send by hand", async () => {
    await booked({ whatsapp: "yes" });
    const messages = await site.db.all<{ source: string; kind: string; channel: string; manual: number }>("SELECT source, kind, channel, manual FROM messages WHERE source = 'room-bookings' ORDER BY id");
    assert.ok(messages.some((m) => m.kind === "confirmed" && m.channel === "whatsapp" && m.manual === 1), JSON.stringify(messages));
  });

  test("staff see the rooms of a day, add a booking, and cannot go past the rooms", async () => {
    const staff = await site.signedIn("employee");
    const token = await staff.field("/admin/room-bookings/new");
    await booked({ name: "Priya Visitor", checkin: "2026-12-05", checkout: "2026-12-08" });
    const arrivals = await staff.send("/admin/room-bookings/day?date=2026-12-05");
    assert.equal(arrivals.status, 200);
    assert.ok(arrivals.body.includes("Priya Visitor") && arrivals.body.includes("Test Double Room"));
    const staying = await staff.send("/admin/room-bookings/day?date=2026-12-06");
    assert.ok(staying.body.includes("Priya Visitor"), "staying overnight");
    const leaving = await staff.send("/admin/room-bookings/day?date=2026-12-08");
    assert.ok(leaving.body.includes("Priya Visitor"), "leaving that morning");
    const add = (change: Record<string, string> = {}) => staff.send("/admin/room-bookings/new", { form: { _csrf: token, checkin: "2026-12-05", checkout: "2026-12-07", guests: "2", room: "", name: "Phone Caller", phone: "+91 00000 00009", email: "", note: "", ...change } });
    assert.equal((await add()).status, 303);
    const added = (await rows(site)).find((r) => r.name === "Phone Caller");
    assert.deepEqual([added?.source, added?.status, added?.room_id, added?.unit, added?.total], ["staff", "confirmed", "double", 2, 600000]);
    // Both double rooms are held on the 5th and 6th: the smallest room that is still free is the family room.
    assert.equal((await add({ name: "Long Caller", guests: "3" })).status, 303);
    assert.equal((await rows(site)).find((r) => r.name === "Long Caller")?.room_id, "family");
    assert.equal((await add({ name: "Late Caller", guests: "3" })).status, 409, "no room is left for three");
    assert.equal((await add({ guests: "5" })).status, 409, "no room holds five");
    assert.equal((await add({ checkin: "2026-12-01", checkout: "2026-12-02" })).status, 400, "a day that has passed");
    assert.equal((await add({ checkout: "2026-12-05" })).status, 400, "no night");
    assert.equal((await add({ room: "nothing" })).status, 400);
    assert.equal((await add({ name: "" })).status, 400);
    const chosen = await add({ name: "Chosen Caller", room: "family", guests: "2", checkin: "2026-12-12", checkout: "2026-12-14" });
    assert.equal(chosen.status, 303);
    assert.equal((await rows(site)).find((r) => r.name === "Chosen Caller")?.room_id, "family");
    const list = await staff.send("/admin/room-bookings");
    assert.ok(list.body.includes("Priya Visitor") && list.body.includes("Phone Caller"));
    for (const view of ["waiting", "arriving", "inhouse", "past", "cancelled", "all"]) assert.equal((await staff.send(`/admin/room-bookings?view=${view}`)).status, 200, view);
  });

  test("staff move a booking only where a room is free, and bring a cancelled one back only if it still is", async () => {
    const staff = await site.signedIn("manager");
    const token = await staff.field("/admin/room-bookings/new");
    const act = (id: number, what: string, form: Record<string, string>) => staff.send(`/admin/room-bookings/${id}/${what}`, { form: { _csrf: token, ...form } });
    await booked({ room: "family", guests: "3" });
    const id = (await rows(site))[0]?.id as number;
    const first = () => rows(site).then((all) => all[0] as RoomRow);
    assert.equal((await act(id, "move", { checkin: "2026-12-05", checkout: "2026-12-08", guests: "3", room: "family" })).status, 303);
    assert.deepEqual([(await first()).check_in, (await first()).check_out, (await first()).nights, (await first()).total], ["2026-12-05", "2026-12-08", 3, 1500000]);
    assert.equal((await act(id, "move", { checkin: "2026-12-05", checkout: "2026-12-08", guests: "5", room: "family" })).status, 400, "no room holds five");
    assert.equal((await act(id, "move", { checkin: "2026-12-05", checkout: "2026-12-08", guests: "3", room: "double" })).status, 400, "a double room does not hold three");
    assert.equal((await act(id, "move", { checkin: "2026-12-01", checkout: "2026-12-08", guests: "3", room: "family" })).status, 400, "a day that has passed");
    // The family room is held on the 10th and 11th by someone else: moving there fails and changes nothing.
    await booked({ room: "family", guests: "3", checkin: "2026-12-10", checkout: "2026-12-12", phone: "+91 00000 00002" });
    assert.equal((await act(id, "move", { checkin: "2026-12-11", checkout: "2026-12-13", guests: "3", room: "family" })).status, 409);
    assert.deepEqual([(await first()).check_in, (await first()).check_out], ["2026-12-05", "2026-12-08"]);
    // Back to back is fine, and a smaller party may take a double room, at that room's price.
    assert.equal((await act(id, "move", { checkin: "2026-12-12", checkout: "2026-12-13", guests: "2", room: "family" })).status, 303);
    assert.equal((await act(id, "move", { checkin: "2026-12-12", checkout: "2026-12-13", guests: "2", room: "double" })).status, 303);
    assert.deepEqual([(await first()).room_id, (await first()).unit, (await first()).total], ["double", 1, 300000]);

    // Cancel, let somebody else take the room, then restore.
    await booked({ room: "family", guests: "3", checkin: "2026-12-15", checkout: "2026-12-17", phone: "+91 00000 00003" });
    const third = (await rows(site)).at(-1) as RoomRow;
    assert.equal((await act(third.id, "status", { status: "cancelled" })).status, 303);
    await booked({ room: "family", guests: "3", checkin: "2026-12-16", checkout: "2026-12-18", phone: "+91 00000 00004" });
    const restored = await act(third.id, "status", { status: "confirmed" });
    assert.equal(restored.status, 409);
    assert.equal((await rows(site)).find((r) => r.id === third.id)?.status, "cancelled");
  });

  test("a stay can be marked as stayed only from its first day on", async () => {
    await booked();
    const id = (await rows(site))[0]?.id;
    let staff = await site.signedIn("employee");
    let token = await staff.field("/admin/room-bookings/new");
    assert.equal((await staff.send(`/admin/room-bookings/${id}/status`, { form: { _csrf: token, status: "completed" } })).status, 409, "tomorrow's guests have not come");
    site.clock.now = Date.parse("2026-12-04T09:30:00Z");
    staff = await site.signedIn("employee");
    token = await staff.field("/admin/room-bookings/new");
    assert.equal((await staff.send(`/admin/room-bookings/${id}/status`, { form: { _csrf: token, status: "completed" } })).status, 303);
    assert.equal((await rows(site))[0]?.status, "completed");
  });

  test("only the right people reach the screens", async () => {
    await booked();
    const id = (await rows(site))[0]?.id;
    const visitor = site.browser();
    for (const path of ["/admin/room-bookings", `/admin/room-bookings/${id}`, "/admin/room-bookings/day", "/admin/room-bookings/new", "/admin/room-setup"]) assert.equal((await visitor.send(path)).headers.location, "/admin/login", path);
    const employee = await site.signedIn("employee");
    assert.equal((await employee.send("/admin/room-bookings")).status, 200);
    assert.equal((await employee.send("/admin/room-setup")).status, 403);
    const token = await employee.field("/admin/room-bookings/new");
    assert.equal((await employee.send(`/admin/room-bookings/${id}/delete`, { form: { _csrf: token, confirm: "yes" } })).status, 403);
    const owner = await site.signedIn("owner");
    const ownerToken = await owner.field("/admin/room-bookings/new");
    assert.equal((await owner.send(`/admin/room-bookings/${id}/delete`, { form: { _csrf: ownerToken } })).status, 400, "the box must be ticked");
    assert.equal((await owner.send(`/admin/room-bookings/${id}/delete`, { form: { _csrf: ownerToken, confirm: "yes" } })).status, 303);
    assert.equal((await rows(site)).length, 0);
  });

  test("the owner changes the rooms and rules, and the website follows at once; mistakes are refused", async () => {
    const owner = await site.signedIn("owner");
    const token = await owner.field("/admin/room-setup");
    const stored = async () => roomsSchema.parse(JSON.parse((await site.db.get<{ setup: string }>("SELECT setup FROM room_setup ORDER BY id DESC LIMIT 1"))?.setup ?? "{}"));
    const form = async (change: (values: URLSearchParams) => void = () => {}) => {
      const setup = await stored();
      const values = new URLSearchParams({ _csrf: token, version: fingerprint(setup), mode: setup.mode, noticeDays: String(setup.noticeDays), cancelDays: String(setup.cancelDays), daysAhead: String(setup.daysAhead), minNights: String(setup.minNights), maxNights: String(setup.maxNights), holdMinutes: String(setup.holdMinutes), [`policy.${language}`]: "", [`in.${language}`]: "", [`out.${language}`]: "", kinds: String(setup.rooms.length), closed: String(setup.closed.length) });
      setup.rooms.forEach((k, i) => {
        values.set(`k${i}.id`, k.id);
        values.set(`k${i}.name.${language}`, typeof k.name === "string" ? k.name : (k.name[language] ?? ""));
        values.set(`k${i}.guests`, String(k.guests));
        values.set(`k${i}.count`, String(k.count));
        values.set(`k${i}.price`, k.price ? String(k.price) : "");
        if (paying) {
          values.set(`k${i}.advanceFixed`, k.advanceFixed ? String(k.advanceFixed) : "");
          values.set(`k${i}.advancePercent`, k.advancePercent ? String(k.advancePercent) : "");
        }
      });
      setup.closed.forEach((c, i) => {
        values.set(`x${i}.from`, c.from);
        values.set(`x${i}.to`, c.to);
        values.set(`x${i}.room`, c.room);
        values.set(`x${i}.note`, c.note);
      });
      change(values);
      return values;
    };
    const screen = await owner.send("/admin/room-setup");
    assert.equal(screen.status, 200);
    assert.ok(screen.body.includes("Test Double Room") && screen.body.includes("Test Family Room"));

    // Nothing changed: nothing new is saved.
    const before = (await site.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM room_setup"))?.n;
    assert.equal((await owner.send("/admin/room-setup", { form: await form() })).status, 303);
    assert.equal((await site.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM room_setup"))?.n, before);

    assert.equal((await owner.send("/admin/room-setup", { form: await form((v) => v.set("k0.count", "5")) })).status, 303);
    assert.equal((await stored()).rooms[0]?.count, 5);
    assert.equal((await owner.send("/admin/room-setup", { form: await form((v) => v.set("maxNights", "10")) })).status, 303);
    assert.equal(site.app.website.current().rooms?.maxNights, 10, "the pages tell the rules that hold");
    assert.equal((await stored()).maxNights, 10);
    assert.equal((await owner.send("/admin/room-setup", { form: await form((v) => v.set(`in.${language}`, "From 2 pm")) })).status, 303);
    assert.ok((await site.browser().send(`/rooms?checkin=2026-12-04&checkout=2026-12-06&guests=2&lang=${language}`)).body.includes("From 2 pm"), "the check-in time is shown to visitors");

    const refused = async (change: (values: URLSearchParams) => void) => (await owner.send("/admin/room-setup", { form: await form(change) })).status;
    assert.equal(await refused((v) => v.set("k0.guests", "0")), 400);
    assert.equal(await refused((v) => v.set("k0.guests", "")), 400);
    assert.equal(await refused((v) => v.set("daysAhead", "900")), 400);
    assert.equal(await refused((v) => v.set("minNights", "11")), 400, "more than the most nights");
    assert.equal(await refused((v) => v.set("k0.price", "-5")), 400);
    assert.equal(await refused((v) => v.set("x0.from", "not a date")), 400);
    assert.equal(await refused((v) => v.set("x0.room", "nothing")), 400, "a room that is not listed");
    assert.equal((await stored()).rooms[0]?.count, 5);

    // A form opened before somebody else saved is not accepted.
    const old = await form();
    await owner.send("/admin/room-setup", { form: await form((v) => v.set("k0.count", "2")) });
    assert.equal((await owner.send("/admin/room-setup", { form: old })).status, 409);

    // A new kind of room can be added and closed nights set for it; a closed period can be emptied.
    const added = await form((v) => {
      v.set("kinds", "3");
      v.set(`k2.name.${language}`, "Test Suite");
      v.set("k2.guests", "6");
      v.set("k2.count", "1");
      v.set("k2.price", "9000");
      v.set("x0.from", "");
      v.set("x0.to", "");
      v.set("x0.note", "");
    });
    assert.equal((await owner.send("/admin/room-setup", { form: added })).status, 303);
    const now = await stored();
    assert.deepEqual([now.rooms.length, now.rooms[2]?.id, now.closed.length], [3, "room-1", 1]);
    assert.ok(kinds(await page("2026-12-20", "2026-12-22", "2")).length > 0, "the holiday is no longer closed");
    assert.deepEqual(kinds(await page("2026-12-04", "2026-12-06", "5")), ["room-1"], "only the suite holds five");
  });

  test("a booking is kept when the hotel closes those nights or removes the room, and the owner is told", async () => {
    await booked({ checkin: "2026-12-06", checkout: "2026-12-08" });
    await useRules(site, { closed: [{ from: "2026-12-06", to: "2026-12-06" }] });
    const owner = await site.signedIn("owner");
    const screen = await owner.send("/admin/room-setup");
    assert.ok(screen.body.includes("Nothing was cancelled"));
    assert.equal((await rows(site))[0]?.status, "confirmed");
    const booking = await owner.send(`/admin/room-bookings/${(await rows(site))[0]?.id}`);
    assert.ok(booking.body.includes("no longer there"), "the booking page warns too");
    // A room that no longer holds the party is reported too.
    await reset(site);
    await booked({ room: "family", guests: "3" });
    await useRules(site, { rooms: [{ id: "family", name: "Test Family Room", guests: 2, count: 1 }] });
    assert.ok((await owner.send("/admin/room-setup")).body.includes("Nothing was cancelled"));
  });
});

describe("the advance for a room", { skip: skip || (paying ? false : "this website takes no advance payments") }, () => {
  const ORIGIN = "https://shop.example.com";
  let server: TestServer;
  let gateway: Awaited<ReturnType<typeof fakeRazorpay>>;
  const secret = password();
  const one = { id: "double", name: "Test Double Room", guests: 2, count: 1, price: 3000 };
  // Only the double room is listed here, so only closed nights for every room can stay.
  const holiday = [{ from: "2026-12-20", to: "2026-12-21", note: "Test holiday" }];
  const withAdvance = (change: Record<string, unknown> = {}) => ({ rooms: [{ ...one, advanceFixed: 500 }], closed: holiday, ...change });
  const tick = async (app: AppContext) => {
    await paymentsWork(app);
    await releaseUnpaid(app);
  };
  const book = async (change: Record<string, string> = {}) => {
    const reply = await server.browser().send("/rooms/book", { form: { ...valid, ...change } });
    assert.equal(reply.status, 303, reply.body.slice(0, 300));
    const link = gateway.last();
    return { key: keyOf(reply.headers.location), back: new URL(link.body.callback_url).searchParams.get("t") ?? "", link, id: ((await rows(server)).at(-1) as RoomRow).id };
  };
  const row = async (id: number) => (await server.db.get<RoomRow>("SELECT * FROM room_bookings WHERE id = ?", id)) as RoomRow;

  before(async () => {
    gateway = await fakeRazorpay(secret);
    server = await startTestServer({ ROOMS_LIMIT_PER_HOUR: "1000", ROOMS_TOTAL_PER_HOUR: "10000", ROOMS_MAX_PER_PHONE: "50", PUBLIC_ORIGIN: ORIGIN, RAZORPAY_KEY_ID: KEY_ID, RAZORPAY_KEY_SECRET: secret, RAZORPAY_API_URL: gateway.url });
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

  test("the advance is told, the room is held, and nobody else can take it", async () => {
    const times = await server.browser().send(`/rooms?checkin=2026-12-04&checkout=2026-12-06&guests=2&lang=${language}`);
    assert.ok(times.body.includes("₹500") && times.body.includes(ui(language, "roomsSend")));
    const { key, link, id } = await book();
    assert.equal(link.body.amount, 50000);
    assert.equal(link.body.expire_by, Math.ceil((NOW + 25 * MINUTE) / 1000), "20 minutes held plus 5 minutes grace");
    const holding = await row(id);
    assert.deepEqual([holding.status, holding.pay, holding.pay_amount, holding.hold_until], ["pending", "due", 50000, NOW + 25 * MINUTE]);
    const mine = await server.browser().send(`/rooms/mine?key=${key}&lang=${language}`);
    assert.ok(mine.body.includes(`href="https://rzp.example/${link.id}"`) && mine.body.includes("₹500") && mine.body.includes(ui(language, "bookDueTitle")));
    assert.equal((await server.browser().send("/rooms/book", { form: { ...valid, phone: "+91 00000 00002" } })).status, 409, "the only double room is held");
  });

  test("the advance can be a percentage of the whole stay", async () => {
    await useRules(server, { rooms: [{ ...one, advancePercent: 20 }], closed: holiday });
    const { link } = await book({ checkout: "2026-12-07" });
    assert.equal(link.body.amount, 180000, "20% of three nights");
    // A room with no advance books without calling the payment service.
    await useRules(server, { rooms: [{ ...one, count: 2 }], closed: holiday });
    gateway.log.length = 0;
    const free = await server.browser().send("/rooms/book", { form: { ...valid, checkin: "2026-12-20", checkout: "2026-12-21", phone: "+91 00000 00002" } });
    assert.equal(free.status, 409, "closed");
    const open = await server.browser().send("/rooms/book", { form: { ...valid, checkin: "2026-12-10", checkout: "2026-12-11", phone: "+91 00000 00002" } });
    assert.equal(open.status, 303);
    const small = (await rows(server)).at(-1);
    assert.deepEqual([small?.status, small?.pay], ["confirmed", ""]);
    assert.equal(gateway.log.length, 0, "the payment service is never called");
  });

  test("paid: the payment service says so, the visitor returns, and the room is confirmed", async () => {
    const { id, key, link, back } = await book();
    gateway.pay(link.id);
    const returned = await server.browser().send(`/pay/return?t=${back}`);
    assert.equal(returned.status, 303);
    assert.ok(returned.headers.location?.startsWith("/rooms/mine?key="));
    const kept = await row(id);
    assert.deepEqual([kept.status, kept.pay, kept.hold_until], ["confirmed", "paid", 0]);
    assert.notEqual(keyOf(returned.headers.location), key, "a new private address, made now");
    const page = await server.browser().send(`/rooms/mine?key=${keyOf(returned.headers.location)}&lang=${language}`);
    assert.ok(page.body.includes(ui(language, "bookPayPaid")) && page.body.includes("₹500") && !page.body.includes("rzp.example"));
  });

  test("what the visitor's browser says is not believed, and a room unpaid in time is given back", async () => {
    const { id, back, link } = await book();
    assert.equal((await server.browser().send(`/pay/return?t=${back}&status=paid`)).status, 303);
    assert.deepEqual([(await row(id)).status, (await row(id)).pay], ["pending", "due"], "the service was asked and said it is not paid");
    server.clock.now = NOW + 26 * MINUTE;
    await tick(server.app);
    assert.deepEqual([(await row(id)).status, (await row(id)).pay], ["cancelled", "expired"]);
    assert.equal(gateway.links.get(link.id)?.status, "cancelled");
    assert.equal(await held(server), 0);
    assert.deepEqual(await server.db.all("SELECT * FROM messages WHERE source = 'room-bookings'"), []);
    assert.equal((await server.browser().send("/rooms/book", { form: { ...valid, phone: "+91 00000 00002" } })).status, 303);
  });

  test("paid just after the room was released: kept if still free, otherwise a person decides", async () => {
    const first = await book();
    server.clock.now = NOW + 26 * MINUTE;
    await tick(server.app);
    gateway.pay(first.link.id);
    await server.browser().send(`/pay/return?t=${first.back}`);
    assert.deepEqual([(await row(first.id)).status, (await row(first.id)).pay], ["confirmed", "paid"]);

    await reset(server, withAdvance());
    gateway.links.clear();
    const late = await book();
    server.clock.now = NOW + 26 * MINUTE;
    await tick(server.app);
    assert.equal((await server.browser().send("/rooms/book", { form: { ...valid, phone: "+91 00000 00002" } })).status, 303, "somebody took the room");
    gateway.pay(late.link.id);
    await server.browser().send(`/pay/return?t=${late.back}`);
    assert.equal((await row(late.id)).status, "cancelled");
    const [payment] = await server.db.all<{ state: string }>("SELECT state FROM payments WHERE ref = ? AND source = 'room-bookings'", late.id);
    assert.equal(payment?.state, "attention");
  });

  test("the visitor may give the room up before paying; staff cannot confirm a room that waits for a payment", async () => {
    const { id, key, link } = await book();
    const staff = await server.signedIn("owner");
    const token = await staff.field("/admin/room-bookings/new");
    assert.equal((await staff.send(`/admin/room-bookings/${id}/status`, { form: { _csrf: token, status: "confirmed" } })).status, 409);
    const reply = await server.browser().send("/rooms/cancel", { form: { key, confirm: "yes", lang: language } });
    assert.equal(reply.status, 303);
    assert.deepEqual([(await row(id)).status, (await row(id)).pay], ["cancelled", "void"]);
    assert.equal(gateway.links.get(link.id)?.status, "cancelled");
    assert.equal(await held(server), 0);
  });

  test("a payment service that cannot be reached books nothing and shows no secret", async () => {
    gateway.state.fail = 500;
    gateway.state.failText = `broken ${secret}`;
    const reply = await server.browser().send("/rooms/book", { form: { ...valid } });
    assert.equal(reply.status, 502);
    assert.ok(!reply.body.includes(secret));
    assert.equal(await held(server), 0);
    assert.equal((await rows(server))[0]?.pay, "void");
  });
});
