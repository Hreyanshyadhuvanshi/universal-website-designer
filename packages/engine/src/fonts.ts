/** Copies the chosen open-source fonts into the website so it never depends on a font CDN. */
import { copyFileSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import type { SiteConfig } from "@uwe/site-kit/schema";
import { FONTS } from "@uwe/site-kit/theme";
import { ENGINE_ROOT, writeFileAtomic } from "./paths";

interface FontSource {
  pkg: string;
  family: string;
  subsets: string[];
  style: "normal" | "italic";
}

export function fontSources(site: Pick<SiteConfig, "theme" | "locales">): FontSource[] {
  const ids = [...new Set([site.theme.fonts.heading, site.theme.fonts.body])];
  const latin = (id: (typeof ids)[number], style: FontSource["style"]): FontSource => ({ pkg: id, family: FONTS[id].family, subsets: ["latin", "latin-ext"], style });
  const sources: FontSource[] = ids.map((id) => latin(id, "normal"));
  if (site.theme.fonts.accent) sources.push(latin(site.theme.fonts.accent, "italic"));
  // Devanagari covers Hindi text and is downloaded by browsers only when needed.
  sources.push({ pkg: "noto-sans-devanagari", family: "Noto Sans Devanagari Variable", subsets: ["devanagari"], style: "normal" });
  return sources;
}

export function installFonts(site: Pick<SiteConfig, "theme" | "locales">, publicDir: string): string[] {
  const target = join(publicDir, "fonts");
  rmSync(target, { recursive: true, force: true });
  mkdirSync(target, { recursive: true });
  const css: string[] = [];
  const families: string[] = [];
  for (const source of fontSources(site)) {
    const root = join(ENGINE_ROOT, "node_modules", "@fontsource-variable", source.pkg);
    const sheet = readFileSync(join(root, source.style === "italic" ? "wght-italic.css" : "wght.css"), "utf8");
    for (const subset of source.subsets) {
      const file = `${source.pkg}-${subset}-wght-${source.style}.woff2`;
      const block = sheet.match(/@font-face\s*\{[^}]*\}/g)?.find((b) => b.includes(`/${file}`));
      if (!block) throw new Error(`Font subset ${file} was not found`);
      copyFileSync(join(root, "files", file), join(target, file));
      css.push(block.replace(/url\([^)]*\)\s*format\([^)]*\)/, `url(./${file}) format('woff2')`));
    }
    copyFileSync(join(root, "LICENSE"), join(target, `${source.pkg}.LICENSE.txt`));
    if (!families.includes(source.family)) families.push(source.family);
  }
  writeFileAtomic(join(target, "fonts.css"), `${css.join("\n")}\n`);
  return families;
}
