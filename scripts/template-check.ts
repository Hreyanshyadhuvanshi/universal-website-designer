/**
 * Generates every template with fictional sample content in a temporary data folder,
 * runs the full quality check on each and stores a preview image per template.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { launchBrowser } from "../packages/quality-engine/src/browser";
import { ENGINE_ROOT } from "@uwe/engine/paths";
import { createProject, generate, originalsDir, previewDir, updateInput, getInput } from "@uwe/engine/project";
import { loadTemplates } from "@uwe/engine/registries";
import { runQc } from "@uwe/quality-engine";
import { startStaticServer } from "@uwe/site-kit/node/serve";
import { sampleArt, sampleInput } from "./sample";

const work = mkdtempSync(join(tmpdir(), "uwe-templates-"));
process.env.UWE_DATA_DIR = work;
const previews = join(ENGINE_ROOT, "templates", "previews");
mkdirSync(previews, { recursive: true });
const only = process.argv[2];
let failures = 0;
try {
  for (const template of loadTemplates().filter((t) => !only || t.id === only)) {
    const record = createProject(sampleInput(template));
    const art = sampleArt(template);
    for (const [name, svg] of art) writeFileSync(join(originalsDir(record.id), name), svg);
    const input = getInput(record.id);
    const products = input.products.map((p, i) => (art.some(([name]) => name === `product-${i + 1}.svg`) ? { ...p, image: `product-${i + 1}.svg` } : p));
    const team = input.team.map((m, i) => (art.some(([name]) => name === `team-${i + 1}.svg`) ? { ...m, image: `team-${i + 1}.svg` } : m));
    updateInput(record.id, { ...input, products, team, heroImage: "hero.svg", aboutImage: "about.svg", gallery: art.map(([name]) => name).filter((name) => name.startsWith("work-")).map((image, i) => ({ image, caption: `Sample artwork ${i + 1}` })) });
    await generate(record.id);
    const report = await runQc(record.id);
    const problems = report.checks.filter((c) => c.result === "FAIL" || (c.result === "WARNING" && c.area !== "Content"));
    if (!report.deliveryReady) failures++;
    console.log(`${template.id.padEnd(18)} ${report.deliveryReady ? "ok  " : "FAIL"} ${report.counts.PASS} pass, ${report.counts.WARNING} warning, ${report.counts.FAIL} fail`);
    for (const p of problems) console.log(`    ${p.result} ${p.name}: ${p.detail}`);
    const browser = await launchBrowser();
    const { server, url } = await startStaticServer(previewDir(record.id));
    if (browser) {
      const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
      await page.goto(url, { waitUntil: "networkidle" });
      await page.screenshot({ path: join(previews, `${template.id}.jpg`), type: "jpeg", quality: 72 });
      await browser.close();
    }
    server.close();
  }
} finally {
  rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
}
process.exitCode = failures ? 2 : 0;
