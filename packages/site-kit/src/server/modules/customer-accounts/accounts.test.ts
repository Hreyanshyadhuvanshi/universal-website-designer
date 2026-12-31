/** Security tests for sign-in, sessions and the server itself. Run with the project's `npm test`. */
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { open } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { createUser, listUsers, setActive } from "../../accounts";
import { loadConfig } from "../../config";
import { openSqlite } from "../../db";
import { listMigrations, migrate, pendingMigrations } from "../../migrate";
import { restoreDatabase } from "../../restore";
import { hashPassword, verifyPassword } from "../../security";
import { hasModule, modulesOfSite, password, siteRoot, startTestServer, type TestServer } from "../../testing/harness";

let site: TestServer;
before(async () => {
  site = await startTestServer();
});
after(() => site.close());

/** Each test starts with unused rate limits. */
const clearLimits = () => site.db.run("DELETE FROM rate_limits");

describe("database", () => {
  test("migrations are applied once and a changed migration is refused", async () => {
    const db = openSqlite(":memory:");
    const modules = modulesOfSite();
    const first = await migrate(db, modules);
    assert.equal(first.length, listMigrations(modules).length);
    assert.deepEqual(await migrate(db, modules), []);
    await db.run("UPDATE schema_migrations SET checksum = 'different' WHERE id = ?", first[0] as string);
    await assert.rejects(pendingMigrations(db, modules), /was changed/);
    await db.close();
  });
});

describe("settle", () => {
  test("puts every write on the disk, and visitors who come together share the work", async () => {
    const dir = mkdtempSync(join(tmpdir(), "settle-"));
    const file = join(dir, "site.db");
    const handle = await open(join(dir, "other"), "w");
    const files = Object.getPrototypeOf(handle) as { sync(): Promise<void> };
    await handle.close();
    const { sync } = files;
    let db = openSqlite(file);
    try {
      await db.run("CREATE TABLE t (word TEXT)");
      await db.close();
      db = openSqlite(file);
      await db.settle(); // nothing written since the start
      const onDisk: string[] = [];
      files.sync = async function (this: unknown) {
        onDisk.push(readFileSync(`${file}-wal`, "latin1"));
        await sync.call(this);
      };
      const one = async (n: number) => {
        await db.run("INSERT INTO t VALUES (?)", `visitor-${n}.`);
        await db.settle();
        assert.ok(onDisk.some((log) => log.includes(`visitor-${n}.`)), `visitor ${n} was written before the thanks`);
      };
      await Promise.all(Array.from({ length: 20 }, (_, n) => one(n)));
      assert.ok(onDisk.length < 20, `${onDisk.length} writes to the disk for 20 visitors`);
      files.sync = () => Promise.reject(new Error("disk full"));
      await assert.rejects(db.settle(), /disk full/);
      files.sync = sync;
      await db.settle(); // works again afterwards
    } finally {
      files.sync = sync;
      await db.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("transaction", () => {
  test("keeps all of its writes or none, and others wait until it ends", async () => {
    const db = openSqlite(":memory:");
    await db.run("CREATE TABLE t (n INTEGER)");
    const all = async () => (await db.all<{ n: number }>("SELECT n FROM t ORDER BY n")).map((r) => r.n);
    let other: Promise<unknown> | undefined;
    await assert.rejects(
      db.transaction(async () => {
        await db.run("INSERT INTO t VALUES (1)");
        await new Promise((done) => setTimeout(done, 5));
        await db.transaction(() => db.run("INSERT INTO t VALUES (2)"));
        throw new Error("stop");
      }),
      /stop/,
    );
    assert.deepEqual(await all(), []);
    let release = () => {};
    const gate = new Promise<void>((done) => {
      release = done;
    });
    const first = db.transaction(async () => {
      await db.run("INSERT INTO t VALUES (3)");
      await gate;
      throw new Error("stop");
    });
    // written by another request while the first is open: it must not be undone with it
    setImmediate(() => {
      other = db.run("INSERT INTO t VALUES (4)");
      release();
    });
    await assert.rejects(first, /stop/);
    await other;
    assert.deepEqual(await all(), [4]);
    await db.close();
  });
});

describe("restore", () => {
  test("a backup is put back, the replaced database is kept, and a bad file changes nothing", async () => {
    const dir = mkdtempSync(join(tmpdir(), "restore-test-"));
    try {
      const live = join(dir, "site.db");
      const copy = join(dir, "backup.db");
      const modules = modulesOfSite();
      let db = openSqlite(live);
      await migrate(db, modules);
      await createUser(db, { email: "first@example.test", name: "First", role: "owner", password: password() });
      await db.backupTo(copy);
      await createUser(db, { email: "second@example.test", name: "Second", role: "manager", password: password() });
      await db.close();

      // a file that is not a database, and a missing file, are refused before anything is replaced
      const junk = join(dir, "junk.db");
      writeFileSync(junk, "this is not a database");
      await assert.rejects(restoreDatabase(live, junk, join(dir, "safe")), /not a usable backup/);
      await assert.rejects(restoreDatabase(live, join(dir, "missing.db"), join(dir, "safe")), /does not exist/);
      await assert.rejects(restoreDatabase(live, live, join(dir, "safe")), /not the database itself/);
      db = openSqlite(live);
      assert.equal((await listUsers(db)).length, 2, "a refused restore leaves the database as it was");
      // The website still has the database open: it would go on writing into the replaced file.
      await assert.rejects(restoreDatabase(live, copy, join(dir, "safe")), /still running/);
      assert.equal((await listUsers(db)).length, 2);
      await db.close();

      const safety = await restoreDatabase(live, copy, join(dir, "safe"));
      assert.ok(safety && existsSync(safety), "the replaced database is kept");
      db = openSqlite(live);
      assert.deepEqual((await listUsers(db)).map((u) => u.email), ["first@example.test"]);
      assert.deepEqual(await pendingMigrations(db, modules), [], "a backup of the same version needs no migration");
      await db.close();
      const kept = openSqlite(safety);
      assert.equal((await listUsers(kept)).length, 2, "the safety copy holds what was replaced");
      await kept.close();
    } finally {
      rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
  });
});

describe("a form sent twice", () => {
  test("is stored once within a few seconds, and again later", { skip: !hasModule("enquiry-management") }, async () => {
    const guarded = await startTestServer({ DUPLICATE_SECONDS: "15" });
    try {
      const form = { name: "Test Visitor", phone: "+91 00000 00000", email: "", message: "Please call", website: "" };
      const send = () => guarded.browser().send("/enquiry", { form });
      const count = async () => (await guarded.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM enquiries"))?.n;
      const [first, second] = await Promise.all([send(), send()]);
      assert.deepEqual([first.status, second.status, second.headers.location], [303, 303, first.headers.location]);
      assert.equal(await count(), 1);
      guarded.clock.now += 16_000;
      await send();
      assert.equal(await count(), 2);
    } finally {
      await guarded.close();
    }
  });
});

describe("public files", () => {
  const get = (path: string, headers: Record<string, string> = {}) => fetch(`http://127.0.0.1:${site.port}${path}`, { headers });

  test("text is sent compressed only to browsers that accept it, and reads the same", async () => {
    for (const path of ["/", "/assets/site.css", "/fonts/fonts.css"]) {
      const [small, plain] = [await get(path, { "accept-encoding": "gzip" }), await get(path, { "accept-encoding": "identity" })];
      assert.deepEqual([small.headers.get("content-encoding"), plain.headers.get("content-encoding"), small.headers.get("vary")], ["gzip", null, "Accept-Encoding"], path);
      assert.equal(await small.text(), await plain.text(), path);
    }
    assert.equal((await get("/admin/login", { "accept-encoding": "gzip" })).headers.get("content-encoding"), null, "pages with a session token stay as they are");
  });

  test("a browser that already has a file is not sent it again", async () => {
    const font = readdirSync(join(siteRoot, "public", "fonts")).find((f) => f.endsWith(".woff2"));
    for (const path of ["/", "/assets/site.css", "/fonts/fonts.css", `/fonts/${font}`]) {
      const first = await get(path);
      await first.arrayBuffer();
      const again = await get(path, { "if-none-match": first.headers.get("etag") ?? "" });
      assert.deepEqual([first.status, again.status, (await again.arrayBuffer()).byteLength], [200, 304, 0], path);
      assert.equal(again.headers.get("x-content-type-options"), "nosniff", path);
      assert.equal((await get(path, { "if-none-match": 'W/"older"' })).status, 200, path);
    }
    assert.match((await get(`/fonts/${font}`)).headers.get("cache-control") ?? "", /max-age=[1-9]/);
    assert.equal((await get("/")).headers.get("cache-control"), "no-cache", "a page changed in the admin area is seen at once");
    assert.equal((await get("/no-such-page/", { "if-none-match": "*" })).status, 404);
  });
});

describe("passwords", () => {
  test("are stored as salted hashes", async () => {
    const secret = password();
    const [a, b] = [await hashPassword(secret), await hashPassword(secret)];
    assert.notEqual(a, b);
    assert.ok(a.startsWith("scrypt$") && !a.includes(secret));
    assert.equal(await verifyPassword(secret, a), true);
    assert.equal(await verifyPassword(`${secret}x`, a), false);
    assert.equal(await verifyPassword(secret, "not-a-hash"), false);
  });

  test("must be long enough", async () => {
    await assert.rejects(hashPassword("short"), /12/);
  });
});

describe("sign-in", () => {
  test("admin pages need a sign-in", async () => {
    const visitor = site.browser();
    for (const path of ["/admin", "/admin/password"]) {
      const reply = await visitor.send(path);
      assert.equal(reply.status, 303, path);
      assert.equal(reply.headers.location, "/admin/login");
    }
    assert.equal((await visitor.send("/admin/password", { form: { current: "x", next: "y" } })).status, 401);
    assert.equal((await visitor.send("/admin/logout", { form: {} })).status, 401);
  });

  test("a wrong password and an unknown address give the same answer", async () => {
    await clearLimits();
    const owner = await site.account("owner");
    const wrong = await site.browser().signIn(owner.email, password());
    const unknown = await site.browser().signIn("nobody@example.test", password());
    for (const reply of [wrong, unknown]) {
      assert.equal(reply.status, 401);
      assert.match(reply.body, /Email address or password is not correct/);
      assert.ok(!String(reply.headers["set-cookie"]).includes("sid="));
    }
  });

  test("the sign-in form is protected against forged requests", async () => {
    await clearLimits();
    const owner = await site.account("owner");
    const browser = site.browser();
    const token = await browser.field("/admin/login");
    const form = { _csrf: token, email: owner.email, password: owner.password };
    assert.equal((await browser.send("/admin/login", { form, origin: "https://evil.example" })).status, 403);
    assert.equal((await browser.send("/admin/login", { form, origin: null })).status, 403);
    assert.equal((await browser.send("/admin/login", { form: { ...form, _csrf: "" } })).status, 403);
    assert.equal((await site.browser().send("/admin/login", { form })).status, 403, "token without its cookie");
    assert.equal((await browser.send("/admin/login", { form })).status, 303);
  });

  test("the session cookie is protected and only its hash is stored", async () => {
    await clearLimits();
    const owner = await site.account("owner");
    const browser = site.browser();
    const reply = await browser.signIn(owner.email, owner.password);
    const cookie = (reply.headers["set-cookie"] ?? []).find((c) => c.startsWith("sid=")) ?? "";
    assert.match(cookie, /HttpOnly/);
    assert.match(cookie, /SameSite=Strict/);
    assert.match(cookie, /Path=\//);
    const token = browser.cookies.get("sid") as string;
    const stored = JSON.stringify(await site.db.all("SELECT * FROM sessions"));
    assert.ok(!stored.includes(token));
    const users = JSON.stringify(await site.db.all("SELECT * FROM users"));
    assert.ok(!users.includes(owner.password));
    assert.equal((await browser.send("/admin")).status, 200);
  });

  test("repeated failures are blocked, even with the right password, until the time has passed", async () => {
    await clearLimits();
    const owner = await site.account("owner");
    const browser = site.browser();
    for (let i = 0; i < 5; i++) assert.equal((await browser.signIn(owner.email, password())).status, 401);
    const blocked = await browser.signIn(owner.email, owner.password);
    assert.equal(blocked.status, 429);
    assert.ok(Number(blocked.headers["retry-after"]) > 0);
    site.clock.now += 16 * 60_000;
    assert.equal((await browser.signIn(owner.email, owner.password)).status, 303);
  });

  test("changing requests need the token of the session", async () => {
    await clearLimits();
    const owner = await site.signedIn("owner");
    const other = await site.signedIn("owner");
    const own = await owner.field("/admin/password");
    const foreign = await other.field("/admin/password");
    for (const token of ["", "wrong", foreign]) assert.equal((await owner.send("/admin/logout", { form: { _csrf: token } })).status, 403);
    assert.equal((await owner.send("/admin/logout", { form: { _csrf: own }, origin: "https://evil.example" })).status, 403);
    assert.equal((await owner.send("/admin")).status, 200, "still signed in after refused requests");
  });

  test("the admin language is chosen with a cookie, only from the known languages, and only back to an admin page", async () => {
    await clearLimits();
    const owner = await site.signedIn("owner");
    const csrf = await owner.field("/admin/password");
    const choose = (lang: string, back: string) => owner.send("/admin/language", { form: { _csrf: csrf, lang, back } });
    const english = await choose("en", "/admin/password");
    assert.equal(english.status, 303);
    assert.equal(english.headers.location, "/admin/password");
    assert.match((await owner.send("/admin/password")).body, /Sign out/);
    const french = await choose("fr", "https://evil.example/admin");
    assert.equal(french.headers.location, "/admin", "a link to another site is not followed");
    const page = await owner.send("/admin/password");
    assert.match(page.body, /<html lang="fr"/);
    assert.match(page.body, /Se déconnecter/);
    assert.doesNotMatch(page.body, />Sign out</);
    assert.match(page.body, />English<.*>Español<.*>हिन्दी</s, "each language keeps its own name");
    assert.equal((await choose("xx", "/admin")).headers.location, "/admin");
    assert.match((await owner.send("/admin/password")).body, /Se déconnecter/, "an unknown language changes nothing");
    await choose("hi", "/admin/password");
    assert.match((await owner.send("/admin/password")).body, /<html lang="hi".*साइन आउट करें/s);
    assert.equal((await choose("es", "/admin")).status, 303);
    const refused = await owner.send("/admin/language", { form: { _csrf: "wrong", lang: "en", back: "/admin" } });
    assert.equal(refused.status, 403);
    assert.equal(refused.headers["content-type"], "text/plain; charset=utf-8", "a program gets the bare words");
    const shown = await owner.send("/admin/language", { form: { _csrf: "wrong", lang: "en", back: "/admin" }, headers: { accept: "text/html" } });
    assert.equal(shown.status, 403);
    assert.match(shown.body, /<html lang="es".*Esta página ha caducado.*href="\/admin">Volver al área/s, "a person gets a page in the chosen language with the way back");
    assert.equal((await choose("en", "/admin")).status, 303);
    assert.equal((await site.browser().send("/admin/language", { form: { _csrf: csrf, lang: "en", back: "/admin" } })).status, 401, "a request without a session is refused");
  });

  test("signing out ends the session on the server", async () => {
    await clearLimits();
    const owner = await site.signedIn("owner");
    const stolen = owner.cookies.get("sid") as string;
    assert.equal((await owner.send("/admin/logout", { form: { _csrf: await owner.field("/admin/password") } })).status, 303);
    const replay = site.browser();
    replay.cookies.set("sid", stolen);
    assert.equal((await replay.send("/admin")).status, 303);
  });

  test("sessions expire when unused and after the longest allowed time", async () => {
    await clearLimits();
    const idle = await site.signedIn("owner");
    site.clock.now += 61 * 60_000;
    assert.equal((await idle.send("/admin")).status, 303);

    const busy = await site.signedIn("owner");
    for (let hour = 0; hour < 14; hour++) {
      site.clock.now += 55 * 60_000;
      await busy.send("/admin");
    }
    assert.equal((await busy.send("/admin")).status, 303);
  });

  test("a password change ends other sessions and needs the current password", async () => {
    await clearLimits();
    const account = await site.account("owner");
    const [first, second] = [site.browser(), site.browser()];
    await first.signIn(account.email, account.password);
    await second.signIn(account.email, account.password);
    const next = password();
    const token = await first.field("/admin/password");
    const refused = await first.send("/admin/password", { form: { _csrf: token, current: password(), next, repeat: next } });
    assert.equal(refused.status, 400);
    const before = first.cookies.get("sid");
    assert.equal((await first.send("/admin/password", { form: { _csrf: token, current: account.password, next, repeat: next } })).status, 303);
    assert.notEqual(first.cookies.get("sid"), before);
    assert.equal((await first.send("/admin")).status, 200);
    assert.equal((await second.send("/admin")).status, 303);
    assert.equal((await site.browser().signIn(account.email, account.password)).status, 401);
    assert.equal((await site.browser().signIn(account.email, next)).status, 303);
  });

  test("a disabled account loses access at once", async () => {
    await clearLimits();
    const account = await site.account("manager");
    const browser = site.browser();
    await browser.signIn(account.email, account.password);
    await setActive(site.db, account.id, false);
    assert.equal((await browser.send("/admin")).status, 303);
    assert.equal((await site.browser().signIn(account.email, account.password)).status, 401);
    assert.ok((await listUsers(site.db)).every((u) => !("password_hash" in u)));
  });
});

describe("server", () => {
  test("sends security headers and no scripts", async () => {
    const reply = await site.browser().send("/admin/login");
    assert.match(String(reply.headers["content-security-policy"]), /script-src 'none'.*frame-ancestors 'none'/);
    assert.equal(reply.headers["x-frame-options"], "DENY");
    assert.equal(reply.headers["x-content-type-options"], "nosniff");
    assert.equal(reply.headers["cache-control"], "no-store");
    assert.ok(!reply.body.includes("<script"));
    const home = await site.browser().send("/");
    assert.equal(home.status, 200);
    assert.equal(home.headers["x-frame-options"], "DENY");
  });

  test("never serves project files or the database", async () => {
    for (const path of ["/content/site.json", "/data/site.db", "/.env", "/..%2f..%2fcontent/site.json", "/%2e%2e/content/site.json", "/assets/..%2f..%2fcontent%2fsite.json", "/src/kit/server/app.ts", "/package.json"]) {
      const reply = await site.browser().send(path);
      assert.equal(reply.status, 404, path);
      assert.ok(!reply.body.includes("schemaVersion"), path);
    }
    assert.equal((await site.browser().send("/healthz")).status, 200);
    assert.equal((await site.browser().send("/no-such-page/")).status, 404);
  });

  test("refuses other host names while no public address is set", async () => {
    assert.equal((await site.browser().send("/admin/login", { headers: { host: "evil.example" } })).status, 403);
  });

  test("refuses unsafe settings", () => {
    const modules = modulesOfSite();
    const load = (env: Record<string, string>) => () => loadConfig(env, modules, siteRoot);
    assert.throws(load({ HOST: "0.0.0.0" }), /PUBLIC_ORIGIN/);
    assert.throws(load({ PUBLIC_ORIGIN: "http://shop.example.com" }), /https/);
    assert.throws(load({ PUBLIC_ORIGIN: "https://shop.example.com/path" }), /only the address/);
    assert.throws(load({ DATABASE_FILE: join("public", "site.db") }), /served to visitors/);
    assert.ok(!existsSync(join(siteRoot, "public", "site.db")));
  });

  test("uses secure cookies and HSTS behind https", async () => {
    const published = await startTestServer({ PUBLIC_ORIGIN: "https://shop.example.com" });
    try {
      const account = await published.account("owner");
      const browser = published.browser();
      const login = await browser.send("/admin/login");
      assert.match(String(login.headers["strict-transport-security"]), /max-age/);
      assert.match(String(login.headers["set-cookie"]), /__Host-lcsrf=.*Secure/);
      const reply = await browser.signIn(account.email, account.password);
      assert.equal(reply.status, 303);
      assert.match(String(reply.headers["set-cookie"]), /__Host-sid=[\w-]+; Path=\/; HttpOnly; SameSite=Strict; Secure/);
      const local = await browser.send("/admin/logout", { form: { _csrf: await browser.field("/admin/password") }, origin: `http://127.0.0.1:${published.port}` });
      assert.equal(local.status, 403, "only the public address may send forms");
    } finally {
      await published.close();
    }
  });
});
