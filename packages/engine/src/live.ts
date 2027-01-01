/** Looks at the websites that are live, as a visitor would: do they answer, and how long is the certificate valid. */
import { existsSync } from "node:fs";
import { get as httpGet } from "node:http";
import { get as httpsGet } from "node:https";
import type { TLSSocket } from "node:tls";
import { savedLockKey } from "./lock";
import { readJson } from "./paths";
import { getProject, listProjects, type ProjectRecord, siteFile } from "./project";
import { hasServer, newestCopy } from "./server-backups";

const CERTIFICATE_DAYS = 14;

/** Read without the full check of the file: a website is not down because its project needs to be generated again. */
const hasDatabase = (id: string) => hasServer(id) || (existsSync(siteFile(id)) && !!readJson<{ server?: unknown }>(siteFile(id)).server);

/** One request without following redirects: a live address that moves visitors elsewhere is worth knowing. */
const visit = (url: URL) =>
  new Promise<{ status: number; days?: number }>((done, fail) => {
    const request = (url.protocol === "https:" ? httpsGet : httpGet)(url, { timeout: 20_000, headers: { "user-agent": "website-check" }, agent: false }, (response) => {
      const until = url.protocol === "https:" ? (response.socket as TLSSocket).getPeerCertificate().valid_to : undefined;
      response.resume();
      done({ status: response.statusCode ?? 0, days: until ? Math.floor((Date.parse(until) - Date.now()) / 86_400_000) : undefined });
    });
    request.on("timeout", () => request.destroy(new Error("no answer within 20 seconds")));
    request.on("error", fail);
  });

export interface LiveResult {
  id: string;
  url: string;
  result: "PASS" | "WARNING" | "FAIL";
  detail: string;
}

async function checkOne({ id, publishedUrl: url = "" }: ProjectRecord): Promise<LiveResult> {
  const say = (result: LiveResult["result"], detail: string) => ({ id, url, result, detail });
  try {
    const started = Date.now();
    const home = await visit(new URL(url));
    const took = `${Date.now() - started} ms`;
    if (home.status !== 200) return say("FAIL", `the home page answers with ${home.status}`);
    if (hasDatabase(id)) {
      const { status } = await visit(new URL("/healthz", url));
      if (status !== 200) return say("FAIL", `the home page is there, but the database check answers with ${status}`);
    }
    if (home.days === undefined) return say("WARNING", `answers in ${took}, but without https`);
    if (home.days < CERTIFICATE_DAYS) return say("WARNING", `answers in ${took}, but the certificate ends in ${home.days} days and was not renewed`);
    return say("PASS", `answers in ${took}, certificate valid for ${home.days} days`);
  } catch (error) {
    return say("FAIL", (error as Error).message || String((error as NodeJS.ErrnoException).code));
  }
}

/** Every website with a published address, or one. */
export function checkLive(only?: string): Promise<LiveResult[]> {
  const projects = only ? [getProject(only)] : listProjects().filter((p) => p.publishedUrl && !p.archived);
  if (only && !projects[0]?.publishedUrl) throw new Error(`${only} has no published address yet; enter it in the dashboard after the delivery`);
  return Promise.all(projects.map(checkOne));
}

/** What this computer knows about the live websites, without asking them. */
export function liveWebsites() {
  return {
    hasPassword: !!savedLockKey(),
    websites: listProjects()
      .filter((p) => !p.archived && (p.publishedUrl || hasServer(p.id)))
      .map(({ id, businessName, publishedUrl }) => ({ id, businessName, url: publishedUrl, hasDatabase: hasDatabase(id), hasServer: hasServer(id), copy: newestCopy(id) })),
  };
}
