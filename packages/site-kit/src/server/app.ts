/**
 * The dynamic website server. Access control, same-site checks and CSRF tokens are
 * applied here from each route's declaration, before any module code runs.
 */
import { refusedPage } from "./views";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { SectionDef } from "../context";
import { readSession } from "./accounts";
import { type Config, envNumber } from "./config";
import { checkModule, PUBLIC, type Route, roleMay, SIGNED_IN, type ServerModule } from "./contract";
import type { Database } from "./db";
import { type AppRequest, type AppResponse, cookieName, HttpError, parseCookies, readForm, readRaw, redirect } from "./http";
import { pendingMigrations } from "./migrate";
import { digest, sameToken } from "./security";
import { openWebsite, type Website } from "./website";

export interface AppContext {
  db: Database;
  config: Config;
  modules: ServerModule[];
  website: Website;
  now: () => number;
  log: (message: string) => void;
}

export interface AppOptions {
  siteDir: string;
  registry: Record<string, SectionDef>;
  modules: ServerModule[];
  db: Database;
  config: Config;
  now?: () => number;
  log?: (message: string) => void;
}

export const DEFAULT_BODY_LIMIT = 16 * 1024;
const WORK_EVERY_MS = 60_000;

const LOCAL_HOST = /^(127\.0\.0\.1|localhost|\[::1\])(:\d{1,5})?$/;

const DYNAMIC_HEADERS: Record<string, string> = {
  "Content-Security-Policy": "default-src 'self'; script-src 'none'; style-src 'self'; img-src 'self' data:; font-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  "X-Frame-Options": "DENY",
  "X-Content-Type-Options": "nosniff",
  // "same-origin" keeps the Origin header on our own forms, which the same-site check needs.
  "Referrer-Policy": "same-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Cache-Control": "no-store",
};

interface Match {
  route: Route;
  id: number;
}

function matcher(route: Route): RegExp {
  return new RegExp(`^${route.path.replace(/\./g, "\\.").replace(/:id/g, "([1-9]\\d{0,14})")}$`);
}

function validate(modules: ServerModule[]): { pattern: RegExp; route: Route }[] {
  const seen = new Set<string>();
  const permissions = new Set<string>();
  const table: { pattern: RegExp; route: Route }[] = [];
  for (const module of modules) {
    checkModule(module);
    for (const permission of module.permissions) {
      if (permissions.has(permission.id)) throw new Error(`Permission "${permission.id}" is declared twice`);
      permissions.add(permission.id);
    }
    for (const route of module.routes) {
      const key = `${route.method} ${route.path}`;
      if (seen.has(key)) throw new Error(`Route ${key} is declared twice`);
      seen.add(key);
      table.push({ pattern: matcher(route), route });
    }
  }
  return table;
}

export async function createApp(options: AppOptions): Promise<{ server: Server; app: AppContext }> {
  const { modules, db, config } = options;
  const log = options.log ?? ((message: string) => console.error(message));
  const table = validate(modules);
  if (!modules.some((m) => m.id === "customer-accounts")) throw new Error("The customer-accounts module is required");
  const pending = await pendingMigrations(db, modules);
  if (pending.length) throw new Error(`The database is not up to date (${pending.map((m) => m.id).join(", ")}). Run the migrate command first.`);

  const secure = config.publicOrigin.startsWith("https://");
  const idleMs = envNumber(config, "SESSION_IDLE_MINUTES", 5, 24 * 60) * 60_000;
  const app: AppContext = { db, config, modules, website: openWebsite(options.siteDir, options.registry), now: options.now ?? Date.now, log };
  for (const module of modules) await module.maintain?.(app);

  const siteHeaders: Record<string, string> = {
    "X-Frame-Options": "DENY",
    "Content-Security-Policy": "frame-ancestors 'none'",
    ...(secure && { "Strict-Transport-Security": "max-age=31536000" }),
  };

  /** Public forms accepted a moment ago, so that a double click is stored once. */
  const repeatMs = envNumber(config, "DUPLICATE_SECONDS", 0, 300) * 1000;
  const recent = new Map<string, { at: number; reply: Promise<AppResponse> }>();
  function once(key: string, work: () => Promise<AppResponse>): Promise<AppResponse> {
    const now = app.now();
    // Oldest first: entries are added in time order.
    for (const [old, entry] of recent) {
      if (now - entry.at < repeatMs && recent.size < 1000) break;
      recent.delete(old);
    }
    const first = recent.get(key);
    if (first) return first.reply;
    const reply = work();
    recent.set(key, { at: now, reply });
    // Only an accepted form is remembered, and never a reply that hands out a cookie: it belongs to one visitor.
    reply.then((r) => void ((r.status === 303 && !r.headers?.["Set-Cookie"]) || recent.delete(key)), () => void recent.delete(key));
    return reply;
  }

  let proxyNoted = false;
  function clientIp(request: IncomingMessage): string {
    if (secure && !config.trustProxy && !proxyNoted && request.headers["x-forwarded-for"]) {
      proxyNoted = true;
      log("Requests arrive through a proxy but TRUST_PROXY is not 1: all visitors then share one limit for bookings, orders and forms. Set TRUST_PROXY=1 if the proxy is your own.");
    }
    if (config.trustProxy) {
      const forwarded = String(request.headers["x-forwarded-for"] ?? "").split(",").pop()?.trim();
      if (forwarded) return forwarded;
    }
    return request.socket.remoteAddress ?? "";
  }

  function send(request: IncomingMessage, response: ServerResponse, result: AppResponse): void {
    response.writeHead(result.status, {
      ...DYNAMIC_HEADERS,
      ...(secure && { "Strict-Transport-Security": "max-age=31536000" }),
      ...(!result.body && { "Content-Length": "0" }),
      // An unread request body must not be mistaken for the next request.
      ...(result.status === 413 && { Connection: "close" }),
      ...result.headers,
    });
    response.end(request.method === "HEAD" ? undefined : result.body);
  }

  const plain = (status: number, message: string): AppResponse => ({ status, headers: { "Content-Type": "text/plain; charset=utf-8" }, body: `${message}\n` });

  async function handle(request: IncomingMessage, response: ServerResponse, seen: { request?: AppRequest }): Promise<void> {
    const host = request.headers.host ?? "";
    // Without a public address the server is for this computer only (blocks DNS rebinding).
    if (!config.publicOrigin && !LOCAL_HOST.test(host)) throw new HttpError(403, "This server is set up for local use. Set PUBLIC_ORIGIN to publish it.");
    const url = new URL(request.url ?? "/", "http://localhost");
    const method = request.method === "HEAD" ? "GET" : request.method;
    const path = url.pathname;

    if (path === "/healthz" && method === "GET") {
      await db.get("SELECT 1 AS ok");
      return send(request, response, plain(200, "ok"));
    }

    const onPath = table.filter((entry) => entry.pattern.test(path));
    const entry = onPath.find((e) => e.route.method === method);
    if (!entry) {
      if (onPath.length) throw new HttpError(405, "Method not allowed");
      if (path === "/admin/") return send(request, response, redirect("/admin"));
      if (method !== "GET") throw new HttpError(405, "Method not allowed");
      return app.website.serve(path, request, response, siteHeaders);
    }

    const match: Match = { route: entry.route, id: Number(entry.pattern.exec(path)?.[1] ?? 0) };
    const { route } = match;
    const cookies = parseCookies(request.headers.cookie);
    const session = await readSession(db, cookies[cookieName("sid", secure)] ?? "", idleMs, app.now());

    const headers = Object.fromEntries(Object.entries(request.headers).flatMap(([name, value]) => (typeof value === "string" ? [[name, value]] : [])));
    const appRequest: AppRequest = { method: route.method, path, id: match.id, query: url.searchParams, form: new URLSearchParams(), raw: "", headers, cookies, ip: clientIp(request), secure, session };
    seen.request = appRequest;

    if (route.access !== PUBLIC) {
      if (!session) {
        if (route.method === "GET") return send(request, response, redirect("/admin/login"));
        throw new HttpError(401, "Please sign in again");
      }
      if (route.access !== SIGNED_IN && !roleMay(modules, session.user.role, route.access)) throw new HttpError(403, "Your account does not have permission for this");
    }

    if (route.method === "POST" && route.csrf === "signed") {
      // Another service calls this: no Origin, no form. The handler checks the signature.
      appRequest.raw = await readRaw(request, route.maxBody ?? DEFAULT_BODY_LIMIT);
    } else if (route.method === "POST") {
      const expected = config.publicOrigin || `http://${host}`;
      if (request.headers.origin !== expected) throw new HttpError(403, "This form can only be sent from the website itself");
      appRequest.form = await readForm(request, route.maxBody ?? DEFAULT_BODY_LIMIT);
      const token = appRequest.form.get("_csrf") ?? "";
      if (route.csrf === "session" && !sameToken(token, session?.csrf ?? "")) throw new HttpError(403, "This page has expired. Go back, reload it and try again.");
      if (route.csrf === "preauth" && !sameToken(token, cookies[cookieName("lcsrf", secure)] ?? "")) throw new HttpError(403, "This page has expired. Reload it and try again.");
    }

    const run = async () => route.handler(appRequest, app);
    // The cookie is part of the key, so two visitors with different cookies are never taken for one.
    const repeatable = repeatMs && route.method === "POST" && route.access === PUBLIC && route.csrf === "origin" && !route.again;
    const result = await (repeatable ? once(digest(JSON.stringify([appRequest.ip, path, url.search, headers.cookie, appRequest.form.toString()])), run) : run());
    // The visitor is told that something is kept only when it is.
    if (route.method === "POST" && result.status < 400) await db.settle();
    send(request, response, result);
  }

  const server = createServer((request, response) => {
    const seen: { request?: AppRequest } = {};
    handle(request, response, seen).catch((error: unknown) => {
      const known = error instanceof HttpError;
      if (!known) log(`${new Date().toISOString()} ${request.method} ${request.url?.split("?")[0]}: ${(error as Error).stack ?? error}`);
      if (response.headersSent) return void response.end();
      const status = known ? error.status : 500;
      const message = known ? error.message : "Something went wrong. Please try again.";
      // A person in a browser gets a page they can go on from; a program gets the bare words.
      if (seen.request && request.headers.accept?.includes("text/html")) {
        try {
          return send(request, response, refusedPage(app, seen.request, status, message));
        } catch (broken) {
          log(`${new Date().toISOString()} refusal page: ${(broken as Error).message}`);
        }
      }
      send(request, response, plain(status, message));
    });
  });
  server.requestTimeout = 30_000;
  server.headersTimeout = 15_000;

  /** Repeating tasks of the modules, only while the website is actually served */
  let timer: ReturnType<typeof setInterval> | undefined;
  const work = async () => {
    for (const module of modules) await module.work?.(app).catch((error: Error) => log(`${new Date().toISOString()} ${module.id}: ${error.message}`));
  };
  server.on("listening", () => {
    clearInterval(timer);
    timer = setInterval(() => void work(), WORK_EVERY_MS);
    timer.unref();
  });
  server.on("close", () => clearInterval(timer));
  return { server, app };
}
