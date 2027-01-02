/** Builds the independent `website-source` project of a delivery package. */
import { cpSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { ENGINE_ROOT, listFiles, readJson, sha256, writeFileAtomic } from "@uwe/engine/paths";
import { registry } from "@uwe/site-kit/sections/index";
import { serverModules } from "@uwe/site-kit/server/modules/index";
import type { SiteConfig } from "@uwe/site-kit/schema";

const KIT = join(ENGINE_ROOT, "packages", "site-kit", "src");
const CORE_FILES = ["schema.ts", "i18n.ts", "i18n-es.ts", "i18n-fr.ts", "formats.ts", "regions.ts", "theme.ts", "studio-css.ts", "flagship-css.ts", "context.ts", "showroom.tsx", "parts.tsx", "layout.tsx", "base-css.ts", "seo.ts", "render.tsx", "node/build.ts", "node/serve.ts"];
/** Copied only into dynamic websites; each selected module folder is added to these. */
const SERVER_FILES = ["contract.ts", "db.ts", "migrate.ts", "config.ts", "security.ts", "dates.ts", "http.ts", "accounts.ts", "website.ts", "views.tsx", "staff.ts", "staff-es.ts", "staff-fr.ts", "staff-hi.ts", "app.ts", "ask-password.ts", "cli.ts", "restore.ts", "request-notice.ts", "testing/harness.ts", "testing/fake-mail.ts", "migrations/0001_core.sql"];
const RUNTIME = ["react", "react-dom", "zod"];
const TOOLING = ["tsx", "typescript", "@types/node", "@types/react", "@types/react-dom"];

export function moduleTestFiles(modules: string[]): string[] {
  return modules.flatMap((id) => listFiles(join(KIT, "server", "modules", id)).filter((f) => f.endsWith(".test.ts")).map((f) => `src/kit/server/modules/${id}/${f}`));
}

export function runtimePackageJson(name: string, version: string, modules: string[] = []) {
  const root = readJson<{ dependencies: Record<string, string>; devDependencies: Record<string, string> }>(join(ENGINE_ROOT, "package.json"));
  const all = { ...root.dependencies, ...root.devDependencies };
  const pin = (names: string[]) =>
    Object.fromEntries(
      names.map((n) => {
        if (!all[n]) throw new Error(`Engine package.json has no version for ${n}`);
        return [n, all[n]];
      }),
    );
  const dynamic = modules.length > 0;
  const staticScripts = { build: "tsx scripts/build.ts", preview: "tsx scripts/preview.ts", start: "npm run build && npm run preview", typecheck: "tsc --noEmit", test: "node --test tests/site.test.mjs" };
  const serverScripts = {
    build: "tsx scripts/build.ts",
    migrate: "tsx src/kit/server/cli.ts migrate",
    start: "tsx src/kit/server/cli.ts serve",
    admin: "tsx src/kit/server/cli.ts",
    backup: "tsx src/kit/server/cli.ts backup",
    restore: "tsx src/kit/server/cli.ts restore",
    typecheck: "tsc --noEmit",
    test: `node --import tsx --test tests/site.test.mjs ${moduleTestFiles(modules).join(" ")}`,
  };
  return {
    name,
    version,
    private: true,
    type: "module",
    // The built-in SQLite of Node.js is used by dynamic websites.
    engines: { node: dynamic ? ">=24" : ">=22.12" },
    scripts: dynamic ? serverScripts : staticScripts,
    // The static build tools are needed to produce the website, so they are regular dependencies.
    dependencies: { ...pin(RUNTIME), ...pin(["tsx"]) },
    devDependencies: pin(TOOLING.filter((n) => n !== "tsx")),
  };
}

/** Cache key of the dependency set; a lockfile is stored once per key. */
export function lockfilePath(): string {
  const pkg = runtimePackageJson("website", "1.0.0");
  const key = sha256(JSON.stringify([pkg.dependencies, pkg.devDependencies])).slice(0, 12);
  return join(ENGINE_ROOT, "packages", "export-engine", "lockfiles", `static-${key}.json`);
}

export function writeLockfile(target: string, name: string, version: string, modules: string[] = []): void {
  const lock = readJson<any>(lockfilePath());
  lock.name = name;
  lock.version = version;
  lock.packages[""].name = name;
  lock.packages[""].version = version;
  lock.packages[""].engines = runtimePackageJson(name, version, modules).engines;
  writeFileAtomic(target, `${JSON.stringify(lock, null, 2)}\n`);
}

const BUILD_SCRIPT = `import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { buildSite } from "../src/kit/node/build";
import { registry } from "../src/kit/sections/index";

const root = fileURLToPath(new URL("..", import.meta.url));
const result = buildSite({ siteDir: root, outDir: join(root, "dist"), registry });
console.log(\`Built \${result.pages.length} pages into dist/\`);
`;

const PREVIEW_SCRIPT = `import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { startStaticServer } from "../src/kit/node/serve";

const dist = fileURLToPath(new URL("../dist", import.meta.url));
if (!existsSync(dist)) {
  console.error("Run \`npm run build\` first.");
  process.exit(1);
}
const { url } = await startStaticServer(dist, Number(process.env.PORT ?? 4321));
console.log(\`Preview: \${url}\`);
`;

const TEST_FILE = `import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const dist = fileURLToPath(new URL("../dist", import.meta.url));
const walk = (dir) => readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? walk(join(dir, n)) : [join(dir, n)]));
const pages = () => walk(dist).filter((f) => f.endsWith(".html") && !f.endsWith("404.html"));

test("the website has been built", () => {
  assert.ok(existsSync(join(dist, "index.html")), "run npm run build first");
  assert.ok(existsSync(join(dist, "404.html")));
});

test("every page has a title, language and one main heading", () => {
  for (const file of pages()) {
    const html = readFileSync(file, "utf8");
    assert.match(html, /<html lang="[a-z]{2}">/, file);
    assert.match(html, /<title>[^<]+<\\/title>/, file);
    assert.equal((html.match(/<h1[\\s>]/g) ?? []).length, 1, file);
  }
});

test("local links and files exist", () => {
  for (const file of pages()) {
    const html = readFileSync(file, "utf8");
    for (const [, ref] of html.matchAll(/\\s(?:href|src)="([^"]*)"/g)) {
      if (!ref || /^(https?:|mailto:|tel:|data:|#|\\/)/.test(ref)) continue;
      let target = join(dirname(file), ref.split(/[?#]/)[0]);
      if (existsSync(target) && statSync(target).isDirectory()) target = join(target, "index.html");
      assert.ok(existsSync(target), file + " -> " + ref);
    }
  }
});
`;

const NGINX = `server {
  listen 80;
  server_name _;
  root /usr/share/nginx/html;
  index index.html;
  error_page 404 /404.html;
  gzip on;
  gzip_types text/css image/svg+xml application/xml text/plain;
  add_header X-Content-Type-Options nosniff always;
  add_header X-Frame-Options DENY always;
  add_header Referrer-Policy strict-origin-when-cross-origin always;
  location /assets/ { expires 7d; add_header X-Content-Type-Options nosniff always; }
  location /fonts/ { expires 30d; add_header X-Content-Type-Options nosniff always; }
  location / { try_files $uri $uri/ =404; }
}
`;

const DOCKERFILE = `FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:stable-alpine
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
`;

const NETLIFY = `[build]
  command = "npm run build"
  publish = "dist"

[[headers]]
  for = "/*"
  [headers.values]
    X-Content-Type-Options = "nosniff"
    X-Frame-Options = "DENY"
    Referrer-Policy = "strict-origin-when-cross-origin"
`;

const VERCEL = {
  buildCommand: "npm run build",
  outputDirectory: "dist",
  trailingSlash: true,
  headers: [{ source: "/(.*)", headers: [{ key: "X-Content-Type-Options", value: "nosniff" }, { key: "X-Frame-Options", value: "DENY" }] }],
};

const TSCONFIG = {
  compilerOptions: { target: "es2023", lib: ["es2023", "dom", "dom.iterable"], module: "esnext", moduleResolution: "bundler", jsx: "react-jsx", strict: true, noEmit: true, skipLibCheck: true, isolatedModules: true, types: ["node"] },
  include: ["src/**/*", "scripts/**/*"],
};

/** Heading, sentence and link of the page shown while the server does not answer. No straight quotes: nginx ends the text there. */
const AWAY: Record<string, [string, string, string]> = {
  en: ["We will be right back", "The website is not available for a moment. Please try again in a minute. If you were sending a form, please send it again.", "Try again"],
  hi: ["हम अभी लौट रहे हैं", "वेबसाइट कुछ देर के लिए बंद है। कृपया एक मिनट बाद फिर कोशिश करें। अगर आप कोई फ़ॉर्म भेज रहे थे, तो उसे दोबारा भेजें।", "फिर कोशिश करें"],
  es: ["Volvemos enseguida", "El sitio web no está disponible por un momento. Inténtelo de nuevo en un minuto. Si estaba enviando un formulario, envíelo otra vez.", "Intentar de nuevo"],
  fr: ["Nous revenons tout de suite", "Le site est indisponible pour un instant. Réessayez dans une minute. Si vous envoyiez un formulaire, renvoyez-le.", "Réessayer"],
};

const awayPage = ({ locales }: SiteConfig) => {
  const known = [locales.default, ...locales.list.filter((l) => l !== locales.default)].filter((l) => AWAY[l]);
  const shown = (known.length ? known : ["en"]).map((l) => [l, ...(AWAY[l] as [string, string, string])] as const);
  const parts = shown.map(([l, title, text, again]) => `<section lang="${l}"><h1>${title}</h1><p>${text}</p><p><a href="">${again}</a></p></section>`);
  return `<!doctype html><html lang="${shown[0]?.[0]}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>${shown[0]?.[1]}</title><style>body{margin:0;min-height:100vh;display:grid;place-content:center;gap:2.5rem;padding:1.5rem;box-sizing:border-box;font:1.125rem/1.6 system-ui,sans-serif;color:#222;background:#faf9f7}section{max-width:32rem}h1{font-size:1.75rem;line-height:1.3;margin:0}p{margin:.75rem 0 0}a{display:inline-block;padding:.6rem 1.2rem;border-radius:.4rem;background:#222;color:#fff;text-decoration:none}</style></head><body>${parts.join("")}</body></html>`;
};

const serverNginx = (site: SiteConfig) => `# Reverse proxy in front of the website server. Put your domain in server_name; certbot adds the HTTPS part (see DEPLOYMENT.md).
# Start the server with PUBLIC_ORIGIN=https://your-domain and TRUST_PROXY=1.
server {
  listen 80;
  listen [::]:80;
  server_name your-domain.example;
  client_max_body_size 3m;
  location / {
    proxy_pass http://127.0.0.1:4321;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  }
  # Shown while the website server does not answer, for example during an update.
  error_page 502 504 = @away;
  location @away {
    default_type text/html;
    add_header Retry-After 60 always;
    add_header Cache-Control no-store always;
    return 503 '${awayPage(site)}';
  }
}
`;

/** For a server with systemd (Ubuntu, Debian): tried on Ubuntu 24.04. */
const SERVICE = `# Keeps the website running: starts it with the server and again after a crash (see DEPLOYMENT.md).
[Unit]
Description=Website
After=network.target

[Service]
User=website
WorkingDirectory=/srv/website/website-source
ExecStart=/usr/bin/env node --import tsx src/kit/server/cli.ts serve
Restart=always
RestartSec=2
# The website may write its database and backups, and nothing else on the server.
UMask=0077
NoNewPrivileges=true
PrivateTmp=true
PrivateDevices=true
CapabilityBoundingSet=
RestrictSUIDSGID=true
ProtectKernelTunables=true
ProtectControlGroups=true
ProtectHome=true
ProtectSystem=strict
ReadWritePaths=/srv/website/website-source/data /srv/website/website-source/backups

[Install]
WantedBy=multi-user.target
`;

const BACKUP_SERVICE = `# One backup of the database; website-backup.timer starts it every night.
[Unit]
Description=Backup of the website

[Service]
Type=oneshot
User=website
WorkingDirectory=/srv/website/website-source
UMask=0077
ExecStart=/usr/bin/env node --import tsx src/kit/server/cli.ts backup
# Backups older than 30 days are deleted, only after a new one was written.
ExecStartPost=/usr/bin/find backups -name "site-*.db*" -mtime +30 -delete
`;

const BACKUP_TIMER = `[Unit]
Description=Backup of the website every night

[Timer]
OnCalendar=*-*-* 02:30:00
# A backup that was missed while the server was off is made when it is on again.
Persistent=true

[Install]
WantedBy=timers.target
`;

const SERVER_DOCKERFILE = `FROM node:24-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build && mkdir -p data && chown node:node data
USER node
# PUBLIC_ORIGIN must be given at run time; keep /app/data on a persistent volume.
ENV HOST=0.0.0.0 PORT=4321
EXPOSE 4321
CMD ["sh", "-c", "npm run migrate && npm start"]
`;

const camel = (id: string) => id.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());

export function moduleIndex(modules: string[]): string {
  return [
    'import type { ServerModule } from "../contract";',
    ...modules.map((id) => `import { ${camel(id)} } from "./${id}";`),
    "",
    `export const serverModules: Record<string, ServerModule> = Object.fromEntries([${modules.map(camel).join(", ")}].map((m) => [m.id, m]));`,
    "",
  ].join("\n");
}

export function usedSectionTypes(site: SiteConfig): string[] {
  // The module of custom forms shows its form with this section, also on a page that it has none of.
  const forms = site.server?.modules.includes("custom-forms") ? ["customform"] : [];
  // The page of reviews takes its styles from the reviews section.
  const reviews = site.server?.modules.includes("reviews") ? ["reviews"] : [];
  return [...new Set([...forms, ...reviews, ...site.pages.flatMap((p) => p.sections.map((s) => s.type))])].sort();
}

export function sectionIndex(types: string[]): string {
  return [
    'import type { SectionDef } from "../context";',
    ...types.map((t, i) => `import { section as s${i} } from "./${t}";`),
    "",
    `export const registry: Record<string, SectionDef> = Object.fromEntries([${types.map((_, i) => `s${i}`).join(", ")}].map((s) => [s.type, s]));`,
    "",
  ].join("\n");
}

export function writeWebsiteSource(options: { site: SiteConfig; siteDir: string; target: string; packageName: string; version: string }): { components: string[]; assetFiles: string[] } {
  const { site, siteDir, target } = options;
  const put = (file: string, text: string) => writeFileAtomic(join(target, file), text);
  const copy = (from: string, to: string) => {
    mkdirSync(dirname(to), { recursive: true });
    cpSync(from, to);
  };
  const types = usedSectionTypes(site);
  const modules = site.server?.modules ?? [];
  for (const id of modules) if (!serverModules[id]) throw new Error(`Unknown server module "${id}"`);
  for (const type of types) if (!registry[type]) throw new Error(`Unknown section type "${type}"`);
  for (const file of CORE_FILES) copy(join(KIT, file), join(target, "src", "kit", file));
  for (const type of types) copy(join(KIT, "sections", `${type}.tsx`), join(target, "src", "kit", "sections", `${type}.tsx`));
  put("src/kit/sections/index.ts", sectionIndex(types));

  put("package.json", `${JSON.stringify(runtimePackageJson(options.packageName, options.version, modules), null, 2)}\n`);
  writeLockfile(join(target, "package-lock.json"), options.packageName, options.version, modules);
  put("tsconfig.json", `${JSON.stringify(TSCONFIG, null, 2)}\n`);
  put(".gitignore", `node_modules/\ndist/\n.env\n${modules.length ? "data/\nbackups/\n" : ""}`);
  put(".dockerignore", `node_modules\ndist\n${modules.length ? "data\nbackups\n.env\n" : ""}`);
  put(".nvmrc", "24\n");
  put("scripts/build.ts", BUILD_SCRIPT);
  put("tests/site.test.mjs", TEST_FILE);
  if (modules.length) {
    // Only the selected modules travel with the website.
    for (const file of SERVER_FILES) copy(join(KIT, "server", file), join(target, "src", "kit", "server", file));
    for (const id of modules) for (const file of listFiles(join(KIT, "server", "modules", id))) copy(join(KIT, "server", "modules", id, file), join(target, "src", "kit", "server", "modules", id, file));
    put("src/kit/server/modules/index.ts", moduleIndex(modules));
    put("deploy/nginx.conf", serverNginx(site));
    put("deploy/website.service", SERVICE);
    put("deploy/website-backup.service", BACKUP_SERVICE);
    put("deploy/website-backup.timer", BACKUP_TIMER);
    // Bash refuses Windows line endings.
    for (const script of ["setup.sh", "update.sh", "send-backup.sh"]) put(`deploy/${script}`, readFileSync(join(ENGINE_ROOT, "packages", "export-engine", "src", script), "utf8").replace(/\r\n/g, "\n"));
    put("Dockerfile", SERVER_DOCKERFILE);
  } else {
    put("scripts/preview.ts", PREVIEW_SCRIPT);
    put("netlify.toml", NETLIFY);
    put("vercel.json", `${JSON.stringify(VERCEL, null, 2)}\n`);
    put("deploy/nginx.conf", NGINX);
    put("Dockerfile", DOCKERFILE);
  }

  put("content/site.json", `${JSON.stringify(site, null, 2)}\n`);
  const css = join(siteDir, "custom", "custom.css");
  put("custom/custom.css", existsSync(css) ? readFileSync(css, "utf8") : "");
  // Only referenced images are shipped; unused uploads stay with the agency.
  const assetFiles = [...new Set([site.seo.share, ...Object.values(site.assets).flatMap((a) => [a.src, a.share, ...a.variants.map((v) => v.src)])].filter((file) => file !== undefined))];
  for (const file of assetFiles) copy(join(siteDir, "public", file), join(target, "public", file));
  cpSync(join(siteDir, "public", "fonts"), join(target, "public", "fonts"), { recursive: true });
  // Sample websites shown inside this website (the agency site): pages link to them, so they ship too.
  const demos = join(siteDir, "public", "demo");
  if (existsSync(demos)) cpSync(demos, join(target, "public", "demo"), { recursive: true });
  return { components: types.map((t) => `${t} ${registry[t]?.version}`), assetFiles };
}
