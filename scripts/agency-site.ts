/**
 * Builds the agency's own website: every demo as a static website with fictional content, a picture
 * of each, then the agency project with the demos inside its public/demo/ folder.
 * The agency's own facts are in agency/config.json.
 *   npx tsx scripts/agency-site.ts
 */
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { launchBrowser } from "../packages/quality-engine/src/browser";
import { readJson } from "@uwe/engine/paths";
import { createProject, generate, importFiles, listProjects, originalsDir, siteDir, updateInput } from "@uwe/engine/project";
import { loadTemplates } from "@uwe/engine/registries";
import { buildSite } from "@uwe/site-kit/node/build";
import { startStaticServer } from "@uwe/site-kit/node/serve";
import { registry } from "@uwe/site-kit/sections/index";
import { AGENCY, DEMOS, MISSING } from "./agency-content";
import { paletteSkin, PALETTES } from "../packages/site-kit/src/sections/leadform";
import { parseSite } from "@uwe/site-kit/schema";
import { sampleArt, sampleInput } from "./sample";

const work = mkdtempSync(join(tmpdir(), "uwe-agency-"));
const staging = join(work, "staging");
const real = process.env.UWE_DATA_DIR;
mkdirSync(staging, { recursive: true });

try {
  process.env.UWE_DATA_DIR = join(work, "data");
  const browser = await launchBrowser();
  if (!browser) throw new Error("Chrome or Edge is needed to take the pictures of the demos.");
  for (const demo of DEMOS.filter((d) => d.template)) {
    const template = loadTemplates().find((t) => t.id === demo.template)!;
    const record = createProject({ ...sampleInput(template), ...demo.input, siteUrl: "" });
    const art = sampleArt(template);
    for (const [name, svg] of art) writeFileSync(join(originalsDir(record.id), name), svg);
    const has = (name: string) => art.some(([n]) => n === name);
    const input = readJson<{ products: { image?: string }[]; team: { image?: string }[] }>(join(originalsDir(record.id), "..", "input.json"));
    updateInput(record.id, {
      ...input,
      products: input.products.map((p, i) => (has(`product-${i + 1}.svg`) ? { ...p, image: `product-${i + 1}.svg` } : p)),
      team: input.team.map((m, i) => (has(`team-${i + 1}.svg`) ? { ...m, image: `team-${i + 1}.svg` } : m)),
      heroImage: "hero.svg",
      aboutImage: "about.svg",
      gallery: [1, 2, 3].map((n) => ({ image: `work-${n}.svg`, caption: `Sample artwork ${n}` })),
    });
    await generate(record.id);
    const out = join(staging, demo.id);
    buildSite({ siteDir: siteDir(record.id), outDir: out, registry, noIndex: true });
    const { server, url } = await startStaticServer(out);
    const page = await browser.newPage({ viewport: { width: 1200, height: 1700 } });
    await page.goto(url, { waitUntil: "networkidle" });
    await page.screenshot({ path: join(staging, `${demo.id}.jpg`), type: "jpeg", quality: 80 });
    await page.close();
    // The same first screen in every colour palette, small, for the palette gallery.
    const theme = parseSite(readJson(join(siteDir(record.id), "content", "site.json"))).theme;
    const small = await browser.newPage({ viewport: { width: 1200, height: 1700 }, deviceScaleFactor: 0.5 });
    for (const palette of Object.keys(PALETTES)) {
      await small.route("**/assets/site.css", async (route) => {
        const response = await route.fetch();
        await route.fulfill({ response, body: (await response.text()) + paletteSkin(palette, theme) });
      });
      await small.goto(url, { waitUntil: "networkidle" });
      mkdirSync(join(staging, "_shots", palette), { recursive: true });
      await small.screenshot({ path: join(staging, "_shots", palette, `${demo.id}.jpg`), type: "jpeg", quality: 72 });
      await small.unroute("**/assets/site.css");
    }
    await small.close();
    server.close();
    rmSync(join(out, ".build-output"), { force: true });
    console.log(`demo ${demo.id}: built`);
  }
  await browser.close();

  if (real === undefined) delete process.env.UWE_DATA_DIR;
  else process.env.UWE_DATA_DIR = real;
  const data = {
    ...AGENCY,
    works: DEMOS.map((d) => ({ name: d.name, category: d.category, summary: d.summary, ...(d.template && { image: `${d.id}.jpg`, url: `demo/${d.id}/` }) })),
  };
  const existing = listProjects().find((p) => p.customerName === AGENCY.customerName && !p.archived);
  const record = existing ? updateInput(existing.id, importFiles(data, staging, originalsDir(existing.id))) : createProject(data, { importFrom: staging });
  await generate(record.id, { overwrite: true });
  const target = join(siteDir(record.id), "public", "demo");
  rmSync(target, { recursive: true, force: true });
  for (const folder of [...DEMOS.filter((d) => d.template).map((d) => d.id), "_shots"]) cpSync(join(staging, folder), join(target, folder), { recursive: true });
  console.log(`Agency website: ${record.id}`);
  console.log(`  npm run uwe -- preview ${record.id}`);
  if (MISSING.length) console.log(`Not yet in agency/config.json: ${MISSING.join(", ")}`);
} finally {
  if (existsSync(work)) rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
}
