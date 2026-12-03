/**
 * Local trial of a dynamic website: the real server on a throw-away database with a
 * temporary owner account. Nothing entered here becomes part of the customer project.
 */
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createUser } from "@uwe/site-kit/server/accounts";
import { createApp } from "@uwe/site-kit/server/app";
import { loadConfig } from "@uwe/site-kit/server/config";
import type { ServerModule } from "@uwe/site-kit/server/contract";
import { openSqlite } from "@uwe/site-kit/server/db";
import { migrate } from "@uwe/site-kit/server/migrate";
import { serverModules } from "@uwe/site-kit/server/modules/index";
import { registry } from "@uwe/site-kit/sections/index";
import { getSite, siteDir } from "./project";

export interface DynamicPreview {
  url: string;
  email: string;
  password: string;
  close(): Promise<void>;
}

export async function startDynamicPreview(id: string, port: number): Promise<DynamicPreview> {
  const site = getSite(id);
  if (!site.server) throw new Error(`${id} is not a dynamic website`);
  const modules = site.server.modules.map((m) => serverModules[m] as ServerModule);
  const work = mkdtempSync(join(tmpdir(), "uwe-preview-"));
  const db = openSqlite(join(work, "preview.db"));
  const discard = async () => {
    await db.close();
    rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
  };
  try {
    await migrate(db, modules);
    const email = "owner@example.test";
    const password = randomBytes(12).toString("base64url");
    await createUser(db, { email, name: "Preview owner", role: "owner", password });
    const config = loadConfig({ DATABASE_FILE: join(work, "preview.db"), PORT: String(port) }, modules, siteDir(id));
    const { server } = await createApp({ siteDir: siteDir(id), registry, modules, db, config });
    await new Promise<void>((ready, fail) => {
      server.once("error", fail);
      server.listen(port, "127.0.0.1", ready);
    });
    return {
      url: `http://127.0.0.1:${(server.address() as { port: number }).port}/`,
      email,
      password,
      async close() {
        server.closeAllConnections();
        await new Promise((closed) => server.close(closed));
        await discard();
      },
    };
  } catch (error) {
    await discard();
    throw error;
  }
}
