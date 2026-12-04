import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { importList, parseCsv } from "@uwe/engine/importers";
import { parseInput } from "@uwe/engine/input";
import * as projects from "@uwe/engine/project";
import { assertModulesAvailable, componentCatalogue, loadIndustries, loadModules, loadTemplates, type ModuleDef, resolveModules } from "@uwe/engine/registries";
import { scanTree } from "@uwe/quality-engine/scan";
import { parseSite } from "@uwe/site-kit/schema";
import { contrastRatio, withBrandColors } from "@uwe/site-kit/theme";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { formatList, formatMenu, fromText, parseList, parseMenu } from "../apps/agency-dashboard/web/form";
import { fullInput, minimalInput, tempData } from "./helpers";

let data: ReturnType<typeof tempData>;
beforeAll(() => {
  data = tempData();
});
afterAll(() => data.cleanup());

const read = (id: string, file: string) => readFileSync(join(projects.previewDir(id), file), "utf8");

describe("registries", () => {
  it("has at least 12 templates and 50 industries with valid references", () => {
    const templates = loadTemplates();
    const industries = loadIndustries();
    const modules = new Set(loadModules().map((m) => m.id));
    const components = new Map(componentCatalogue().map((c) => [c.type, c.variants]));
    expect(templates.length).toBeGreaterThanOrEqual(12);
    expect(industries.length).toBeGreaterThanOrEqual(50);
    for (const i of industries) {
      for (const t of i.templates) expect(templates.map((x) => x.id)).toContain(t);
      for (const m of i.modules) expect(modules).toContain(m);
    }
    for (const t of templates) for (const s of t.pages.flatMap((p) => p.sections)) expect(components.get(s.type), `${t.id} ${s.type}`).toContain(s.variant);
  });

  it("resolves module dependencies and refuses unbuilt or circular ones", () => {
    const ids = resolveModules(["appointment-booking"]).map((m) => m.id);
    expect(ids.indexOf("staff-management")).toBeLessThan(ids.indexOf("appointment-booking"));
    expect(() => assertModulesAvailable(resolveModules(["appointment-booking"]))).toThrow(/not built yet/);
    expect(() => resolveModules(["nope"])).toThrow(/Unknown module/);
    const loop = (id: string, dep: string) => ({ id, dependencies: [dep] }) as ModuleDef;
    expect(() => resolveModules(["a"], [loop("a", "b"), loop("b", "a")])).toThrow(/Circular/);
  });
});

describe("generation", () => {
  it("never invents missing business facts", async () => {
    const { id } = projects.createProject(minimalInput);
    await projects.generate(id);
    const site = projects.getSite(id);
    expect(site.business.phone).toBe("");
    expect(site.business.email).toBe("");
    expect(site.content.testimonials).toEqual([]);
    projects.buildPreview(id);
    const home = read(id, "index.html");
    expect(home).toContain("data-placeholder");
    expect(home).not.toContain("What people say");
    expect(site.pages.some((p) => p.id === "gallery")).toBe(false);
  });

  it("escapes customer text and refuses script links", async () => {
    const { id } = projects.createProject({ ...fullInput, businessName: '<script>alert("x")</script>' });
    await projects.generate(id);
    projects.buildPreview(id);
    expect(read(id, "index.html")).not.toContain('<script>alert("x")');
    const site = projects.getSite(id);
    expect(() => parseSite({ ...site, business: { ...site.business, mapUrl: "javascript:alert(1)" } })).toThrow(/http/);
    expect(() => parseSite({ ...site, pages: site.pages.filter((p) => p.slug !== "") })).toThrow(/home page/);
  });

  it("creates a Hindi version with language links", async () => {
    const { id } = projects.createProject({ ...fullInput, languages: ["en", "hi"], tagline: { en: "Hello", hi: "नमस्ते" } });
    await projects.generate(id);
    projects.buildPreview(id);
    expect(read(id, "hi/index.html")).toContain('<html lang="hi">');
    expect(read(id, "hi/index.html")).toContain("नमस्ते");
    expect(read(id, "index.html")).toContain('hrefLang="hi"');
  });

  it("refuses website modes that do not exist yet", async () => {
    const { id } = projects.createProject({ ...fullInput, mode: "ecommerce" });
    await expect(projects.generate(id)).rejects.toThrow(/not built yet/);
  });

  it("keeps brand colours readable", () => {
    const theme = withBrandColors(loadTemplates()[0]!.theme, { primary: "#8a8a8a" });
    expect(contrastRatio(theme.colors.primary, theme.colors.onPrimary)).toBeGreaterThanOrEqual(4.5);
  });
});

describe("projects", () => {
  it("keeps image references inside the project folder", () => {
    expect(() => parseInput({ ...minimalInput, logo: "../CLIENT-0001/originals/x.png" })).toThrow(/plain file name/);
    const { id } = projects.createProject(minimalInput);
    const saved = projects.addUpload(id, "../../evil.png", new Uint8Array([1]));
    expect(saved).toBe("evil.png");
    expect(() => projects.addUpload(id, "run.exe", new Uint8Array([1]))).toThrow(/image/);
    expect(() => projects.getProject("../..")).toThrow(/Invalid project id/);
  });

  it("does not silently overwrite manual edits or custom CSS", async () => {
    const { id } = projects.createProject(fullInput);
    await projects.generate(id);
    const css = join(projects.siteDir(id), "custom", "custom.css");
    writeFileSync(css, ".mine{color:red}");
    const site = projects.getSite(id);
    site.business.tagline = "Edited by hand";
    projects.saveSite(id, site);
    await expect(projects.generate(id)).rejects.toThrow(projects.ConflictError);
    await projects.generate(id, { overwrite: true });
    expect(readFileSync(css, "utf8")).toBe(".mine{color:red}");
    const edited = projects.listVersions(id).find((v) => v.includes("before-generate")) as string;
    projects.restoreVersion(id, edited);
    expect(projects.getSite(id).business.tagline).toBe("Edited by hand");
  });

  it("requires a quality check before approval", async () => {
    const { id } = projects.createProject(fullInput);
    await projects.generate(id);
    expect(() => projects.approve(id, "Tester")).toThrow(/quality check/);
  });

  it("backs up and restores", () => {
    const { id } = projects.createProject(fullInput);
    projects.backupProject(id);
    const backup = projects.listBackups(id)[0] as string;
    projects.updateInput(id, { ...fullInput, businessName: "Changed" });
    projects.restoreBackup(id, backup);
    expect(projects.getProject(id).businessName).toBe("Test Traders");
  });
});

describe("exported kit", () => {
  // An export copies only the sections a website uses, so the core must not depend on any one of them.
  it("has core files that import no single section", () => {
    for (const file of ["schema.ts", "i18n.ts", "theme.ts", "context.ts", "parts.tsx", "layout.tsx", "base-css.ts", "seo.ts", "render.tsx", "node/build.ts", "node/serve.ts"]) {
      const source = readFileSync(join(import.meta.dirname, "..", "packages", "site-kit", "src", file), "utf8");
      expect(source, file).not.toMatch(/from "\.{1,2}\/sections\/(?!index)/);
    }
  });
});

describe("imports and scans", () => {
  it("takes how many a room is for and what is included, from the wizard box and from CSV", () => {
    const [room] = parseList("services", "Sample room | Sample | 000 | per night | | | Up to 2 | One; Two // एक; दो");
    expect(room).toMatchObject({ capacity: "Up to 2", features: { en: "One\nTwo", hi: "एक\nदो" } });
    expect(parseList("services", formatList("services", [room]))).toEqual([room]);
    expect(importList("services", "name,capacity,features,features_hi\nSample room,Up to 2,One; Two,एक; दो")).toEqual([{ name: "Sample room", capacity: "Up to 2", features: { en: "One\nTwo", hi: "एक\nदो" } }]);
  });

  it("takes listings from the wizard box and CSV, understanding the usual words", () => {
    const [flat] = parseList("properties", "Sample flat // नमूना फ़्लैट | For Sale | Flat | Sample Nagar | 000 | 000 sq ft | 2 BHK | under construction | Short | One; Two | SAMPLE-1 | flat.jpg");
    expect(flat).toMatchObject({ name: { en: "Sample flat", hi: "नमूना फ़्लैट" }, purpose: "For Sale", type: "Flat", status: "under construction", registration: "SAMPLE-1", image: "flat.jpg" });
    expect(parseList("properties", formatList("properties", [flat]))).toEqual([flat]);
    const csv = importList("properties", "name,purpose,type,status,features\nSample plot,for rent,land,coming soon,One; Two");
    const { properties } = parseInput({ ...fullInput, properties: [flat, ...csv, { name: "Bare" }] });
    expect(properties.map((p) => [p.purpose, p.type, p.status])).toEqual([["sale", "apartment", "construction"], ["rent", "plot", "upcoming"], ["", "", ""]]);
    expect(properties[1]?.features).toBe("One\nTwo");
    expect(() => parseInput({ ...fullInput, properties: [{ name: "Bad", type: "castle" }] })).toThrow(/type/);
  });

  it("takes pieces of work with further pictures and a video link, from the wizard box and CSV", () => {
    const [work] = parseList("works", "Sample piece // नमूना काम | Weddings | 2000 | Sample Nagar | Short | cover.jpg | one.jpg; two.jpg | https://example.com/film");
    expect(work).toMatchObject({ name: { en: "Sample piece", hi: "नमूना काम" }, image: "cover.jpg", photos: ["one.jpg", "two.jpg"], video: "https://example.com/film" });
    expect(parseList("works", formatList("works", [work]))).toEqual([work]);
    // What the box cannot show is kept.
    expect(parseList("works", formatList("works", [work]), [{ ...work, description: "Long" }])[0].description).toBe("Long");
    const csv = importList("works", "name,category,video\nSample film,Films,https://example.com/two");
    const { works } = parseInput({ ...fullInput, works: [work, ...csv, { name: "Bare" }] });
    expect(works.map((w) => w.photos.length)).toEqual([2, 0, 0]);
    expect(() => parseInput({ ...fullInput, works: [{ name: "Bad", video: "javascript:alert(1)" }] })).toThrow(/video/);
  });

  it("takes the areas a business serves from the wizard box", () => {
    const typed = parseList("areas", "Sample Nagar // सैंपल नगर | Sample note\nDemo Vihar");
    expect(typed[0]).toMatchObject({ name: { en: "Sample Nagar", hi: "सैंपल नगर" }, note: "Sample note" });
    expect(parseList("areas", formatList("areas", typed))).toEqual(typed);
    expect(parseInput({ ...fullInput, areas: typed }).areas.map((a) => a.note)).toEqual(["Sample note", ""]);
    expect(() => parseInput({ ...fullInput, areas: [{ note: "No name" }] })).toThrow(/areas/);
  });

  it("takes the documents of a service, from the wizard box and CSV", () => {
    const typed = parseList("services", "Sample filing | Short | ₹00 | | | | | | Sample paper one; Sample paper two");
    expect(typed[0].documents).toBe("Sample paper one\nSample paper two");
    expect(formatList("services", typed)).toContain("Sample paper one; Sample paper two");
    const imported = importList("services", "name,documents\nSample filing,One; Two\n");
    expect(imported[0]).toEqual({ name: "Sample filing", documents: "One\nTwo" });
    // Lines typed before this column existed still mean the same.
    expect(parseList("services", "Sample filing | Short | ₹00")[0].documents).toBe("");
  });

  it("takes what a shop says about a product, from the wizard box and CSV", () => {
    const [saree] = parseList("products", "Sample saree // नमूना साड़ी | Short | 000 | Silk | saree.jpg | In stock | Red; blue | S-1 | One; Two");
    expect(saree).toMatchObject({ category: "Silk", image: "saree.jpg", availability: "In stock", code: "S-1", features: "One\nTwo" });
    expect(parseList("products", formatList("products", [saree]))).toEqual([saree]);
    // The short lines typed before these columns existed still mean the same.
    expect(parseList("products", "Sample | Short | 000 | Silk")[0]).toMatchObject({ name: "Sample", category: "Silk", availability: "", code: "" });
    const csv = importList("products", "name,availability,options,code,features\nSample lamp,sold out,Two sizes,L-1,One; Two");
    const { products } = parseInput({ ...fullInput, products: [saree, ...csv, { name: "Bare" }] });
    expect(products.map((p) => p.availability)).toEqual(["available", "out", ""]);
    expect(products[1]).toMatchObject({ options: "Two sizes", code: "L-1", features: "One\nTwo" });
    expect(() => parseInput({ ...fullInput, products: [{ name: "Bad", availability: "maybe" }] })).toThrow(/availability/);
  });

  it("reads CSV with quotes and Hindi columns", () => {
    expect(parseCsv('name,summary\n"A, B","say ""hi"""')).toEqual([{ name: "A, B", summary: 'say "hi"' }]);
    expect(importList("services", "name,name_hi\nTea,चाय")).toEqual([{ name: { en: "Tea", hi: "चाय" } }]);
    expect(() => importList("services", "title\nTea")).toThrow(/name/);
  });

  it("converts wizard text boxes", () => {
    expect(parseList("services", "Tea // चाय | Hot")[0]).toMatchObject({ name: { en: "Tea", hi: "चाय" }, summary: "Hot", image: "" });
    const [plan] = parseList("plans", "Monthly | ₹000 | per month | | One; Two // एक; दो");
    expect(plan.features).toEqual({ en: "One\nTwo", hi: "एक\nदो" });
    expect(formatList("plans", [plan])).toBe("Monthly | ₹000 | per month |  | One; Two // एक; दो");
    expect(parseMenu("# Drinks\nTea | ₹20")[0].items).toHaveLength(1);
    expect(fromText({ en: "a", hi: "b" })).toBe("a // b");
  });

  it("keeps food marks of a typed menu and refuses unknown ones", () => {
    const menu = parseMenu("# Mains\nSample dish | ₹000 | | Non-veg\nSample bread | ₹00");
    expect(menu[0].items.map((i: { diet: string }) => i.diet)).toEqual(["nonveg", ""]);
    expect(formatMenu(menu)).toBe("# Mains\nSample dish | ₹000 |  | non-veg\nSample bread | ₹00");
    expect(() => parseInput({ ...fullInput, menu: parseMenu("# Mains\nSample dish | | | halal") })).toThrow(/diet/);
  });

  it("detects secrets and local paths", () => {
    const dir = join(data.dir, "scan");
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "a.ts"), `const k = "AKIA${"ABCDEFGHIJKLMNOP"}"; const p = "C:\\\\Users\\\\me";`);
    const result = scanTree(dir);
    expect(result.secrets).toHaveLength(1);
    expect(result.localPaths).toHaveLength(1);
  });
});
