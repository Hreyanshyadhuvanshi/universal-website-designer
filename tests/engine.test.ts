import sharp from "sharp";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { importList, parseCsv } from "@uwe/engine/importers";
import { fillPhrases, PHRASES } from "@uwe/engine/phrases";
import { parseInput } from "@uwe/engine/input";
import { checkLive } from "@uwe/engine/live";
import { setBackupPassword } from "@uwe/engine/lock";
import { ENGINE_ROOT, listFiles, projectDir, sha256 } from "@uwe/engine/paths";
import * as projects from "@uwe/engine/project";
import { assertModulesAvailable, componentCatalogue, getPack, loadIndustries, loadModules, loadTemplates, type ModuleDef, resolveModules } from "@uwe/engine/registries";
import { fetchBackup, fetchBackups, listCopies, newestCopy, openBackup, setServer } from "@uwe/engine/server-backups";
import { absentFeatures, gapSections } from "../packages/quality-engine/src/report";
import { packageDocuments } from "@uwe/export-engine/documents";
import { scanTree } from "@uwe/quality-engine/scan";
import { ownerNotice, templateBody } from "@uwe/site-kit/server/modules/notifications/owner";
import type { Notice, NoticeKind } from "@uwe/site-kit/server/contract";
import { SECTIONS } from "@uwe/site-kit/server/modules/content-editing/fields";
import { serverModules } from "@uwe/site-kit/server/modules/index";
import { actionWords } from "@uwe/site-kit/server/modules/customer-accounts/actions";
import { STAFF_ES } from "@uwe/site-kit/server/staff-es";
import { STAFF_FR } from "@uwe/site-kit/server/staff-fr";
import { STAFF_HI } from "@uwe/site-kit/server/staff-hi";
import { STAFF_LANGUAGE_NAMES, STAFF_LANGUAGES, staffPhrase, translateStaff } from "@uwe/site-kit/server/staff";
import { dateFormat } from "@uwe/site-kit/formats";
import { directionOf, hasInterface, interfaceKeys, LOCALE_NAMES, sentenceEnd, ui } from "@uwe/site-kit/i18n";
import { buildSite } from "@uwe/site-kit/node/build";
import { renderSite } from "../packages/site-kit/src/render";
import { registry } from "@uwe/site-kit/sections/index";
import { formatPrice, numberLocale, postalOk, postalRule } from "@uwe/site-kit/regions";
import { moneyAmount, parseSite } from "@uwe/site-kit/schema";
import { contrastRatio, fallbackFaces, themeCss, withBrandColors } from "@uwe/site-kit/theme";
import { strToU8, unzipSync, zipSync } from "fflate";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { formatBooking, formatList, formatMenu, fromText, listReplaced, parseBooking, parseList, parseMenu, parseSeats, formatSeats, parseTables, formatTables, parseRooms, formatRooms, parseStore, formatStore, setTextLanguages, toText } from "../apps/agency-dashboard/web/form";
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
    const ids = resolveModules(["staff-management"]).map((m) => m.id);
    expect(ids.indexOf("customer-accounts")).toBeLessThan(ids.indexOf("staff-management"));
    expect(() => assertModulesAvailable(resolveModules(["staff-management"]))).toThrow(/not built yet/);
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

  it("keeps a sample website out of search results, and only that", async () => {
    const { id } = projects.createProject(fullInput);
    await projects.generate(id);
    const pages = (noIndex?: boolean) => Object.entries(buildSite({ siteDir: projects.siteDir(id), outDir: join(data.dir, "sample-build"), registry, noIndex }).files).filter(([file]) => file.endsWith(".html"));
    const hidden = (all: [string, string][]) => all.filter(([, text]) => text.includes('<meta name="robots" content="noindex">')).map(([file]) => file);
    expect(hidden(pages())).toEqual(["404.html"]);
    expect(hidden(pages(true))).toEqual(pages().map(([file]) => file));
  });

  it("shows a team as a list while nobody has a photo, and in the design's own frames once somebody has", async () => {
    const { id } = projects.createProject({ ...fullInput, team: [{ name: "Sample Person" }, { name: "Second Person" }] });
    await projects.generate(id);
    const site = projects.getSite(id);
    const page = (variant: string, image?: string) => {
      const team = site.content.team.map((m, i) => (image && i === 0 ? { ...m, image } : m));
      const section = { ...site.pages.flatMap((x) => x.sections).find((x) => x.type === "team")!, variant };
      const changed = parseSite({ ...site, assets: { ...site.assets, person: { src: "assets/person.webp", width: 400, height: 500 } }, content: { ...site.content, team }, pages: site.pages.map((x, i) => (i ? x : { ...x, sections: [section] })) });
      return renderSite(changed, { registry }).files["index.html"]!.split("<main")[1]!;
    };
    for (const variant of ["cards", "portrait"]) {
      expect(page(variant)).toContain("team-rows");
      expect(page(variant, "person")).toContain(`team-${variant}`);
    }
    expect(page("lineup")).toContain("team-lineup");
  });

  it("tells the customer what the website really does", async () => {
    const { id } = projects.createProject(fullInput);
    await projects.generate(id);
    const site = parseSite(JSON.parse(readFileSync(join(projects.siteDir(id), "content", "site.json"), "utf8")));
    const documents = (...modules: string[]) => {
      const all = packageDocuments({ site: { ...site, server: { modules: ["customer-accounts", "enquiry-management", ...modules] } }, version: "1.0", draft: true, pageCount: 1, components: [] });
      return { guide: all["CUSTOMER_ADMIN_GUIDE.md"]!, limits: all["documentation/KNOWN_LIMITATIONS.md"]! };
    };
    const plain = documents("consultation-requests");
    const full = documents("consultation-requests", "notifications", "payments");
    expect(plain.guide).toContain("does **not** send you an email");
    expect(full.guide).toContain("the business gets an email for each new one");
    expect(full.guide).not.toMatch(/does \*\*not\*\* send you|website sends \*\*nothing/);
    expect(plain.limits).toContain("No online payment.");
    expect(full.limits).not.toMatch(/No online payment|send no notification|No password reset|no two-step|No legal pages/);
    for (const language of Object.values(STAFF_LANGUAGE_NAMES)) expect(full.limits).toContain({ English: "English", Español: "Spanish", Français: "French", हिन्दी: "Hindi" }[language] ?? language);
  });

  it("has a waiting font of the same width for every font a design names", () => {
    for (const { id, theme } of loadTemplates()) {
      const named = [...themeCss(theme).matchAll(/"([^"]+ Fallback)"/g)].map((m) => m[1]);
      const made = [...fallbackFaces(theme).matchAll(/font-family:"([^"]+)"/g)].map((m) => m[1]);
      expect(named.length, id).toBeGreaterThan(1);
      expect(new Set(made), id).toEqual(new Set(named));
    }
  });

  it("shows a shop floor that can be operated without scripts", async () => {
    const { id } = projects.createProject({ ...fullInput, industryId: "clothing-store", templateId: "boutique-runway", products: [1, 2, 3].map((n) => ({ name: `Sample piece ${n}`, image: n < 3 ? "piece.svg" : "" })) });
    writeFileSync(join(projects.originalsDir(id), "piece.svg"), '<svg xmlns="http://www.w3.org/2000/svg" width="60" height="140"><circle cx="30" cy="30" r="20"/></svg>');
    await projects.generate(id);
    projects.buildPreview(id);
    const home = read(id, "index.html");
    // Two of the three pieces have a picture: one choice for each on the ring and on the rail, the first one chosen.
    const radios = home.match(/<input[^>]*type="radio"[^>]*>/g) ?? [];
    expect(radios).toHaveLength(4);
    expect(radios.filter((r) => /checked/.test(r))).toHaveLength(2);
    expect(home).not.toMatch(/ style="|<script(?! type="application)/);
  });

  it("describes a gallery picture that is also the picture beside the introduction", async () => {
    const { id } = projects.createProject({ ...fullInput, gallery: [{ image: "room.svg", caption: "Our room" }], aboutImage: "room.svg" });
    writeFileSync(join(projects.originalsDir(id), "room.svg"), '<svg xmlns="http://www.w3.org/2000/svg" width="60" height="40"><rect width="60" height="40"/></svg>');
    await projects.generate(id);
    expect(Object.values(projects.getSite(id).assets).map((a) => a.alt)).toContain("Our room");
  });

  it("tells a story in full-screen scenes, with one main heading and the button on the last scene", async () => {
    const { id } = projects.createProject({ ...fullInput, industryId: "salon", templateId: "barber-story" });
    await projects.generate(id);
    projects.buildPreview(id);
    const home = read(id, "index.html");
    const story = home.slice(home.indexOf('class="section steps'), home.indexOf("</ol>"));
    expect(home.match(/<h1/g)).toHaveLength(1);
    expect(story).toContain("<h1");
    expect(story.match(/<li/g)).toHaveLength(4);
    expect(story.lastIndexOf("<li")).toBeLessThan(story.indexOf("appointment/"));
  });

  it("asks for an email address only when there is no phone number either", async () => {
    const pages = async (input: object) => {
      const { id } = projects.createProject({ ...fullInput, mode: "dynamic", ...input });
      await projects.generate(id);
      projects.buildPreview(id);
      return read(id, "contact/index.html") + read(id, "privacy/index.html");
    };
    expect(await pages({ email: "" })).not.toContain("data-placeholder");
    const bare = await pages({ email: "", phone: "", whatsapp: "" });
    expect(bare).toContain(ui("en", "addEmail"));
    expect(bare).toContain(ui("en", "addWhatsApp"));
    expect(bare).not.toContain("wa.me");
    expect(await pages({ whatsapp: "" })).not.toContain(ui("en", "addWhatsApp"));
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

  it("shows Call and WhatsApp buttons only for contacts the business gave", async () => {
    const full = projects.createProject(fullInput).id;
    await projects.generate(full);
    projects.buildPreview(full);
    const home = read(full, "index.html");
    expect(home).toContain('class="quick-call" href="tel:+910000000000"');
    expect(home).toContain('class="wa-float"');
    expect(home).not.toContain("quick-map");
    const bare = projects.createProject(minimalInput).id;
    await projects.generate(bare);
    projects.buildPreview(bare);
    expect(read(bare, "index.html")).not.toMatch(/quick-call|wa-float|class="quick"/);
  });

  it("narrows a long service list by the business's own headings, and only then", async () => {
    const many = (n: number, heading: (i: number) => string) => Array.from({ length: n }, (_, i) => ({ name: `Service ${i}`, summary: "A fictional service.", category: heading(i) }));
    const long = projects.createProject({ ...fullInput, services: many(6, (i) => (i % 2 ? "Hair" : "Skin")) }).id;
    await projects.generate(long);
    projects.buildPreview(long);
    const html = read(long, "services/index.html");
    expect(html).toContain('class="finder"');
    expect(html).toContain("sv-item is-cat0");
    expect(html).toContain("sv-item is-cat1");
    const css = readFileSync(join(projects.previewDir(long), "assets", readdirSync(join(projects.previewDir(long), "assets")).find((f) => f.endsWith(".css")) as string), "utf8");
    expect(css).toContain(".services:has(.f-cat1:checked) .sv-item:not(.is-cat1){display:none}");
    for (const [name, list] of [["short", many(3, (i) => (i % 2 ? "Hair" : "Skin"))], ["one heading", many(6, () => "Hair")], ["no heading", many(6, () => "")]] as const) {
      const id = projects.createProject({ ...fullInput, services: list }).id;
      await projects.generate(id);
      projects.buildPreview(id);
      expect(read(id, "services/index.html"), name).not.toContain('class="finder"');
    }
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

  it("gives a shared link a picture of the right size, without cutting a tall one", async () => {
    const svg = (w: number, h: number) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="#c00"/></svg>`;
    const { id } = projects.createProject({ ...fullInput, siteUrl: "https://example.com", heroImage: "wide.svg", logo: "", services: [{ name: "Sample service", summary: "Short.", image: "tall.svg" }] });
    writeFileSync(join(projects.originalsDir(id), "wide.svg"), svg(1600, 900));
    writeFileSync(join(projects.originalsDir(id), "tall.svg"), svg(300, 900));
    await projects.generate(id);
    projects.buildPreview(id);
    const site = projects.getSite(id);
    const file = (key = "") => join(projects.siteDir(id), "public", site.assets[key]?.share ?? "missing");
    const hero = site.pages[0]?.sections.find((s) => s.props.image)?.props.image;
    const edge = async (path: string) => {
      const { data, info } = await sharp(path).raw().toBuffer({ resolveWithObject: true });
      expect([info.width, info.height]).toEqual([1200, 630]);
      return data[1] as number;
    };
    expect(await edge(file(hero))).toBeLessThan(40);
    expect(await edge(file(site.content.services[0]?.image)), "the background is beside a tall picture").toBeGreaterThan(150);
    expect(read(id, "index.html")).toMatch(/og:image" content="https:\/\/example\.com\/assets\/wide-[0-9a-f]+-share\.jpg"><meta property="og:image:width" content="1200">/);
    expect(read(id, "contact/index.html"), "a page without a picture shows the name of the business").toContain('og:image" content="https://example.com/assets/share-card.jpg"');
    await edge(join(projects.siteDir(id), "public", "assets", "share-card.jpg"));
  });

  it("gives the page a profession pack adds the same heading as the other inner pages", async () => {
    const { id } = projects.createProject({ ...fullInput, industryId: "gym", templateId: "gym-ironclad" });
    await projects.generate(id);
    const headings = projects.getSite(id).pages.flatMap((p) => p.sections.filter((x) => x.type === "pagehead" && p.id !== "privacy"));
    expect(projects.getSite(id).pages.some((p) => p.id === "appointment")).toBe(true);
    expect(new Set(headings.map((x) => x.variant))).toEqual(new Set(["band"]));
  });

  it("copies a backup of every project into another folder", () => {
    const to = join(data.dir, "offsite");
    expect(() => projects.backupAll(to)).toThrow(/not found/);
    mkdirSync(to);
    const copies = projects.backupAll(to);
    expect(copies).toHaveLength(projects.listProjects().length);
    expect(copies.every((file) => existsSync(file) && file.startsWith(to))).toBe(true);
  });

  it("brings every project back on a new PC from the locked copies, and never touches one that is there", async () => {
    const { id } = projects.createProject(fullInput);
    const other = projects.createProject({ ...fullInput, businessName: "Other Traders" }).id;
    const to = join(data.dir, "cloud");
    mkdirSync(to);
    setBackupPassword("a sample password");
    const copies = projects.backupAll(to);
    expect(copies.every((file) => file.endsWith(".zip.locked") && !readFileSync(file).includes("project.json"))).toBe(true);
    const file = join(projectDir(id), "project.json");
    const before = readFileSync(file);

    renameSync(projectDir(id), join(data.dir, "lost"));
    const wrong = projects.recoverAll(to, "another password").find((r) => r.id === id);
    expect(wrong).toMatchObject({ result: "failed", error: expect.stringMatching(/password is wrong/) });
    expect(existsSync(projectDir(id))).toBe(false);

    const results = projects.recoverAll(to, "a sample password");
    expect(results.filter((r) => r.result === "recovered").map((r) => r.id)).toEqual([id]);
    expect(results.find((r) => r.id === other)?.result).toBe("already here");
    expect(readFileSync(file).equals(before)).toBe(true);
    expect(listFiles(projectDir(id))).toEqual(listFiles(join(data.dir, "lost")));
    projects.addUpload(id, "logo.svg", Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"></svg>'));
    expect((await projects.generate(id)).status).toBe("generated");

    // A copy that lies in the folder of another project is refused.
    renameSync(projectDir(other), join(data.dir, "lost-other"));
    const newest = (of: string) => copies.find((c) => c.includes(`${of}_`)) as string;
    writeFileSync(newest(other), readFileSync(newest(id)));
    expect(projects.recoverAll(to, "a sample password").find((r) => r.id === other)?.error).toMatch(/different project/);
    renameSync(join(data.dir, "lost-other"), projectDir(other));
  });

  it("says which live websites do not answer", async () => {
    const { id } = projects.createProject(fullInput);
    await projects.generate(id);
    await expect((async () => checkLive(id))()).rejects.toThrow(/no published address/);
    let status = 200;
    const server = createServer((_request, response) => response.writeHead(status).end("ok"));
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    projects.saveRecord({ ...projects.getProject(id), publishedUrl: `http://127.0.0.1:${(server.address() as AddressInfo).port}` });
    expect(await checkLive(id)).toMatchObject([{ id, result: "WARNING", detail: expect.stringMatching(/without https/) }]);
    status = 503;
    expect(await checkLive(id)).toMatchObject([{ result: "FAIL", detail: expect.stringMatching(/503/) }]);
    await new Promise((done) => server.close(done));
    expect(await checkLive()).toMatchObject([{ id, result: "FAIL", detail: expect.stringMatching(/ECONNREFUSED/) }]);
  });

  it("fetches database backups from live servers, locks them, keeps only whole ones and thins them out", async () => {
    const { id } = projects.createProject(fullInput);
    for (const bad of ["-oProxyCommand=x@host", "website@-host", "website@host;id", "host"]) expect(() => setServer(id, bad)).toThrow(/user@host/);
    await expect(fetchBackups(id)).rejects.toThrow(/No server is known/);
    setServer(id, "website@203.0.113.9:2222");

    const source = join(data.dir, "source.db");
    const db = new DatabaseSync(source);
    db.exec("CREATE TABLE schema_migrations (id TEXT); CREATE TABLE users (id INTEGER);");
    db.close();
    const whole = readFileSync(source);
    const now = Date.UTC(2027, 0, 20, 12);
    const answer = (day: number, body: Buffer = whole, sum = sha256(body)) => {
      const made = Date.UTC(2026, 5, day, 2, 30);
      return () => Buffer.concat([Buffer.from(`site-${new Date(made).toISOString().replace(/[:.]/g, "-")}.db ${made / 1000} ${sum}\n`), body]);
    };
    const last = 19 + 214; // 19 January 2027, counted from June 2026
    const dir = join(data.dir, "backups", id, "server");

    rmSync(join(data.dir, "backups", "lock.json"), { force: true });
    await expect(fetchBackup(id, now, answer(last))).rejects.toThrow(/backup-password/);
    expect(() => setBackupPassword("too short")).toThrow(/at least 12/);
    setBackupPassword("a sample password");
    await expect(fetchBackup(id, now, answer(last, whole.subarray(0, 900), sha256(whole)))).rejects.toThrow(/damaged or cut off/);
    await expect(fetchBackup(id, now, answer(last, Buffer.from("not a database")))).rejects.toThrow(/not a usable backup/);
    await expect(fetchBackup(id, now, () => Buffer.from(`site-../../x.db 1 ${"0".repeat(64)}\n`))).rejects.toThrow(/did not send/);
    for (let day = 1; day <= last; day++) await fetchBackup(id, now, answer(day));
    const files = listCopies(id).reverse();
    expect(readdirSync(dir).sort()).toEqual(files);
    expect(files.slice(0, 5).map((f) => f.slice(5, 15))).toEqual(["2026-08-31", "2026-09-30", "2026-10-31", "2026-11-30", "2026-12-31"]);
    expect(files).toHaveLength(5 + 14);

    expect(await fetchBackup(id, now, answer(last))).toMatchObject({ isNew: false, hours: 34, tooOld: false });
    expect((await fetchBackup(id, now + 3 * 3_600_000, answer(last))).tooOld).toBe(true);
    expect(newestCopy(id, now)).toEqual({ hours: 34, tooOld: false });
    expect(newestCopy(id, now + 3 * 3_600_000)).toEqual({ hours: 37, tooOld: true });
    expect(projects.listBackups(id)).toEqual([]);

    const newest = join(dir, files.at(-1) as string);
    expect(readFileSync(newest).includes("SQLite format 3")).toBe(false);
    setBackupPassword("another password"); // copies made before keep theirs
    const to = join(data.dir, "opened.db");
    expect(() => openBackup(id, to, "another password")).toThrow(/password is wrong/);
    expect(() => openBackup(id, to, "a sample password", "../../lock.json")).toThrow(/does not exist/);
    expect(existsSync(to)).toBe(false);
    openBackup(id, to, "a sample password");
    expect(readFileSync(to).equals(whole)).toBe(true);
    expect(() => openBackup(id, to, "a sample password")).toThrow(/already exists/);
    const changed = readFileSync(newest);
    changed[changed.length - 5]! ^= 1;
    writeFileSync(newest, changed);
    expect(() => openBackup(id, join(data.dir, "changed.db"), "a sample password")).toThrow(/file is damaged/);
  });

  it("backs up and restores", () => {
    const { id } = projects.createProject(fullInput);
    projects.backupProject(id);
    const backup = projects.listBackups(id)[0] as string;
    projects.updateInput(id, { ...fullInput, businessName: "Changed" });
    projects.restoreBackup(id, backup);
    expect(projects.getProject(id).businessName).toBe("Test Traders");
  });

  it("keeps customers apart: nothing of one appears in the other's files", async () => {
    const make = async (word: string, phone: string) => {
      const { id } = projects.createProject({ ...fullInput, customerName: `${word} Owner`, businessName: `${word} Traders`, email: `${word.toLowerCase()}@example.com`, phone });
      projects.addUpload(id, `${word.toLowerCase()}.svg`, Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"><!--${word}--></svg>`));
      projects.updateInput(id, { ...projects.getInput(id), logo: `${word.toLowerCase()}.svg` });
      await projects.generate(id);
      projects.buildPreview(id);
      return id;
    };
    const first = await make("Zephyr", "+91 11111 11111");
    const second = await make("Quartz", "+91 22222 22222");
    const everything = (id: string) =>
      readdirSync(projectDir(id), { recursive: true, withFileTypes: true })
        .filter((f) => f.isFile())
        .map((f) => `${f.name}\n${readFileSync(join(f.parentPath, f.name), "utf8")}`)
        .join("\n");
    for (const [mine, other, words] of [[first, second, /quartz|22222 22222/i], [second, first, /zephyr|11111 11111/i]] as const) {
      const text = everything(mine);
      expect(text).not.toMatch(words);
      expect(text).not.toContain(other);
    }
  }, 120_000);

  it("refuses a backup that reaches into another customer's folder, and removes nothing", () => {
    const { id } = projects.createProject(fullInput);
    projects.backupProject(id);
    const name = projects.listBackups(id)[0] as string;
    const file = join(data.dir, "backups", id, name);
    const archive = unzipSync(readFileSync(file));
    archive[`../${id}1/stolen.txt`] = strToU8("x");
    writeFileSync(file, zipSync(archive));
    expect(() => projects.restoreBackup(id, name)).toThrow(/unsafe path/);
    expect(projects.getProject(id).businessName).toBe("Test Traders");
    expect(existsSync(join(data.dir, "clients", `${id}1`))).toBe(false);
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

  it("asks in the wizard for every list the website still shows", () => {
    const replaced = (id: string, key: string) => listReplaced(getPack(id), key);
    // A price list and a catalogue show the same entries as the lists they take the place of.
    expect([replaced("salon", "services"), replaced("retail", "products")]).toEqual([false, false]);
    expect([replaced("property", "products"), replaced("projects", "products")]).toEqual([true, true]);
    expect([replaced("clinic", "services"), listReplaced(undefined, "services")]).toEqual([false, false]);
  });

  it("takes booking times from the wizard boxes", () => {
    const typed = parseBooking({
      services: "Sample cut // नमूना कट | 30 | 10\nSample colour | 90",
      people: "Sample Person // नमूना व्यक्ति | Mon-Fri | 10:00-13:00, 15:00-18:00 | Sample cut\nSample Person // नमूना व्यक्ति | Sat | 9.00-12:00\nSecond Person | Fri-Mon | 10:00-11:00",
      closed: "2026-12-25 | | Sample Person | Sample note\n2027-01-01 | 2027-01-02",
    });
    expect(typed.services).toEqual([{ name: "Sample cut", minutes: 30, buffer: 10 }, { name: "Sample colour", minutes: 90, buffer: 0 }]);
    expect(typed.people).toHaveLength(2);
    expect(typed.people[0].hours).toHaveLength(11);
    expect(typed.people[0].hours.at(-1)).toEqual({ day: 6, from: "09:00", to: "12:00" });
    expect(typed.people[1].hours.map((h: { day: number }) => h.day)).toEqual([5, 6, 0, 1]);
    expect(typed.closed[0]).toEqual({ from: "2026-12-25", to: "2026-12-25", person: "Sample Person", note: "Sample note" });
    const again = parseBooking(formatBooking(typed));
    const sorted = (people: any[]) => people.map((p) => ({ ...p, hours: p.hours.map((h: any) => `${h.day} ${h.from}-${h.to}`).sort() }));
    expect(sorted(again.people)).toEqual(sorted(typed.people));
    expect([again.services, again.closed]).toEqual([typed.services, typed.closed]);
    expect(parseInput({ ...fullInput, booking: typed }).booking).toMatchObject({ mode: "approval", noticeHours: 2, daysAhead: 30 });
    for (const people of ["Sample | Funday | 10:00-11:00", "Sample | Mon | morning", "Sample | Mon", "| Mon | 10:00-11:00"]) expect(() => parseBooking({ services: "", people, closed: "" }), people).toThrow(/Booking/);
    expect(() => parseBooking({ services: "Sample cut", people: "", closed: "" })).toThrow(/length/);
    expect(() => parseInput({ ...fullInput, booking: { people: [{ name: "Sample", hours: [{ day: 9, from: "10:00", to: "11:00" }] }] } })).toThrow(/day/);
  });

  it("takes class seats from the wizard boxes", () => {
    const typed = parseSeats({
      classes: "Sample morning class // नमूना सुबह की क्लास | Mon-Fri | 6:00 | 60 | 12 | Sample Trainer | 300 | 50%\nSample workshop | 2030-03-04 | 17.30 | 90 | 20 | | 500 | 100",
      closed: "2030-01-01 | | Sample workshop | Sample note\n2030-01-26 | 2030-01-27",
    });
    expect(typed.classes[0]).toMatchObject({ name: { en: "Sample morning class", hi: "नमूना सुबह की क्लास" }, days: [1, 2, 3, 4, 5], date: "", time: "06:00", minutes: 60, seats: 12, price: 300, advancePercent: 50, advanceFixed: 0 });
    expect(typed.classes[1]).toMatchObject({ days: [], date: "2030-03-04", time: "17:30", advanceFixed: 100, advancePercent: 0 });
    expect(typed.closed[0]).toEqual({ from: "2030-01-01", to: "2030-01-01", class: "Sample workshop", note: "Sample note" });
    const again = parseSeats(formatSeats(typed));
    expect(again).toEqual(typed);
    expect(parseInput({ ...fullInput, seats: typed }).seats).toMatchObject({ mode: "instant", perBooking: 4 });
    for (const classes of ["| Mon | 06:00 | 60 | 10", "Sample | Funday | 06:00 | 60 | 10", "Sample | Mon | morning | 60 | 10", "Sample | Mon | 06:00 | 60", "Sample | Mon | 06:00 | 60 | many"]) expect(() => parseSeats({ classes, closed: "" }), classes).toThrow(/Class seats|Booking/);
    expect(() => parseInput({ ...fullInput, seats: { ...typed, classes: [{ ...typed.classes[0], seats: 0 }] } })).toThrow();
    expect(() => parseInput({ ...fullInput, seats: { ...typed, classes: [{ ...typed.classes[0], days: [], date: "" }] } })).toThrow();
  });

  it("takes tables from the wizard boxes", () => {
    const typed = parseTables({
      tables: "Sample table for two // नमूना दो की टेबल | 2 | 4\nSample long table | 8 |",
      hours: "Mon-Fri | 12:00-14:30, 19:00-21:30\nSat, Sun | 12:00-22:00",
      closed: "2030-01-01 | | Sample note\n2030-01-26 | 2030-01-27",
    });
    expect(typed.tables[0]).toMatchObject({ name: { en: "Sample table for two", hi: "नमूना दो की टेबल" }, seats: 2, count: 4 });
    expect(typed.tables[1]).toMatchObject({ seats: 8, count: 1 });
    expect(typed.hours).toHaveLength(12);
    expect(typed.hours).toContainEqual({ day: 1, from: "19:00", to: "21:30" });
    expect(typed.closed[0]).toEqual({ from: "2030-01-01", to: "2030-01-01", note: "Sample note" });
    expect(parseTables(formatTables(typed))).toEqual(typed);
    expect(parseInput({ ...fullInput, tables: typed }).tables).toMatchObject({ mode: "instant", stayMinutes: 90 });
    for (const tables of ["| 2 | 1", "Sample | two | 1", "Sample | 2 | many"]) expect(() => parseTables({ tables, hours: "", closed: "" }), tables).toThrow(/Tables/);
    for (const hours of ["Funday | 12:00-14:00", "Mon | noon-14:00"]) expect(() => parseTables({ tables: "", hours, closed: "" }), hours).toThrow(/Tables/);
    expect(() => parseInput({ ...fullInput, tables: { ...typed, tables: [{ ...typed.tables[0], seats: 0 }] } })).toThrow();
  });

  it("takes the online store, its choices and its discount codes from the wizard boxes", () => {
    const typed = parseStore({
      products: "Sample silk saree | 500 | 20\nSample cotton saree | ₹1,250",
      choices: "Sample silk saree | Sample red | 600 | 8\nsample silk saree | Sample green | | 0",
      coupons: "welcome10 | 10% | 500 | 200 | | | 100\nFLAT-100 | ₹100 | | | 2030-01-01 | 2030-01-31 | | no | no",
    });
    expect(typed.products[0]).toEqual({ product: "Sample silk saree", price: 500, stock: 20, choices: [{ option: "Sample red", price: 600, stock: 8 }, { option: "Sample green", price: null, stock: 0 }] });
    expect(typed.products[1]).toEqual({ product: "Sample cotton saree", price: 1250, stock: null });
    expect(typed.coupons[0]).toMatchObject({ code: "welcome10", kind: "percent", value: 10, minOrder: 500, maxDiscount: 200, maxUses: 100, oncePerPhone: true, active: true });
    expect(typed.coupons[1]).toMatchObject({ code: "FLAT-100", kind: "amount", value: 100, from: "2030-01-01", to: "2030-01-31", oncePerPhone: false, active: false });
    const again = parseStore(formatStore(typed));
    expect(again).toEqual(typed);
    // Saving a project in the wizard must not lose what it was given in the file.
    expect(formatStore({ ...typed, products: typed.products }).choices).toContain("Sample silk saree | Sample red | 600 | 8");
    const input = parseInput({ ...fullInput, store: { ...typed, deliveryCharge: 50 } });
    expect(input.store?.coupons).toHaveLength(2);
    expect(input.store?.products[0]?.choices).toHaveLength(2);
    const wrong = { products: "Sample silk saree | 500", choices: "", coupons: "" };
    for (const choices of ["Other saree | Red | 600", "Sample silk saree | | 600", "Sample silk saree | Red | |", "Sample silk saree | Red | cheap"]) expect(() => parseStore({ ...wrong, choices }), choices).toThrow(/Online store/);
    for (const coupons of ["| 10%", "SAVE | ten", "SAVE | 10% | | | | | | maybe"]) expect(() => parseStore({ ...wrong, coupons }), coupons).toThrow(/Online store/);
    expect(() => parseInput({ ...fullInput, store: { ...typed, coupons: [{ ...typed.coupons[0], value: 95 }] } })).toThrow();
  });

  it("writes money and addresses by the country and currency of the website", () => {
    expect(formatPrice(500, "INR", "en", "IN")).toBe("₹500");
    expect(formatPrice(1234567, "INR", "en", "IN")).toBe("₹12,34,567");
    expect(formatPrice(19.99, "USD", "en", "US")).toBe("$19.99");
    expect(formatPrice(20, "USD", "en", "US")).toBe("$20");
    expect(formatPrice(1234.5, "EUR", "de", "DE")).toMatch(/1\.234,50/);
    expect(numberLocale("en", "not a country")).toBe("en");
    expect(postalRule("IN").label).toBe("pin");
    expect(postalRule("US").label).toBe("postal");
    expect(postalOk("IN", "560001")).toBe(true);
    expect(postalOk("IN", "56000")).toBe(false);
    expect(postalOk("US", "94105-1234")).toBe(true);
    expect(postalOk("US", "560001")).toBe(false);
    expect(postalOk("GB", "SW1A 1AA")).toBe(true);
    expect(postalOk("CA", "K1A 0B1")).toBe(true);
    expect(postalOk("DE", "10115")).toBe(true);
    expect(postalOk("AE", "")).toBe(true);
    expect(postalOk("US", "")).toBe(false);
    expect(postalOk("ZZ", "AB-12")).toBe(true);
    expect(moneyAmount(0.01, 100).safeParse(19.99).success).toBe(true);
    expect(moneyAmount(0.01, 100).safeParse(19.999).success).toBe(false);
    const input = parseInput({ ...fullInput, country: "us", currency: "usd", languages: ["en", "es", "ar"] });
    expect([input.country, input.currency, input.languages]).toEqual(["US", "USD", ["en", "es", "ar"]]);
    expect(() => parseInput({ ...fullInput, currency: "dollars" })).toThrow();
    expect(() => parseInput({ ...fullInput, country: "USA" })).toThrow();
    expect(() => parseInput({ ...fullInput, languages: ["english"] })).toThrow();
  });

  it("takes any language: names, direction, English buttons until a language pack exists, texts in the chosen order", () => {
    expect(LOCALE_NAMES.en).toBe("English");
    expect(LOCALE_NAMES.es).toBe("Español");
    expect(LOCALE_NAMES.ar).toBeTruthy();
    expect(hasInterface("hi")).toBe(true);
    expect(hasInterface("de")).toBe(false);
    expect(ui("de", "menu")).toBe(ui("en", "menu"));
    expect(directionOf("ar")).toBe("rtl");
    expect(directionOf("es")).toBe("ltr");
    expect(sentenceEnd("hi")).toBe("।");
    expect(sentenceEnd("es")).toBe(".");
    setTextLanguages(["es", "en", "hi", "fr"]);
    expect(toText("Hello // Namaste // Hola")).toEqual({ en: "Hello", hi: "Namaste", es: "Hola" });
    expect(toText("Hello")).toBe("Hello");
    expect(fromText({ en: "Hello", hi: "Namaste", es: "Hola" })).toBe("Hello // Namaste // Hola");
    setTextLanguages(["en"]);
    expect(toText("Hello // Namaste")).toEqual({ en: "Hello", hi: "Namaste" });
  });

  it.each([
    ["es", "Menú"],
    ["fr", "Menu"],
  ])("has %s buttons and messages for every English one, with the same {placeholders}", (code, menu) => {
    expect(hasInterface(code)).toBe(true);
    expect(interfaceKeys(code).sort()).toEqual(interfaceKeys("en").sort());
    expect(ui(code, "menu")).toBe(menu);
    for (const key of interfaceKeys("en") as Parameters<typeof ui>[1][]) {
      expect(ui(code, key).trim(), key).not.toBe("");
      expect(ui(code, key).match(/\{\w+\}/g) ?? [], key).toEqual(ui("en", key).match(/\{\w+\}/g) ?? []);
    }
  });

  it("writes French with a no-break space before ? ! : ;", () => {
    for (const key of interfaceKeys("fr") as Parameters<typeof ui>[1][]) expect(ui("fr", key), key).not.toMatch(/ [?!:;]/);
    for (const text of Object.values(PHRASES.fr as Record<string, string>)) expect(text).not.toMatch(/ [?!:;]/);
  });

  it("has a Spanish and a French phrase for every ready-made English phrase", () => {
    expect(Object.keys(PHRASES.fr as object).sort()).toEqual(Object.keys(PHRASES.es as object).sort());
  });

  it("has Spanish and French words for every text of the packs and customer designs", () => {
    const missing = new Set<string>();
    const walk = (node: unknown): void => {
      if (typeof node !== "object" || node === null) return;
      const text = node as Record<string, unknown>;
      if (typeof text.en === "string" && typeof text.hi === "string") for (const code of ["es", "fr"]) if (!text[code] && !PHRASES[code]?.[text.en]) missing.add(`${code}: ${text.en}`);
      Object.values(text).forEach(walk);
    };
    // The agency's own design is made for its own website, in English and Hindi.
    for (const folder of ["packs", "templates"]) for (const file of readdirSync(join(ENGINE_ROOT, folder))) if (file.endsWith(".json") && file !== "agency-studio.json") walk(JSON.parse(readFileSync(join(ENGINE_ROOT, folder, file), "utf8")));
    expect([...missing]).toEqual([]);
  });

  it("fills Spanish into template texts from ready-made phrases and leaves the rest alone", () => {
    const page = { title: { en: "Contact us", hi: "संपर्क करें" }, note: { en: "A sentence nobody translated" }, plain: "Contact us", list: [{ en: "Home" }] };
    const filled = fillPhrases(page, ["en", "es"]);
    expect(filled.title).toEqual({ en: "Contact us", hi: "संपर्क करें", es: PHRASES.es?.["Contact us"] });
    expect(filled.note).toEqual({ en: "A sentence nobody translated" });
    expect(filled.plain).toBe("Contact us");
    expect(filled.list[0]).toEqual({ en: "Home", es: "Inicio" });
    expect(fillPhrases(page, ["en", "hi"])).toBe(page);
    const own = { en: "Contact us", es: "Escríbanos" };
    expect(fillPhrases(own, ["es"])).toEqual(own);
  });

  it("translates the admin screens text by text, and leaves names, typed messages and unknown texts alone", () => {
    expect(STAFF_LANGUAGES).toEqual(["en", "es", "fr", "hi"]);
    const page = `<main><h1>Orders</h1><p class="hint" title="Save">3 found</p><button>Save</button><p>Bougie d&#x27;exemple</p><textarea>Save</textarea><p>Fri, 4 Dec, 10:00 am</p><p>Orders — Sample Shop admin</p><p>A sentence nobody wrote a phrase for.</p><p>Page 2 of 5</p></main>`;
    expect(translateStaff(page, "en")).toBe(page);
    const es = translateStaff(page, "es");
    expect(es).toContain("<h1>Pedidos</h1>");
    expect(es).toContain('title="Guardar"');
    expect(es).toContain("3 encontrados");
    expect(es).toContain("<button>Guardar</button>");
    expect(es).toContain("Bougie d&#x27;exemple");
    expect(es).toContain("<textarea>Save</textarea>");
    expect(es).toContain("vie, 4 dic, 10:00 am");
    expect(es).toContain("Pedidos — Sample Shop, administración");
    expect(es).toContain("A sentence nobody wrote a phrase for.");
    expect(es).toContain("Página 2 de 5");
    expect(translateStaff(page, "fr")).toContain("Page 2 sur 5");
    const hi = translateStaff(page, "hi");
    for (const text of ["<h1>ऑर्डर</h1>", "<button>सेव करें</button>", "<textarea>Save</textarea>", "शुक्र, 4 दिसंबर, 10:00 am", "पन्ना 2, कुल 5"]) expect(hi).toContain(text);
    expect(translateStaff(page, "fr")).toContain("ven., 4 déc., 10:00 am");
    expect(staffPhrase("fr", "Answer * (हिन्दी)")).toBe("Réponse * (hindi)");
    expect(staffPhrase("de", "Orders")).toBeUndefined();
  });

  it("has the same phrases in Spanish, French and Hindi, with the same {1} {2} parts, and no phrase that only repeats the English", () => {
    for (const pack of [STAFF_FR, STAFF_HI]) expect(Object.keys(pack).sort()).toEqual(Object.keys(STAFF_ES).sort());
    for (const [english, spanish] of Object.entries(STAFF_ES)) {
      const parts = (text: string) => (text.replace(/\{\{\d+\}\}/g, "").match(/\{\d+\}/g) ?? []).sort().join();
      const wanted = Array.from({ length: english.split("{}").length - 1 }, (_, i) => `{${i + 1}}`).join();
      expect(parts(spanish), english).toBe(wanted);
      expect(parts(STAFF_FR[english] as string), english).toBe(wanted);
      expect(parts(STAFF_HI[english] as string), english).toBe(wanted);
    }
    for (const text of Object.values(STAFF_FR)) expect(text).not.toMatch(/ [?!:;]/);
  });

  it("has a phrase for every field of the content forms and every module name", () => {
    const fields = SECTIONS.flatMap((s) => s.fields);
    const names = [...SECTIONS.map((s) => s.label), ...fields.flatMap((f) => [f.label, ...(f.required ? [`${f.label} *`] : []), ...(f.options ?? []).map(([, name]) => name)])];
    const shown = Object.values(serverModules).flatMap((m) => [...(m.adminLinks ?? []).map((l) => l.label), ...(m.notices?.kinds ?? []).map((k) => k.label)]);
    const missing = STAFF_LANGUAGES.filter((l) => l !== "en").flatMap((l) => [...names, ...shown].filter((text) => staffPhrase(l, text) === undefined).map((text) => `${l}: ${text}`));
    expect(missing).toEqual([]);
  });

  it("shows every entry of the activity log in words, in every language of the admin area", () => {
    const root = join(ENGINE_ROOT, "packages/site-kit/src/server");
    const source = (readdirSync(root, { recursive: true, encoding: "utf8" }) as string[]).filter((f) => /\.tsx?$/.test(f) && !f.includes(".test.")).map((f) => readFileSync(join(root, f), "utf8")).join("\n");
    const written = source.split("\n").filter((line) => /\baudit\(|return move\(|=> move\(/.test(line)).join("\n");
    // Codes put together from parts: `event-enquiry.${as}`, `message.${state}`, `payment.${what}` and `quotation.${to}`.
    const joined = ["event-enquiry.booked", "event-enquiry.held", "message.sent", "message.skipped", "payment.refunded", "payment.kept", "quotation.accepted", "quotation.declined"];
    expect(written.match(/`[a-z-]+\.\$\{/g)).toHaveLength(4);
    const codes = new Set([...joined, "sign-in", "sign-out", ...[...written.matchAll(/"([a-z-]+(?:\.[a-z-]+)+)"/g)].map((m) => m[1] as string)]);
    for (const permission of Object.values(serverModules).flatMap((m) => m.permissions)) codes.delete(permission.id);
    expect(codes.size).toBeGreaterThan(100);
    expect([...codes].filter((code) => !actionWords(code))).toEqual([]);
    const words = [...codes].flatMap((code) => actionWords(code) ?? []).filter(Boolean);
    expect(STAFF_LANGUAGES.filter((l) => l !== "en").flatMap((l) => words.filter((w) => staffPhrase(l, w) === undefined).map((w) => `${l}: ${w}`))).toEqual([]);
    expect(actionWords("made-up.code")).toBeNull();
  });

  it("makes a formatter for dates and money only once, and only in one place", () => {
    const options = { dateStyle: "medium", timeZone: "UTC" } as const;
    expect(dateFormat("en-IN", { ...options })).toBe(dateFormat("en-IN", { ...options }));
    expect(dateFormat("hi-IN", options)).not.toBe(dateFormat("en-IN", options));
    expect(dateFormat("en-IN", options).format(Date.UTC(2027, 0, 5))).toBe("5 Jan 2027");
    const kit = join(ENGINE_ROOT, "packages", "site-kit", "src");
    const own = readdirSync(kit, { recursive: true, encoding: "utf8" }).filter((file) => /\.tsx?$/.test(file) && file !== "formats.ts" && !file.includes(".test."));
    expect(own.filter((file) => /new Intl\.(DateTime|Number)Format/.test(readFileSync(join(kit, file), "utf8")))).toEqual([]);
  });

  it("has a phrase for every refusal and mistake the admin area can answer with", () => {
    const root = join(ENGINE_ROOT, "packages/site-kit/src/server");
    // Never shown to staff: answers to a wrong set-up, to programs, and to visitors of the public pages.
    const technical = ["This server is set up for local use. Set PUBLIC_ORIGIN to publish it.", "Method not allowed", "Only normal web forms are accepted"];
    const files = (readdirSync(root, { recursive: true, encoding: "utf8" }) as string[]).filter((f) => /\.tsx?$/.test(f) && !/\.test\.|public\.tsx?$|fake-|config\.ts$|cli\.ts$|restore\.ts$|migrate\.ts$/.test(f));
    const lines = files.flatMap((f) => readFileSync(join(root, f), "utf8").split("\n")).filter((line) => /new HttpError\(|errors\.push\(|\berror: ["`]|refuse\(/.test(line));
    const said = lines
      .flatMap((line) => [...line.matchAll(/"((?:[^"\\]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g)].map((m) => (m[1] ?? m[2] ?? "").replace(/\$\{[^}]*\}/g, "7").replace(/\\(.)/g, "$1")))
      .filter((text) => /^[A-Z7].*[a-z]+ [a-z]+/.test(text) && !technical.includes(text) && !text.startsWith("This website does not take") && !text.includes(": the price is 7"));
    expect(said.length).toBeGreaterThan(200);
    expect(STAFF_LANGUAGES.filter((l) => l !== "en").flatMap((l) => said.filter((text) => staffPhrase(l, text) === undefined).map((text) => `${l}: ${text}`))).toEqual([]);
  });

  it("writes messages to the business, and WhatsApp wordings, in the website's language", () => {
    const kind: NoticeKind = { id: "new", label: "New booking from the website", audience: "business", defaults: { email: true, whatsapp: false }, template: { name: "business_new_booking", body: { en: "New booking from {{1}}, phone {{2}}: {{3}}, {{4}}. Open the admin area to see it.", hi: "नई बुकिंग" } } };
    const base: Notice = { email: "", phone: "", locale: "fr", subject: "New booking from the website: 4 déc., 10:00", text: ["New booking from the website", "", "Name: Priya", "Phone: 555", "When: Fri, 4 Dec, 10:00 am (30 minutes)", "Status: waiting for confirmation", "A line nobody translated"].join("\n"), values: ["Priya", "555", "Taille S", "2 items, €10"], about: { label: "x", path: "/admin" } };
    const fr = ownerNotice(kind, base);
    expect(fr.subject).toBe("Nouvelle réservation depuis le site: 4 déc., 10:00");
    expect(fr.text).toBe(["Nouvelle réservation depuis le site", "", "Nom\u00a0: Priya", "Téléphone\u00a0: 555", "Quand\u00a0: ven., 4 déc., 10:00 am (30 minutes)", "Statut\u00a0: en attente de confirmation", "A line nobody translated"].join("\n"));
    expect(fr.values[3]).toBe("2 articles, €10");
    expect(ownerNotice(kind, { ...base, locale: "en" })).toEqual({ ...base, locale: "en" });
    expect(ownerNotice({ ...kind, audience: "visitor" }, base)).toBe(base);
    expect(templateBody(kind, "es")).toContain("Nueva reserva de {{1}}");
    expect(templateBody(kind, "hi")).toBe("नई बुकिंग");
    expect(templateBody(kind, "de")).toContain("New booking from {{1}}");
  });

  it("takes rooms from the wizard boxes", () => {
    const typed = parseRooms({
      rooms: "Sample double room // नमूना डबल कमरा | 2 | 3 | 3000 | 20%\nSample family room | 4 | | |500",
      closed: "2030-01-01 | | | Sample note\n2030-01-26 | 2030-01-27 | Sample family room",
    });
    expect(typed.rooms[0]).toMatchObject({ name: { en: "Sample double room", hi: "नमूना डबल कमरा" }, guests: 2, count: 3, price: 3000, advancePercent: 20, advanceFixed: 0 });
    expect(typed.rooms[1]).toMatchObject({ guests: 4, count: 1, price: 0, advanceFixed: 500, advancePercent: 0 });
    expect(typed.closed[0]).toEqual({ from: "2030-01-01", to: "2030-01-01", room: "", note: "Sample note" });
    expect(typed.closed[1]).toMatchObject({ room: "Sample family room" });
    expect(parseRooms(formatRooms(typed))).toEqual(typed);
    expect(parseInput({ ...fullInput, rooms: typed }).rooms).toMatchObject({ mode: "approval", maxNights: 14 });
    for (const rooms of ["| 2 | 1", "Sample | two | 1", "Sample | 2 | many", "Sample | 2 | 1 | dear"]) expect(() => parseRooms({ rooms, closed: "" }), rooms).toThrow(/Rooms/);
    expect(() => parseInput({ ...fullInput, rooms: { ...typed, rooms: [{ ...typed.rooms[0], guests: 0 }] } })).toThrow();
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

it("the quality report sorts open points by who has to deal with them", () => {
  const check = (name: string, result: "FAIL" | "WARNING" | "NOT TESTED") => ({ area: "Content" as const, name, result, critical: false, detail: "d" });
  const checks = [check("No missing information placeholders", "FAIL"), check("Production build", "FAIL"), check("Canonical URLs and sitemap", "WARNING"), check("Lighthouse scores", "NOT TESTED")];
  const count = (agencyOwn: boolean) => gapSections(checks, ["phone"], agencyOwn).map((g) => g.items.length);
  expect(count(false)).toEqual([1, 0, 1, 0, 1, 1]);
  expect(count(true)).toEqual([0, 1, 1, 0, 1, 1]);
});

it("lists as absent only what a website does not have", () => {
  expect(absentFeatures(undefined)).toEqual(["Admin login and permissions", "Database migrations", "Booking, cart, checkout and payments"]);
  expect(absentFeatures(["enquiry-management"])).toEqual(["Booking, cart, checkout and payments"]);
  for (const id of ["appointment-booking", "class-seats", "table-bookings", "room-bookings"]) expect(absentFeatures([id, "payments"]), id).toEqual(["Cart and checkout"]);
  expect(absentFeatures(["online-store", "payments"])).toEqual(["Booking"]);
  expect(absentFeatures(["online-store", "room-bookings", "payments"])).toEqual([]);
});
