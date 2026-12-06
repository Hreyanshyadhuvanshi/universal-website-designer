/** Table and order requests: validation, limits, authorisation and the confirmation steps. */
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, test } from "node:test";
import { ui } from "../../../i18n";
import { offeredKinds, type RequestKind } from "../../../sections/foodrequest";
import { type Browser, siteConfig, startTestServer, type TestServer } from "../../testing/harness";

let site: TestServer;
before(async () => {
  site = await startTestServer();
});
after(() => site.close());
const reset = async () => {
  await site.db.run("DELETE FROM rate_limits");
  await site.db.run("DELETE FROM food_requests");
};
beforeEach(async () => {
  await reset();
  // A fixed moment: 10:00 in India on 3 December 2026.
  site.clock.now = Date.parse("2026-12-03T04:30:00Z");
});

// The tests run on every website, so they speak its own main language and ask only for what it offers.
const language: string = siteConfig().locales.default;
const kinds = offeredKinds(siteConfig());
const first = kinds[0] as RequestKind;
const booksTables = !!siteConfig().server?.modules.includes("table-bookings") && (siteConfig().tables?.tables.length ?? 0) > 0;

const common = { name: "Test Guest", phone: "+91 00000 00000", email: "", date: "2026-12-10", consent: "yes", locale: language, company_url: "" };
const VALID: Record<RequestKind, Record<string, string>> = {
  table: { ...common, kind: "table", time: "20:00", guests: "4", details: "" },
  order: { ...common, kind: "order", time: "", details: "Two boxes\r\nfor a family function", quantity: "2 boxes", handover: "pickup" },
};
const send = (form: Record<string, string>) => site.browser().send("/food-request", { form });
const count = async () => (await site.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM food_requests"))?.n;

interface Row {
  id: number;
  kind: string;
  status: string;
  requested_time: string;
  guests: number;
  details: string;
  handover: string;
  confirmed_date: string;
  confirmed_time: string;
}
const row = async () => (await site.db.get<Row>("SELECT * FROM food_requests ORDER BY id DESC LIMIT 1")) as Row;

const pathFor = (kind: RequestKind) => {
  const page = siteConfig().pages.find((p: { sections: { type: string; variant: string }[] }) => p.sections.some((s) => s.type === "foodrequest" && s.variant === kind));
  return page.slug ? `/${page.slug}/` : "/";
};

async function act(browser: Browser, id: number, action: string, form: Record<string, string>) {
  const token = await browser.field(`/admin/requests/${id}`);
  return browser.send(`/admin/requests/${id}/${action}`, { form: { _csrf: token, ...form } });
}

describe("public form", () => {
  test("is on its page and says that nothing is confirmed yet", async () => {
    assert.ok(kinds.length, "the website offers a table or an order request");
    for (const kind of kinds) {
      const page = await site.browser().send(pathFor(kind));
      assert.equal(page.status, 200);
      // Where tables are booked on their own pages, the table section leads there instead of holding a form.
      if (kind === "table" && booksTables) {
        assert.match(page.body, /<form class="tablelink" action="(\.\.\/)*tables" method="get">/);
        continue;
      }
      assert.match(page.body, /<form action="(\.\.\/)*food-request" method="post">/);
      assert.ok(page.body.includes(`name="kind" value="${kind}"`));
      assert.ok(page.body.includes(ui(language, kind === "table" ? "foodTableNote" : "foodOrderNote")));
    }
  });

  test("stores each kind of request the website offers", async () => {
    for (const kind of kinds) {
      const reply = await send(VALID[kind]);
      assert.equal(reply.status, 303);
      assert.equal(reply.headers.location, `/food-request/sent?kind=${kind}&lang=${language}`);
      const stored = await row();
      const expected = kind === "table" ? [kind, "new", "20:00", 4, "", ""] : [kind, "new", "", 0, "Two boxes\nfor a family function", "pickup"];
      assert.deepEqual([stored.kind, stored.status, stored.requested_time, stored.guests, stored.details, stored.handover], expected);
      assert.ok((await site.browser().send(`/food-request/sent?kind=${kind}&lang=${language}`)).body.includes(ui(language, kind === "table" ? "foodSentTable" : "foodSentOrder")));
    }
  });

  test("refuses wrong dates, kinds, names and missing consent", async () => {
    const changes: Record<string, string>[] = [{ date: "2026-12-02" }, { date: "2028-01-01" }, { date: "2026-02-30" }, { date: "tomorrow" }, { time: "25:00" }, { consent: "" }, { name: "  " }, { phone: "abc" }, { kind: "delivery" }];
    for (const change of changes) {
      await reset();
      assert.equal((await send({ ...VALID[first], ...change })).status, 400, JSON.stringify(change));
    }
    for (const kind of ["table", "order"] as const) if (!kinds.includes(kind)) assert.equal((await send(VALID[kind])).status, 400, `${kind} is not offered`);
    const reply = await send({ ...VALID[first], name: '"><script>alert(1)</script>', phone: "" });
    assert.ok(!reply.body.includes("<script>alert"));
    assert.equal(await count(), 0);
  });

  test("needs a time and a sensible number of guests for a table", { skip: !kinds.includes("table") }, async () => {
    const changes: Record<string, string>[] = [{ time: "" }, { guests: "0" }, { guests: "51" }, { guests: "four" }, { guests: "" }, { details: "x".repeat(501) }];
    for (const change of changes) {
      await reset();
      assert.equal((await send({ ...VALID.table, ...change })).status, 400, JSON.stringify(change));
    }
    assert.equal(await count(), 0);
  });

  test("needs a description of an order, which may be typed back after a mistake", { skip: !kinds.includes("order") }, async () => {
    const changes: Record<string, string>[] = [{ details: "  " }, { details: "x".repeat(1001) }, { handover: "drone" }, { quantity: "x".repeat(101) }];
    for (const change of changes) {
      await reset();
      assert.equal((await send({ ...VALID.order, ...change })).status, 400, JSON.stringify(change));
    }
    const reply = await send({ ...VALID.order, consent: "" });
    assert.ok(reply.body.includes("for a family function"), "the typed text is kept");
    assert.equal(await count(), 0);
  });

  test("uses the business's own calendar day", async () => {
    // 20:00 UTC on 3 December is already 4 December in India.
    site.clock.now = Date.parse("2026-12-03T20:00:00Z");
    assert.equal((await send({ ...VALID[first], date: "2026-12-03" })).status, 400);
    assert.equal((await send({ ...VALID[first], date: "2026-12-04" })).status, 303);
  });

  test("accepts the form only from the website itself, drops form fillers and limits repeats", async () => {
    assert.equal((await site.browser().send("/food-request", { form: VALID[first], origin: "https://evil.example" })).status, 403);
    assert.equal((await send({ ...VALID[first], company_url: "https://spam.example" })).status, 303);
    assert.equal(await count(), 0);
    for (let n = 0; n < 5; n++) assert.equal((await send(VALID[first])).status, 303);
    assert.equal((await send(VALID[first])).status, 429);
    assert.equal(await count(), 5);
  });
});

describe("admin", () => {
  test("is closed to visitors", async () => {
    await send(VALID[first]);
    const { id } = await row();
    const visitor = site.browser();
    for (const path of ["/admin/requests", `/admin/requests/${id}`]) assert.equal((await visitor.send(path)).headers.location, "/admin/login");
    for (const action of ["confirm", "status", "delete"]) assert.equal((await visitor.send(`/admin/requests/${id}/${action}`, { form: { confirm: "yes" } })).status, 401);
    assert.equal((await row()).status, "new");
  });

  test("confirms, completes and reopens in the allowed order", async () => {
    for (const kind of kinds) {
      await reset();
      await send(VALID[kind]);
      const { id } = await row();
      const staff = await site.signedIn("employee");
      assert.equal((await act(staff, id, "status", { status: "completed" })).status, 409);
      assert.equal((await act(staff, id, "confirm", { date: "2026-12-01", time: "11:00" })).status, 400);
      assert.equal((await act(staff, id, "confirm", { date: "2026-12-10", time: "25:00" })).status, 400);
      // A table is held for a time; an order may be confirmed for a day.
      assert.equal((await act(staff, id, "confirm", { date: "2026-12-10", time: "" })).status, kind === "table" ? 400 : 303);
      assert.equal((await act(staff, id, "confirm", { date: "2026-12-10", time: "20:30" })).status, 303);
      assert.deepEqual([(await row()).status, (await row()).confirmed_time], ["confirmed", "20:30"]);
      assert.match((await staff.send(`/admin/requests/${id}`)).body, /https:\/\/wa\.me\/910000000000\?text=/);
      assert.match((await staff.send(`/admin/requests?view=upcoming&kind=${kind}`)).body, /Test Guest/);
      assert.equal((await act(staff, id, "status", { status: "completed" })).status, 303);
      assert.equal((await act(staff, id, "confirm", { date: "2026-12-11", time: "11:00" })).status, 409);
      assert.equal((await act(staff, id, "status", { status: "new" })).status, 303);
      assert.deepEqual([(await row()).status, (await row()).confirmed_date], ["new", ""]);
    }
  });

  test("counts what else is confirmed on the same day", { skip: !kinds.includes("table") }, async () => {
    await send(VALID.table);
    const one = (await row()).id;
    await send({ ...VALID.table, name: "Second Guest", guests: "6" });
    const two = (await row()).id;
    const owner = await site.signedIn("owner");
    for (const id of [one, two]) await act(owner, id, "confirm", { date: "2026-12-10", time: "20:00" });
    assert.match((await owner.send(`/admin/requests/${one}`)).body, /Tables: (<!-- -->)?1(<!-- -->)? \((<!-- -->)?6/);
  });

  test("lets only the owner delete", async () => {
    await send(VALID[first]);
    const { id } = await row();
    const manager = await site.signedIn("manager");
    assert.equal((await act(manager, id, "delete", { confirm: "yes" })).status, 403);
    const owner = await site.signedIn("owner");
    assert.equal((await act(owner, id, "delete", {})).status, 400);
    assert.equal((await act(owner, id, "delete", { confirm: "yes" })).status, 303);
    assert.equal(await count(), 0);
    assert.equal((await owner.send(`/admin/requests/${id}`)).status, 404);
    assert.equal((await owner.send("/admin/requests?view=new%27%20OR%201=1&kind=%27")).status, 200);
  });
});
