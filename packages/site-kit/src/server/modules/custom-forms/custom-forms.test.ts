/** The forms of this website: public form, limits, and the staff screens. Runs on every website that has custom forms. */
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, test } from "node:test";
import type { CustomForm } from "../../../schema";
import { siteConfig, startTestServer, type TestServer } from "../../testing/harness";

const forms: CustomForm[] = siteConfig().customForms ?? [];
const form = forms[0] as CustomForm;
const main: string = siteConfig().locales.default;
const skip = form ? false : "this website has no form of its own";

const GOOD: Record<string, string> = { text: "Test Visitor", longtext: "A fictional note.", email: "visitor@example.test", phone: "+91 00000 00000", number: "12.5", date: "2026-01-31", choice: "0", choices: "0", yesno: "yes" };
const valid = () => Object.fromEntries((form?.fields ?? []).map((f) => [`f_${f.id}`, GOOD[f.kind] as string]));

let site: TestServer;
before(async () => {
  if (skip) return;
  site = await startTestServer({ FORM_LIMIT_PER_HOUR: "3" });
});
after(async () => {
  if (!skip) await site.close();
});
beforeEach(async () => {
  if (skip) return;
  await site.db.run("DELETE FROM rate_limits");
  await site.db.run("DELETE FROM form_submissions");
});

const send = (extra: Record<string, string> = {}, headers: Record<string, string> = {}) => site.browser().send("/custom-form", { form: { form: form.id, locale: main, company_url: "", ...valid(), ...extra }, headers });
const count = async () => (await site.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM form_submissions"))?.n;

describe("public form", { skip }, () => {
  test("is on a page of its own and posts to this website", async () => {
    const page = await site.browser().send(`/${form.id}/`);
    assert.equal(page.status, 200);
    assert.match(page.body, /action="(\.\.\/)*custom-form" method="post"/);
    for (const field of form.fields) assert.ok(page.body.includes(`name="f_${field.id}"`), field.id);
    assert.match(page.body, /name="company_url"/);
  });

  test("stores a valid answer with the questions as asked, and answers with a thank-you page", async () => {
    const reply = await send();
    assert.equal(reply.status, 303);
    assert.equal(reply.headers.location, `/custom-form/sent?form=${form.id}&lang=${main}`);
    assert.equal(await count(), 1);
    const row = await site.db.get<{ form_id: string; answers: string; status: string }>("SELECT * FROM form_submissions");
    assert.equal(row?.form_id, form.id);
    assert.equal(row?.status, "new");
    assert.equal((JSON.parse(row?.answers ?? "[]") as unknown[]).length, form.fields.length);
    assert.equal((await site.browser().send(reply.headers.location as string)).status, 200);
  });

  test("shows the form again, with what was typed, when a required answer is missing", async () => {
    const required = form.fields.find((f) => f.required && ["text", "longtext", "email", "phone", "number", "date"].includes(f.kind));
    if (!required) return;
    const typed = form.fields.find((f) => f !== required && ["text", "longtext"].includes(f.kind));
    const reply = await send({ [`f_${required.id}`]: "", ...(typed && { [`f_${typed.id}`]: "kept <b>text</b>" }) });
    assert.equal(reply.status, 400);
    assert.match(reply.body, /field-error/);
    if (typed) assert.match(reply.body, /kept &lt;b&gt;text&lt;\/b&gt;/);
    assert.equal(await count(), 0);
  });

  test("refuses an unknown form, a stranger's origin and a robot, and keeps nothing", async () => {
    assert.equal((await site.browser().send("/custom-form", { form: { form: "nothing-like-it", locale: main } })).status, 404);
    assert.equal((await site.browser().send("/custom-form", { form: { form: form.id, ...valid() }, origin: "https://evil.example" })).status, 403);
    assert.equal((await send({ company_url: "https://spam.example" })).status, 303);
    assert.equal(await count(), 0);
  });

  test("limits the answers from one visitor", async () => {
    for (let i = 0; i < 3; i++) assert.equal((await send({}, { "x-forwarded-for": "203.0.113.7" })).status, 303);
    assert.equal((await send({}, { "x-forwarded-for": "203.0.113.7" })).status, 429);
    assert.equal(await count(), 3);
  });
});

describe("staff screens", { skip }, () => {
  const make = async () => {
    await send();
    return (await site.db.get<{ id: number }>("SELECT id FROM form_submissions ORDER BY id DESC"))?.id as number;
  };

  test("need a sign-in, and a signed-in employee reads and handles the answers", async () => {
    const id = await make();
    assert.equal((await site.browser().send("/admin/forms")).status, 303);
    assert.equal((await site.browser().send(`/admin/forms/${id}`)).status, 303);
    const staff = await site.signedIn("employee");
    const list = await staff.send("/admin/forms");
    assert.equal(list.status, 200);
    assert.ok(list.body.includes(`/admin/forms/${id}`));
    assert.equal((await staff.send(`/admin/forms?form=${form.id}&status=new`)).status, 200);
    const one = await staff.send(`/admin/forms/${id}`);
    assert.equal(one.status, 200);
    assert.ok(one.body.includes("A fictional note.") || one.body.includes("Test Visitor") || form.fields.every((f) => !["text", "longtext"].includes(f.kind)));
    const changed = await staff.send(`/admin/forms/${id}/status`, { form: { _csrf: await staff.field(`/admin/forms/${id}`), status: "closed" } });
    assert.equal(changed.status, 303);
    assert.equal((await site.db.get<{ status: string }>("SELECT status FROM form_submissions WHERE id = ?", id))?.status, "closed");
    assert.equal((await staff.send(`/admin/forms/${id}/status`, { form: { _csrf: await staff.field(`/admin/forms/${id}`), status: "bad" } })).status, 400);
  });

  test("only the owner deletes, and only with the box ticked", async () => {
    const id = await make();
    const employee = await site.signedIn("employee");
    assert.equal((await employee.send(`/admin/forms/${id}/delete`, { form: { _csrf: await employee.field(`/admin/forms/${id}`), confirm: "yes" } })).status, 403);
    const owner = await site.signedIn("owner");
    const token = await owner.field(`/admin/forms/${id}`);
    assert.equal((await owner.send(`/admin/forms/${id}/delete`, { form: { _csrf: token } })).status, 400);
    assert.equal((await owner.send(`/admin/forms/${id}/delete`, { form: { _csrf: token, confirm: "yes" } })).status, 303);
    assert.equal(await count(), 0);
    assert.equal((await owner.send(`/admin/forms/${id}`)).status, 404);
  });

  test("downloads one form as a spreadsheet in which no text can run as a formula", async () => {
    const field = form.fields[0] as CustomForm["fields"][number];
    for (const value of ['=HYPERLINK("http://evil.example")', "+91 00000 00000", "+1-1"]) {
      await site.db.run(
        "INSERT INTO form_submissions (created_at, updated_at, form_id, form_title, who, phone, answers, locale, status) VALUES (?, ?, ?, 'T', 'w', '', ?, ?, 'new')",
        site.clock.now, site.clock.now, form.id, JSON.stringify([{ id: field.id, label: "L", value }]), main,
      );
    }
    const staff = await site.signedIn("manager");
    const csv = await staff.send(`/admin/forms/export?form=${form.id}`);
    assert.equal(csv.status, 200);
    assert.match(String(csv.headers["content-type"]), /text\/csv/);
    assert.match(String(csv.headers["content-disposition"]), /attachment/);
    assert.ok(csv.body.startsWith("﻿\"Received\",\"Status\""));
    assert.ok(csv.body.includes(`"'=HYPERLINK(""http://evil.example"")"`), "the formula is quoted");
    assert.equal((await staff.send("/admin/forms/export?form=nothing")).status, 404);
    assert.ok(csv.body.includes('"+91 00000 00000"'), "a phone number is not changed");
    assert.ok(csv.body.includes(`"'+1-1"`), "something that may be a formula is quoted");
    assert.equal((await site.browser().send(`/admin/forms/export?form=${form.id}`)).status, 303);
  });
});
