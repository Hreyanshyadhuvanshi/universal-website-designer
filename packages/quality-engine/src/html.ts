/** Checks that need only the built files. */
import { existsSync, readFileSync, statSync } from "node:fs";
import { join, posix } from "node:path";

const attr = (html: string, pattern: RegExp) => [...html.matchAll(pattern)].map((m) => m[1] as string);

export function internalReferences(html: string): string[] {
  const plain = [...attr(html, /<(?:a|link|img|source)\b[^>]*?\s(?:href|src)="([^"]*)"/g), ...attr(html, /\ssrcSet="([^"]*)"/gi).flatMap((set) => set.split(",").map((s) => s.trim().split(/\s+/)[0] as string))];
  return plain.filter((u) => u && !/^(https?:|mailto:|tel:|data:|#)/i.test(u));
}

export function brokenLinks(outDir: string, htmlFiles: string[], basePath: string): string[] {
  const broken = new Set<string>();
  for (const file of htmlFiles) {
    const html = readFileSync(join(outDir, file), "utf8");
    for (const ref of internalReferences(html)) {
      const clean = ref.split(/[?#]/)[0] as string;
      const resolved = clean.startsWith("/")
        ? clean.startsWith(basePath)
          ? clean.slice(basePath.length)
          : clean.slice(1)
        : posix.join(posix.dirname(file), clean);
      const normal = resolved === "." || resolved === "./" ? "" : resolved;
      if (normal.startsWith("..")) {
        broken.add(`${file} → ${ref}`);
        continue;
      }
      let target = join(outDir, normal);
      if (existsSync(target) && statSync(target).isDirectory()) target = join(target, "index.html");
      if (!existsSync(target)) broken.add(`${file} → ${ref}`);
    }
  }
  return [...broken];
}

export function pageFacts(html: string) {
  return {
    lang: /<html lang="([a-z-]+)"/.exec(html)?.[1] ?? "",
    title: /<title>([^<]*)<\/title>/.exec(html)?.[1] ?? "",
    description: /<meta name="description" content="([^"]*)"/.exec(html)?.[1] ?? "",
    canonical: /<link rel="canonical" href="([^"]*)"/.exec(html)?.[1] ?? "",
    h1: (html.match(/<h1[\s>]/g) ?? []).length,
    placeholders: attr(html, /data-placeholder="([^"]*)"/g),
    imagesWithoutAlt: (html.match(/<img\b(?![^>]*\salt=)[^>]*>/g) ?? []).length,
    badJsonLd: attr(html, /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g).filter((block) => {
      try {
        JSON.parse(block);
        return false;
      } catch {
        return true;
      }
    }).length,
  };
}
