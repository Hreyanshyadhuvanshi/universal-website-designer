/**
 * Starts the real server on a free port with a temporary database, for the tests that
 * ship with each module. SITE_ROOT points at the website; by default the current folder.
 */
import { randomBytes } from "node:crypto";
import { appendFileSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { type IncomingHttpHeaders, request as httpRequest, type Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { registry } from "../../sections/index";
import { createUser } from "../accounts";
import { type AppContext, createApp } from "../app";
import { loadConfig } from "../config";
import type { Role, ServerModule } from "../contract";
import { type Database, openSqlite } from "../db";
import { migrate } from "../migrate";
import { staffProbe } from "../staff";
import { serverModules } from "../modules/index";

// UWE_STAFF_PROBE=<file>: every admin text that no phrase covers is written to the file (to find what still needs a translation).
if (process.env.UWE_STAFF_PROBE) {
  const file = process.env.UWE_STAFF_PROBE;
  const seen = new Set<string>();
  staffProbe.seen = (text) => {
    if (seen.has(text)) return;
    seen.add(text);
    appendFileSync(file, `${JSON.stringify(text)}\n`);
  };
}

export const siteRoot = process.env.SITE_ROOT ?? process.cwd();
export const siteConfig = () => JSON.parse(readFileSync(join(siteRoot, "content", "site.json"), "utf8"));
export const modulesOfSite = (): ServerModule[] => (siteConfig().server.modules as string[]).map((id) => serverModules[id] as ServerModule);
export const hasModule = (id: string) => (siteConfig().server.modules as string[]).includes(id);

/** A fresh random password for every run; tests never contain one. */
export const password = () => randomBytes(18).toString("base64url");

export interface Reply {
  status: number;
  headers: IncomingHttpHeaders;
  body: string;
}

export interface Options {
  method?: "GET" | "POST" | "HEAD";
  form?: Record<string, string> | URLSearchParams;
  /** A body sent as it is (JSON from another service), with no Origin unless one is given */
  raw?: string;
  headers?: Record<string, string>;
  /** null sends no Origin header at all */
  origin?: string | null;
}

export class Browser {
  readonly cookies = new Map<string, string>();
  constructor(readonly server: TestServer) {}

  async send(path: string, options: Options = {}): Promise<Reply> {
    const method = options.method ?? (options.form || options.raw !== undefined ? "POST" : "GET");
    const body = options.raw ?? (options.form ? new URLSearchParams(options.form).toString() : undefined);
    const origin = options.origin === undefined ? (options.raw !== undefined ? null : this.server.origin) : options.origin;
    const headers: Record<string, string> = {
      ...(this.cookies.size && { cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; ") }),
      ...(body !== undefined && { "content-type": options.raw !== undefined ? "application/json" : "application/x-www-form-urlencoded", "content-length": String(Buffer.byteLength(body)) }),
      ...(method === "POST" && origin !== null && { origin }),
      ...options.headers,
    };
    const reply = await new Promise<Reply>((done, fail) => {
      const req = httpRequest({ host: "127.0.0.1", port: this.server.port, path, method, headers }, (res) => {
        let text = "";
        res.setEncoding("utf8");
        res.on("data", (d) => (text += d));
        // The page writes an apostrophe as &#x27;; the tests compare with the plain texts of the language (French has many).
        res.on("end", () => done({ status: res.statusCode ?? 0, headers: res.headers, body: text.replace(/&#x27;/g, "'") }));
      });
      req.on("error", fail);
      req.end(body);
    });
    for (const line of reply.headers["set-cookie"] ?? []) {
      const [pair = ""] = line.split(";");
      const at = pair.indexOf("=");
      const name = pair.slice(0, at);
      const value = pair.slice(at + 1);
      if (value) this.cookies.set(name, value);
      else this.cookies.delete(name);
    }
    return reply;
  }

  /** Value of a hidden field on a page */
  async field(path: string, name = "_csrf"): Promise<string> {
    const page = await this.send(path);
    const match = new RegExp(`name="${name}" value="([^"]*)"`).exec(page.body);
    if (!match) throw new Error(`No field ${name} on ${path} (status ${page.status})`);
    return match[1] as string;
  }

  async signIn(email: string, secret: string): Promise<Reply> {
    const token = await this.field("/admin/login");
    return this.send("/admin/login", { form: { _csrf: token, email, password: secret } });
  }
}

export interface TestServer {
  port: number;
  origin: string;
  db: Database;
  app: AppContext;
  dir: string;
  databaseFile: string;
  clock: { now: number };
  /** What the server wrote to its log */
  logs: string[];
  browser(): Browser;
  account(role: Role): Promise<{ email: string; password: string; id: number }>;
  signedIn(role: Role): Promise<Browser>;
  restart(): Promise<void>;
  close(): Promise<void>;
}

export async function startTestServer(env: Record<string, string> = {}, options: { siteDir?: string } = {}): Promise<TestServer> {
  const dir = mkdtempSync(join(tmpdir(), "site-server-test-"));
  const databaseFile = join(dir, "test.db");
  const modules = modulesOfSite();
  const clock = { now: Date.now() };
  let server: Server;
  let accounts = 0;

  const state = { dir, databaseFile, clock, logs: [] as string[] } as TestServer;
  const start = async () => {
    const config = loadConfig({ DATABASE_FILE: databaseFile, PORT: "0", STAFF_LANGUAGE: process.env.STAFF_LANGUAGE || "en", DUPLICATE_SECONDS: "0", ...env }, modules, siteRoot);
    state.db = openSqlite(config.databaseFile);
    await migrate(state.db, modules);
    const created = await createApp({ siteDir: options.siteDir ?? siteRoot, registry, modules, db: state.db, config, now: () => clock.now, log: (line) => void state.logs.push(line) });
    server = created.server;
    state.app = created.app;
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    state.port = (server.address() as { port: number }).port;
    state.origin = config.publicOrigin || `http://127.0.0.1:${state.port}`;
  };
  const stop = async () => {
    server.closeAllConnections();
    await new Promise((done) => server.close(done));
    await state.db.close();
  };

  state.browser = () => new Browser(state);
  state.account = async (role) => {
    const email = `${role}-${++accounts}@example.test`;
    const secret = password();
    const id = await createUser(state.db, { email, name: `Test ${role}`, role, password: secret }, clock.now);
    return { email, password: secret, id };
  };
  state.signedIn = async (role) => {
    const account = await state.account(role);
    const browser = state.browser();
    const reply = await browser.signIn(account.email, account.password);
    if (reply.status !== 303) throw new Error(`Sign-in failed with status ${reply.status}`);
    return browser;
  };
  state.restart = async () => {
    await stop();
    await start();
  };
  state.close = async () => {
    await stop();
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  };
  await start();
  return state;
}
