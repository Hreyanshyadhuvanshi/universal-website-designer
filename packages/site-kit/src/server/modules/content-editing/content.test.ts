/** Content editing: authorisation, publishing, conflicts, versions and safety. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, beforeEach, describe, test } from "node:test";
import { type Browser, siteRoot, startTestServer, type TestServer } from "../../testing/harness";
import { siteConfig } from "../../testing/harness";
import { latestOverrides } from "./store";
import { PAGE_TEXTS, readTexts } from "./texts";

let site: TestServer;
before(async () => {
  site = await startTestServer();
});
after(() => site.close());
beforeEach(async () => {
  await site.db.run("DELETE FROM rate_limits");
  await site.db.run("DELETE FROM content_revisions");
  await site.restart();
});

const file = () => readFileSync(join(siteRoot, "content", "site.json"), "utf8");

const decode = (v: string) => v.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

/** Read the values of the save form on an edit page, the way a browser would submit them. */
async function formOf(browser: Browser, path: string, action = path): Promise<URLSearchParams> {
  const page = await browser.send(path);
  assert.equal(page.status, 200, path);
  const start = page.body.search(new RegExp(`<form [^>]*action="${action}"[^>]*>`));
  assert.ok(start >= 0, "save form is present");
  const html = page.body.slice(start, page.body.indexOf("</form>", start));
  const form = new URLSearchParams();
  for (const [tag] of html.matchAll(/<input[^>]*>/g)) {
    const name = /name="([^"]*)"/.exec(tag)?.[1];
    if (!name || /type="checkbox"/.test(tag)) continue;
    form.set(name, decode(/value="([^"]*)"/.exec(tag)?.[1] ?? ""));
  }
  for (const [, name, value] of html.matchAll(/<textarea name="([^"]*)"[^>]*>([^<]*)<\/textarea>/g)) form.set(name as string, decode(value as string));
  for (const [, name, options] of html.matchAll(/<select name="([^"]*)"[^>]*>(.*?)<\/select>/g)) {
    const chosen = /<option value="([^"]*)" selected=""/.exec(options as string) ?? /<option value="([^"]*)"/.exec(options as string);
    form.set(name as string, decode(chosen?.[1] ?? ""));
  }
  return form;
}

const BUSINESS = "/admin/content/business";
const TEXTS = "/admin/content/texts";

describe("content editing", () => {
  test("is only for the owner and managers", async () => {
    const visitor = site.browser();
    assert.equal((await visitor.send("/admin/content")).status, 303);
    assert.equal((await visitor.send(BUSINESS, { form: { rows: "1" } })).status, 401);
    const employee = await site.signedIn("employee");
    assert.equal((await employee.send("/admin/content")).status, 403);
    assert.equal((await employee.send(BUSINESS)).status, 403);
    assert.equal((await employee.send(BUSINESS, { form: { _csrf: await employee.field("/admin/password"), rows: "1" } })).status, 403);
    const manager = await site.signedIn("manager");
    assert.equal((await manager.send("/admin/content")).status, 200);
  });

  test("needs the session token", async () => {
    const owner = await site.signedIn("owner");
    const form = await formOf(owner, BUSINESS);
    form.set("i0.city", "Forged City");
    form.set("_csrf", "wrong");
    assert.equal((await owner.send(BUSINESS, { form })).status, 403);
    assert.deepEqual(await latestOverrides(site.db), {});
  });

  test("saving unchanged forms changes nothing", async () => {
    const owner = await site.signedIn("owner");
    for (const path of ["business", "hours", "social", "services", "products", "properties", "areas", "works", "menu", "faqs"].map((k) => `/admin/content/${k}`)) {
      if ((await owner.send(path)).status === 404) continue;
      const reply = await owner.send(path, { form: await formOf(owner, path) });
      assert.equal(reply.status, 303, `${path}: ${reply.body.slice(0, 400)}`);
    }
    assert.deepEqual(await latestOverrides(site.db), {});
  });

  test("publishes a change at once, keeps it after a restart and never rewrites the file", async () => {
    const original = file();
    const owner = await site.signedIn("owner");
    const form = await formOf(owner, BUSINESS);
    form.set("i0.city", "Edited City");
    assert.equal((await owner.send(BUSINESS, { form })).status, 303);
    assert.match((await site.browser().send("/")).body, /Edited City/);
    await site.restart();
    assert.match((await site.browser().send("/")).body, /Edited City/);
    assert.equal(file(), original);
  });

  test("shows typed markup as text and refuses wrong values", async () => {
    const owner = await site.signedIn("owner");
    const form = await formOf(owner, BUSINESS);
    form.set("i0.name", '<script>alert("x")</script>');
    assert.equal((await owner.send(BUSINESS, { form })).status, 303);
    const home = (await site.browser().send("/")).body;
    assert.ok(!home.includes('<script>alert("x")'));

    const next = await formOf(owner, BUSINESS);
    next.set("i0.mapUrl", "javascript:alert(1)");
    next.set("i0.email", "wrong");
    const refused = await owner.send(BUSINESS, { form: next });
    assert.equal(refused.status, 400);
    assert.match(refused.body, /Not saved/);
    next.set("i0.mapUrl", "");
    next.set("i0.email", "");
    next.set("i0.name", "");
    assert.equal((await owner.send(BUSINESS, { form: next })).status, 400);
  });

  test("does not let one window overwrite another", async () => {
    const [first, second] = [await site.signedIn("owner"), await site.signedIn("owner")];
    const a = await formOf(first, BUSINESS);
    const b = await formOf(second, BUSINESS);
    a.set("i0.city", "First City");
    b.set("i0.city", "Second City");
    assert.equal((await first.send(BUSINESS, { form: a })).status, 303);
    const conflict = await second.send(BUSINESS, { form: b });
    assert.equal(conflict.status, 409);
    assert.match(conflict.body, /Second City/, "the typed text is not lost");
    assert.match((await site.browser().send("/")).body, /First City/);
  });

  test("adds a dish under an existing menu heading and refuses unknown food marks", async () => {
    const config = JSON.parse(file());
    const page = config.pages.find((p: { sections: { type: string }[] }) => p.sections.some((s) => s.type === "menu"));
    if (!page || !config.content.menu.length) return;
    const language: string = config.locales.default;
    const heading = config.content.menu[0].category;
    const headingText: string = typeof heading === "string" ? heading : heading[language];
    const dishes = config.content.menu.reduce((sum: number, group: { items: unknown[] }) => sum + group.items.length, 0);
    const address = page.slug ? `/${page.slug}/` : "/";
    const headings = async () => (await site.browser().send(address)).body.match(/<h3/g)?.length ?? 0;
    const before = await headings();

    const owner = await site.signedIn("owner");
    const path = "/admin/content/menu";
    const form = await formOf(owner, path);
    form.set(`i${dishes}.category.${language}`, headingText);
    form.set(`i${dishes}.name.${language}`, "Test dish added by the owner");
    form.set(`i${dishes}.diet`, "meat");
    assert.equal((await owner.send(path, { form })).status, 400);
    form.set(`i${dishes}.diet`, "veg");
    const saved = await owner.send(path, { form });
    assert.equal(saved.status, 303, saved.body.slice(0, 400));
    const shown = (await site.browser().send(address)).body;
    assert.match(shown, /diet diet-veg[\s\S]*Test dish added by the owner/);
    assert.equal(await headings(), before, "the dish joins the heading it names");
  });

  test("adds and removes list entries", async () => {
    const owner = await site.signedIn("owner");
    const path = "/admin/content/faqs";
    if ((await owner.send(path)).status === 404) return;
    const form = await formOf(owner, path);
    const last = Number(form.get("rows")) - 1;
    const locales = [...form.keys()].filter((k) => k.startsWith(`i${last}.q`));
    for (const key of locales) form.set(key, "Fictional new question?");
    for (const key of [...form.keys()].filter((k) => k.startsWith(`i${last}.a`))) form.set(key, "Fictional new answer.");
    assert.equal((await owner.send(path, { form })).status, 303);
    assert.equal((await latestOverrides(site.db)).faqs?.items.length, last + 1);
    const again = await formOf(owner, path);
    again.set(`i${last}.remove`, "yes");
    assert.equal((await owner.send(path, { form: again })).status, 303);
    assert.equal((await latestOverrides(site.db)).faqs?.items.length, last);
  });

  test("restores an earlier version and the file version", async () => {
    const owner = await site.signedIn("owner");
    for (const city of ["Version One", "Version Two"]) {
      const form = await formOf(owner, BUSINESS);
      form.set("i0.city", city);
      await owner.send(BUSINESS, { form });
    }
    const first = (await site.db.get<{ id: number }>("SELECT MIN(id) AS id FROM content_revisions"))?.id;
    const token = await owner.field("/admin/password");
    assert.equal((await owner.send(`/admin/content/history/${first}`, { form: { _csrf: token } })).status, 303);
    assert.match((await site.browser().send("/")).body, /Version One/);
    assert.equal((await owner.send("/admin/content/history/999999", { form: { _csrf: token } })).status, 404);
    assert.equal((await owner.send(`${BUSINESS}/reset`, { form: { _csrf: token } })).status, 400);
    assert.equal((await owner.send(`${BUSINESS}/reset`, { form: { _csrf: token, confirm: "yes" } })).status, 303);
    assert.ok(!(await site.browser().send("/")).body.includes("Version One"));
  });

  test("keeps the website running and warns when saved content no longer fits", async () => {
    await site.db.run("INSERT INTO content_revisions (created_at, user_id, note, overrides) VALUES (?, NULL, 'broken', ?)", site.clock.now, JSON.stringify({ business: { base: "x", items: [{ name: "" }] } }));
    const original = console.error;
    console.error = () => {};
    try {
      await site.restart();
    } finally {
      console.error = original;
    }
    assert.equal((await site.browser().send("/")).status, 200);
    const owner = await site.signedIn("owner");
    assert.match((await owner.send("/admin/content")).body, /could not be applied/);
  });

  test("changes the words on one page and leaves everything else as it is", async () => {
    const config = siteConfig();
    const rows = readTexts(config);
    const slot = rows.findIndex((r) => String(r.slot).endsWith("/title"));
    assert.ok(slot >= 0, "the website has a heading to edit");
    const pageId = String(rows[slot]?.slot).split("/")[0] as string;
    const page = config.pages.find((p: { id: string }) => p.id === pageId);
    const owner = await site.signedIn("owner");
    const chooser = await owner.send(TEXTS);
    assert.equal(chooser.status, 200);
    assert.ok(chooser.body.includes(`group=${pageId}`), "pages are listed");
    const group = `${TEXTS}?group=${pageId}`;
    const form = await formOf(owner, group, TEXTS);
    const name = `i${slot}.text.${config.locales.default}`;
    assert.ok(form.has(name), "the heading is in the form");
    const other = rows.findIndex((r) => PAGE_TEXTS.groupOf?.(r) !== pageId && r.text !== undefined);
    if (other >= 0) form.set(`i${other}.text.${config.locales.default}`, "Forged text of another page");
    form.set(name, "A brand new heading");
    // Some designs put the last words of a heading in their own <em> for colour; the visitor still reads one sentence.
    const shown = async () => (await site.browser().send(page.slug ? `/${page.slug}/` : "/")).body.replace(/<\/?em\b[^>]*>/g, "");
    const original = file();
    assert.equal((await owner.send(TEXTS, { form })).status, 303);
    assert.match(await shown(), /A brand new heading/);
    const saved = (await latestOverrides(site.db)).texts?.items ?? [];
    assert.deepEqual(
      saved.map((item) => item.slot),
      [rows[slot]?.slot],
      "only the edited heading is kept",
    );
    assert.equal(file(), original);
    await site.restart();
    assert.match(await shown(), /A brand new heading/);

    const long = await formOf(owner, group, TEXTS);
    long.set(`i${rows.findIndex((r) => String(r.slot) === pageId)}.title.${config.locales.default}`, "x".repeat(301));
    const refused = await owner.send(TEXTS, { form: long });
    assert.equal(refused.status, 400);
    assert.match(refused.body, /Page title is longer than 300 characters/);
  });
});
