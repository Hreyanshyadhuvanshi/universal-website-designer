/** Writes a rendered website to disk. */
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { SectionDef } from "../context";
import { type RenderResult, renderSite } from "../render";
import { parseSite } from "../schema";

export interface BuildInput {
  /** Folder holding content/site.json, custom/custom.css and public/ */
  siteDir: string;
  outDir: string;
  registry: Record<string, SectionDef>;
  basePath?: string;
  noIndex?: boolean;
}

const MARKER = ".build-output";

function prepareOutput(outDir: string): void {
  if (existsSync(outDir) && readdirSync(outDir).length > 0 && !existsSync(join(outDir, MARKER))) {
    throw new Error(`Refusing to overwrite "${outDir}": it is not empty and was not created by this build.`);
  }
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, MARKER), "Generated folder. It is deleted and recreated on every build.\n");
}

export function buildSite(input: BuildInput): RenderResult {
  const raw = JSON.parse(readFileSync(join(input.siteDir, "content", "site.json"), "utf8"));
  const site = parseSite(raw);
  const cssFile = join(input.siteDir, "custom", "custom.css");
  const customCss = existsSync(cssFile) ? readFileSync(cssFile, "utf8") : "";
  const result = renderSite(site, { registry: input.registry, customCss, basePath: input.basePath, noIndex: input.noIndex });

  const publicDir = join(input.siteDir, "public");
  const missing = Object.values(site.assets)
    .flatMap((a) => [a.src, ...a.variants.map((v) => v.src)])
    .filter((src) => !existsSync(join(publicDir, src)));
  if (missing.length) throw new Error(`Missing asset files in public/: ${missing.join(", ")}`);

  prepareOutput(input.outDir);
  if (existsSync(publicDir)) cpSync(publicDir, input.outDir, { recursive: true });
  for (const [file, text] of Object.entries(result.files)) {
    const target = join(input.outDir, file);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, text, "utf8");
  }
  return result;
}
