/**
 * Class seats: which classes are held, seats that can never be sold twice, limits, the private
 * link, the staff screens, the owner's settings and the advance for each seat (against a
 * stand-in of Razorpay on this computer: no real account, key or money).
 */
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, test } from "node:test";
import { ui } from "../../../i18n";
import { seatsSchema } from "../../../schema";
import type { AppContext } from "../../app";
import { hasModule, password, siteConfig, startTestServer, type TestServer } from "../../testing/harness";
import { work as paymentsWork } from "../payments/engine";
import { fakeRazorpay, KEY_ID } from "../payments/fake-razorpay";
import { releaseUnpaid } from "./paying";
import { classesOn, perSeat } from "./sessions";
import { fileSetup, fingerprint, type SeatRow } from "./store";

// The tests run on every website, so they speak its own main language.
const language: string = siteConfig().locales.default;
const skip = hasModule("class-seats") ? false : "this website sells no seats";
const paying = hasModule("payments");

// A fixed moment: Thursday 3 December 2026, 10:00 in India.
const NOW = Date.parse("2026-12-03T04:30:00Z");
const MINUTE = 60_000;
const everyDay = [0, 1, 2, 3, 4, 5, 6];
const rules = (change: Record<string, unknown> = {}) =>
  seatsSchema.parse({
    mode: "instant",
    noticeHours: 1,
    cancelHours: 2,
    daysAhead: 14,
    perBooking: 4,
    classes: [
      { id: "yoga", name: "Test Yoga", trainer: "Test Trainer", days: everyDay, time: "18:00", minutes: 60, seats: 3 },
      { id: "dance", name: "Test Dance", date: "2026-12-10", time: "09:00", minutes: 45, seats: 10 },
      { id: "run", name: "Test Run", days: [1], time: "06:00", minutes: 30, seats: 5 },
    ],
    closed: [
      { from: "2026-12-08", to: "2026-12-08" },
      { from: "2026-12-09", to: "2026-12-09", class: "yoga" },
    ],
    ...change,
  });

async function useRules(server: TestServer, change: Record<string, unknown> = {}) {
  await server.db.run("DELETE FROM seat_setup");
  await server.db.run("INSERT INTO seat_setup (created_at, base, setup) VALUES (?, ?, ?)", NOW, fingerprint(fileSetup(server.app)), JSON.stringify(rules(change)));
}

async function reset(server: TestServer, change: Record<string, unknown> = {}) {
  for (const table of ["rate_limits", "seat_bookings", "messages", ...(paying ? ["payments", "payment_events"] : [])]) await server.db.run(`DELETE FROM ${table}`);
  await useRules(server, change);
  server.clock.now = NOW;
}

const valid = { class: "yoga", date: "2026-12-04", count: "1", name: "Test Visitor", phone: "+91 00000 00001", email: "", consent: "yes", locale: language, company_url: "" };
const rows = (server: TestServer) => server.db.all<SeatRow>("SELECT * FROM seat_bookings ORDER BY id");
const keyOf = (location = "") => new URL(location, "http://x").searchParams.get("key") ?? "";
const taken = async (server: TestServer, classId = "yoga", date = "2026-12-04") => (await server.db.get<{ n: number }>("SELECT COALESCE(SUM(seats), 0) AS n FROM seat_bookings WHERE class_id = ? AND date = ? AND status IN ('pending', 'confirmed', 'completed', 'missed')", classId, date))?.n ?? 0;

describe("which classes are held", () => {
  test("follow the days of the week, a one-off day and the closed days", () => {
    const setup = rules();
    const on = (date: string) => classesOn(setup, date).map((c) => c.id);
    assert.deepEqual(on("2026-12-04"), ["yoga"], "Friday");
    assert.deepEqual(on("2026-12-07"), ["run", "yoga"], "Monday, earliest first");
    assert.deepEqual(on("2026-12-08"), [], "closed for every class");
    assert.deepEqual(on("2026-12-09"), [], "closed for yoga only; nothing else is held that Wednesday");
    assert.deepEqual(on("2026-12-10"), ["dance", "yoga"], "the one-off class on its own day");
    assert.deepEqual(on("2026-12-17"), ["yoga"], "not on another Thursday");
  });

  test("the advance for a seat comes from the amount or the percentage, and is dropped below one rupee", () => {
    assert.equal(perSeat({ price: 1000, advanceFixed: 300, advancePercent: 0 }), 30000);
    assert.equal(perSeat({ price: 1000, advanceFixed: 0, advancePercent: 20 }), 20000);
    assert.equal(perSeat({ price: 0, advanceFixed: 0, advancePercent: 0 }), 0);
    assert.equal(perSeat({ price: 4, advanceFixed: 0, advancePercent: 10 }), 0);
  });

  test("a class needs its days or one day, a price rule that works, and holidays name real classes", () => {
    const one = (change: Record<string, unknown>) => seatsSchema.safeParse({ classes: [{ id: "a", name: "A", time: "10:00", minutes: 30, seats: 5, days: [1], ...change }] }).success;
    assert.equal(one({}), true);
    assert.equal(one({ days: [] }), false, "neither days nor a day");
    assert.equal(one({ date: "2026-12-10" }), false, "both");
    assert.equal(one({ days: [1, 1] }), false);
    assert.equal(one({ seats: 0 }), false);
    assert.equal(one({ price: 100, advanceFixed: 200 }), false);
    assert.equal(one({ advancePercent: 10 }), false, "a percentage needs the price");
    assert.equal(seatsSchema.safeParse({ closed: [{ from: "2026-12-01", to: "2026-12-02", class: "nothing" }] }).success, false);
    assert.equal(seatsSchema.parse({}).mode, "instant");
    assert.equal(seatsSchema.parse({}).holdMinutes, 20);
  });
});

describe("booking seats on the website", { skip }, () => {
  let site: TestServer;
  before(async () => {
    site = await startTestServer({ SEATS_LIMIT_PER_HOUR: "1000", SEATS_TOTAL_PER_HOUR: "10000", SEATS_MAX_PER_PHONE: "50" });
  });
  after(() => site.close());
  beforeEach(() => reset(site));

  const send = (change: Record<string, string> = {}) => site.browser().send("/seats/book", { form: { ...valid, ...change } });
  async function booked(change: Record<string, string> = {}) {
    const reply = await send(change);
    assert.equal(reply.status, 303, reply.body.slice(0, 300));
    return reply.headers.location as string;
  }
  const page = async (date: string) => {
    const reply = await site.browser().send(`/seats?date=${date}&lang=${language}`);
    assert.equal(reply.status, 200);
    return reply.body;
  };

  test("shows the classes of a day with the seats left, and only those that can be had", async () => {
    const body = await page("2026-12-04");
    assert.ok(body.includes('name="class" value="yoga"') && body.includes("Test Yoga") && body.includes(`3 ${ui(language, "seatsLeft")}`));
    assert.ok(!body.includes('value="run"') && !body.includes('value="dance"'), "not held on a Friday");
    // Today the evening class is still ahead; with more notice it is not offered.
    assert.ok((await page("2026-12-03")).includes('value="yoga"'));
    await useRules(site, { noticeHours: 9 });
    assert.equal((await send({ date: "2026-12-03" })).status, 409, "too late to book online");
    assert.equal((await send({ date: "2026-12-04" })).status, 303);
  });

  test("a closed day, a day the class is not held and a day too far ahead cannot be booked", async () => {
    assert.equal((await send({ date: "2026-12-08" })).status, 409, "closed");
    assert.equal((await send({ class: "run", date: "2026-12-04" })).status, 409, "not held on a Friday");
    assert.equal((await send({ date: "2027-03-01" })).status, 409, "beyond the days ahead");
    assert.equal((await send({ class: "nothing" })).status, 409);
    assert.equal((await rows(site)).length, 0);
  });

  test("takes the seats at once, keeps only a fingerprint of the private address, and shows the booking", async () => {
    const location = await booked({ count: "2" });
    assert.ok(location.startsWith("/seats/mine?key="));
    const key = keyOf(location);
    const [row] = await rows(site);
    assert.deepEqual([row?.status, row?.seats, row?.class_id, row?.date, row?.start, row?.minutes, row?.pay], ["confirmed", 2, "yoga", "2026-12-04", 18 * 60, 60, ""]);
    assert.ok(!JSON.stringify(row).includes(key), "the address itself is not stored");
    const mine = await site.browser().send(`/seats/mine?key=${key}&lang=${language}`);
    assert.equal(mine.status, 200);
    assert.ok(mine.body.includes("Test Yoga") && mine.body.includes(ui(language, "seatsConfirmedTitle")));
    assert.equal((await site.browser().send("/seats/mine?key=wrong")).status, 404);
    assert.ok((await page("2026-12-04")).includes(`1 ${ui(language, "seatsLeft")}`));
  });

  test("a class is never sold beyond its seats, and a full class is shown as full", async () => {
    await booked({ count: "2" });
    assert.equal((await send({ count: "2", phone: "+91 00000 00002" })).status, 409, "only one seat is left");
    assert.equal(await taken(site), 2);
    await booked({ phone: "+91 00000 00003" });
    assert.equal((await send({ phone: "+91 00000 00004" })).status, 409);
    assert.equal(await taken(site), 3);
    const body = await page("2026-12-04");
    assert.ok(body.includes(ui(language, "seatsFull")) && body.includes("disabled"));
  });

  test("eight visitors asking for the last seats at once leave exactly the seats there are", async () => {
    const replies = await Promise.all(Array.from({ length: 8 }, (_, i) => send({ phone: `+91 00000 0010${i}`, name: `Racer ${i}` })));
    assert.equal(replies.filter((r) => r.status === 303).length, 3);
    assert.equal(replies.filter((r) => r.status === 409).length, 5);
    assert.equal(await taken(site), 3);
    // Two seats at a time: one of the pairs fits, the second does not.
    await reset(site);
    const pairs = await Promise.all(Array.from({ length: 4 }, (_, i) => send({ count: "2", phone: `+91 00000 0020${i}` })));
    assert.equal(pairs.filter((r) => r.status === 303).length, 1);
    assert.equal(await taken(site), 2);
  });

  test("refuses a wrong number of seats, a missing consent and a form filled by a program", async () => {
    assert.equal((await send({ count: "0" })).status, 400);
    assert.equal((await send({ count: "5" })).status, 400, "more than one booking may take");
    assert.equal((await send({ count: "x" })).status, 400);
    assert.equal((await send({ consent: "" })).status, 400);
    assert.equal((await send({ name: "" })).status, 400);
    assert.equal((await send({ company_url: "https://spam.example" })).status, 303);
    assert.equal((await rows(site)).length, 0);
    assert.equal((await site.browser().send("/seats/book", { form: valid, origin: "https://evil.example" })).status, 403);
  });

  test("approval mode holds the seats until staff confirm; a declined booking gives them back", async () => {
    await useRules(site, { mode: "approval" });
    const key = keyOf(await booked({ count: "3" }));
    assert.equal((await rows(site))[0]?.status, "pending");
    assert.ok((await site.browser().send(`/seats/mine?key=${key}&lang=${language}`)).body.includes(ui(language, "seatsPendingTitle")));
    assert.equal((await send({ phone: "+91 00000 00002" })).status, 409, "the held seats are not offered again");
    const staff = await site.signedIn("employee");
    const token = await staff.field("/admin/class-seats/new");
    const id = (await rows(site))[0]?.id;
    assert.equal((await staff.send(`/admin/class-seats/${id}/status`, { form: { _csrf: token, status: "declined" } })).status, 303);
    assert.equal(await taken(site), 0);
    assert.equal((await send({ phone: "+91 00000 00002", count: "3" })).status, 303);
  });

  test("the visitor may cancel until the set time before, and the seats are free again", async () => {
    const key = keyOf(await booked({ count: "3" }));
    const cancel = (confirm = "yes") => site.browser().send("/seats/cancel", { form: { key, confirm, lang: language } });
    assert.equal((await cancel("")).status, 400);
    assert.equal((await site.browser().send("/seats/cancel", { form: { key, confirm: "yes" }, origin: "https://evil.example" })).status, 403);
    // One hour before the class, with two hours' notice needed, it is too late.
    site.clock.now = Date.parse("2026-12-04T11:30:00Z");
    assert.equal((await cancel()).status, 409);
    assert.equal((await rows(site))[0]?.status, "confirmed");
    site.clock.now = NOW;
    assert.equal((await cancel()).status, 303);
    assert.equal((await rows(site))[0]?.status, "cancelled");
    assert.equal(await taken(site), 0);
    assert.equal((await cancel()).status, 409, "once only");
    assert.equal((await send({ phone: "+91 00000 00002", count: "3" })).status, 303);
  });

  test("a phone number may hold only so many open bookings", async () => {
    const limited = await startTestServer({ SEATS_LIMIT_PER_HOUR: "1000", SEATS_TOTAL_PER_HOUR: "10000", SEATS_MAX_PER_PHONE: "2" });
    try {
      await reset(limited);
      const post = (date: string) => limited.browser().send("/seats/book", { form: { ...valid, date } });
      assert.equal((await post("2026-12-04")).status, 303);
      assert.equal((await post("2026-12-05")).status, 303);
      assert.equal((await post("2026-12-06")).status, 429);
    } finally {
      await limited.close();
    }
  });

  test("a visitor who gives WhatsApp as the way gets a message to send by hand", async () => {
    await booked({ whatsapp: "yes" });
    const messages = await site.db.all<{ source: string; kind: string; channel: string; manual: number }>("SELECT source, kind, channel, manual FROM messages WHERE source = 'class-seats' ORDER BY id");
    assert.ok(messages.some((m) => m.kind === "confirmed" && m.channel === "whatsapp" && m.manual === 1), JSON.stringify(messages));
  });

  test("staff see the day's classes with who is coming, add a booking, and cannot go past the seats", async () => {
    const staff = await site.signedIn("employee");
    const token = await staff.field("/admin/class-seats/new");
    await booked({ count: "2", name: "Priya Visitor" });
    const day = await staff.send("/admin/class-seats/sessions?date=2026-12-04");
    assert.equal(day.status, 200);
    assert.ok(day.body.includes("Test Yoga") && day.body.includes("Priya Visitor") && day.body.includes("2 of 3 seats taken"));
    const add = (change: Record<string, string> = {}) => staff.send("/admin/class-seats/new", { form: { _csrf: token, class: "yoga", date: "2026-12-04", count: "1", name: "Phone Caller", phone: "+91 00000 00009", email: "", ...change } });
    assert.equal((await add()).status, 303);
    assert.equal((await add({ name: "Late Caller" })).status, 409, "no seat is left");
    assert.equal((await add({ class: "run" })).status, 400, "that class is not held that day");
    assert.equal((await add({ date: "2026-12-01" })).status, 400, "a day that has passed");
    const added = (await rows(site)).find((r) => r.name === "Phone Caller");
    assert.deepEqual([added?.source, added?.status], ["staff", "confirmed"]);
    const list = await staff.send("/admin/class-seats");
    assert.ok(list.body.includes("Priya Visitor") && list.body.includes("Phone Caller"));
  });

  test("staff move a booking only where its seats fit, and bring a cancelled one back only if they still do", async () => {
    const staff = await site.signedIn("manager");
    const token = await staff.field("/admin/class-seats/new");
    const act = (id: number, what: string, form: Record<string, string>) => staff.send(`/admin/class-seats/${id}/${what}`, { form: { _csrf: token, ...form } });
    await booked({ count: "2" });
    const [first] = await rows(site);
    const id = first?.id as number;
    assert.equal((await act(id, "move", { class: "dance", date: "2026-12-10" })).status, 303);
    assert.deepEqual([(await rows(site))[0]?.class_id, (await rows(site))[0]?.date, (await rows(site))[0]?.start], ["dance", "2026-12-10", 9 * 60]);
    assert.equal((await act(id, "move", { class: "run", date: "2026-12-10" })).status, 400, "not held that day");

    // Fill the yoga class of the 5th, then try to move into it.
    await booked({ date: "2026-12-05", count: "3", phone: "+91 00000 00002" });
    assert.equal((await act(id, "move", { class: "yoga", date: "2026-12-05" })).status, 409);
    assert.equal((await rows(site))[0]?.class_id, "dance");

    // Cancel, let somebody else take the seats, then restore.
    await booked({ count: "3", phone: "+91 00000 00003" });
    const [, , third] = await rows(site);
    assert.equal((await act(third?.id as number, "status", { status: "cancelled" })).status, 303);
    await booked({ count: "3", phone: "+91 00000 00004" });
    const restored = await act(third?.id as number, "status", { status: "confirmed" });
    assert.equal(restored.status, 409);
    assert.equal((await rows(site)).find((r) => r.id === third?.id)?.status, "cancelled");
  });

  test("only the right people reach the screens", async () => {
    await booked();
    const id = (await rows(site))[0]?.id;
    const visitor = site.browser();
    for (const path of ["/admin/class-seats", `/admin/class-seats/${id}`, "/admin/class-seats/sessions", "/admin/class-seats/new", "/admin/class-seat-setup"]) assert.equal((await visitor.send(path)).headers.location, "/admin/login", path);
    const employee = await site.signedIn("employee");
    assert.equal((await employee.send("/admin/class-seats")).status, 200);
    assert.equal((await employee.send("/admin/class-seat-setup")).status, 403);
    const token = await employee.field("/admin/class-seats/new");
    assert.equal((await employee.send(`/admin/class-seats/${id}/delete`, { form: { _csrf: token, confirm: "yes" } })).status, 403);
    const owner = await site.signedIn("owner");
    const ownerToken = await owner.field("/admin/class-seats/new");
    assert.equal((await owner.send(`/admin/class-seats/${id}/delete`, { form: { _csrf: ownerToken } })).status, 400, "the box must be ticked");
    assert.equal((await owner.send(`/admin/class-seats/${id}/delete`, { form: { _csrf: ownerToken, confirm: "yes" } })).status, 303);
    assert.equal((await rows(site)).length, 0);
  });

  test("the owner changes the seats and times, and the website follows at once; mistakes are refused", async () => {
    const owner = await site.signedIn("owner");
    const token = await owner.field("/admin/class-seat-setup");
    const stored = async () => seatsSchema.parse(JSON.parse((await site.db.get<{ setup: string }>("SELECT setup FROM seat_setup ORDER BY id DESC LIMIT 1"))?.setup ?? "{}"));
    const form = async (change: (values: URLSearchParams) => void = () => {}) => {
      const setup = await stored();
      const values = new URLSearchParams({ _csrf: token, version: fingerprint(setup), mode: setup.mode, noticeHours: String(setup.noticeHours), cancelHours: String(setup.cancelHours), daysAhead: String(setup.daysAhead), perBooking: String(setup.perBooking), holdMinutes: String(setup.holdMinutes), [`policy.${language}`]: "", classes: String(setup.classes.length), closed: String(setup.closed.length) });
      setup.classes.forEach((c, i) => {
        values.set(`c${i}.id`, c.id);
        values.set(`c${i}.name.${language}`, typeof c.name === "string" ? c.name : (c.name[language] ?? ""));
        values.set(`c${i}.trainer.${language}`, typeof c.trainer === "string" ? c.trainer : (c.trainer[language] ?? ""));
        for (const day of c.days) values.append(`c${i}.day`, String(day));
        values.set(`c${i}.date`, c.date);
        values.set(`c${i}.time`, c.time);
        values.set(`c${i}.minutes`, String(c.minutes));
        values.set(`c${i}.seats`, String(c.seats));
      });
      setup.closed.forEach((c, i) => {
        values.set(`x${i}.from`, c.from);
        values.set(`x${i}.to`, c.to);
        values.set(`x${i}.class`, c.class);
        values.set(`x${i}.note`, c.note);
      });
      change(values);
      return values;
    };
    const screen = await owner.send("/admin/class-seat-setup");
    assert.equal(screen.status, 200);
    assert.ok(screen.body.includes("Test Yoga") && screen.body.includes("Test Dance"));

    // Nothing changed: nothing new is saved.
    const before = (await site.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM seat_setup"))?.n;
    assert.equal((await owner.send("/admin/class-seat-setup", { form: await form() })).status, 303);
    assert.equal((await site.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM seat_setup"))?.n, before);

    assert.equal((await owner.send("/admin/class-seat-setup", { form: await form((v) => v.set("c0.seats", "5")) })).status, 303);
    assert.equal(site.app.website.current().seats?.classes[0]?.seats, 5, "the pages tell the rules that hold");
    assert.equal((await stored()).classes[0]?.seats, 5);
    assert.ok((await page("2026-12-04")).includes(`5 ${ui(language, "seatsLeft")}`));

    const refused = async (change: (values: URLSearchParams) => void) => (await owner.send("/admin/class-seat-setup", { form: await form(change) })).status;
    assert.equal(await refused((v) => v.set("c0.seats", "0")), 400);
    assert.equal(await refused((v) => v.set("c0.time", "")), 400);
    assert.equal(await refused((v) => v.set("c0.date", "2026-12-20")), 400, "weekly and one day at once");
    assert.equal(await refused((v) => v.set("daysAhead", "500")), 400);
    assert.equal(await refused((v) => v.set("holdMinutes", "5")), 400);
    assert.equal((await stored()).classes[0]?.seats, 5);

    // A form opened before somebody else saved is not accepted.
    const old = await form();
    await owner.send("/admin/class-seat-setup", { form: await form((v) => v.set("c0.seats", "4")) });
    assert.equal((await owner.send("/admin/class-seat-setup", { form: old })).status, 409);

    // A new class can be added and a holiday set.
    const added = await form((v) => {
      v.set("classes", "4");
      v.set(`c3.name.${language}`, "Test Zumba");
      v.append("c3.day", "6");
      v.set("c3.time", "07:30");
      v.set("c3.minutes", "45");
      v.set("c3.seats", "20");
    });
    assert.equal((await owner.send("/admin/class-seat-setup", { form: added })).status, 303);
    assert.equal((await stored()).classes.length, 4);
    assert.ok((await page("2026-12-05")).includes("Test Zumba"));
  });

  test("a booking is kept on a day the class stops being held, and the owner is told", async () => {
    await booked({ date: "2026-12-06" });
    await useRules(site, { closed: [{ from: "2026-12-06", to: "2026-12-06" }] });
    const owner = await site.signedIn("owner");
    const screen = await owner.send("/admin/class-seat-setup");
    assert.ok(screen.body.includes("Nothing was cancelled"));
    assert.equal((await rows(site))[0]?.status, "confirmed");
  });
});

describe("the advance for each seat", { skip: skip || (paying ? false : "this website takes no advance payments") }, () => {
  const ORIGIN = "https://shop.example.com";
  let server: TestServer;
  let gateway: Awaited<ReturnType<typeof fakeRazorpay>>;
  const secret = password();
  const priced = { price: 1000, advanceFixed: 300 };
  const withAdvance = (change: Record<string, unknown> = {}) => ({ classes: [{ id: "yoga", name: "Test Yoga", days: everyDay, time: "18:00", minutes: 60, seats: 3, ...priced, ...change }] });
  const tick = async (app: AppContext) => {
    await paymentsWork(app);
    await releaseUnpaid(app);
  };
  const book = async (change: Record<string, string> = {}) => {
    const reply = await server.browser().send("/seats/book", { form: { ...valid, ...change } });
    assert.equal(reply.status, 303, reply.body.slice(0, 300));
    const link = gateway.last();
    return { key: keyOf(reply.headers.location), back: new URL(link.body.callback_url).searchParams.get("t") ?? "", link, id: ((await rows(server)).at(-1) as SeatRow).id };
  };
  const row = async (id: number) => (await server.db.get<SeatRow>("SELECT * FROM seat_bookings WHERE id = ?", id)) as SeatRow;

  before(async () => {
    gateway = await fakeRazorpay(secret);
    server = await startTestServer({ SEATS_LIMIT_PER_HOUR: "1000", SEATS_TOTAL_PER_HOUR: "10000", SEATS_MAX_PER_PHONE: "50", PUBLIC_ORIGIN: ORIGIN, RAZORPAY_KEY_ID: KEY_ID, RAZORPAY_KEY_SECRET: secret, RAZORPAY_API_URL: gateway.url });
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

  test("the advance for every seat is told, the seats are held, and nobody else can take them", async () => {
    const times = await server.browser().send(`/seats?date=2026-12-04&lang=${language}`);
    assert.ok(times.body.includes("₹300") && times.body.includes(ui(language, "bookPayGo")));
    const { key, link, id } = await book({ count: "2" });
    assert.equal(link.body.amount, 60000, "two seats at ₹300");
    assert.equal(link.body.expire_by, Math.ceil((NOW + 25 * MINUTE) / 1000), "20 minutes held plus 5 minutes grace");
    const held = await row(id);
    assert.deepEqual([held.status, held.pay, held.pay_amount, held.hold_until], ["pending", "due", 60000, NOW + 25 * MINUTE]);
    const mine = await server.browser().send(`/seats/mine?key=${key}&lang=${language}`);
    assert.ok(mine.body.includes(`href="https://rzp.example/${link.id}"`) && mine.body.includes("₹600") && mine.body.includes(ui(language, "bookDueTitle")));
    // Two seats are held: only one is left.
    assert.equal((await server.browser().send("/seats/book", { form: { ...valid, count: "2", phone: "+91 00000 00002" } })).status, 409);
    assert.equal((await server.browser().send("/seats/book", { form: { ...valid, count: "1", phone: "+91 00000 00002" } })).status, 303);
  });

  test("a class without an advance is booked as before, and the payment service is never called", async () => {
    await useRules(server, withAdvance({ advanceFixed: 0, price: 0 }));
    const reply = await server.browser().send("/seats/book", { form: valid });
    assert.equal(reply.status, 303);
    const [booked] = await rows(server);
    assert.deepEqual([booked?.status, booked?.pay], ["confirmed", ""]);
    assert.equal(gateway.log.length, 0);
  });

  test("paid: the payment service says so, the visitor returns, and the seats are confirmed", async () => {
    const { id, key, link, back } = await book();
    gateway.pay(link.id);
    const returned = await server.browser().send(`/pay/return?t=${back}`);
    assert.equal(returned.status, 303);
    assert.ok(returned.headers.location?.startsWith("/seats/mine?key="));
    const kept = await row(id);
    assert.deepEqual([kept.status, kept.pay, kept.hold_until], ["confirmed", "paid", 0]);
    assert.notEqual(keyOf(returned.headers.location), key, "a new private address, made now");
    const page = await server.browser().send(`/seats/mine?key=${keyOf(returned.headers.location)}&lang=${language}`);
    assert.ok(page.body.includes(ui(language, "bookPayPaid")) && page.body.includes("₹300") && !page.body.includes("rzp.example"));
  });

  test("what the visitor's browser says is not believed, and a seat unpaid in time is given back", async () => {
    const { id, back, link } = await book({ count: "3" });
    assert.equal((await server.browser().send(`/pay/return?t=${back}&status=paid`)).status, 303);
    assert.deepEqual([(await row(id)).status, (await row(id)).pay], ["pending", "due"], "the service was asked and said it is not paid");
    server.clock.now = NOW + 26 * MINUTE;
    await tick(server.app);
    assert.deepEqual([(await row(id)).status, (await row(id)).pay], ["cancelled", "expired"]);
    assert.equal(gateway.links.get(link.id)?.status, "cancelled");
    assert.equal(await taken(server), 0);
    assert.deepEqual(await server.db.all("SELECT * FROM messages WHERE source = 'class-seats'"), []);
    assert.equal((await server.browser().send("/seats/book", { form: { ...valid, count: "3", phone: "+91 00000 00002" } })).status, 303);
  });

  test("paid just after the seats were released: kept if still free, otherwise a person decides", async () => {
    const first = await book();
    server.clock.now = NOW + 26 * MINUTE;
    await tick(server.app);
    gateway.pay(first.link.id);
    await server.browser().send(`/pay/return?t=${first.back}`);
    assert.deepEqual([(await row(first.id)).status, (await row(first.id)).pay], ["confirmed", "paid"]);

    await reset(server, withAdvance());
    gateway.links.clear();
    const late = await book({ count: "3" });
    server.clock.now = NOW + 26 * MINUTE;
    await tick(server.app);
    assert.equal((await server.browser().send("/seats/book", { form: { ...valid, count: "3", phone: "+91 00000 00002" } })).status, 303, "somebody took the seats");
    gateway.pay(late.link.id);
    await server.browser().send(`/pay/return?t=${late.back}`);
    assert.equal((await row(late.id)).status, "cancelled");
    const [payment] = await server.db.all<{ state: string }>("SELECT state FROM payments WHERE ref = ? AND source = 'class-seats'", late.id);
    assert.equal(payment?.state, "attention");
  });

  test("the visitor may give the seats up before paying; staff cannot confirm seats that wait for a payment", async () => {
    const { id, key, link } = await book();
    const staff = await server.signedIn("owner");
    const token = await staff.field("/admin/class-seats/new");
    assert.equal((await staff.send(`/admin/class-seats/${id}/status`, { form: { _csrf: token, status: "confirmed" } })).status, 409);
    const reply = await server.browser().send("/seats/cancel", { form: { key, confirm: "yes", lang: language } });
    assert.equal(reply.status, 303);
    assert.deepEqual([(await row(id)).status, (await row(id)).pay], ["cancelled", "void"]);
    assert.equal(gateway.links.get(link.id)?.status, "cancelled");
    assert.equal(await taken(server), 0);
  });

  test("a payment service that cannot be reached books nothing and shows no secret", async () => {
    gateway.state.fail = 500;
    gateway.state.failText = `broken ${secret}`;
    const reply = await server.browser().send("/seats/book", { form: valid });
    assert.equal(reply.status, 502);
    assert.ok(!reply.body.includes(secret));
    assert.equal(await taken(server), 0);
    assert.equal((await rows(server))[0]?.pay, "void");
  });
});
