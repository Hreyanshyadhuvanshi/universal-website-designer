/** Old finished requests are deleted only when the owner asked for it, and open ones never. */
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { hasModule, startTestServer, type TestServer } from "../../testing/harness";
import { clearOldRequests } from "./retention";

const MONTH = 30 * 86_400_000;
const skip = hasModule("enquiry-management") ? false : "this website has no contact form";

async function withKeep(months: string, run: (site: TestServer) => Promise<void>) {
  const site = await startTestServer({ KEEP_REQUESTS_MONTHS: months });
  try {
    await run(site);
  } finally {
    await site.close();
  }
}

const add = (site: TestServer, status: string, monthsAgo: number, name: string) =>
  site.db.run("INSERT INTO enquiries (created_at, updated_at, name, phone, email, message, locale, status) VALUES (?, ?, ?, '+91 00000 00000', '', 'm', 'en', ?)", site.clock.now - monthsAgo * MONTH, site.clock.now - monthsAgo * MONTH, name, status);
const names = async (site: TestServer) => (await site.db.all<{ name: string }>("SELECT name FROM enquiries ORDER BY id")).map((r) => r.name);

describe("old requests", () => {
  test("nothing is deleted unless the owner chose a time", { skip }, async () => {
    await withKeep("0", async (site) => {
      await add(site, "closed", 40, "ancient");
      assert.equal(await clearOldRequests(site.app, true), 0);
      assert.deepEqual(await names(site), ["ancient"]);
    });
  });

  test("only finished requests older than the chosen time are deleted, and it is written to the activity log", { skip }, async () => {
    await withKeep("12", async (site) => {
      await add(site, "closed", 14, "old closed");
      await add(site, "new", 14, "old but still open");
      await add(site, "read", 14, "old and being handled");
      await add(site, "closed", 3, "recent closed");
      assert.equal(await clearOldRequests(site.app, true), 1);
      assert.deepEqual(await names(site), ["old but still open", "old and being handled", "recent closed"]);
      assert.ok((await site.db.get<{ detail: string }>("SELECT detail FROM audit_log WHERE action = 'retention.deleted'"))?.detail.startsWith("1 "));
      assert.equal(await clearOldRequests(site.app), 0, "and it does not run again at once");
    });
  });

  test("a wrong setting is refused when the website starts", async () => {
    await assert.rejects(startTestServer({ KEEP_REQUESTS_MONTHS: "-1" }), /KEEP_REQUESTS_MONTHS/);
    await assert.rejects(startTestServer({ KEEP_REQUESTS_MONTHS: "many" }), /KEEP_REQUESTS_MONTHS/);
  });

  test("every module that collects requests names its table and real statuses", async () => {
    await withKeep("12", async (site) => {
      for (const module of site.app.modules) {
        if (!module.requests) continue;
        const sql = (await site.db.get<{ sql: string }>("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?", module.requests.table))?.sql ?? "";
        assert.ok(sql, `${module.id}: table ${module.requests.table}`);
        for (const status of module.requests.done) assert.ok(sql.includes(`'${status}'`), `${module.id}: status ${status}`);
        assert.ok(!module.requests.done.includes("new"), `${module.id}: an unanswered request is never deleted`);
      }
      assert.equal(await clearOldRequests(site.app, true), 0);
    });
  });
});
