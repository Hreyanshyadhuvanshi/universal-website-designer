/**
 * The public pages of a dynamic website. They are rendered in memory by the same
 * renderer as static sites, so that a change in the admin area is visible at once and
 * no file of the delivered project is ever rewritten by the running server.
 */
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { extname, join } from "node:path";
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
  /** Show the last published configuration again, with the overlays as they are now. */
  refresh(): void;
  /** Set when saved changes could not be applied and the delivered content is shown instead. */
  problem: string;
  /** Set by a module that shows the static websites under public/ in other colours, at an address of its own. */
  skin?: (path: string, site: SiteConfig) => { path: string; css: string } | null;
  serve(path: string, request: IncomingMessage, response: ServerResponse, headers: Record<string, string>): void;
}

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
    current: () => site,
    refresh() {
      website.publish(source);
    },
    publish(next) {
      const checked = parseSite(website.overlays.reduce((shown, overlay) => overlay(shown), next));
      source = next;
      const customCss = existsSync(cssFile) ? readFileSync(cssFile, "utf8") : "";
      const rendered = renderSite(checked, { registry, customCss, basePath: "/" });
      files = new Map(Object.entries(rendered.files));
      site = checked;
    },
    serve(path, request, response, headers) {
      const send = (status: number, type: string, body: string) => {
        response.writeHead(status, { "Content-Type": type, "Cache-Control": "no-cache", ...SECURITY_HEADERS, ...headers });
        response.end(request.method === "HEAD" ? undefined : body);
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
      if (!file || !existsSync(file) || !statSync(file).isFile()) return notFound();
      if (skinned?.css && file.endsWith("site.css")) return send(200, "text/css; charset=utf-8", readFileSync(file, "utf8") + skinned.css);
      response.writeHead(200, { "Content-Type": MIME[extname(file).toLowerCase()] ?? "application/octet-stream", "Cache-Control": "no-cache", ...SECURITY_HEADERS, ...headers });
      if (request.method === "HEAD") response.end();
      else createReadStream(file).pipe(response);
    },
  };
  website.publish(base);
  return website;
}
