/**
 * The public pages of a dynamic website. They are rendered in memory by the same
 * renderer as static sites, so that a change in the admin area is visible at once and
 * no file of the delivered project is ever rewritten by the running server.
 */
import { createHash } from "node:crypto";
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { extname, join } from "node:path";
import { gzipSync } from "node:zlib";
import type { SectionDef } from "../context";
import { MIME, safeResolve, SECURITY_HEADERS } from "../node/serve";
import { renderSite } from "../render";
import { parseSite, type SiteConfig } from "../schema";

export interface Website {
  /** The configuration as delivered in content/site.json */
  base: SiteConfig;
  registry: Record<string, SectionDef>;
  /** The configuration visitors currently see */
  current(): SiteConfig;
  /** Validate and render a configuration, then show it. Nothing changes if it is invalid. */
  publish(site: SiteConfig): void;
  /**
   * Changes that follow data outside the configuration, such as the stock of a shop. Each is applied
   * to every configuration that is shown, so that a later edit of the content does not undo it.
   */
  overlays: ((site: SiteConfig) => SiteConfig)[];
  /** Booking rules saved in the admin area. They take the place of the delivered ones, so that the pages tell the rules that hold. */
  setups: Partial<Pick<SiteConfig, "booking" | "seats" | "tables" | "rooms">>;
  /** Show the last published configuration again, with the setups and overlays as they are now. */
  refresh(): void;
  /** Set when saved changes could not be applied and the delivered content is shown instead. */
  problem: string;
  /** Set by a module that shows the static websites under public/ in other colours, at an address of its own. */
  skin?: (path: string, site: SiteConfig) => { path: string; css: string } | null;
  serve(path: string, request: IncomingMessage, response: ServerResponse, headers: Record<string, string>): void;
}

const TEXT = /^(text\/|application\/(json|xml)|image\/svg)/;
/** Fonts, and pictures named after their content, never change under one name. */
const LASTING = /\.woff2$|-[0-9a-f]{10}-\d+\.\w+$/;

export function openWebsite(siteDir: string, registry: Record<string, SectionDef>): Website {
  const base = parseSite(JSON.parse(readFileSync(join(siteDir, "content", "site.json"), "utf8")));
  const cssFile = join(siteDir, "custom", "custom.css");
  const publicDir = join(siteDir, "public");
  let site = base;
  let source = base;
  let files = new Map<string, string>();

  const website: Website = {
    base,
    registry,
    problem: "",
    overlays: [],
    setups: {},
    current: () => site,
    refresh() {
      website.publish(source);
    },
    publish(next) {
      const checked = parseSite(website.overlays.reduce((shown, overlay) => overlay(shown), { ...next, ...website.setups }));
      source = next;
      const customCss = existsSync(cssFile) ? readFileSync(cssFile, "utf8") : "";
      const rendered = renderSite(checked, { registry, customCss, basePath: "/" });
      files = new Map(Object.entries(rendered.files));
      site = checked;
    },
    serve(path, request, response, headers) {
      /** True when the browser already has this version; the answer is then finished. */
      const known = (tag: string, common: Record<string, string>) => {
        if (!request.headers["if-none-match"]?.includes(tag)) return false;
        response.writeHead(304, common).end();
        return true;
      };
      const send = (status: number, type: string, body: string) => {
        const tag = `W/"${createHash("sha256").update(body).digest("base64url")}"`;
        const common = { "Cache-Control": "no-cache", ETag: tag, Vary: "Accept-Encoding", ...SECURITY_HEADERS, ...headers };
        if (status === 200 && known(tag, common)) return;
        // Every visitor gets the same page here, so there is no secret in it that its size could give away.
        const small = /\bgzip\b/.test(String(request.headers["accept-encoding"]));
        response.writeHead(status, { "Content-Type": type, ...common, ...(small && { "Content-Encoding": "gzip" }) });
        response.end(request.method === "HEAD" ? undefined : small ? gzipSync(body) : body);
      };
      const notFound = () => send(404, "text/html; charset=utf-8", files.get("404.html") ?? "Not found");
      const skinned = website.skin?.(path, site);
      if (skinned) path = skinned.path;
      let name: string;
      try {
        name = decodeURIComponent(path).slice(1);
      } catch {
        return notFound();
      }
      if (name.split(/[\\/]/).some((part) => part.startsWith("."))) return notFound();
      const key = name === "" || name.endsWith("/") ? `${name}index.html` : name;
      const page = files.get(key);
      if (page !== undefined) return send(200, MIME[extname(key)] ?? "text/plain; charset=utf-8", page);
      if (files.has(`${name}/index.html`)) {
        response.writeHead(301, { Location: `./${name.split("/").pop()}/`, ...headers }).end();
        return;
      }
      // A folder under public/ with its own index.html is a whole static website kept beside this one.
      const file = safeResolve(publicDir, path.endsWith("/") ? `${path}index.html` : path);
      const found = file && existsSync(file) ? statSync(file) : null;
      if (!file || !found?.isFile()) return notFound();
      const type = MIME[extname(file).toLowerCase()] ?? "application/octet-stream";
      if (TEXT.test(type)) return send(200, type, readFileSync(file, "utf8") + (file.endsWith("site.css") ? (skinned?.css ?? "") : ""));
      const tag = `W/"${found.size}-${Math.round(found.mtimeMs)}"`;
      const common = { "Cache-Control": LASTING.test(file) ? "public, max-age=2592000" : "no-cache", ETag: tag, ...SECURITY_HEADERS, ...headers };
      if (known(tag, common)) return;
      response.writeHead(200, { "Content-Type": type, ...common });
      if (request.method === "HEAD") response.end();
      else createReadStream(file).pipe(response);
    },
  };
  website.publish(base);
  return website;
}
