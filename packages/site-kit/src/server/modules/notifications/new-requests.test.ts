/** The business is told about a new request by email, against a stand-in mail server on this computer. */
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, test } from "node:test";
import { fakeMail } from "../../testing/fake-mail";
import { hasModule, siteConfig, startTestServer, type TestServer } from "../../testing/harness";
import { drain, type MessageRow } from "./queue";
import { TEMPLATE_NAME } from "./settings";

const OFFICE = "office@example.test";
const language: string = siteConfig().locales.default;
const form = { name: "Zed Visitor", phone: "+91 00000 00001", email: "", message: "A private question that must stay in the admin area.", locale: language, company_url: "" };
const skip = hasModule("enquiry-management") ? false : "this website has no contact form";

let mail: Awaited<ReturnType<typeof fakeMail>>;
let site: TestServer;
before(async () => {
  mail = await fakeMail();
  site = await startTestServer({ PUBLIC_ORIGIN: "https://shop.example.com", SMTP_HOST: "127.0.0.1", SMTP_PORT: String(mail.port), SMTP_SECURITY: "none", SMTP_USER: "mailer", SMTP_PASSWORD: "test-only-secret", MAIL_FROM: "site@example.test" });
});
after(async () => {
  await site.close();
  await mail.close();
});
beforeEach(async () => {
  for (const table of ["rate_limits", "messages", "message_settings", ...(hasModule("enquiry-management") ? ["enquiries"] : [])]) await site.db.run(`DELETE FROM ${table}`);
  await site.db.run("INSERT INTO message_settings (created_at, settings) VALUES (?, ?)", Date.now(), JSON.stringify({ businessEmail: OFFICE }));
  mail.mails.length = 0;
});

describe("a new request", () => {
  test("is told to the business by email with the name, the phone and a link, but not the visitor's own words", { skip }, async () => {
    const reply = await site.browser().send("/enquiry", { form });
    assert.equal(reply.status, 303);
    await drain(site.app);
    const told = mail.mails.find((m) => m.to === OFFICE);
    assert.ok(told, "the business got a mail");
    assert.ok(told.subject.includes("Zed Visitor"));
    assert.ok(told.text.includes("+91 00000 00001") && told.text.includes("https://shop.example.com/admin/enquiries/1"));
    assert.ok(!told.text.includes("private question"));
    assert.equal(mail.mails.length, 1, "and nobody else");
    const row = await site.db.get<MessageRow>("SELECT * FROM messages");
    assert.deepEqual([row?.source, row?.kind, row?.channel, row?.state], ["enquiry-management", "new", "email", "sent"]);
  });

  if (hasModule("project-enquiries"))
    test("for a website project is told to the agency by email", async () => {
      const project = { name: "Zed Visitor", business: "Test Traders", email: "visitor@example.test", phone: "+91 00000 00001", whatsapp: "", category: "gym", location: "Sample Nagar", website: "", siteType: "business", pages: "2-5", features: "contact-form", demo: "", palette: "ocean", idea: "", budget: "10-25k", notes: "A private question.", consent: "yes", company_url: "", step: "5", go: "next" };
      assert.equal((await site.browser().send("/start", { form: project })).status, 303);
      await drain(site.app);
      assert.deepEqual(mail.mails.map((m) => m.to), [OFFICE]);
      assert.ok(mail.mails[0]?.text.includes("https://shop.example.com/admin/leads/") && !mail.mails[0].text.includes("private question"));
    });

  test("is still stored when the owner switched the message off", { skip }, async () => {
    await site.db.run("DELETE FROM message_settings");
    await site.db.run("INSERT INTO message_settings (created_at, settings) VALUES (?, ?)", Date.now(), JSON.stringify({ businessEmail: OFFICE, channels: { "enquiry-management.new": { email: false, whatsapp: false } } }));
    assert.equal((await site.browser().send("/enquiry", { form })).status, 303);
    await drain(site.app);
    assert.equal(mail.mails.length, 0);
    assert.equal((await site.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM enquiries"))?.n, 1);
  });

  test("every module that collects requests describes its message, and a request that is gone says nothing", async () => {
    const sources = site.app.modules.filter((m) => m.notices?.kinds.some((k) => k.audience === "business" && k.id === "new" && k.template.name.startsWith("business_new_")));
    assert.ok(sources.length >= (hasModule("enquiry-management") ? 1 : 0));
    for (const module of sources) {
      const notices = module.notices;
      if (!notices) continue;
      assert.match(notices.kinds[0]?.template.name ?? "", TEMPLATE_NAME, module.id);
      assert.equal(await notices.compose(site.app, "new", 999_999, "email"), null, module.id);
      assert.equal(await notices.about(site.app, 999_999), null, module.id);
    }
  });
});
