/**
 * Private agency dashboard server. It listens only on this computer and refuses
 * requests that another website could forge.
 */
import { createReadStream, existsSync, readFileSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { join } from "node:path";
import { checkLive, liveWebsites } from "@uwe/engine/live";
import { ENGINE_ROOT, exportsDir, listFiles, PROJECT_ID, projectDir, readJson } from "@uwe/engine/paths";
import * as projects from "@uwe/engine/project";
import { AVAILABLE_MODES, componentCatalogue, loadIndustries, loadPacks, loadModules, loadTemplates, templateComponents } from "@uwe/engine/registries";
import { fetchBackups } from "@uwe/engine/server-backups";
import { exportProject } from "@uwe/export-engine";
import { runQc } from "@uwe/quality-engine";
import { safeResolve, serveStatic } from "@uwe/site-kit/node/serve";
import { FONT_IDS } from "@uwe/site-kit/schema";

const MAX_BODY = 25 * 1024 * 1024;
const WEB = join(ENGINE_ROOT, "apps", "agency-dashboard", "dist");
const busy = new Set<string>();

class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

function send(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
  res.end(JSON.stringify(body));
}

async function readBody(req: IncomingMessage): Promise<any> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY) throw new HttpError(413, "Request is too large (limit 25 MB)");
    chunks.push(chunk as Buffer);
  }
  if (!size) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new HttpError(400, "Request body is not valid JSON");
  }
}

/** Blocks DNS rebinding (Host) and cross-site requests (Origin and custom header). */
export function checkRequest(req: IncomingMessage): void {
  const host = req.headers.host ?? "";
  if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host)) throw new HttpError(403, "Unexpected host name");
  if (req.method !== "GET" && req.method !== "HEAD") {
    if (req.headers["x-uwe-dashboard"] !== "1") throw new HttpError(403, "Missing dashboard request header");
    const origin = req.headers.origin;
    if (origin && origin !== `http://${host}`) throw new HttpError(403, "Cross-site request refused");
  }
}

function qcReport(id: string): unknown {
  const file = join(projectDir(id), "qc", "report.json");
  return existsSync(file) ? readJson(file) : null;
}

function detail(id: string) {
  const record = projects.getProject(id);
  const log = join(projectDir(id), "history.log");
  const originals = projects.originalsDir(id);
  return {
    record,
    input: projects.getInput(id),
    site: existsSync(projects.siteFile(id)) ? readJson(projects.siteFile(id)) : null,
    approved: existsSync(projects.siteFile(id)) ? projects.isApproved(record) : false,
    currentDeliveries: existsSync(projects.siteFile(id)) ? projects.currentDeliveries(record) : [],
    qcCurrent: record.qc ? record.qc.siteHash === projects.siteFingerprint(id) : false,
    qc: qcReport(id),
    versions: projects.listVersions(id).slice(0, 30),
    backups: projects.listBackups(id),
    originals: existsSync(originals) ? listFiles(originals) : [],
    log: existsSync(log) ? readFileSync(log, "utf8").trim().split("\n").slice(-30).reverse() : [],
  };
}

function addUploads(id: string, uploads: { name: string; data: string }[] = []): void {
  for (const u of uploads) projects.addUpload(id, u.name, Buffer.from(u.data, "base64"));
}

async function action(id: string, name: string, body: any): Promise<unknown> {
  switch (name) {
    case "generate":
      await projects.generate(id, { overwrite: body.overwrite === true });
      projects.buildPreview(id);
      return detail(id);
    case "preview":
      projects.buildPreview(id);
      return detail(id);
    case "qc":
      await runQc(id);
      return detail(id);
    case "approve":
      projects.approve(id, String(body.by ?? ""), String(body.note ?? ""));
      return detail(id);
    case "export": {
      const result = await exportProject(id, { draft: body.draft === true });
      return { ...detail(id), exportResult: { verified: result.verified, checks: result.checks } };
    }
    case "backup":
      projects.backupProject(id);
      return detail(id);
    case "restore-backup":
      projects.restoreBackup(id, String(body.name));
      return detail(id);
    case "restore-version":
      projects.restoreVersion(id, String(body.name));
      projects.buildPreview(id);
      return detail(id);
    case "archive":
      projects.setArchived(id, body.archived !== false);
      return detail(id);
    case "duplicate":
      return detail(projects.duplicateProject(id, String(body.customerName ?? "")).id);
    case "delivery":
      projects.markDelivery(id, { delivered: body.delivered === true, publishedUrl: body.publishedUrl });
      return detail(id);
    default:
      throw new HttpError(404, "Unknown action");
  }
}

async function api(req: IncomingMessage, res: ServerResponse, parts: string[]): Promise<void> {
  const method = req.method ?? "GET";
  const [resource, id, sub, name] = parts;
  if (method === "GET" && resource === "overview") return send(res, 200, { metrics: projects.metrics() });
  if (method === "GET" && resource === "registry") {
    return send(res, 200, {
      industries: loadIndustries(),
      packs: loadPacks(),
      templates: loadTemplates().map((t) => ({ ...t, components: templateComponents(t), preview: existsSync(join(ENGINE_ROOT, "templates", "previews", `${t.id}.jpg`)) ? `/template-previews/${t.id}.jpg` : null })),
      modules: loadModules(),
      components: componentCatalogue(),
      fonts: FONT_IDS,
      availableModes: AVAILABLE_MODES,
    });
  }
  if (resource === "live") {
    if (method === "GET" && !id) return send(res, 200, liveWebsites());
    if (method === "POST" && id === "check") return send(res, 200, { results: await checkLive() });
    if (method === "POST" && id === "backups") {
      if (busy.has("live")) throw new HttpError(409, "The backups are already being fetched");
      busy.add("live");
      try {
        const results = (await fetchBackups()).map(({ id, error }) => ({ id, error }));
        return send(res, 200, { results, ...liveWebsites() });
      } finally {
        busy.delete("live");
      }
    }
    throw new HttpError(404, "Unknown address");
  }
  if (resource !== "projects") throw new HttpError(404, "Unknown address");
  if (!id) {
    if (method === "GET") return send(res, 200, { projects: projects.listProjects() });
    if (method === "POST") {
      const body = await readBody(req);
      const record = projects.createProject(body.input);
      addUploads(record.id, body.uploads);
      return send(res, 201, detail(record.id));
    }
    throw new HttpError(405, "Method not allowed");
  }
  if (!PROJECT_ID.test(id)) throw new HttpError(400, "Invalid project id");
  if (method === "GET" && !sub) return send(res, 200, detail(id));
  if (busy.has(id)) throw new HttpError(409, "Another task is still running for this project");
  busy.add(id);
  try {
    const body = await readBody(req);
    if (method === "PUT" && sub === "input") {
      addUploads(id, body.uploads);
      projects.updateInput(id, body.input);
      return send(res, 200, detail(id));
    }
    if (method === "PUT" && sub === "site") {
      projects.saveSite(id, body.site);
      projects.buildPreview(id);
      return send(res, 200, detail(id));
    }
    if (method === "POST" && sub === "actions" && name) return send(res, 200, await action(id, name, body));
    throw new HttpError(404, "Unknown address");
  } finally {
    busy.delete(id);
  }
}

function sendFile(res: ServerResponse, file: string | null, type: string, downloadAs?: string): void {
  if (!file || !existsSync(file)) throw new HttpError(404, "File not found");
  res.writeHead(200, { "Content-Type": type, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...(downloadAs && { "Content-Disposition": `attachment; filename="${downloadAs}"` }) });
  createReadStream(file).pipe(res);
}

async function route(req: IncomingMessage, res: ServerResponse, web: string): Promise<void> {
  checkRequest(req);
  const url = new URL(req.url ?? "/", "http://localhost");
  const parts = url.pathname.split("/").filter(Boolean);
  const [head, second] = parts;
  if (head === "api") return api(req, res, parts.slice(1));
  if (req.method !== "GET" && req.method !== "HEAD") throw new HttpError(405, "Method not allowed");
  if (head === "preview" && second && PROJECT_ID.test(second)) {
    // Previewed customer pages may never run scripts inside the dashboard origin.
    res.setHeader("Content-Security-Policy", "script-src 'none'; object-src 'none'");
    const rest = url.pathname.slice(`/preview/${second}`.length);
    if (!rest) return void res.writeHead(301, { Location: `/preview/${second}/` }).end();
    return serveStatic(projects.previewDir(second), rest, req, res);
  }
  if (head === "template-previews" && second && /^[a-z0-9-]+\.jpg$/.test(second)) return sendFile(res, join(ENGINE_ROOT, "templates", "previews", second), "image/jpeg");
  if (head === "qc" && second && PROJECT_ID.test(second) && parts[2] && /^[\w.-]+\.png$/.test(parts[2])) return sendFile(res, join(projectDir(second), "qc", "screenshots", parts[2]), "image/png");
  if (head === "download" && second && PROJECT_ID.test(second) && parts[2] && /^[\w.-]+\.zip$/.test(parts[2])) {
    const zip = parts[2];
    const file = safeResolve(exportsDir(), `/${second}/${zip}`);
    // Old packages stay downloadable for rollback, but under a name that cannot pass for the current delivery.
    const outdated = !!file && existsSync(file) && !/-(DRAFT|FAILED)\.zip$/.test(zip) && !projects.currentDeliveries(projects.getProject(second)).includes(`${second}/${zip}`);
    return sendFile(res, file, "application/zip", outdated ? `OUTDATED-${zip}` : zip);
  }
  res.setHeader("Content-Security-Policy", "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'self'");
  return serveStatic(web, url.pathname, req, res);
}

export function createDashboard(web = WEB) {
  return createServer((req, res) => {
    route(req, res, web).catch((error: Error) => {
      const status = error instanceof HttpError ? error.status : error instanceof projects.ConflictError ? 409 : 400;
      if (!res.headersSent) send(res, status, { error: error.message, conflict: error instanceof projects.ConflictError });
      else res.end();
    });
  });
}
