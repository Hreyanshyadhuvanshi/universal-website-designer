/** Builds the independent `website-source` project of a delivery package. */
import { cpSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { ENGINE_ROOT, readJson, sha256, writeFileAtomic } from "@uwe/engine/paths";
import { registry } from "@uwe/site-kit/sections/index";
import type { SiteConfig } from "@uwe/site-kit/schema";

const KIT = join(ENGINE_ROOT, "packages", "site-kit", "src");
const CORE_FILES = ["schema.ts", "i18n.ts", "theme.ts", "context.ts", "parts.tsx", "layout.tsx", "base-css.ts", "seo.ts", "render.tsx", "node/build.ts", "node/serve.ts"];
const RUNTIME = ["react", "react-dom", "zod"];
const TOOLING = ["tsx", "typescript", "@types/node", "@types/react", "@types/react-dom"];

export function runtimePackageJson(name: string, version: string) {
  const root = readJson<{ dependencies: Record<string, string>; devDependencies: Record<string, string> }>(join(ENGINE_ROOT, "package.json"));
  const all = { ...root.dependencies, ...root.devDependencies };
  const pin = (names: string[]) =>
    Object.fromEntries(
      names.map((n) => {
        if (!all[n]) throw new Error(`Engine package.json has no version for ${n}`);
        return [n, all[n]];
      }),
    );
  return {
    name,
    version,
    private: true,
    type: "module",
    engines: { node: ">=22.12" },
    scripts: {
      build: "tsx scripts/build.ts",
      preview: "tsx scripts/preview.ts",
      start: "npm run build && npm run preview",
      typecheck: "tsc --noEmit",
      test: "node --test tests/site.test.mjs",
    },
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

export function writeLockfile(target: string, name: string, version: string): void {
  const lock = readJson<any>(lockfilePath());
  lock.name = name;
  lock.version = version;
  lock.packages[""].name = name;
  lock.packages[""].version = version;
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

export function usedSectionTypes(site: SiteConfig): string[] {
  return [...new Set(site.pages.flatMap((p) => p.sections.map((s) => s.type)))].sort();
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
  for (const type of types) if (!registry[type]) throw new Error(`Unknown section type "${type}"`);
  for (const file of CORE_FILES) copy(join(KIT, file), join(target, "src", "kit", file));
  for (const type of types) copy(join(KIT, "sections", `${type}.tsx`), join(target, "src", "kit", "sections", `${type}.tsx`));
  put("src/kit/sections/index.ts", sectionIndex(types));

  put("package.json", `${JSON.stringify(runtimePackageJson(options.packageName, options.version), null, 2)}\n`);
  writeLockfile(join(target, "package-lock.json"), options.packageName, options.version);
  put("tsconfig.json", `${JSON.stringify(TSCONFIG, null, 2)}\n`);
  put(".gitignore", "node_modules/\ndist/\n.env\n");
  put(".dockerignore", "node_modules\ndist\n");
  put(".nvmrc", "24\n");
  put("scripts/build.ts", BUILD_SCRIPT);
  put("scripts/preview.ts", PREVIEW_SCRIPT);
  put("tests/site.test.mjs", TEST_FILE);
  put("netlify.toml", NETLIFY);
  put("vercel.json", `${JSON.stringify(VERCEL, null, 2)}\n`);
  put("deploy/nginx.conf", NGINX);
  put("Dockerfile", DOCKERFILE);

  put("content/site.json", `${JSON.stringify(site, null, 2)}\n`);
  const css = join(siteDir, "custom", "custom.css");
  put("custom/custom.css", existsSync(css) ? readFileSync(css, "utf8") : "");
  // Only referenced images are shipped; unused uploads stay with the agency.
  const assetFiles = [...new Set(Object.values(site.assets).flatMap((a) => [a.src, ...a.variants.map((v) => v.src)]))];
  for (const file of assetFiles) copy(join(siteDir, "public", file), join(target, "public", file));
  cpSync(join(siteDir, "public", "fonts"), join(target, "public", "fonts"), { recursive: true });
  return { components: types.map((t) => `${t} ${registry[t]?.version}`), assetFiles };
}
