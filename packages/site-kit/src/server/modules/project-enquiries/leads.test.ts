/** Project enquiries: the five steps, saving, spam and limits, search, and the admin pipeline. */
import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { demosOf } from "../../../sections/leadform";
import { type Browser, hasModule, siteConfig, startTestServer, type TestServer } from "../../testing/harness";

let site: TestServer;
before(async () => {
  site = await startTestServer();
});
after(() => site.close());
beforeEach(async () => {
  await site.db.run("DELETE FROM rate_limits");
  await site.db.run("DELETE FROM project_enquiries");
});

const demo = demosOf(siteConfig().content.works)[0];
const answers: Record<string, string> = {
  name: "Test Visitor",
  business: "Test Traders",
  email: "visitor@example.test",
  phone: "+91 00000 00000",
  whatsapp: "",
  category: "gym",
  location: "Sample Nagar",
  website: "",
  siteType: "business",
  pages: "2-5",
  features: "contact-form",
  demo: demo?.id ?? "",
  palette: "ocean",
  idea: "",
  budget: "10-25k",
  notes: "A note with 100% and _marks_",
  consent: "yes",
  company_url: "",
};
const send = (step: number, change: Record<string, string> = {}, go = "next") => site.browser().send("/start", { form: { ...answers, ...change, step: String(step), go } });
const count = async () => (await site.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM project_enquiries"))?.n;

async function act(browser: Browser, id: number, action: string, form: Record<string, string>) {
  const token = await browser.field(`/admin/leads/${id}`);
  return browser.send(`/admin/leads/${id}/${action}`, { form: { _csrf: token, ...form } });
}

test("walks the steps, keeps what was typed and saves only at the end", async () => {
  if (demo) assert.match((await site.browser().send(`/start?demo=${demo.id}`)).body, new RegExp(`name="demo" value="${demo.id}"`));
  for (let step = 1; step < 5; step++) {
    const reply = await send(step);
    assert.equal(reply.status, 200, `step ${step}`);
    assert.ok(reply.body.includes(`name="step" value="${step + 1}"`));
  }
  assert.match((await send(2, {}, "back")).body, /name="step" value="1"/);
  assert.equal(await count(), 0);
  const last = await send(5);
  assert.equal(last.status, 303);
  assert.match(String(last.headers.location), /^\/start\/sent/);
  const row = await site.db.get<{ status: string; demo_id: string; palette: string; features: string; budget: string }>("SELECT * FROM project_enquiries");
  assert.deepEqual([row?.status, row?.demo_id, row?.palette, row?.features, row?.budget], ["new", demo?.id ?? "", "ocean", "contact-form", "10-25k"]);
  assert.match((await site.browser().send("/start?palette=ocean")).body, /name="palette" value="ocean"/);
});

test("refuses wrong answers, altered hidden fields, other websites and form fillers", async () => {
  const wrongEmail = await send(1, { email: "nope" });
  assert.equal(wrongEmail.status, 400);
  assert.ok(wrongEmail.body.includes("name@example.com"), "says what is wrong with the email");
  assert.equal((await send(1, { phone: "abc" })).status, 400);
  assert.equal((await send(4, { demo: "no-such-design" })).status, 400);
  assert.equal((await send(4, { palette: "neon" })).status, 400);
  assert.equal((await send(5, { consent: "" })).status, 400);
  assert.equal((await send(5, { category: "bank" })).status, 400);
  const injected = await send(1, { name: '"><script>alert(1)</script>', phone: "" });
  assert.ok(!injected.body.includes("<script>alert"));
  assert.equal((await site.browser().send("/start", { form: { ...answers, step: "5", go: "next" }, origin: "https://evil.example" })).status, 403);
  assert.equal((await send(5, { company_url: "https://spam.example" })).status, 303);
  assert.equal(await count(), 0);
});

test("limits repeats from one address", async () => {
  for (let n = 0; n < 5; n++) assert.equal((await send(5)).status, 303);
  assert.equal((await send(5)).status, 429);
  assert.equal(await count(), 5);
});

test("only signed-in staff see enquiries; status, note, search and delete work", async () => {
  await send(5);
  const id = (await site.db.get<{ id: number }>("SELECT id FROM project_enquiries"))!.id;
  assert.equal((await site.browser().send("/admin/leads")).status, 303);
  assert.equal((await site.browser().send(`/admin/leads/${id}`)).status, 303);
  const owner = await site.signedIn("owner");
  assert.ok((await owner.send("/admin/leads?q=Traders")).body.includes("Test Traders"));
  assert.ok((await owner.send("/admin/leads?q=100%25")).body.includes("Test Traders"));
  assert.ok((await owner.send("/admin/leads?q=nobody")).body.includes("No enquiries here."));
  assert.equal((await act(owner, id, "update", { status: "quoted", note: "Called once" })).status, 303);
  const row = await site.db.get<{ status: string; staff_note: string }>("SELECT * FROM project_enquiries");
  assert.deepEqual([row?.status, row?.staff_note], ["quoted", "Called once"]);
  assert.ok((await owner.send("/admin/leads?status=quoted")).body.includes("Test Traders"));
  assert.equal((await act(owner, id, "update", { status: "paid", note: "" })).status, 400);
  const employee = await site.signedIn("employee");
  assert.equal((await act(employee, id, "delete", { confirm: "yes" })).status, 403);
  assert.equal((await act(owner, id, "delete", { confirm: "yes" })).status, 303);
  assert.equal(await count(), 0);
});

test("lists other enquiries with the same email or phone", async () => {
  await send(5);
  await send(5, { business: "Second Name", email: "other@example.test", phone: "00000-00000" });
  await send(5, { business: "Unrelated", email: "third@example.test", phone: "+91 11111 11111" });
  const [first, , third] = await site.db.all<{ id: number }>("SELECT id FROM project_enquiries ORDER BY id");
  const owner = await site.signedIn("owner");
  const page = (await owner.send(`/admin/leads/${first!.id}`)).body;
  assert.ok(page.includes("Second Name") && !page.includes("Unrelated"));
  assert.ok(!(await owner.send(`/admin/leads/${third!.id}`)).body.includes("same email or phone"));
});

test("offers a quotation with the customer filled in, only when the website has quotations", async () => {
  await send(5);
  const id = (await site.db.get<{ id: number }>("SELECT id FROM project_enquiries"))!.id;
  const owner = await site.signedIn("owner");
  const page = (await owner.send(`/admin/leads/${id}`)).body;
  assert.equal(page.includes('action="/admin/quotations/start"'), hasModule("quotations"));
});

test("shows the designs in a chosen palette, also inside a live preview", async () => {
  const gallery = await site.browser().send("/palette-demos?palette=ocean");
  assert.equal(gallery.status, 200);
  if (!demo?.url.startsWith("demo/")) return;
  const address = demo.url.replace("demo/", "/demo-in/ocean/");
  assert.ok(gallery.body.includes(`href="${address}"`));
  assert.equal((await site.browser().send(address)).status, 200);
  assert.match((await site.browser().send(`${address}assets/site.css`)).body, /--primary:#0b6fb8/);
  assert.doesNotMatch((await site.browser().send(`/${demo.url}assets/site.css`)).body, /--primary:#0b6fb8/);
  assert.equal((await site.browser().send(address.replace("ocean", "neon"))).status, 404);
});
