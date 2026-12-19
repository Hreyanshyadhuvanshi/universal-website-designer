/** Two-step sign-in: a code is asked after the right password, and only an account that turned it on is asked. */
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, test } from "node:test";
import { type Browser, startTestServer, type TestServer } from "../../testing/harness";
import { codeFor } from "./totp";

let site: TestServer;
let account: { email: string; password: string; id: number };
before(async () => {
  site = await startTestServer();
  account = await site.account("owner");
});
after(async () => {
  await site.close();
});
beforeEach(async () => {
  for (const table of ["rate_limits", "two_step", "recovery_codes", "sign_in_steps", "sessions"]) await site.db.run(`DELETE FROM ${table}`);
  site.clock.now = Date.now();
});

const secretOf = async () => (await site.db.get<{ secret: string }>("SELECT secret FROM two_step WHERE user_id = ?", account.id))?.secret ?? "";
const nowCode = async (offset = 0) => codeFor(await secretOf(), Math.floor(site.clock.now / 30_000) + offset);

const inside = async () => {
  const browser = site.browser();
  assert.equal((await browser.signIn(account.email, account.password)).headers.location, "/admin");
  return browser;
};

/** Turn it on for the account and return the recovery codes shown once */
async function turnOn(): Promise<string[]> {
  const browser = await inside();
  await browser.send("/admin/two-step/start", { form: { _csrf: await browser.field("/admin/two-step") } });
  const done = await browser.send("/admin/two-step/confirm", { form: { _csrf: await browser.field("/admin/two-step"), code: await nowCode() } });
  assert.equal(done.status, 200);
  return [...done.body.matchAll(/<code>([A-Z2-7]{5}-[A-Z2-7]{5})<\/code>/g)].map((m) => m[1] as string);
}
const enter = async (browser: Browser, code: string) => browser.send("/admin/login/code", { form: { _csrf: await browser.field("/admin/login/code"), code } });
const password = async (browser = site.browser()) => ({ browser, reply: await browser.signIn(account.email, account.password) });

const WRONG_ONE = "not-the-right-phrase-1";

describe("two-step sign-in", () => {
  test("an account that did not turn it on signs in with the password alone", async () => {
    assert.equal((await password()).reply.status, 303);
    assert.equal((await password()).reply.headers.location, "/admin");
  });

  test("setting it up needs a correct first code, and shows the recovery codes once", async () => {
    const browser = await inside();
    await browser.send("/admin/two-step/start", { form: { _csrf: await browser.field("/admin/two-step") } });
    const page = await browser.send("/admin/two-step");
    assert.match(page.body, /otpauth:\/\/totp\//);
    const wrong = await browser.send("/admin/two-step/confirm", { form: { _csrf: await browser.field("/admin/two-step"), code: "000000" } });
    assert.equal(wrong.status, 400);
    assert.equal((await site.db.get<{ confirmed_at: number | null }>("SELECT confirmed_at FROM two_step"))?.confirmed_at, null, "not on yet");
    assert.equal((await password()).reply.headers.location, "/admin", "still the password alone");
    const done = await browser.send("/admin/two-step/confirm", { form: { _csrf: await browser.field("/admin/two-step"), code: await nowCode() } });
    assert.equal(done.status, 200);
    assert.equal([...done.body.matchAll(/<code>[A-Z2-7]{5}-[A-Z2-7]{5}<\/code>/g)].length, 8);
    assert.ok(!(await browser.send("/admin/two-step")).body.includes("<code>"), "the codes are not shown again");
    const kept = await site.db.all<{ code_hash: string }>("SELECT code_hash FROM recovery_codes");
    assert.equal(kept.length, 8);
    assert.ok(kept.every((k) => !done.body.includes(k.code_hash)));
  });

  test("the password alone gives no session; the code does", async () => {
    await turnOn();
    const before = (await site.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM sessions"))?.n;
    const { browser, reply } = await password();
    assert.equal(reply.headers.location, "/admin/login/code");
    assert.equal((await browser.send("/admin")).status, 303, "no session yet");
    assert.equal((await site.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM sessions"))?.n, before, "no session was made");
    const wrong = await enter(browser, "000000");
    assert.equal(wrong.status, 401);
    const right = await enter(browser, await nowCode(1));
    assert.equal(right.status, 303);
    assert.equal(right.headers.location, "/admin");
    assert.equal((await browser.send("/admin")).status, 200);
  });

  test("a code works once", async () => {
    await turnOn();
    site.clock.now += 120_000;
    const code = await nowCode();
    const first = await password();
    assert.equal((await enter(first.browser, code)).status, 303);
    const second = await password();
    assert.equal((await enter(second.browser, code)).status, 401, "the same code again is refused");
  });

  test("the code page is not reachable without the password, and a pending sign-in ends after five wrong codes", async () => {
    await turnOn();
    assert.equal((await site.browser().send("/admin/login/code")).headers.location, "/admin/login");
    const { browser } = await password();
    for (let i = 0; i < 4; i++) assert.equal((await enter(browser, "111111")).status, 401);
    assert.equal((await enter(browser, "111111")).headers.location, "/admin/login", "the password has to be typed again");
    assert.equal((await browser.send("/admin/login/code")).headers.location, "/admin/login");
  });

  test("a pending sign-in is forgotten after five minutes", async () => {
    await turnOn();
    const { browser } = await password();
    site.clock.now += 6 * 60_000;
    assert.equal((await browser.send("/admin/login/code")).headers.location, "/admin/login");
  });

  test("a recovery code works once, in any case and spacing", async () => {
    const codes = await turnOn();
    const first = await password();
    assert.equal((await enter(first.browser, ` ${(codes[0] as string).toLowerCase()} `)).status, 303);
    const second = await password();
    assert.equal((await enter(second.browser, codes[0] as string)).status, 401);
    assert.equal((await enter(second.browser, codes[1] as string)).status, 303, "another one still works");
  });

  test("turning it off needs the password, and the owner can turn it off for someone who lost the phone", async () => {
    await turnOn();
    const { browser } = await password();
    assert.equal((await enter(browser, await nowCode(1))).status, 303);
    const off = await browser.send("/admin/two-step/off", { form: { _csrf: await browser.field("/admin/two-step"), password: WRONG_ONE } });
    assert.equal(off.status, 400);
    const ok = await browser.send("/admin/two-step/off", { form: { _csrf: await browser.field("/admin/two-step"), password: account.password } });
    assert.equal(ok.status, 303);
    assert.equal((await site.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM two_step"))?.n, 0);
    assert.equal((await site.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM recovery_codes"))?.n, 0);
  });

  test("the owner turns off the two-step sign-in of another account", async () => {
    const owner = await inside();
    const other = await site.account("employee");
    await site.db.run("INSERT INTO two_step (user_id, secret, confirmed_at) VALUES (?, 'AAAAAAAAAAAAAAAA', ?)", other.id, site.clock.now);
    const page = await owner.send(`/admin/staff/${other.id}`);
    assert.match(page.body, /Turn off two-step sign-in for this account/);
    const done = await owner.send(`/admin/staff/${other.id}/two-step-off`, { form: { _csrf: await owner.field(`/admin/staff/${other.id}`) } });
    assert.equal(done.status, 303);
    assert.equal((await site.browser().signIn(other.email, other.password)).headers.location, "/admin");
    assert.ok(await site.db.get("SELECT 1 FROM audit_log WHERE action = 'staff.two-step-off'"));
    const employee = site.browser();
    await employee.signIn(other.email, other.password);
    assert.equal((await employee.send(`/admin/staff/${other.id}/two-step-off`, { form: { _csrf: await employee.field("/admin/two-step") } })).status, 403);
  });

  test("a wrong code is written to the activity log without the code", async () => {
    await turnOn();
    const { browser } = await password();
    await enter(browser, "123456");
    const entry = await site.db.get<{ detail: string }>("SELECT detail FROM audit_log WHERE action = 'sign-in.refused' ORDER BY id DESC");
    assert.equal(entry?.detail, "two-step");
  });
});
