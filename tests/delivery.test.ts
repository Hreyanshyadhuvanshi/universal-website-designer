/**
 * Full workflow including a real browser check, an approved delivery package and the
 * independent clean-folder install. Needs Chrome or Edge and the npm cache or registry.
 */
import { appendFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { exportProject } from "@uwe/export-engine";
import * as projects from "@uwe/engine/project";
import { runQc } from "@uwe/quality-engine";
import { ui } from "@uwe/site-kit/i18n";
import { unzipSync } from "fflate";
import { afterAll, beforeAll, expect, it } from "vitest";
import { createDashboard } from "../apps/agency-dashboard/server/app";
import { fullInput, tempData } from "./helpers";

let data: ReturnType<typeof tempData>;
beforeAll(() => {
  data = tempData();
});
afterAll(() => data.cleanup());

it("blocks delivery while information is missing", async () => {
  const { id } = projects.createProject({ ...fullInput, phone: "" });
  await projects.generate(id);
  const report = await runQc(id);
  expect(report.deliveryReady).toBe(false);
  expect(report.needed.map((n) => n.item)).toContain(ui("en", "addPhone"));
  expect(() => projects.approve(id, "Tester")).toThrow(/Critical/);
  await expect(exportProject(id)).rejects.toThrow(/Critical/);
}, 120_000);

it("delivers an approved, independent website containing only what it needs", async () => {
  const other = projects.createProject({ ...fullInput, businessName: "Other Secret Customer" });
  const { id } = projects.createProject(fullInput);
  await projects.generate(id);
  const report = await runQc(id);
  expect(report.blockers).toEqual([]);
  await expect(exportProject(id)).rejects.toThrow(/approve/);
  projects.approve(id, "Automated test");
  const result = await exportProject(id);
  expect(result.checks.filter((c) => c.result !== "PASS")).toEqual([]);
  expect(result.verified).toBe(true);

  const zip = unzipSync(readFileSync(result.zip));
  const names = Object.keys(zip);
  const root = names[0]!.split("/")[0]!;
  for (const file of ["README.md", "QC_REPORT.md", "LICENSE_NOTICES.md", ".env.example", "website-source/package-lock.json", "screenshots/desktop.png"]) {
    expect(names).toContain(`${root}/${file}`);
  }
  expect(names.some((n) => n.includes("node_modules"))).toBe(false);
  expect(names.some((n) => n.endsWith("sections/menu.tsx"))).toBe(false);
  const text = names.map((n) => Buffer.from(zip[n]!).toString("utf8")).join("");
  expect(text).not.toContain("Other Secret Customer");
  expect(text).not.toContain(other.id);
  expect(projects.getProject(id).status).toBe("exported");

  // Once the website changes, the old package is marked and nothing can be recorded as delivered.
  const file = projects.getProject(id).exports.at(-1)!.file;
  const name = file.split("/")[1]!;
  const dashboard = createDashboard();
  await new Promise<void>((done) => dashboard.listen(0, "127.0.0.1", done));
  const url = `http://127.0.0.1:${(dashboard.address() as { port: number }).port}/download/${file}`;
  const downloadName = async () => {
    const response = await fetch(url);
    await response.arrayBuffer();
    return response.headers.get("content-disposition");
  };
  expect(await downloadName()).toBe(`attachment; filename="${name}"`);
  expect(projects.markDelivery(id, { delivered: true }).status).toBe("delivered");
  appendFileSync(join(projects.siteDir(id), "custom", "custom.css"), "body{}");
  expect(() => projects.markDelivery(id, { delivered: true })).toThrow(/currently approved/);
  expect(() => projects.markDelivery(id, { publishedUrl: "https://example.test" })).toThrow(/currently approved/);
  expect(await downloadName()).toBe(`attachment; filename="OUTDATED-${name}"`);
  dashboard.closeAllConnections();
  dashboard.close();
}, 240_000);
