/** Booking, trip and ride requests: validation, limits, authorisation and confirmation. */
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, test } from "node:test";
import { ui } from "../../../i18n";
import { TRAVEL_KINDS, travelChoices, type TravelKind, travelKinds } from "../../../sections/travelrequest";
import { type Browser, siteConfig, startTestServer, type TestServer } from "../../testing/harness";

let site: TestServer;
before(async () => {
  site = await startTestServer();
});
after(() => site.close());
const reset = async () => {
  await site.db.run("DELETE FROM rate_limits");
  await site.db.run("DELETE FROM travel_requests");
};
beforeEach(async () => {
  await reset();
  // A fixed moment: 10:00 in India on 3 December 2026.
  site.clock.now = Date.parse("2026-12-03T04:30:00Z");
});

// The tests run on every website, so they use its own language and only the kinds it offers.
const language: string = siteConfig().locales.default;
const offered = travelKinds(siteConfig());
const kind = offered[0] as TravelKind;
const booksRooms = !!siteConfig().server?.modules.includes("room-bookings") && (siteConfig().rooms?.rooms.length ?? 0) > 0;
const base = { name: "Test Visitor", phone: "+91 00000 00000", email: "", choice: "", date: "2026-12-10", consent: "yes", locale: language, company_url: "", note: "First line\r\nsecond line" };
const FORMS: Record<TravelKind, Record<string, string>> = {
  stay: { ...base, kind: "stay", endDate: "2026-12-13", people: "2", children: "1", rooms: "1" },
  tour: { ...base, kind: "tour", endDate: "", people: "4", from: "Sample City" },
  ride: { ...base, kind: "ride", endDate: "", time: "09:30", people: "3", from: "Sample station", to: "Sample market" },
};
const valid = FORMS[kind];
const send = (form: Record<string, string>) => site.browser().send("/travel-request", { form });
const count = async () => (await site.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM travel_requests"))?.n;

interface Row {
  id: number;
  kind: string;
  status: string;
  choice: string;
  end_date: string;
  start_time: string;
  people: number;
  children: number;
  from_place: string;
  to_place: string;
  note: string;
  confirmed_date: string;
  confirmed_end: string;
  confirmed_time: string;
}
const row = async () => (await site.db.get<Row>("SELECT * FROM travel_requests ORDER BY id DESC LIMIT 1")) as Row;

const pageOf = (wanted: TravelKind) => {
  const page = siteConfig().pages.find((p: { sections: { type: string; variant: string }[] }) => p.sections.some((s) => s.type === "travelrequest" && s.variant === wanted));
  return page.slug ? `/${page.slug}/` : "/";
};

async function act(browser: Browser, id: number, action: string, form: Record<string, string>) {
  const token = await browser.field(`/admin/bookings/${id}`);
  return browser.send(`/admin/bookings/${id}/${action}`, { form: { _csrf: token, ...form } });
}

/** A confirmation that fits the website's kind of request. */
const confirmation = (date: string, endDate: string) => ({ date, endDate: kind === "stay" ? endDate : "", ...(kind === "ride" && { time: "10:00" }) });

describe("public form", () => {
  test("is on its page, says that nothing is confirmed and asks for no identity or payment details", async () => {
    for (const wanted of offered) {
      const page = await site.browser().send(pageOf(wanted));
      assert.equal(page.status, 200);
      // Where rooms are booked on their own pages, the stay section leads there instead of holding a form.
      if (wanted === "stay" && booksRooms) {
        assert.match(page.body, /<form class="roomlink" action="(\.\.\/)*rooms" method="get">/);
        continue;
      }
      assert.match(page.body, /<form action="(\.\.\/)*travel-request" method="post">/);
      assert.ok(page.body.includes(ui(language, ({ stay: "travelStayNote", tour: "travelTourNote", ride: "travelRideNote" } as const)[wanted])));
      assert.ok(!/name="(aadhaar|passport|idproof|card|dob)/i.test(page.body));
    }
  });

  test("stores a request of every kind the website offers and refuses the others", async () => {
    const choice = travelChoices(siteConfig())[0]?.value ?? "";
    for (const wanted of TRAVEL_KINDS) {
      await reset();
      const reply = await send({ ...FORMS[wanted], choice });
      if (!offered.includes(wanted)) {
        assert.equal(reply.status, 400);
        assert.equal(await count(), 0);
        continue;
      }
      assert.equal(reply.status, 303);
      assert.equal(reply.headers.location, `/travel-request/sent?lang=${language}`);
      const stored = await row();
      assert.deepEqual([stored.kind, stored.status, stored.choice, stored.note], [wanted, "new", choice, "First line\nsecond line"]);
      assert.equal(stored.start_time, wanted === "ride" ? "09:30" : "");
    }
    assert.ok((await site.browser().send(`/travel-request/sent?lang=${language}`)).body.includes(ui(language, "travelSent")));
  });

  test("drops fields the kind does not have", async () => {
    await send({ ...valid, ...(kind !== "ride" && { to: "Sent anyway", time: "09:30" }), ...(kind !== "stay" && { children: "9" }) });
    const stored = await row();
    if (kind !== "ride") assert.deepEqual([stored.to_place, stored.start_time], ["", ""]);
    if (kind !== "stay") assert.equal(stored.children, 0);
  });

  test("refuses wrong dates, numbers, places, choices and missing consent", async () => {
    const changes: Record<string, string>[] = [
      { name: " " },
      { phone: "abc" },
      { email: "wrong" },
      { consent: "" },
      { choice: "Something not offered" },
      { date: "2026-12-02" },
      { date: "2028-12-03" },
      { date: "2026-02-30" },
      { endDate: "2026-12-09" },
      { people: "0" },
      { people: "999" },
      { note: "x".repeat(1001) },
      ...(kind === "stay" ? [{ endDate: "" }, { endDate: "2026-12-10" }, { endDate: "2027-03-01" }, { rooms: "0" }, { children: "-1" }] : []),
      ...(kind === "ride" ? [{ from: "  " }, { to: "" }, { time: "25:00" }] : []),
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
    assert.equal((await site.browser().send("/travel-request", { form: valid, origin: "https://evil.example" })).status, 403);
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
    for (const path of ["/admin/bookings", `/admin/bookings/${id}`]) assert.equal((await visitor.send(path)).headers.location, "/admin/login");
    for (const action of ["confirm", "status", "delete"]) assert.equal((await visitor.send(`/admin/bookings/${id}/${action}`, { form: { confirm: "yes" } })).status, 401);
    assert.equal((await row()).status, "new");
  });

  test("confirms dates, shows what else shares them and prepares a message", async () => {
    await send(valid);
    const first = (await row()).id;
    const staff = await site.signedIn("employee");
    assert.equal((await act(staff, first, "confirm", confirmation("2026-12-02", "2026-12-05"))).status, 400);
    if (kind === "stay") assert.equal((await act(staff, first, "confirm", confirmation("2026-12-10", "2026-12-10"))).status, 400);
    assert.equal((await act(staff, first, "confirm", confirmation("2026-12-10", "2026-12-13"))).status, 303);
    const stored = await row();
    assert.deepEqual([stored.status, stored.confirmed_date, stored.confirmed_end], ["confirmed", "2026-12-10", kind === "stay" ? "2026-12-13" : ""]);
    assert.match((await staff.send(`/admin/bookings/${first}`)).body, /https:\/\/wa\.me\/910000000000\?text=/);
    assert.match((await staff.send("/admin/bookings?view=upcoming")).body, /Test Visitor/);

    await send({ ...valid, name: "Second Visitor" });
    const second = (await row()).id;
    assert.match((await staff.send(`/admin/bookings/${second}`)).body, /Test Visitor/, "the same days are shown");
    if (kind === "stay") {
      // Arriving on the day the other leaves is not an overlap.
      await send({ ...valid, name: "Third Visitor", date: "2026-12-13", endDate: "2026-12-15" });
      const third = (await row()).id;
      assert.ok(!(await staff.send(`/admin/bookings/${third}`)).body.includes("Test Visitor"));
    }
  });

  test("keeps a stay that has begun in the upcoming list until it ends", async () => {
    if (kind !== "stay") return;
    await send(valid);
    const { id } = await row();
    await act(await site.signedIn("manager"), id, "confirm", confirmation("2026-12-10", "2026-12-13"));
    site.clock.now = Date.parse("2026-12-12T04:30:00Z");
    assert.match((await (await site.signedIn("manager")).send("/admin/bookings?view=upcoming")).body, /Test Visitor/);
  });

  test("moves only between sensible states and lets only the owner delete", async () => {
    await send(valid);
    const { id } = await row();
    const manager = await site.signedIn("manager");
    assert.equal((await act(manager, id, "status", { status: "completed" })).status, 409);
    assert.equal((await act(manager, id, "status", { status: "declined" })).status, 303);
    assert.equal((await act(manager, id, "confirm", confirmation("2026-12-10", "2026-12-13"))).status, 409);
    assert.equal((await act(manager, id, "delete", { confirm: "yes" })).status, 403);
    const owner = await site.signedIn("owner");
    assert.equal((await act(owner, id, "delete", {})).status, 400);
    assert.equal((await act(owner, id, "delete", { confirm: "yes" })).status, 303);
    assert.equal(await count(), 0);
    assert.equal((await owner.send(`/admin/bookings/${id}`)).status, 404);
    assert.equal((await owner.send("/admin/bookings?view=new%27%20OR%201=1&kind=x")).status, 200);
  });
});
