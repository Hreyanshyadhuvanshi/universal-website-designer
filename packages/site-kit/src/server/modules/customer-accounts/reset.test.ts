/** Password reset by email, against a stand-in mail server on this computer. */
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, test } from "node:test";
import { fakeMail } from "../../testing/fake-mail";
import { hasModule, startTestServer, type TestServer } from "../../testing/harness";
import { drain } from "../notifications/queue";

const skip = hasModule("notifications") ? false : "this website sends no messages";
const ORIGIN = "https://shop.example.com";
const LATER = "a-new-long-test-password-9";
const TOKEN = /reset\?token=([\w-]{43})/;

let mail: Awaited<ReturnType<typeof fakeMail>>;
let site: TestServer;
let account: { email: string; password: string; id: number };
let hash = "";
before(async () => {
  if (skip) return;
  mail = await fakeMail();
  site = await startTestServer({ PUBLIC_ORIGIN: ORIGIN, SMTP_HOST: "127.0.0.1", SMTP_PORT: String(mail.port), SMTP_SECURITY: "none", SMTP_USER: "mailer", SMTP_PASSWORD: "test-only-secret", MAIL_FROM: "site@example.test" });
  account = await site.account("owner");
  hash = (await site.db.get<{ password_hash: string }>("SELECT password_hash FROM users WHERE id = ?", account.id))?.password_hash ?? "";
});
after(async () => {
  if (skip) return;
  await site.close();
  await mail.close();
});
beforeEach(async () => {
  if (skip) return;
  for (const table of ["rate_limits", "messages", "password_resets"]) await site.db.run(`DELETE FROM ${table}`);
  await site.db.run("UPDATE users SET active = 1, password_hash = ? WHERE id = ?", hash, account.id);
  mail.mails.length = 0;
  site.clock.now = Date.now();
});

const ask = async (email: string, browser = site.browser()) => browser.send("/admin/forgot", { form: { _csrf: await browser.field("/admin/forgot"), email } });
/** Ask, let the mail go, and return the secret of the link in it */
async function link(email = account.email): Promise<string> {
  assert.equal((await ask(email)).status, 200);
  await drain(site.app);
  const found = TOKEN.exec(mail.mails.find((m) => m.to === email)?.text ?? "");
  assert.ok(found, "a link was mailed");
  return found[1] as string;
}
const choose = async (token: string, next = LATER, repeat = next) => {
  const browser = site.browser();
  return browser.send("/admin/reset", { form: { _csrf: await browser.field("/admin/login"), token, next, repeat } });
};

describe("forgotten password", { skip }, () => {
  test("a link is mailed, works once, and signs the account out everywhere", async () => {
    const old = site.browser();
    assert.equal((await old.signIn(account.email, account.password)).status, 303);
    const token = await link();
    assert.equal((await site.browser().send(`/admin/reset?token=${token}`)).status, 200);
    const done = await choose(token);
    assert.equal(done.status, 303);
    assert.equal(done.headers.location, "/admin/login?reset=1");
    assert.equal((await old.send("/admin")).status, 303, "the earlier sign-in ended");
    assert.equal((await site.browser().signIn(account.email, account.password)).status, 401, "the old password is gone");
    assert.equal((await site.browser().signIn(account.email, LATER)).status, 303);
    assert.equal((await choose(token, "yet-another-long-password-3")).status, 410, "a link works once");
    assert.equal((await site.browser().send(`/admin/reset?token=${token}`)).status, 410);
  });

  test("the secret is not kept, only a fingerprint", async () => {
    const token = await link();
    const rows = await site.db.all<{ token_hash: string }>("SELECT token_hash FROM password_resets");
    assert.equal(rows.length, 1);
    assert.ok(rows[0]?.token_hash && rows[0].token_hash !== token && !rows[0].token_hash.includes(token));
  });

  test("an unknown address and a switched-off account get the same answer and no mail", async () => {
    const same = (await ask(account.email)).body.includes("we sent it a link");
    await drain(site.app);
    await site.db.run("DELETE FROM messages");
    mail.mails.length = 0;
    assert.equal((await ask("nobody@example.test")).body.includes("we sent it a link"), same);
    await site.db.run("UPDATE users SET active = 0 WHERE id = ?", account.id);
    assert.equal((await ask(account.email)).status, 200);
    await drain(site.app);
    assert.equal(mail.mails.length, 0);
  });

  test("a link is good for one hour, and a newer link replaces an older one", async () => {
    const first = await link();
    mail.mails.length = 0;
    const second = await link();
    assert.notEqual(first, second);
    assert.equal((await site.browser().send(`/admin/reset?token=${first}`)).status, 410);
    site.clock.now += 61 * 60_000;
    assert.equal((await site.browser().send(`/admin/reset?token=${second}`)).status, 410);
    assert.equal((await choose(second)).status, 410);
  });

  test("a wrong form is refused and the link keeps working", async () => {
    const token = await link();
    assert.equal((await choose(token, LATER, "different-long-password-4")).status, 400);
    assert.equal((await choose(token, "short")).status, 400);
    assert.equal((await choose(token)).status, 303);
    assert.equal((await site.browser().send("/admin/reset?token=not-a-token")).status, 410);
  });

  test("asking again and again is limited", async () => {
    for (let i = 0; i < 3; i++) assert.equal((await ask(account.email)).status, 200);
    assert.equal((await ask(account.email)).status, 429);
  });

  test("the sign-in page offers it, and a website without mail does not", async () => {
    assert.ok((await site.browser().send("/admin/login")).body.includes("/admin/forgot"));
    const bare = await startTestServer({ PUBLIC_ORIGIN: ORIGIN });
    try {
      assert.ok(!(await bare.browser().send("/admin/login")).body.includes("/admin/forgot"));
      assert.equal((await bare.browser().send("/admin/forgot")).status, 404);
    } finally {
      await bare.close();
    }
  });
});
