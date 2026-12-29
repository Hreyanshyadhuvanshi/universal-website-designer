/** Quality control for a generated project. */
import { rmSync } from "node:fs";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { projectDir, writeFileAtomic, writeJson } from "@uwe/engine/paths";
import { installFonts } from "@uwe/engine/fonts";
import { buildPreview, evidenceFingerprint, getProject, getSite, logEvent, previewDir, saveRecord, siteDir, siteFingerprint } from "@uwe/engine/project";
import { getIndustry } from "@uwe/engine/registries";
import { directionOf, hasInterface, isUntranslated, LOCALE_NAMES, type UiKey, ui } from "@uwe/site-kit/i18n";
import type { SiteConfig } from "@uwe/site-kit/schema";
import { contrastRatio } from "@uwe/site-kit/theme";
import { browserChecks } from "./browser";
import { dynamicChecks } from "./dynamic";
import { brokenLinks, pageFacts } from "./html";
import { type Check, gapSections, reportMarkdown, summarise } from "./report";
import { describe, scanTree } from "./scan";

export * from "./report";
export { scanTree } from "./scan";

/** Every localised text in the configuration, for translation coverage. */
export function untranslated(site: SiteConfig): string[] {
  const missing: string[] = [];
  const others = site.locales.list.filter((l) => l !== site.locales.default);
  const textKeys = new Set(["tagline", "description", "address", "days", "time", "name", "summary", "price", "duration", "category", "role", "bio", "q", "a", "quote", "caption", "title", "text", "navLabel", "eyebrow", "label", "note"]);
  const walk = (node: unknown, path: string, key: string) => {
    if (textKeys.has(key) && (typeof node === "string" || (node && typeof node === "object" && !Array.isArray(node) && Object.keys(node).every((k) => /^[a-z]{2}$/.test(k))))) {
      // Prices, numbers and the business name are usually identical in every language.
      const sample = typeof node === "string" ? node : Object.values(node as Record<string, string>).join("");
      if (path !== "business.name" && /\p{L}{3}/u.test(sample)) for (const l of others) if (isUntranslated(node as string, l, site.locales.default)) missing.push(`${path} (${l})`);
      return;
    }
    if (Array.isArray(node)) for (const [i, v] of node.entries()) walk(v, `${path}[${i}]`, key);
    else if (node && typeof node === "object") for (const [k, v] of Object.entries(node)) walk(v, path ? `${path}.${k}` : k, k);
  };
  walk({ business: site.business, content: site.content, pages: site.pages, header: site.header, footer: site.footer }, "", "");
  return missing;
}

export async function runQc(id: string) {
  const started = Date.now();
  const record = getProject(id);
  const site = getSite(id);
  const checks: Check[] = [];
  const add = (area: Check["area"], name: string, problems: string[], critical: boolean, ok: string) =>
    checks.push({ area, name, critical, result: problems.length ? (critical ? "FAIL" : "WARNING") : "PASS", detail: problems.length ? `${problems.length}: ${[...new Set(problems)].slice(0, 8).join("; ")}` : ok });

  checks.push({ area: "Technical", name: "Website configuration matches the schema", result: "PASS", critical: true, detail: "validated" });
  const qcDir = join(projectDir(id), "qc");
  installFonts(site, join(siteDir(id), "public"));
  // What is checked is this version. A change from here on makes the result stale.
  const checked = siteFingerprint(id);
  rmSync(qcDir, { recursive: true, force: true });
  let screenshots: string[] = [];
  /** What to ask the customer for, and the pages that show the gap */
  let needed: { item: string; pages: string[] }[] = [];
  let measured: Record<string, number> = {};
  try {
    const buildStarted = Date.now();
    const result = buildPreview(id);
    measured.buildMs = Date.now() - buildStarted;
    const out = previewDir(id);
    checks.push({ area: "Technical", name: "Production build", result: "PASS", critical: true, detail: `${result.pages.length} pages in ${measured.buildMs} ms` });

    const htmlFiles = [...result.pages.map((p) => p.file), "404.html"];
    add("Functional", "Internal links and referenced files exist", brokenLinks(out, htmlFiles, `/preview/${id}/`), true, `${htmlFiles.length} documents`);

    const facts = result.pages.map((p) => ({ page: `/${p.path}`, locale: p.locale, ...pageFacts(readFileSync(join(out, p.file), "utf8")) }));
    needed = [...new Set(facts.flatMap((f) => f.placeholders))].map((k) => ({
      item: ui("en", k as UiKey),
      pages: [...new Set(facts.filter((f) => f.placeholders.includes(k)).map((f) => f.page))],
    }));
    add("Content", "No missing information placeholders", facts.flatMap((f) => f.placeholders.map((k) => `${f.page}: ${k}`)), true, "all required information supplied");
    add("SEO", "Every page has a title, description and language", facts.filter((f) => !f.title || !f.description || !f.lang).map((f) => f.page), true, `${facts.length} pages`);
    const titles = facts.map((f) => `${f.locale}|${f.title}`);
    add("SEO", "Page titles are unique per language", titles.filter((t, i) => titles.indexOf(t) !== i), false, "unique");
    add("SEO", "One main heading (h1) per page", facts.filter((f) => f.h1 !== 1).map((f) => `${f.page} has ${f.h1}`), true, "exactly one");
    add("SEO", "Structured data is valid JSON", facts.filter((f) => f.badJsonLd).map((f) => f.page), true, "parsed");
    add("SEO", "Canonical URLs and sitemap", site.seo.siteUrl ? [] : ["website address (seo.siteUrl) is not set"], false, "present");
    add("Accessibility", "Every image has an alt attribute", facts.filter((f) => f.imagesWithoutAlt).map((f) => f.page), true, "present");
    const c = site.theme.colors;
    const pairs: [string, string, string][] = [["text on background", c.text, c.bg], ["text on surface", c.text, c.surface], ["button text on brand colour", c.onPrimary, c.primary]];
    add("Accessibility", "Theme colour contrast (4.5:1)", pairs.filter(([, a, b]) => contrastRatio(a, b) < 4.5).map(([n, a, b]) => `${n} ${contrastRatio(a, b).toFixed(2)}:1`), true, "passes");
    if (site.locales.list.length > 1) add("Content", "All texts have a translation", untranslated(site), false, "complete");
    else checks.push({ area: "Content", name: "All texts have a translation", result: "NOT APPLICABLE", critical: false, detail: "single language website" });
    add("Content", "Buttons and form messages exist in every language", site.locales.list.filter((l) => !hasInterface(l)).map((l) => `${LOCALE_NAMES[l] ?? l} (${l}) shows English buttons and messages`), false, "complete");
    const rtl = site.locales.list.filter((l) => directionOf(l) === "rtl");
    if (rtl.length) checks.push({ area: "Content", name: "Right-to-left languages look right", result: "NOT TESTED", critical: false, detail: `${rtl.join(", ")}: the page direction is set, but the layout was not checked in this language; look at every page` });

    const scan = scanTree(out, { skip: [] });
    add("Security", "No secrets in the built website", scan.secrets.map((f) => `${f.file}: ${f.what}`), true, `${scan.scanned} text files scanned`);
    checks.push({ area: "Security", name: "No local computer paths in the built website", result: scan.localPaths.length ? "FAIL" : "PASS", critical: true, detail: scan.localPaths.length ? describe(scan.localPaths) : "none found" });

    const browser = await browserChecks(out, result.pages, join(qcDir, "screenshots"));
    checks.push(...browser.checks);
    screenshots = browser.screenshots;
    measured = { ...measured, ...browser.metrics };

    if (site.server) {
      const server = await dynamicChecks(site, siteDir(id), join(qcDir, "screenshots"));
      checks.push(...server.checks);
      screenshots = [...screenshots, ...server.screenshots];
    }
  } catch (error) {
    checks.push({ area: "Technical", name: "Quality run completed", result: "FAIL", critical: true, detail: (error as Error).message });
  }

  checks.push(
    site.forms.endpoint
      ? { area: "Functional", name: "Enquiry form delivery", result: "NOT TESTED", critical: false, detail: "Submit a real test enquiry through the customer's form service before launch" }
      : { area: "Functional", name: "External form service", result: "NOT APPLICABLE", critical: false, detail: "no form service configured" },
  );
  // Bookings and the shop are checked in the real-browser flow above when the website has them; only what is absent is listed.
  const modules = site.server?.modules ?? [];
  const absent = site.server ? [] : ["Admin login and permissions", "Database migrations"];
  const missing = [modules.includes("appointment-booking") ? "" : "Booking", modules.includes("online-store") ? "" : "Cart, checkout and payments"].filter(Boolean);
  if (missing.length) absent.push(missing.join(", ").replace(/^Booking, Cart/, "Booking, cart"));
  for (const name of absent) {
    checks.push({ area: "Functional", name, result: "NOT APPLICABLE", critical: false, detail: site.server ? "not part of this website" : "static website" });
  }
  const notes = getIndustry(record.industryId).complianceNotes;
  if (notes.length) checks.push({ area: "Content", name: "Legal and professional compliance review", result: "NOT TESTED", critical: false, detail: notes.join(" ") });

  if (siteFingerprint(id) !== checked) checks.push({ area: "Technical", name: "Nothing changed during the quality check", result: "FAIL", critical: true, detail: "The website was changed while it was being checked. Run the check again." });
  const summary = summarise(checks);
  const durationMs = Date.now() - started;
  const gaps = gapSections(checks, needed.map((n) => `${n.item} (${n.pages.join(", ")})`), record.templateId === "agency-studio");
  const report = { gaps, projectId: id, at: new Date().toISOString(), durationMs, measured, screenshots, needed, checks, ...summary };
  writeJson(join(qcDir, "report.json"), report);
  writeFileAtomic(join(qcDir, "QC_REPORT.md"), reportMarkdown(`Quality report — ${record.businessName} (${id})`, checks) + gaps.map((g) => `\n## ${g.title}\n\n${g.items.map((x) => `- ${x}`).join("\n") || "- none"}\n`).join(""));

  const fresh = getProject(id);
  fresh.qc = { at: report.at, siteHash: checked, evidenceHash: evidenceFingerprint(id), deliveryReady: summary.deliveryReady, counts: summary.counts };
  fresh.timings.qcMs = durationMs;
  fresh.status = !summary.deliveryReady ? "qc-failed" : fresh.approval?.siteHash === fresh.qc.siteHash ? "approved" : "qc-passed";
  logEvent(id, `quality check: ${summary.deliveryReady ? "passed" : "failed"}`);
  saveRecord(fresh);
  return report;
}
export type QcReport = Awaited<ReturnType<typeof runQc>>;
