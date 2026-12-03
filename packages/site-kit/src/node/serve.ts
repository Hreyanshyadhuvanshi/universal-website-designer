/** Small static file server for local preview and smoke tests. */
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { extname, join, resolve, sep } from "node:path";

export const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".woff2": "font/woff2",
  ".ico": "image/x-icon",
};

export const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
};

/** Resolve a URL path inside root, or null when it escapes the root. */
export function safeResolve(root: string, urlPath: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    return null;
  }
  if (decoded.includes("\0")) return null;
  const base = resolve(root);
  const full = resolve(base, `.${decoded.startsWith("/") ? decoded : `/${decoded}`}`);
  return full === base || full.startsWith(base + sep) ? full : null;
}

export function serveStatic(root: string, urlPath: string, _req: IncomingMessage, res: ServerResponse): void {
  let file = safeResolve(root, urlPath);
  if (file && existsSync(file) && statSync(file).isDirectory()) {
    if (!urlPath.endsWith("/")) {
      // Relative redirect so that sites previewed below a sub-path keep working.
      res.writeHead(301, { Location: `./${urlPath.split("/").pop()}/` }).end();
      return;
    }
    file = join(file, "index.html");
  }
  let status = 200;
  if (!file || !existsSync(file) || !statSync(file).isFile()) {
    status = 404;
    file = join(resolve(root), "404.html");
    if (!existsSync(file)) {
      res.writeHead(404, { "Content-Type": "text/plain" }).end("Not found");
      return;
    }
  }
  res.writeHead(status, { "Content-Type": MIME[extname(file).toLowerCase()] ?? "application/octet-stream", "Cache-Control": "no-cache", ...SECURITY_HEADERS });
  createReadStream(file).pipe(res);
}

export function startStaticServer(root: string, port = 0, host = "127.0.0.1"): Promise<{ server: Server; url: string }> {
  const server = createServer((req, res) => serveStatic(root, new URL(req.url ?? "/", "http://localhost").pathname, req, res));
  return new Promise((done, fail) => {
    server.once("error", fail);
    server.listen(port, host, () => {
      const address = server.address();
      done({ server, url: `http://${host}:${typeof address === "object" && address ? address.port : port}/` });
    });
  });
}
