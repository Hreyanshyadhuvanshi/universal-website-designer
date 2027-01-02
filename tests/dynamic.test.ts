/**
 * Dynamic websites: module contract, generation rules, the module security tests, and
 * independent delivery. Needs Chrome or Edge and the npm cache or registry.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { startDynamicPreview } from "@uwe/engine/dynamic-preview";
import { exportProject } from "@uwe/export-engine";
import * as projects from "@uwe/engine/project";
import { loadModules } from "@uwe/engine/registries";
import { runQc } from "@uwe/quality-engine";
import { runModuleTests } from "@uwe/quality-engine/dynamic";
import { moduleContractSchema, routeSpecSchema } from "@uwe/site-kit/server/contract";
import { listMigrations } from "@uwe/site-kit/server/migrate";
import { serverModules } from "@uwe/site-kit/server/modules/index";
import { bookingSchema, parseSite } from "@uwe/site-kit/schema";
import { unzipSync } from "fflate";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { fullInput, tempData } from "./helpers";

let data: ReturnType<typeof tempData>;
beforeAll(() => {
  data = tempData();
});
afterAll(() => data.cleanup());

const dynamicInput = {
  ...fullInput,
  mode: "dynamic",
  languages: ["en", "hi"],
  tagline: { en: "Fictional test business", hi: "काल्पनिक परीक्षण व्यवसाय" },
  faqs: [{ q: "Is this a real business?", a: "No, it exists only in tests." }],
};

describe("module contract", () => {
  it("takes routes, permissions, variables and migrations from the module code", () => {
    const modules = loadModules();
    for (const [id, code] of Object.entries(serverModules)) {
      const listed = modules.find((m) => m.id === id)!;
      expect(listed.server).toBe(true);
      expect(listed.routes.map((r) => r.path)).toEqual(code.routes.map((r) => r.path));
      expect(listed.migrations).toEqual(code.migrations);
      expect(listed.requiredTables).toEqual(code.tables);
      expect(() => moduleContractSchema.parse(code)).not.toThrow();
      const sql = listMigrations([code]).map((m) => m.sql).join("\n");
      for (const table of code.tables) expect(sql, `${id}: ${table}`).toContain(`CREATE TABLE ${table}`);
    }
  });

  it("refuses routes without protection", () => {
    const route = { path: "/admin/x", description: "x" };
    expect(() => routeSpecSchema.parse({ ...route, method: "POST", access: "public", csrf: "none" })).toThrow(/CSRF/);
    expect(() => routeSpecSchema.parse({ ...route, method: "POST", access: "signed-in", csrf: "origin" })).toThrow(/session token/);
    expect(() => routeSpecSchema.parse({ ...route, method: "GET", access: "public", csrf: "origin" })).toThrow(/may not change/);
  });

  it("lets only a public route take a signed call from another service", () => {
    const route = { path: "/payments/x/webhook", description: "x" };
    expect(() => routeSpecSchema.parse({ ...route, method: "POST", access: "public", csrf: "signed" })).not.toThrow();
    expect(() => routeSpecSchema.parse({ ...route, method: "POST", access: "payments.read", csrf: "signed" })).toThrow(/public/);
    expect(() => routeSpecSchema.parse({ ...route, method: "GET", access: "public", csrf: "signed" })).toThrow(/may not change/);
    const signed = Object.values(serverModules).flatMap((m) => m.routes.filter((r) => r.csrf === "signed").map((r) => `${m.id} ${r.method} ${r.path}`));
    expect(signed).toEqual(["payments POST /payments/razorpay/webhook", "payments POST /payments/stripe/webhook"]);
  });

  it("refuses an advance that cannot be worked out", () => {
    const offer = { service: "cut", minutes: 30 };
    const parse = (extra: object) => bookingSchema.safeParse({ services: [{ ...offer, ...extra }] });
    expect(parse({}).success).toBe(true);
    expect(parse({ price: 1000, advancePercent: 20 }).success).toBe(true);
    expect(parse({ advanceFixed: 300 }).success).toBe(true);
    expect(parse({ price: 1000, advanceFixed: 300, advancePercent: 20 }).success).toBe(false);
    expect(parse({ advancePercent: 20 }).success).toBe(false);
    expect(parse({ price: 200, advanceFixed: 300 }).success).toBe(false);
    expect(bookingSchema.parse({}).holdMinutes).toBe(20);
    expect(bookingSchema.safeParse({ holdMinutes: 10 }).success).toBe(false);
  });

  it("protects every admin route", () => {
    for (const route of Object.values(serverModules).flatMap((m) => m.routes)) {
      if (!route.path.startsWith("/admin") || ["/admin/login", "/admin/login/code", "/admin/forgot", "/admin/reset", "/admin/admin.css"].includes(route.path)) continue;
      expect(route.access, `${route.method} ${route.path}`).not.toBe("public");
    }
  });
});

describe("generation", () => {
  it("adds the server modules only to dynamic websites", async () => {
    const dynamic = projects.createProject(dynamicInput);
    const record = await projects.generate(dynamic.id);
    expect(projects.getSite(dynamic.id).server?.modules).toEqual(["customer-accounts", "enquiry-management", "notifications", "content-editing", "consultation-requests"]);
    expect(record.modules).toContain("contact-enquiry");

    const plain = projects.createProject(fullInput);
    await projects.generate(plain.id);
    expect(readFileSync(projects.siteFile(plain.id), "utf8")).not.toContain('"server"');
  });

  it("refuses combinations that cannot work", async () => {
    const make = async (change: object) => {
      const { id } = projects.createProject({ ...dynamicInput, ...change });
      return projects.generate(id);
    };
    await expect(make({ formEndpoint: "https://forms.example.com/x" })).rejects.toThrow(/receives enquiries itself/);
    await expect(make({ mode: "static", modules: ["enquiry-management"] })).rejects.toThrow(/dynamic/);
    await expect(make({ pages: ["about"] })).rejects.toThrow(/contact section/);
    await expect(make({ modules: ["cms"] })).rejects.toThrow(/not built yet/);
    const { id } = projects.createProject(dynamicInput);
    await projects.generate(id);
    const site = projects.getSite(id);
    expect(() => parseSite({ ...site, pages: site.pages.map((p) => (p.id === "about" ? { ...p, slug: "admin" } : p)) })).toThrow(/used by the server/);
    expect(() => parseSite({ ...site, server: { modules: ["enquiry-management"] } })).toThrow(/customer-accounts/);
  });

  it("offers a local trial with a temporary database and account", async () => {
    const { id } = projects.createProject(dynamicInput);
    await projects.generate(id);
    const preview = await startDynamicPreview(id, 0);
    try {
      expect((await fetch(preview.url)).status).toBe(200);
      const admin = await fetch(`${preview.url}admin`, { redirect: "manual" });
      expect(admin.headers.get("location")).toBe("/admin/login");
      expect(preview.password.length).toBeGreaterThanOrEqual(12);
      expect(existsSync(join(projects.siteDir(id), "data"))).toBe(false);
    } finally {
      await preview.close();
    }
  });

  it("passes the security tests of every module", async () => {
    const { id } = projects.createProject(dynamicInput);
    await projects.generate(id);
    const result = await runModuleTests(projects.siteDir(id), projects.getSite(id).server!.modules);
    expect(result.failed, result.output.split("\n").filter((l) => /not ok|actual|expected|error|at /.test(l)).slice(0, 40).join("\n")).toBe(0);
    expect(result.passed).toBeGreaterThanOrEqual(35);
    // the business is told of a new enquiry, and this website has no booking to confuse that with
    expect(result.output).toMatch(/is told to the business by email/);
    expect(result.output).toMatch(/the only owner cannot be switched off/);
    expect(result.output).toMatch(/a link is mailed, works once/);
    expect(result.output).toMatch(/only finished requests older than the chosen time/);
    expect(result.output).toMatch(/the password alone gives no session; the code does/);
    expect(result.output).toMatch(/agree with the published values of RFC 6238/);
  }, 240_000);
});

describe("agency back office", () => {
  it("runs the shipped tests of project enquiries and quotations", async () => {
    const { id } = projects.createProject({ ...dynamicInput, modules: ["contact-enquiry", "services", "project-enquiries", "notifications", "quotations"] });
    await projects.generate(id);
    const result = await runModuleTests(projects.siteDir(id), projects.getSite(id).server!.modules);
    expect(result.failed, result.output.split("\n").filter((l) => /not ok|actual|expected|error|at /.test(l)).slice(0, 40).join("\n")).toBe(0);
    expect(result.output).toMatch(/walks the steps, keeps what was typed/);
    expect(result.output).toMatch(/fills the customer into a new quotation/);
    expect(result.output).toMatch(/\bok \d+ - for a website project is told to the agency by email(?! # SKIP)/);
  }, 240_000);
});

const clinicInput = {
  ...dynamicInput,
  industryId: "clinic",
  templateId: "clinic-calm",
  team: [{ name: "Sample Doctor (fictional)", role: "Sample role", qualifications: "Sample qualification", registration: "SAMPLE-0000", timings: "Sample timings" }],
};

describe("clinic pack", () => {
  const make = async (change: object = {}) => {
    const { id } = projects.createProject({ ...clinicInput, ...change });
    await projects.generate(id);
    return { id, site: projects.getSite(id) };
  };
  const pageIds = (site: { pages: { id: string }[] }) => site.pages.map((p) => p.id);

  it("adds the appointment page, button and module to a dynamic clinic website", async () => {
    const { site } = await make();
    expect(site.server?.modules).toContain("appointment-requests");
    expect(pageIds(site).indexOf("appointment")).toBe(pageIds(site).indexOf("contact") - 1);
    expect(site.header.cta?.href).toBe("page:appointment");
    expect(site.content.team[0]?.registration).toBe("SAMPLE-0000");
  });

  it("works with a general design, and only offers WhatsApp and call on a static website", async () => {
    const { id, site } = await make({ mode: "static", templateId: "business-modern" });
    expect(site.server).toBeUndefined();
    expect(pageIds(site)).toContain("appointment");
    projects.buildPreview(id, "/");
    const page = readFileSync(join(projects.previewDir(id), "appointment", "index.html"), "utf8");
    expect(page).toContain("https://wa.me/");
    expect(page).not.toContain("<form");
    expect(page).toContain("not for emergencies");
  });

  it("stays out when not wanted or not a clinic", async () => {
    const chosen = await make({ pages: ["contact"] });
    expect(pageIds(chosen.site)).not.toContain("appointment");
    expect(chosen.site.server?.modules).not.toContain("appointment-requests");
    expect(chosen.site.header.cta?.href).toBe("page:contact");
    expect(pageIds((await make({ industryId: "pharmacy" })).site)).not.toContain("appointment");
    expect(() => parseSite({ ...chosen.site, server: { modules: ["customer-accounts", "appointment-requests"] } })).toThrow(/appointment section/);
  });

  it("passes quality control and delivers a clinic website that works alone", async () => {
    const { id } = await make();
    const report = await runQc(id);
    expect(report.blockers).toEqual([]);
    expect(report.checks.filter((c) => c.result === "FAIL")).toEqual([]);
    const result = await exportProject(id, { draft: true });
    expect(result.checks.filter((c) => c.result === "FAIL")).toEqual([]);
    expect(result.verified).toBe(true);
    const names = Object.keys(unzipSync(readFileSync(result.zip)));
    expect(names.some((n) => n.endsWith("appointment-requests/migrations/0001_appointments.sql"))).toBe(true);
  }, 400_000);
});

describe("salon and fitness packs", () => {
  const make = async (industryId: string, change: object = {}) => {
    const { id } = projects.createProject({
      ...dynamicInput,
      industryId,
      templateId: "atelier-salon",
      services: [{ name: "Sample haircut", category: "Hair", price: "₹000", duration: "30 minutes" }],
      plans: [{ name: "Sample plan", price: "₹000", features: "Point one\nPoint two" }],
      classes: [{ day: "Monday", time: "06:00", name: "Sample class" }],
      ...change,
    });
    await projects.generate(id);
    return { id, site: projects.getSite(id) };
  };
  type Site = { pages: { id: string; sections: { type: string }[] }[] };
  const types = (site: Site, page: string) => site.pages.find((p) => p.id === page)?.sections.map((s) => s.type) ?? [];
  const html = (id: string, path: string) => {
    projects.buildPreview(id, "/");
    return readFileSync(join(projects.previewDir(id), path, "index.html"), "utf8");
  };

  it("gives a salon a price list and packages, and accepts them in the appointment form", async () => {
    const { id, site } = await make("salon");
    expect(site.server?.modules).toContain("appointment-requests");
    expect(types(site, "services")).toContain("ratelist");
    expect(types(site, "services")).not.toContain("services");
    expect(types(site, "services")).not.toContain("timetable");
    expect(types(site, "home")).toContain("plans");
    const list = html(id, "services");
    expect(list).toContain("30 minutes");
    expect(list).toContain("Sample plan");
    const form = html(id, "appointment");
    expect(form).toContain("Service or plan");
    expect(form).toMatch(/<option value="Sample plan"/);
    expect(form).not.toContain("not for emergencies");
  });

  it("gives a gym plans and a timetable, and shows nothing invented when there are none", async () => {
    const full = await make("gym");
    expect(types(full.site, "services")).toEqual(expect.arrayContaining(["services", "timetable", "plans"]));
    expect(html(full.id, "services")).toContain("Sample class");
    const empty = await make("yoga-centre", { plans: [], classes: [] });
    const page = html(empty.id, "services");
    expect(page).not.toContain("Class timetable");
    expect(page).not.toContain("Membership plans");
  });
});

describe("food packs", () => {
  const menu = [{ category: "Starters", items: [{ name: "Sample paneer", price: "₹000", diet: "veg" }, { name: "Sample dish", price: "₹000" }] }];
  const make = async (industryId: string, templateId: string, change: object = {}) => {
    const { id } = projects.createProject({ ...dynamicInput, industryId, templateId, menu, ...change });
    await projects.generate(id);
    return { id, site: projects.getSite(id) };
  };
  type Site = ReturnType<typeof projects.getSite>;
  const asks = (site: Site) => site.pages.flatMap((p) => p.sections.filter((s) => s.type === "foodrequest").map((s) => `${p.id}:${s.variant}`));
  const html = (id: string, path: string) => {
    projects.buildPreview(id, "/");
    return readFileSync(join(projects.previewDir(id), path, "index.html"), "utf8");
  };

  it("gives a restaurant table and party-order requests, with the business's own food marks", async () => {
    const { id, site } = await make("restaurant", "table-restaurant");
    expect(site.server?.modules).toContain("food-requests");
    expect(asks(site)).toEqual(["reservation:table", "reservation:order"]);
    expect(site.header.cta?.href).toBe("page:reservation");
    const page = html(id, "menu");
    expect(page.match(/class="diet diet-veg"/g)?.length).toBe(2); // the legend and the one marked dish
    expect(page).not.toContain("diet-nonveg\"");
    expect(html(id, "reservation")).toContain('action="../food-request"');
  });

  it("gives a bakery an order request, and a static website WhatsApp and a call instead", async () => {
    const dynamic = await make("bakery", "bakery-cocoa", { languages: ["en"] });
    expect(asks(dynamic.site)).toEqual(["order:order"]);
    // "Order now" of the design leads to the order request, not to the contact page.
    const buttons = dynamic.site.pages.flatMap((p) => p.sections.flatMap((s) => [s.props.primary, s.props.secondary])).map((b) => JSON.stringify(b));
    expect(buttons.some((b) => b?.includes("Order now"))).toBe(false);
    expect(html(dynamic.id, "order")).toContain("What would you like to order?");
    const plain = await make("sweet-shop", "table-restaurant", { mode: "static", languages: ["en"] });
    const page = html(plain.id, "order");
    expect(page).not.toContain("food-request");
    expect(page).toContain("https://wa.me/");
  });

  it("runs the shipped server tests of a food website", async () => {
    const { id } = await make("cloud-kitchen", "table-restaurant");
    const result = await runModuleTests(projects.siteDir(id), projects.getSite(id).server?.modules ?? []);
    expect(result.failed, result.output.split("\n").filter((l) => /not ok|actual|expected|error|at /.test(l)).slice(0, 40).join("\n")).toBe(0);
  }, 300_000);
});

describe("education pack", () => {
  const batches = [{ name: "Sample morning batch", course: "Sample course", starts: "Sample date", days: "Monday to Friday", time: "07:00 – 08:30", seats: "2" }];
  const make = async (industryId: string, templateId: string, change: object = {}) => {
    const { id } = projects.createProject({ ...dynamicInput, industryId, templateId, batches, ...change });
    await projects.generate(id);
    return { id, site: projects.getSite(id) };
  };
  const html = (id: string, path: string) => {
    projects.buildPreview(id, "/");
    return readFileSync(join(projects.previewDir(id), path, "index.html"), "utf8");
  };

  it("gives a coaching institute batches and an admission enquiry that its buttons lead to", async () => {
    const { id, site } = await make("coaching-institute", "academy-bright", { languages: ["en"] });
    expect(site.server?.modules).toContain("admission-enquiries");
    expect(site.header.cta?.href).toBe("page:admission");
    const buttons = site.pages.flatMap((p) => p.sections.flatMap((s) => [s.props.primary, s.props.secondary])).map((b) => JSON.stringify(b));
    expect(buttons.some((b) => b?.includes("Ask about admission"))).toBe(false);
    expect(html(id, "")).toContain("Sample morning batch");
    expect(html(id, "services")).toContain("Sample morning batch");
    const page = html(id, "admission");
    expect(page).toContain('action="../admission-enquiry"');
    expect(page).toContain('<option value="Sample morning batch · Sample course · Sample date">');
    expect(html(id, "")).toMatch(/Seats<\/dt><dd>2</);
  });

  it("gives a static website WhatsApp and a call instead, and no empty batch block", async () => {
    const { id, site } = await make("tutor", "business-modern", { mode: "static", languages: ["en"], batches: [] });
    expect(site.server).toBeUndefined();
    const page = html(id, "admission");
    expect(page).not.toContain("admission-enquiry");
    expect(page).toContain("https://wa.me/");
    expect(html(id, "")).not.toContain("section batches");
  });

  it("runs the shipped server tests of an education website", async () => {
    const { id } = await make("school", "academy-bright");
    const result = await runModuleTests(projects.siteDir(id), projects.getSite(id).server?.modules ?? []);
    expect(result.failed, result.output.split("\n").filter((l) => /not ok|actual|expected|error|at /.test(l)).slice(0, 40).join("\n")).toBe(0);
  }, 300_000);
});

describe("hotel and travel packs", () => {
  const services = [{ name: "Sample offer", summary: "Sample.", price: "₹000", capacity: "Up to 3 guests", features: "Sample point one\nSample point two" }];
  const make = async (industryId: string, templateId: string, change: object = {}) => {
    const { id } = projects.createProject({ ...dynamicInput, industryId, templateId, services, ...change });
    await projects.generate(id);
    return { id, site: projects.getSite(id) };
  };
  const html = (id: string, path: string) => {
    projects.buildPreview(id, "/");
    return readFileSync(join(projects.previewDir(id), path, "index.html"), "utf8");
  };
  const english = (text: unknown) => (typeof text === "string" ? text : (text as { en?: string } | undefined)?.en);

  it("gives a hotel a booking request with dates and calls its list Rooms", async () => {
    const { id, site } = await make("hotel", "stay-resort", { languages: ["en"] });
    expect(site.server?.modules).toContain("travel-requests");
    expect(site.header.cta?.href).toBe("page:booking");
    expect(english(site.pages.find((p) => p.id === "services")?.navLabel)).toBe("Rooms");
    const rooms = html(id, "services");
    expect(rooms).toContain("Up to 3 guests");
    expect(rooms).toContain("<li>Sample point two</li>");
    const booking = html(id, "booking");
    expect(booking).toContain('action="../travel-request"');
    expect(booking).toContain('name="rooms"');
    expect(booking).not.toContain('name="to"');
  });

  it("gives a travel agency trips and a taxi rides, and static websites WhatsApp and a call", async () => {
    const agency = await make("travel-agency", "stay-resort", { languages: ["en"] });
    expect(english(agency.site.pages.find((p) => p.id === "services")?.title)).toBe("Tour packages");
    expect(html(agency.id, "trip")).toContain('name="from"');
    const taxi = await make("taxi-service", "business-modern", { mode: "static", languages: ["en"] });
    expect(taxi.site.server).toBeUndefined();
    expect(english(taxi.site.pages.find((p) => p.id === "services")?.title)).toBe("Cars and services");
    const page = html(taxi.id, "ride");
    expect(page).not.toContain("travel-request\"");
    expect(page).toContain("https://wa.me/");
  });

  it("gives the Voyage design the same trips and tour wording as the other travel design", async () => {
    const agency = await make("travel-agency", "voyage-trails", { languages: ["en"] });
    expect(english(agency.site.pages.find((p) => p.id === "services")?.title)).toBe("Tour packages");
    expect(html(agency.id, "trip")).toContain('name="from"');
  });

  it("gives an agency the Paper design with agency wording, a consultation request and no lawyer wording", async () => {
    const agency = await make("marketing-agency", "paper-studio", { languages: ["en"] });
    expect(english(agency.site.pages.find((p) => p.id === "services")?.title)).toBe("Services");
    expect(agency.site.server?.modules).toContain("consultation-requests");
    expect(html(agency.id, "")).not.toContain("Practice areas");
  });

  it("gives a website with a server a privacy page, linked from the footer, written in its languages", async () => {
    const dynamic = await make("marketing-agency", "paper-studio", { languages: ["en", "hi"] });
    const page = dynamic.site.pages.find((p) => p.id === "privacy");
    expect(page?.inNav).toBe(false);
    expect(html(dynamic.id, "")).toContain("Privacy notice");
    expect(html(dynamic.id, "privacy/")).toContain("When you send a form on this website");
    expect(html(dynamic.id, "hi/privacy/")).toContain("गोपनीयता सूचना");
  });

  const petForm = {
    id: "pet-checkup",
    title: { en: "Book a pet check-up", hi: "पालतू की जाँच" },
    intro: "Tell us about your pet.",
    thanks: "Thank you. We will call you to fix the day.",
    fields: [
      { id: "owner", label: "Your name", kind: "text", required: true },
      { id: "tel", label: "Phone", kind: "phone", required: true },
      { id: "pet-kind", label: "Kind of pet", kind: "choice", required: true, options: ["Dog", "Cat", "Other"] },
      { id: "vaccinated", label: "Vaccinated", kind: "yesno" },
      { id: "day", label: "Preferred day", kind: "date" },
      { id: "notes", label: "Anything we should know", kind: "longtext" },
    ],
  };

  it("gives each form of the business's own a page before the contact page, with its questions", async () => {
    const vet = await make("marketing-agency", "paper-studio", { customForms: [petForm] });
    expect(vet.site.server?.modules).toContain("custom-forms");
    const ids = vet.site.pages.map((p) => p.id);
    expect(ids.indexOf("form-pet-checkup")).toBe(ids.indexOf("contact") - 1);
    expect(vet.site.customForms[0]?.fields).toHaveLength(6);
    const page = html(vet.id, "pet-checkup/");
    for (const name of ["f_owner", "f_tel", "f_pet-kind", "f_vaccinated", "f_day", "f_notes"]) expect(page).toContain(`name="${name}"`);
    expect(page).toContain("Tell us about your pet.");
    expect(html(vet.id, "hi/pet-checkup/")).toContain("पालतू की जाँच");
    expect(html(vet.id, "")).toContain("pet-checkup/");
  });

  it("refuses forms that cannot work", async () => {
    const bad = (change: object) => projects.createProject({ ...dynamicInput, customForms: [{ ...petForm, ...change }] });
    expect(() => bad({ fields: [{ id: "kind", label: "Kind", kind: "choice", options: ["Only one"] }] })).toThrow(/at least two options/);
    expect(() => bad({ fields: [{ id: "kind", label: "Kind", kind: "text", options: ["A", "B"] }] })).toThrow(/cannot have options/);
    expect(() => bad({ fields: [] })).toThrow();
    expect(() => bad({ id: "Not Valid" })).toThrow();
    const { id } = projects.createProject({ ...dynamicInput, customForms: [{ ...petForm, id: "contact" }] });
    await expect(projects.generate(id)).rejects.toThrow(/same address as a page/);
  });

  it("runs the shipped server tests of a website with a form of its own", async () => {
    const { id } = await make("marketing-agency", "paper-studio", { customForms: [petForm] });
    const result = await runModuleTests(projects.siteDir(id), projects.getSite(id).server?.modules ?? []);
    expect(result.failed, result.output.split("\n").filter((l) => /not ok|error|actual|expected/.test(l)).slice(0, 40).join("\n")).toBe(0);
    expect(result.output).toMatch(/stores a valid answer with the questions as asked/);
    expect(result.output).toMatch(/downloads one form as a spreadsheet/);
  }, 300_000);

  it("adds the reviews module on request, shows its link in the footer, and its own tests pass", async () => {
    const { id, site } = await make("marketing-agency", "paper-studio", { reviews: true });
    expect(site.server?.modules).toContain("reviews");
    expect(html(id, "")).toContain('action="reviews" method="get"');
    const plain = await make("marketing-agency", "paper-studio");
    expect(plain.site.server?.modules).not.toContain("reviews");
    expect(html(plain.id, "")).not.toContain('action="reviews"');
    const result = await runModuleTests(projects.siteDir(id), site.server?.modules ?? []);
    expect(result.failed, result.output.split("\n").filter((l) => /not ok|error|actual|expected/.test(l)).slice(0, 40).join("\n")).toBe(0);
    expect(result.output).toMatch(/keeps a new review as waiting/);
    expect(result.output).toMatch(/cannot change the words of a review/);
  }, 300_000);

  it("passes the quality check and works alone after delivery with reviews", async () => {
    const { id } = await make("marketing-agency", "paper-studio", { reviews: true, languages: ["en", "hi"] });
    const report = await runQc(id);
    expect(report.checks.filter((c) => c.result === "FAIL")).toEqual([]);
    const result = await exportProject(id, { draft: true });
    expect(result.checks.filter((c) => c.result !== "PASS")).toEqual([]);
    expect(result.verified).toBe(true);
    expect(existsSync(join(result.folder, "website-source", "src", "kit", "server", "modules", "reviews", "index.tsx"))).toBe(true);
    expect(existsSync(join(result.folder, "website-source", "src", "kit", "sections", "reviews.tsx"))).toBe(true);
  }, 400_000);

  it("adds the membership module on request and its own tests pass", async () => {
    const { id, site } = await make("marketing-agency", "paper-studio", { membership: true });
    expect(site.server?.modules).toContain("membership");
    const plain = await make("marketing-agency", "paper-studio");
    expect(plain.site.server?.modules).not.toContain("membership");
    const result = await runModuleTests(projects.siteDir(id), site.server?.modules ?? []);
    expect(result.failed, result.output.split("\n").filter((l) => /not ok|error|actual|expected/.test(l)).slice(0, 40).join("\n")).toBe(0);
    expect(result.output).toMatch(/clamps the end of a short month/);
    expect(result.output).toMatch(/lists what ends within a week/);
  }, 300_000);

  it("passes the quality check and works alone after delivery with membership", async () => {
    const { id } = await make("marketing-agency", "paper-studio", { membership: true, languages: ["en", "hi"] });
    const report = await runQc(id);
    expect(report.checks.filter((c) => c.result === "FAIL")).toEqual([]);
    const result = await exportProject(id, { draft: true });
    expect(result.checks.filter((c) => c.result !== "PASS")).toEqual([]);
    expect(result.verified).toBe(true);
    expect(existsSync(join(result.folder, "website-source", "src", "kit", "server", "modules", "membership", "index.tsx"))).toBe(true);
  }, 400_000);

  it("adds the quotations module on request with the invoicing module it needs, and its own tests pass", async () => {
    const { id, site } = await make("marketing-agency", "paper-studio", { quotations: true });
    expect(site.server?.modules).toEqual(expect.arrayContaining(["quotations", "invoicing"]));
    const plain = await make("marketing-agency", "paper-studio");
    expect(plain.site.server?.modules).not.toContain("quotations");
    const result = await runModuleTests(projects.siteDir(id), site.server?.modules ?? []);
    expect(result.failed, result.output.split("\n").filter((l) => /not ok|error|actual|expected/.test(l)).slice(0, 40).join("\n")).toBe(0);
    expect(result.output).toMatch(/becomes one draft invoice with the same lines/);
    expect(result.output).toMatch(/speaks the language of the quotation/);
  }, 300_000);

  it("passes the quality check and works alone after delivery with quotations", async () => {
    const { id } = await make("marketing-agency", "paper-studio", { quotations: true, languages: ["en", "hi"] });
    const report = await runQc(id);
    expect(report.checks.filter((c) => c.result === "FAIL")).toEqual([]);
    const result = await exportProject(id, { draft: true });
    expect(result.checks.filter((c) => c.result !== "PASS")).toEqual([]);
    expect(result.verified).toBe(true);
    expect(existsSync(join(result.folder, "website-source", "src", "kit", "server", "modules", "quotations", "index.tsx"))).toBe(true);
  }, 400_000);

  it("leaves other designs' wording alone", async () => {
    const { site } = await make("school", "academy-bright");
    expect(english(site.pages.find((p) => p.id === "services")?.navLabel)).toBe("Courses");
  });

  for (const [industryId, templateId] of [["resort", "stay-resort"], ["travel-agency", "stay-resort"], ["taxi-service", "business-modern"]] as const) {
    it(`runs the shipped server tests of a ${industryId} website`, async () => {
      const { id } = await make(industryId, templateId);
      const result = await runModuleTests(projects.siteDir(id), projects.getSite(id).server?.modules ?? []);
      expect(result.failed, result.output.split("\n").filter((l) => /not ok|error|actual|expected/.test(l)).slice(0, 40).join("\n")).toBe(0);
    }, 300_000);
  }
});

describe("property packs", () => {
  const properties = [
    { name: "Sample flat", purpose: "sale", type: "apartment", status: "ready", location: "Sample Nagar", price: "₹00", configuration: "2 BHK", features: "Sample point one\nSample point two", registration: "SAMPLE-0000" },
    { name: "Sample shop", purpose: "rent", type: "shop", location: "Demo Vihar" },
    { name: "Sample house", purpose: "sale", type: "house", status: "sold", location: "Demo Vihar" },
  ];
  const make = async (industryId: string, templateId: string, change: object = {}) => {
    const { id } = projects.createProject({ ...dynamicInput, industryId, templateId, products: [], properties, ...change });
    await projects.generate(id);
    return { id, site: projects.getSite(id) };
  };
  const html = (id: string, path: string) => {
    projects.buildPreview(id, "/");
    return readFileSync(join(projects.previewDir(id), path, "index.html"), "utf8");
  };
  const english = (text: unknown) => (typeof text === "string" ? text : (text as { en?: string } | undefined)?.en);

  it("gives an agency a list that can be narrowed, a page per property and site visits", async () => {
    const { id, site } = await make("real-estate", "estate-prime", { languages: ["en", "hi"] });
    expect(site.server?.modules).toContain("site-visits");
    expect(site.header.cta?.href).toBe("page:visit");
    expect(site.pages.flatMap((p) => p.sections.map((s) => s.type))).not.toContain("products");
    const list = html(id, "properties");
    for (const mark of ['class="f-sale"', 'class="f-shop"', 'class="f-at1"', "prop is-sale is-apartment is-at0"]) expect(list).toContain(mark);
    expect(list).toContain('href="../property/sample-flat/"');
    const flat = html(id, "property/sample-flat");
    expect(flat).toContain("SAMPLE-0000");
    expect(flat).toContain("<li>Sample point two</li>");
    expect(flat).toContain('name="property" value="sample-flat"');
    expect(flat).toContain('action="../../visit-request"');
    // The language switch stays on the same property.
    expect(flat).toContain('href="../../hi/property/sample-flat/"');
    expect(html(id, "property/sample-house")).not.toContain("visit-request");
    expect(html(id, "visit")).not.toContain('value="sample-house"');
  });

  it("adds a list page to a design without one, offers WhatsApp on static websites and calls them projects for a construction company", async () => {
    const { id, site } = await make("construction-company", "business-modern", { mode: "static", languages: ["en"] });
    expect(site.server).toBeUndefined();
    expect(english(site.pages.find((p) => p.id === "products")?.navLabel)).toBe("Projects");
    expect(html(id, "projects")).toContain("prop is-rent is-shop");
    const page = html(id, "property/sample-flat");
    expect(page).not.toContain("visit-request");
    expect(page).toContain("https://wa.me/");
    const built = html(id, "");
    expect(built).toContain("Sample flat");
  });

  it("asks for listings where none were entered", async () => {
    const { id } = await make("builder", "industry-forge", { languages: ["en"], properties: [] });
    expect(html(id, "products")).toContain('data-placeholder="addProperties"');
  });

  for (const [industryId, templateId] of [["real-estate", "estate-prime"], ["builder", "industry-forge"]] as const) {
    it(`runs the shipped server tests of a ${industryId} website`, async () => {
      const { id } = await make(industryId, templateId);
      const result = await runModuleTests(projects.siteDir(id), projects.getSite(id).server?.modules ?? []);
      expect(result.failed, result.output.split("\n").filter((l) => /not ok|error|actual|expected/.test(l)).slice(0, 40).join("\n")).toBe(0);
    }, 300_000);
  }

  it("passes the quality check and works alone after delivery", async () => {
    const { id } = await make("real-estate", "estate-prime", { languages: ["en"] });
    const report = await runQc(id);
    expect(report.checks.filter((c) => c.result === "FAIL")).toEqual([]);
    expect(report.checks.find((c) => c.name === "Lists can be narrowed")?.result).toBe("PASS");
    const result = await exportProject(id, { draft: true });
    expect(result.checks.filter((c) => c.result !== "PASS")).toEqual([]);
    expect(result.verified).toBe(true);
  }, 400_000);
});

describe("retail pack", () => {
  const products = [
    { name: "Sample saree", category: "Silk", availability: "available", price: "₹00", options: "Sample colours", code: "SAMPLE-1", features: "Sample point one\nSample point two", image: "item.svg" },
    { name: "Sample dupatta", category: "Cotton", availability: "made to order" },
    { name: "Sample stole", category: "Cotton", availability: "sold out" },
  ];
  const make = async (industryId: string, templateId: string, change: object = {}) => {
    const { id } = projects.createProject({ ...dynamicInput, industryId, templateId, services: [], products, ...change });
    projects.addUpload(id, "item.svg", new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="500"><rect width="400" height="500" fill="#999"/></svg>'));
    await projects.generate(id);
    return { id, site: projects.getSite(id) };
  };
  const html = (id: string, path: string) => {
    projects.buildPreview(id, "/");
    return readFileSync(join(projects.previewDir(id), path, "index.html"), "utf8");
  };
  const english = (text: unknown) => (typeof text === "string" ? text : (text as { en?: string } | undefined)?.en);

  it("gives a shop a catalogue that can be narrowed, a page per product and an enquiry", async () => {
    const { id, site } = await make("saree-store", "boutique-saree", { languages: ["en", "hi"] });
    expect(site.server?.modules).toContain("product-enquiries");
    expect(site.header.cta?.href).toBe("page:ask");
    expect(site.pages.flatMap((p) => p.sections.map((s) => s.type))).not.toContain("products");
    // The design keeps its own words for the list it already had.
    const featured = site.pages[0]!.sections.find((s) => s.type === "catalogue");
    expect([featured?.variant, english(featured?.props.title), featured?.props.limit]).toEqual(["featured", "Our collection", 8]);
    const list = html(id, "collection");
    for (const mark of ['class="f-cat0"', 'class="f-cat1"', 'class="f-order"', "entry ware is-cat0 is-available"]) expect(list).toContain(mark);
    expect(list).toContain('href="../product/sample-saree/"');
    const saree = html(id, "product/sample-saree");
    expect(saree).toContain("SAMPLE-1");
    expect(saree).toContain("<li>Sample point two</li>");
    expect(saree).toContain('name="product" value="sample-saree"');
    expect(saree).toContain('action="../../product-enquiry"');
    expect(saree).toContain('href="../../hi/product/sample-saree/"');
    // Something out of stock can still be asked about.
    expect(html(id, "product/sample-stole")).toContain("product-enquiry");
  });

  it("adds a products page to a design without one and offers WhatsApp on static websites", async () => {
    const { id, site } = await make("hardware-store", "business-modern", { mode: "static", languages: ["en"] });
    expect(site.server).toBeUndefined();
    expect(site.pages.some((p) => p.id === "products" && p.slug === "products")).toBe(true);
    expect(html(id, "products")).toContain("entry ware is-cat1 is-order");
    const page = html(id, "product/sample-saree");
    expect(page).not.toContain("product-enquiry");
    expect(page).toContain("https://wa.me/");
    expect(html(id, "")).toContain("Sample saree");
    // On a design that had no product list the products follow the opening.
    expect(site.pages[0]!.sections.map((s) => s.type).slice(0, 2)).toEqual(["hero", "catalogue"]);
    // A product with nothing but its facts gets no empty column beside them.
    expect(html(id, "product/sample-dupatta")).toContain('class="about solo"');
    expect(page).not.toContain('class="about solo"');
  });

  it("asks for products where none were entered", async () => {
    const { id } = await make("gift-shop", "boutique-saree", { languages: ["en"], products: [] });
    expect(html(id, "collection")).toContain('data-placeholder="addProducts"');
  });

  for (const [industryId, templateId] of [["saree-store", "boutique-saree"], ["grocery-store", "business-modern"]] as const) {
    it(`runs the shipped server tests of a ${industryId} website`, async () => {
      // A grocery list is long: the owner must still be able to save it in the admin area.
      const long = industryId === "grocery-store" ? [...products, ...Array.from({ length: 147 }, (_, i) => ({ name: `Sample item ${i + 1}` }))] : products;
      const { id } = await make(industryId, templateId, { products: long });
      const result = await runModuleTests(projects.siteDir(id), projects.getSite(id).server?.modules ?? []);
      expect(result.failed, result.output.split("\n").filter((l) => /not ok|error|actual|expected/.test(l)).slice(0, 40).join("\n")).toBe(0);
    }, 300_000);
  }

  it("passes the quality check and works alone after delivery, with the original pictures", async () => {
    const { id } = await make("saree-store", "boutique-saree", { languages: ["en"] });
    const report = await runQc(id);
    expect(report.checks.filter((c) => c.result === "FAIL")).toEqual([]);
    expect(report.checks.find((c) => c.name === "Lists can be narrowed")?.result).toBe("PASS");
    const result = await exportProject(id, { draft: true });
    expect(result.checks.filter((c) => c.result !== "PASS")).toEqual([]);
    expect(result.verified).toBe(true);
    expect(existsSync(join(result.folder, "assets", "item.svg"))).toBe(true);
  }, 400_000);
});

describe("professional pack", () => {
  const services = [
    { name: "Sample filing", summary: "Short.", price: "₹00", documents: "Sample paper one\nSample paper two" },
    { name: "Sample meeting", summary: "Short." },
  ];
  const make = async (industryId: string, templateId: string, change: object = {}) => {
    const { id } = projects.createProject({ ...dynamicInput, industryId, templateId, services, ...change });
    await projects.generate(id);
    return { id, site: projects.getSite(id) };
  };
  const html = (id: string, path: string) => {
    projects.buildPreview(id, "/");
    return readFileSync(join(projects.previewDir(id), path, "index.html"), "utf8");
  };

  it("gives professionals a consultation page with the documents of each service", async () => {
    const { id, site } = await make("chartered-accountant", "counsel-classic", { languages: ["en", "hi"] });
    expect(site.server?.modules).toContain("consultation-requests");
    expect(site.header.cta?.href).toBe("page:consultation");
    const page = html(id, "consultation");
    expect(page).toContain('action="../consultation-request"');
    expect(page).toContain('href="#documents"');
    expect(page).toContain("<li>Sample paper two</li>");
    expect(page).toContain('<option value="sample-filing">Sample filing</option>');
    // Only the service that has documents is listed with them.
    expect(page).not.toContain("<h3>Sample meeting</h3>");
    const service = html(id, "service/sample-filing");
    expect(service).toContain("<li>Sample paper one</li>");
    expect(service).toContain('href="../../consultation/"');
    expect(html(id, "service/sample-meeting")).not.toContain('class="included"');
    // The design's contact buttons lead to the request instead.
    expect(html(id, "")).toContain('href="consultation/"');
  });

  it("leaves the document list out where none was given, and offers WhatsApp on static websites", async () => {
    const { id, site } = await make("lawyer", "business-modern", { mode: "static", languages: ["en"], services: [{ name: "Sample meeting", summary: "Short." }] });
    expect(site.server).toBeUndefined();
    const page = html(id, "consultation");
    expect(page).not.toContain("consultation-request\"");
    expect(page).toContain("https://wa.me/");
    expect(page).not.toContain("consultation-checklist");
    expect(page).not.toContain('href="#documents"');
  });

  for (const [industryId, templateId] of [["chartered-accountant", "counsel-classic"], ["marketing-agency", "business-modern"]] as const) {
    it(`runs the shipped server tests of a ${industryId} website`, async () => {
      const { id } = await make(industryId, templateId);
      const result = await runModuleTests(projects.siteDir(id), projects.getSite(id).server?.modules ?? []);
      expect(result.failed, result.output.split("\n").filter((l) => /not ok|error|actual|expected/.test(l)).slice(0, 40).join("\n")).toBe(0);
    }, 300_000);
  }

  it("passes the quality check and works alone after delivery", async () => {
    const { id } = await make("chartered-accountant", "counsel-classic", { languages: ["en"] });
    const report = await runQc(id);
    expect(report.checks.filter((c) => c.result === "FAIL")).toEqual([]);
    expect(report.checks.find((c) => c.name === "Visitor and owner in a real browser")?.result).toBe("PASS");
    const result = await exportProject(id, { draft: true });
    expect(result.checks.filter((c) => c.result !== "PASS")).toEqual([]);
    expect(result.verified).toBe(true);
  }, 400_000);
});

describe("trades pack", () => {
  const services = [{ name: "Sample wiring work", summary: "Short.", price: "₹00" }, { name: "Sample fault check", summary: "Short." }];
  const areas = [{ name: { en: "Sample Nagar", hi: "सैंपल नगर" }, note: "Sample note" }, { name: "Demo Vihar" }];
  const make = async (industryId: string, templateId: string, change: object = {}) => {
    const { id } = projects.createProject({ ...dynamicInput, industryId, templateId, services, areas, ...change });
    await projects.generate(id);
    return { id, site: projects.getSite(id) };
  };
  const html = (id: string, path: string) => {
    projects.buildPreview(id, "/");
    return readFileSync(join(projects.previewDir(id), path, "index.html"), "utf8");
  };

  it("gives tradespeople a service request with the address and their areas", async () => {
    const { id, site } = await make("electrician", "fix-pro");
    expect(site.server?.modules).toContain("service-requests");
    expect(site.header.cta?.href).toBe("page:request");
    const page = html(id, "request");
    expect(page).toContain('action="../service-request"');
    expect(page).toContain('name="address"');
    expect(page).not.toContain('name="destination"');
    expect(page).toContain('<option value="Sample Nagar">Sample Nagar</option>');
    // The Hindi page shows the Hindi name and sends the name the office reads.
    expect(html(id, "hi/request")).toContain('<option value="Sample Nagar">सैंपल नगर</option>');
    const home = html(id, "");
    expect(home).toContain("<strong>Sample Nagar</strong><span>Sample note</span>");
    // The design's visit buttons lead to the request instead.
    expect(home).not.toContain("Request a visit");
    expect(home).toContain('href="request/"');
  });

  it("asks transport companies for two addresses, on any of the designs", async () => {
    const { id, site } = await make("logistics", "business-modern", { languages: ["en"] });
    expect(site.server?.modules).toContain("service-requests");
    const page = html(id, "request");
    expect(page).toContain('name="destination"');
    expect(page).toContain('value="move"');
    expect(page).not.toContain('name="area"');
  });

  it("shows no empty area list, and offers WhatsApp on static websites", async () => {
    const { id, site } = await make("plumber", "fix-pro", { mode: "static", languages: ["en"], areas: [] });
    expect(site.server).toBeUndefined();
    const page = html(id, "request");
    expect(page).not.toContain('service-request"');
    expect(page).toContain("https://wa.me/");
    expect(page).not.toContain("serviceareas");
    expect(html(id, "")).not.toContain("Areas we serve");
  });

  for (const [industryId, templateId] of [["electrician", "fix-pro"], ["logistics", "business-modern"]] as const) {
    it(`runs the shipped server tests of a ${industryId} website`, async () => {
      const { id } = await make(industryId, templateId, industryId === "logistics" ? { areas: [] } : {});
      const result = await runModuleTests(projects.siteDir(id), projects.getSite(id).server?.modules ?? []);
      expect(result.failed, result.output.split("\n").filter((l) => /not ok|error|actual|expected/.test(l)).slice(0, 40).join("\n")).toBe(0);
    }, 300_000);
  }

  it("passes the quality check and works alone after delivery", async () => {
    const { id } = await make("electrician", "fix-pro", { languages: ["en"] });
    const report = await runQc(id);
    expect(report.checks.filter((c) => c.result === "FAIL")).toEqual([]);
    expect(report.checks.find((c) => c.name === "Visitor and owner in a real browser")?.result).toBe("PASS");
    const result = await exportProject(id, { draft: true });
    expect(result.checks.filter((c) => c.result !== "PASS")).toEqual([]);
    expect(result.verified).toBe(true);
  }, 400_000);
});

describe("creative packs", () => {
  const services = [{ name: "Sample package", summary: "Short.", price: "₹00" }];
  const works = [
    { name: "Sample celebration", category: { en: "Weddings", hi: "शादियाँ" }, summary: "Short.", image: "one.svg", photos: ["two.svg", "one.svg"], video: "https://example.com/film" },
    { name: "Sample portrait", category: "Portraits", summary: "Short." },
  ];
  const make = async (industryId: string, templateId: string, change: object = {}) => {
    const { id } = projects.createProject({ ...dynamicInput, industryId, templateId, services, works, ...change });
    // Different sizes: two identical files would rightly become one picture.
    for (const [name, width] of [["one.svg", 40], ["two.svg", 60]] as const) writeFileSync(join(projects.originalsDir(id), name), `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="30"><rect width="${width}" height="30"/></svg>`);
    await projects.generate(id);
    return { id, site: projects.getSite(id) };
  };
  const html = (id: string, path: string) => {
    projects.buildPreview(id, "/");
    return readFileSync(join(projects.previewDir(id), path, "index.html"), "utf8");
  };

  it("gives photographers their work with a page each and a date enquiry", async () => {
    const { id, site } = await make("photographer", "lens-portfolio");
    expect(site.server?.modules).toContain("event-enquiries");
    expect(site.header.cta?.href).toBe("page:date-enquiry");
    expect(site.content.works[0]?.photos).toHaveLength(1);
    const list = html(id, "work");
    expect(list).toContain('class="finder"');
    expect(list).toContain("Sample portrait");
    const piece = html(id, "work/sample-celebration");
    expect(piece).toContain('href="https://example.com/film"');
    expect(piece).toContain('href="../../date-enquiry/"');
    expect(piece.match(/<img /g)?.length).toBeGreaterThanOrEqual(2);
    expect(html(id, "hi/work")).toContain("शादियाँ");
    const form = html(id, "date-enquiry");
    expect(form).toContain('action="../event-enquiry"');
    expect(form).toContain('name="endDate"');
    expect(html(id, "")).toContain("Sample celebration");
  });

  it("asks artists about a project, on any of the designs", async () => {
    const { id, site } = await make("artist", "business-modern", { languages: ["en"] });
    expect(site.header.cta?.href).toBe("page:project-enquiry");
    const form = html(id, "project-enquiry");
    expect(form).toContain('value="project"');
    expect(form).not.toContain('name="endDate"');
    expect(form).not.toContain('name="guests"');
  });

  it("does without a work page where none was entered, and offers WhatsApp on static websites", async () => {
    const { id, site } = await make("event-planner", "lens-portfolio", { mode: "static", languages: ["en"], works: [] });
    expect(site.server).toBeUndefined();
    expect(site.pages.some((p) => p.id === "work")).toBe(false);
    expect(html(id, "")).not.toContain("Selected work");
    const page = html(id, "date-enquiry");
    expect(page).not.toContain('event-enquiry"');
    expect(page).toContain("https://wa.me/");
  });

  for (const [industryId, templateId] of [["videographer", "lens-portfolio"], ["personal-portfolio", "business-modern"]] as const) {
    it(`runs the shipped server tests of a ${industryId} website`, async () => {
      const { id } = await make(industryId, templateId, industryId === "personal-portfolio" ? { services: [] } : {});
      const result = await runModuleTests(projects.siteDir(id), projects.getSite(id).server?.modules ?? []);
      expect(result.failed, result.output.split("\n").filter((l) => /not ok|error|actual|expected/.test(l)).slice(0, 40).join("\n")).toBe(0);
    }, 300_000);
  }

  it("passes the quality check and works alone after delivery", async () => {
    const { id } = await make("photographer", "lens-portfolio", { languages: ["en"] });
    const report = await runQc(id);
    expect(report.checks.filter((c) => c.result === "FAIL")).toEqual([]);
    expect(report.checks.find((c) => c.name === "Visitor and owner in a real browser")?.result).toBe("PASS");
    expect(report.checks.find((c) => c.name === "Lists can be narrowed")?.result).toBe("PASS");
    const result = await exportProject(id, { draft: true });
    expect(result.checks.filter((c) => c.result !== "PASS")).toEqual([]);
    expect(result.verified).toBe(true);
    expect(existsSync(join(result.folder, "assets", "two.svg"))).toBe(true);
  }, 400_000);
});

describe("appointment booking", () => {
  const services = [{ name: "Sample cut", summary: "Short.", price: "₹00" }, { name: "Sample colour", summary: "Short." }];
  const team = [{ name: "Sample Person", role: "Sample role" }];
  const booking = {
    services: [{ name: "sample cut", minutes: 30, buffer: 10 }, { name: "Sample colour", minutes: 60 }],
    people: [{ name: "Sample Person", services: ["Sample cut"], hours: [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, from: "10:00", to: "19:00" })) }, { name: "Second Person", hours: [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, from: "10:00", to: "19:00" })) }],
    closed: [{ from: "2030-01-01", to: "2030-01-01", person: "Second Person" }],
  };
  const make = async (change: object = {}) => {
    const { id } = projects.createProject({ ...dynamicInput, industryId: "salon", templateId: "business-modern", services, team, booking, ...change });
    const record = await projects.generate(id);
    return { id, site: projects.getSite(id), notes: record.generated?.notes.join(" ") ?? "" };
  };
  const html = (id: string, path: string) => {
    projects.buildPreview(id, "/");
    return readFileSync(join(projects.previewDir(id), path, "index.html"), "utf8");
  };
  const sections = (site: ReturnType<typeof projects.getSite>) => site.pages.flatMap((p) => p.sections.map((s) => s.type));

  it("takes the place of the request form once working times are given", async () => {
    const { id, site } = await make();
    expect(site.server?.modules).toContain("appointment-booking");
    expect(site.server?.modules).toContain("notifications");
    expect(site.server?.modules).toContain("payments");
    expect(site.server?.modules).not.toContain("appointment-requests");
    expect(sections(site)).toContain("booking");
    expect(sections(site)).not.toContain("appointment");
    expect(site.header.cta).toMatchObject({ href: "page:appointment", label: { en: "Book appointment" } });
    expect(site.booking).toMatchObject({ mode: "approval", people: [{ id: "sample-person", services: ["sample-cut"] }, { id: "second-person" }], closed: [{ person: "second-person" }] });
    expect(site.booking?.services.map((s) => s.service)).toEqual(["sample-cut", "sample-colour"]);
    const page = html(id, "appointment");
    expect(page).toContain('<form action="../book" method="get">');
    expect(page).not.toContain("data-placeholder=\"addBooking\"");
    expect(html(id, "hi/appointment")).toContain("अपॉइंटमेंट बुक करें");
  });

  it("tells how a booking is cancelled, from the rules the website works by, and invents none", async () => {
    const { id, site } = await make({ booking: { ...booking, cancelHours: 24 } });
    expect(site.pages.find((p) => p.id === "refunds")?.inNav).toBe(false);
    const page = html(id, "refunds");
    expect(page).toContain("You can cancel online up to this many hours before the start: 24.");
    expect(page).not.toContain('data-placeholder="addPolicy"');
    expect(html(id, "")).toContain("Cancellation and refunds");
    expect(html(id, "hi/refunds")).toContain("रद्द करना और रिफ़ंड");
    const paid = await make({ booking: { ...booking, services: [{ name: "sample cut", minutes: 30, price: 500, advanceFixed: 100 }] } });
    expect(html(paid.id, "refunds")).toContain('data-placeholder="addPolicy"');
    const worded = await make({ booking: { ...booking, policy: "Sample words of the business." } });
    expect(html(worded.id, "refunds")).toContain("Sample words of the business.");
    const without = await make({ booking: undefined });
    expect(without.site.pages.some((p) => p.id === "refunds")).toBe(false);
  });

  it("keeps the request form without working times, and stays out of static websites", async () => {
    const asking = await make({ booking: undefined });
    expect(asking.site.server?.modules).toContain("appointment-requests");
    expect(sections(asking.site)).not.toContain("booking");
    const fixed = await make({ mode: "static" });
    expect(fixed.site.server).toBeUndefined();
    expect(fixed.site.booking).toBeUndefined();
    expect(fixed.notes).toMatch(/Booking times were entered but ignored/);
    expect(html(fixed.id, "appointment")).not.toContain('book" method');
  });

  it("asks for what is missing and refuses names that match nothing", async () => {
    const empty = await make({ booking: undefined, modules: ["enquiry-management", "appointment-booking"] });
    expect(empty.notes).toMatch(/cannot be delivered/);
    expect(html(empty.id, "appointment")).toContain("data-placeholder");
    const wrong = { ...booking, services: [{ name: "Sample perm", minutes: 30 }] };
    await expect(make({ booking: wrong })).rejects.toThrow(/no service called "Sample perm"/);
    await expect(make({ booking: { ...booking, closed: [{ from: "2030-01-01", to: "2030-01-01", person: "Nobody" }] } })).rejects.toThrow(/no person/);
  });

  for (const [industryId, templateId] of [["salon", "business-modern"], ["gym", "business-modern"]] as const) {
    it(`runs the shipped server tests of a ${industryId} website that takes bookings`, async () => {
      const { id } = await make({ industryId, templateId });
      const result = await runModuleTests(projects.siteDir(id), projects.getSite(id).server?.modules ?? []);
      expect(result.failed, result.output.split("\n").filter((l) => /not ok|error|actual|expected/.test(l)).slice(0, 40).join("\n")).toBe(0);
    }, 300_000);
  }

  it("passes the quality check and works alone after delivery", async () => {
    const { id } = await make({ languages: ["en"] });
    const report = await runQc(id);
    expect(report.checks.filter((c) => c.result === "FAIL")).toEqual([]);
    const walked = report.checks.find((c) => c.name === "Visitor and owner in a real browser")?.detail;
    expect(walked).toMatch(/appointment booked, confirmed/);
    expect(walked).toMatch(/WhatsApp message waiting, marked as sent/);
    expect(report.checks.filter((c) => c.result === "NOT APPLICABLE").map((c) => c.name)).not.toContain("Booking, cart, checkout and payments");
    expect(report.checks.map((c) => c.name)).toContain("Cart and checkout");
    const result = await exportProject(id, { draft: true });
    expect(result.checks.filter((c) => c.result !== "PASS")).toEqual([]);
    expect(result.verified).toBe(true);
  }, 400_000);
});

describe("class seats", () => {
  const classes = [{ day: "Monday", time: "06:00 – 07:00", name: "Sample class", trainer: "Sample Trainer" }];
  const seats = {
    mode: "instant",
    classes: [
      { name: "Sample morning class", trainer: "Sample Trainer", days: [1, 3, 5], time: "06:00", minutes: 60, seats: 12 },
      { name: "Sample evening class", days: [2, 4, 6], time: "18:00", minutes: 60, seats: 3, price: 300, advancePercent: 50 },
    ],
    closed: [{ from: "2030-01-01", to: "2030-01-01", class: "Sample evening class" }],
  };
  const make = async (change: object = {}) => {
    const { id } = projects.createProject({ ...dynamicInput, industryId: "gym", templateId: "business-modern", classes, seats, ...change });
    const record = await projects.generate(id);
    return { id, site: projects.getSite(id), notes: record.generated?.notes.join(" ") ?? "" };
  };
  const html = (id: string, path: string) => {
    projects.buildPreview(id, "/");
    return readFileSync(join(projects.previewDir(id), path, "index.html"), "utf8");
  };

  it("sells seats of the classes on a gym's timetable", async () => {
    const { id, site } = await make();
    expect(site.server?.modules).toEqual(expect.arrayContaining(["class-seats", "notifications", "payments"]));
    expect(site.seats).toMatchObject({ mode: "instant", classes: [{ id: "sample-morning-class", seats: 12 }, { id: "sample-evening-class", seats: 3 }], closed: [{ class: "sample-evening-class" }] });
    expect(html(id, "services")).toContain('action="../seats"');
    expect(html(id, "hi/services")).toContain("सीट बुक करें");
  });

  it("stays out of static websites and asks for what is missing", async () => {
    const fixed = await make({ mode: "static" });
    expect(fixed.site.server).toBeUndefined();
    expect(fixed.site.seats).toBeUndefined();
    expect(fixed.notes).toMatch(/Class seats were entered but ignored/);
    const plain = await make({ seats: undefined });
    expect(plain.site.server?.modules).not.toContain("class-seats");
    expect(html(plain.id, "services")).not.toContain('action="../seats"');
    const empty = await make({ seats: undefined, modules: ["enquiry-management", "class-seats"] });
    expect(empty.notes).toMatch(/Class seats: give at least one class/);
  });

  it("refuses classes that cannot be held and holidays that match nothing", async () => {
    const one = seats.classes[0] as object;
    await expect(make({ seats: { ...seats, classes: [{ ...one, days: [] }] } })).rejects.toThrow();
    await expect(make({ seats: { ...seats, classes: [{ ...one, days: [1], date: "2030-03-04" }] } })).rejects.toThrow();
    await expect(make({ seats: { ...seats, classes: [{ ...one, seats: 0 }] } })).rejects.toThrow();
    await expect(make({ seats: { ...seats, closed: [{ from: "2030-01-01", to: "2030-01-01", class: "Nothing" }] } })).rejects.toThrow(/no class called "Nothing"/);
  });

  it("runs the shipped server tests of a website that sells seats", async () => {
    const { id } = await make();
    const result = await runModuleTests(projects.siteDir(id), projects.getSite(id).server?.modules ?? []);
    expect(result.failed, result.output.split("\n").filter((l) => /not ok|error|actual|expected/.test(l)).slice(0, 40).join("\n")).toBe(0);
  }, 300_000);

  it("passes the quality check and works alone after delivery", async () => {
    const { id } = await make({ languages: ["en"], seats: { ...seats, policy: "Sample words of the business." } });
    const report = await runQc(id);
    expect(report.checks.filter((c) => c.result === "FAIL")).toEqual([]);
    expect(report.checks.find((c) => c.name === "Visitor and owner in a real browser")?.detail).toMatch(/class seats booked, confirmed/);
    const result = await exportProject(id, { draft: true });
    expect(result.checks.filter((c) => c.result !== "PASS")).toEqual([]);
    expect(result.verified).toBe(true);
  }, 400_000);
});

describe("table bookings", () => {
  const tables = {
    mode: "instant",
    tables: [
      { name: "Sample table for two", seats: 2, count: 3 },
      { name: "Sample long table", seats: 8 },
    ],
    hours: [1, 2, 3, 4, 5, 6, 0].map((day) => ({ day, from: "12:00", to: "21:30" })),
    closed: [{ from: "2030-01-01", to: "2030-01-01" }],
  };
  const menu = [{ category: "Starters", items: [{ name: "Sample paneer", price: "₹000", diet: "veg" }] }];
  const make = async (change: object = {}) => {
    const { id } = projects.createProject({ ...dynamicInput, industryId: "restaurant", templateId: "table-restaurant", menu, tables, ...change });
    const record = await projects.generate(id);
    return { id, site: projects.getSite(id), notes: record.generated?.notes.join(" ") ?? "" };
  };
  const html = (id: string, path: string) => {
    projects.buildPreview(id, "/");
    return readFileSync(join(projects.previewDir(id), path, "index.html"), "utf8");
  };

  it("books tables of a restaurant, and keeps the order request", async () => {
    const { id, site } = await make();
    expect(site.server?.modules).toEqual(expect.arrayContaining(["table-bookings", "food-requests", "notifications", "payments"]));
    expect(site.tables).toMatchObject({ mode: "instant", stayMinutes: 90, tables: [{ id: "sample-table-for-two", seats: 2, count: 3 }, { id: "sample-long-table", seats: 8, count: 1 }] });
    const page = html(id, "reservation");
    expect(page).toContain('action="../tables"');
    expect(page).toContain('action="../food-request"');
    expect(page.match(/action="\.\.\/food-request"/g)?.length).toBe(1);
    expect(html(id, "hi/reservation")).toContain("टेबल बुक करें");
    // Nothing on the way to a table that can be booked may still call it a request.
    expect(site.header.cta).toMatchObject({ href: "page:reservation", label: { en: "Book a table", hi: "टेबल बुक करें" } });
    expect(site.pages.find((p) => p.id === "reservation")?.title).toMatchObject({ en: "Book a table" });
    expect(html(id, "")).not.toContain("Request a table");
    expect(page).not.toContain("Your table is held only after we confirm it");
  });

  it("stays out of static websites and asks for what is missing", async () => {
    const fixed = await make({ mode: "static" });
    expect(fixed.site.server).toBeUndefined();
    expect(fixed.site.tables).toBeUndefined();
    expect(fixed.notes).toMatch(/Tables were entered but ignored/);
    const plain = await make({ tables: undefined });
    expect(plain.site.server?.modules).not.toContain("table-bookings");
    expect(html(plain.id, "reservation")).not.toContain('action="../tables"');
    expect(plain.site.header.cta).toMatchObject({ label: { en: "Request a table" } });
    expect(fixed.site.header.cta).toMatchObject({ label: { en: "Request a table" } });
    const empty = await make({ tables: undefined, modules: ["enquiry-management", "table-bookings"] });
    expect(empty.notes).toMatch(/Table bookings: give at least one kind of table/);
    expect(empty.site.header.cta).toMatchObject({ label: { en: "Request a table" } });
    const bakery = await make({ industryId: "bakery", templateId: "bakery-cocoa" });
    expect(bakery.site.server?.modules).not.toContain("table-bookings");
    expect(bakery.notes).toMatch(/Tables were entered but ignored/);
  });

  it("refuses tables that cannot be booked and times that make no sense", async () => {
    await expect(make({ tables: { ...tables, tables: [{ name: "Sample", seats: 0 }] } })).rejects.toThrow();
    await expect(make({ tables: { ...tables, hours: [{ day: 1, from: "20:00", to: "12:00" }] } })).rejects.toThrow();
    await expect(make({ tables: { ...tables, advanceFixed: 100, advancePerGuest: 10 } })).rejects.toThrow();
    await expect(make({ tables: { ...tables, closed: [{ from: "2030-02-01", to: "2030-01-01" }] } })).rejects.toThrow();
  });

  it("runs the shipped server tests of a website that books tables", async () => {
    const { id } = await make();
    const result = await runModuleTests(projects.siteDir(id), projects.getSite(id).server?.modules ?? []);
    expect(result.failed, result.output.split("\n").filter((l) => /not ok|error|actual|expected/.test(l)).slice(0, 40).join("\n")).toBe(0);
  }, 300_000);

  it("passes the quality check and works alone after delivery", async () => {
    const { id } = await make({ languages: ["en"] });
    const report = await runQc(id);
    expect(report.checks.filter((c) => c.result === "FAIL")).toEqual([]);
    expect(report.checks.find((c) => c.name === "Visitor and owner in a real browser")?.detail).toMatch(/table booked, confirmed/);
    expect(report.checks.filter((c) => c.result === "NOT APPLICABLE").map((c) => c.name).join()).not.toMatch(/Booking|payments|Email/);
    expect(report.gaps.find((g) => g.title === "Needed only at deployment")?.items.join()).toContain("Email notification of new enquiries");
    const result = await exportProject(id, { draft: true });
    expect(result.checks.filter((c) => c.result !== "PASS")).toEqual([]);
    expect(result.verified).toBe(true);
  }, 400_000);
});

describe("room bookings", () => {
  const rooms = {
    mode: "approval",
    rooms: [
      { name: "Sample double room", guests: 2, count: 3, price: 3000 },
      { name: "Sample family room", guests: 4, count: 1 },
    ],
    closed: [{ from: "2030-01-01", to: "2030-01-02", room: "Sample family room" }],
  };
  const make = async (change: object = {}, industryId = "hotel") => {
    const { id } = projects.createProject({ ...dynamicInput, industryId, templateId: "stay-resort", rooms, ...change });
    const record = await projects.generate(id);
    return { id, site: projects.getSite(id), notes: record.generated?.notes.join(" ") ?? "" };
  };
  const html = (id: string, path: string) => {
    projects.buildPreview(id, "/");
    return readFileSync(join(projects.previewDir(id), path, "index.html"), "utf8");
  };

  it("books rooms of a hotel by the night instead of asking for them", async () => {
    const { id, site } = await make();
    expect(site.server?.modules).toEqual(expect.arrayContaining(["room-bookings", "travel-requests", "notifications", "payments"]));
    expect(site.rooms).toMatchObject({ mode: "approval", noticeDays: 1, rooms: [{ id: "sample-double-room", guests: 2, count: 3, price: 3000 }, { id: "sample-family-room", guests: 4, count: 1 }], closed: [{ room: "sample-family-room" }] });
    const page = html(id, "booking");
    expect(page).toContain('<form class="roomlink" action="../rooms" method="get">');
    expect(page).not.toContain('action="../travel-request"');
    expect(html(id, "hi/booking")).toContain("कमरा बुक करें");
    expect(site.header.cta).toMatchObject({ href: "page:booking", label: { en: "Book a room", hi: "कमरा बुक करें" } });
    expect(site.pages.find((p) => p.id === "booking")?.title).toMatchObject({ en: "Book a room" });
    expect(html(id, "")).not.toContain("Booking request");
  });

  it("stays out of static websites and other packs, and asks for what is missing", async () => {
    const fixed = await make({ mode: "static" });
    expect(fixed.site.server).toBeUndefined();
    expect(fixed.site.rooms).toBeUndefined();
    expect(fixed.notes).toMatch(/Rooms were entered but ignored/);
    const plain = await make({ rooms: undefined });
    expect(plain.site.server?.modules).not.toContain("room-bookings");
    expect(html(plain.id, "booking")).toContain('action="../travel-request"');
    expect(plain.site.header.cta).toMatchObject({ label: { en: "Booking request" } });
    expect(fixed.site.header.cta).toMatchObject({ label: { en: "Booking request" } });
    const empty = await make({ rooms: undefined, modules: ["enquiry-management", "room-bookings"] });
    expect(empty.notes).toMatch(/Room bookings: give at least one kind of room/);
    expect(empty.site.header.cta).toMatchObject({ label: { en: "Booking request" } });
    // A travel agency and a taxi service keep their requests: only a stay can book rooms.
    const agency = await make({}, "travel-agency");
    expect(agency.site.server?.modules).not.toContain("room-bookings");
    expect(agency.notes).toMatch(/Rooms were entered but ignored/);
  });

  it("refuses rooms that cannot be booked and rules that make no sense", async () => {
    await expect(make({ rooms: { ...rooms, rooms: [{ name: "Sample", guests: 0 }] } })).rejects.toThrow();
    await expect(make({ rooms: { ...rooms, rooms: [{ name: "Sample", guests: 2, advanceFixed: 100, advancePercent: 10, price: 500 }] } })).rejects.toThrow();
    await expect(make({ rooms: { ...rooms, rooms: [{ name: "Sample", guests: 2, advancePercent: 10 }] } })).rejects.toThrow();
    await expect(make({ rooms: { ...rooms, minNights: 5, maxNights: 2 } })).rejects.toThrow();
    await expect(make({ rooms: { ...rooms, closed: [{ from: "2030-02-01", to: "2030-01-01" }] } })).rejects.toThrow();
    await expect(make({ rooms: { ...rooms, closed: [{ from: "2030-01-01", to: "2030-01-02", room: "A room that is not listed" }] } })).rejects.toThrow(/no kind of room called/);
  });

  it("runs the shipped server tests of a website that books rooms", async () => {
    const { id } = await make();
    const result = await runModuleTests(projects.siteDir(id), projects.getSite(id).server?.modules ?? []);
    expect(result.failed, result.output.split("\n").filter((l) => /not ok|error|actual|expected/.test(l)).slice(0, 40).join("\n")).toBe(0);
  }, 300_000);

  it("passes the quality check and works alone after delivery", async () => {
    const { id } = await make({ languages: ["en"] });
    const report = await runQc(id);
    expect(report.checks.filter((c) => c.result === "FAIL")).toEqual([]);
    expect(report.checks.find((c) => c.name === "Visitor and owner in a real browser")?.detail).toMatch(/room booked, confirmed/);
    expect(report.checks.filter((c) => c.result === "NOT APPLICABLE").map((c) => c.name).join()).not.toMatch(/Booking|payments|Email/);
    expect(report.gaps.find((g) => g.title === "Needed only at deployment")?.items.join()).toContain("Email notification of new enquiries");
    const result = await exportProject(id, { draft: true });
    expect(result.checks.filter((c) => c.result !== "PASS")).toEqual([]);
    expect(result.verified).toBe(true);
  }, 400_000);
});

describe("online store", () => {
  const store = {
    products: [
      { product: "Sample silk saree", price: 500, stock: 20 },
      { product: "Sample cotton saree", price: 250 },
    ],
    deliveryCharge: 50,
    freeAbove: 1000,
    pickup: true,
    cod: true,
    online: true,
  };
  const products = [
    { name: "Sample silk saree", price: "₹0,000", summary: "Sample.", options: "Red, Blue" },
    { name: "Sample cotton saree", price: "₹000", summary: "Sample." },
    { name: "Sample printed saree", price: "₹000", summary: "Sample." },
  ];
  const make = async (change: object = {}, industryId = "saree-store") => {
    const { id } = projects.createProject({ ...dynamicInput, industryId, templateId: "boutique-saree", products, store, ...change });
    const record = await projects.generate(id);
    return { id, site: projects.getSite(id), notes: record.generated?.notes.join(" ") ?? "" };
  };
  const html = (id: string, path: string) => {
    projects.buildPreview(id, "/");
    return readFileSync(join(projects.previewDir(id), path, "index.html"), "utf8");
  };

  it("sells straight from the clothes rail and the look", async () => {
    const { id } = projects.createProject({ ...dynamicInput, industryId: "saree-store", templateId: "boutique-runway", products: products.map((p) => ({ ...p, image: "piece.svg" })), store });
    writeFileSync(join(projects.originalsDir(id), "piece.svg"), '<svg xmlns="http://www.w3.org/2000/svg" width="60" height="140"><circle cx="30" cy="30" r="20"/></svg>');
    await projects.generate(id);
    const onSale = projects.getSite(id).store?.products.length ?? 0;
    expect(onSale).toBeGreaterThan(0);
    expect(html(id, "").match(/action="[^"]*shop\/add"/g)).toHaveLength(onSale * 2);
  });

  it("writes an invoice for an order when the website has both the store and invoicing", async () => {
    const { id, site } = await make({ invoicing: true });
    expect(site.server?.modules).toEqual(expect.arrayContaining(["online-store", "invoicing"]));
    const result = await runModuleTests(projects.siteDir(id), site.server?.modules ?? []);
    expect(result.failed, result.output.split("\n").filter((l) => /not ok|actual|expected|error|at /.test(l)).slice(0, 40).join("\n")).toBe(0);
    expect(result.output).toMatch(/an invoice for an online-store order/);
    expect(result.output).not.toMatch(/# skipped [1-9]/);
  }, 600_000);

  it("sells the products that have a price and keeps the rest as enquiries", async () => {
    const { id, site } = await make();
    expect(site.server?.modules).toEqual(expect.arrayContaining(["online-store", "product-enquiries", "notifications", "payments"]));
    expect(site.store).toMatchObject({ deliveryCharge: 50, freeAbove: 1000, pickup: true, cod: true, maxQuantity: 10, products: [{ id: "sample-silk-saree", price: 500, stock: 20 }, { id: "sample-cotton-saree", price: 250, stock: null }] });
    expect(html(id, "product/sample-silk-saree")).toContain("<h1>");
    expect(html(id, "refunds")).toContain("You can cancel an unpaid order online until we pack it.");
    expect(html(id, "refunds")).toContain('data-placeholder="addPolicy"');
  });

  it("stays out of static websites and other packs, and asks for what is missing", async () => {
    const fixed = await make({ mode: "static" });
    expect(fixed.site.server).toBeUndefined();
    expect(fixed.site.store).toBeUndefined();
    expect(fixed.notes).toMatch(/Products for sale were entered but ignored/);
    const plain = await make({ store: undefined });
    expect(plain.site.server?.modules).not.toContain("online-store");
    const empty = await make({ store: undefined, modules: ["enquiry-management", "online-store"] });
    expect(empty.notes).toMatch(/Online store: give at least one product/);
    const other = await make({}, "restaurant");
    expect(other.site.server?.modules ?? []).not.toContain("online-store");
    expect(other.notes).toMatch(/Products for sale were entered but ignored/);
  });

  it("refuses prices and products that make no sense", async () => {
    await expect(make({ store: { ...store, products: [{ product: "Sample silk saree", price: 0 }] } })).rejects.toThrow();
    await expect(make({ store: { ...store, products: [{ product: "Sample silk saree", price: 5.555 }] } })).rejects.toThrow();
    await expect(make({ store: { ...store, products: [{ product: "A product that is not listed", price: 5 }] } })).rejects.toThrow(/no product called/);
    await expect(make({ store: { ...store, products: [{ product: "Sample silk saree", price: 5 }, { product: "sample silk saree", price: 6 }] } })).rejects.toThrow();
    await expect(make({ store: { ...store, cod: false, pickup: false, online: false } })).rejects.toThrow();
  });

  it("runs the shipped server tests of an online store", async () => {
    const { id } = await make();
    const result = await runModuleTests(projects.siteDir(id), projects.getSite(id).server?.modules ?? []);
    expect(result.failed, result.output.split("\n").filter((l) => /not ok|error|actual|expected/.test(l)).slice(0, 40).join("\n")).toBe(0);
  }, 400_000);

  it("passes the quality check and works alone after delivery", async () => {
    const { id } = await make({ languages: ["en"], store: { ...store, policy: "Sample words of the business." } });
    const report = await runQc(id);
    expect(report.checks.filter((c) => c.result === "FAIL")).toEqual([]);
    expect(report.checks.find((c) => c.name === "Visitor and owner in a real browser")?.detail).toMatch(/product ordered, packed and sent/);
    const result = await exportProject(id, { draft: true });
    expect(result.checks.filter((c) => c.result !== "PASS")).toEqual([]);
    expect(result.verified).toBe(true);
  }, 500_000);
});

describe("delivery", () => {
  const zipNames = (file: string) => {
    const zip = unzipSync(readFileSync(file));
    const names = Object.keys(zip);
    return { zip, names, root: names[0]!.split("/")[0]! };
  };

  it("exports a dynamic website that installs, migrates, builds, starts and passes its tests alone", async () => {
    const { id } = projects.createProject(dynamicInput);
    await projects.generate(id);
    const report = await runQc(id);
    expect(report.blockers).toEqual([]);
    expect(report.checks.filter((c) => c.result === "FAIL")).toEqual([]);
    projects.approve(id, "Automated test");
    const result = await exportProject(id);
    expect(result.checks.filter((c) => c.result !== "PASS")).toEqual([]);
    expect(result.verified).toBe(true);

    const { zip, names, root } = zipNames(result.zip);
    const source = `${root}/website-source`;
    for (const file of ["src/kit/server/cli.ts", "src/kit/server/modules/enquiry-management/migrations/0001_enquiries.sql", "package-lock.json", ".env.example"]) expect(names).toContain(`${source}/${file}`);
    expect(names).toContain(`${root}/database/migrations/content-editing/0001_content.sql`);
    // Every server file that the instructions name is in the package.
    const deployment = ["DEPLOYMENT.md", "BACKUP_GUIDE.md"].map((f) => Buffer.from(zip[`${root}/${f}`]!).toString("utf8")).join();
    const named = [...new Set(deployment.match(/deploy\/[\w.-]+\w/g))].sort();
    expect(named).toEqual(["deploy/nginx.conf", "deploy/send-backup.sh", "deploy/setup.sh", "deploy/update.sh", "deploy/website-backup.service", "deploy/website-backup.timer", "deploy/website.service"]);
    for (const file of named) expect(names).toContain(`${source}/${file}`);
    // deploy/setup.sh fills these in by name.
    const shipped = (file: string) => Buffer.from(zip[`${source}/${file}`]!).toString("utf8");
    expect(shipped("deploy/nginx.conf")).toMatch(/server_name your-domain\.example;[\s\S]*proxy_pass http:\/\/127\.0\.0\.1:4321;/);
    for (const name of ["PUBLIC_ORIGIN", "TRUST_PROXY"]) expect(shipped(".env.example")).toMatch(new RegExp(`^${name}=`, "m"));
    expect(shipped("deploy/setup.sh")).not.toContain("\r");
    const away = /return 503 '(.*)';/.exec(Buffer.from(zip[`${source}/deploy/nginx.conf`]!).toString("utf8"))?.[1] ?? "";
    expect(away.match(/<section lang="\w+"/g)).toEqual(projects.getSite(id).locales.list.map((l) => `<section lang="${l}"`));
    expect(away).not.toMatch(/['$]/); // either would break the nginx file
    const { seo, assets } = projects.getSite(id);
    for (const file of [seo.share, ...Object.values(assets).map((x) => x.share)]) if (file) expect(names).toContain(`${source}/public/${file}`);
    expect(names.some((n) => /\.db$|netlify\.toml$|scripts\/preview\.ts$/.test(n))).toBe(false);
    const pkg = JSON.parse(Buffer.from(zip[`${source}/package.json`]!).toString("utf8"));
    expect(Object.keys(pkg.dependencies).sort()).toEqual(["react", "react-dom", "tsx", "zod"]);
    expect(pkg.engines.node).toBe(">=24");
  }, 400_000);

  it("ships only the selected modules, and that smaller website also works alone", async () => {
    const { id } = projects.createProject({ ...dynamicInput, languages: ["en"], modules: ["enquiry-management"] });
    await projects.generate(id);
    expect(projects.getSite(id).server?.modules).toEqual(["customer-accounts", "enquiry-management"]);
    await runQc(id);
    const result = await exportProject(id, { draft: true });
    expect(result.checks.filter((c) => c.result !== "PASS")).toEqual([]);
    const { names } = zipNames(result.zip);
    expect(names.some((n) => n.includes("content-editing"))).toBe(false);
    expect(existsSync(join(result.folder, "database", "migrations", "enquiry-management"))).toBe(true);
  }, 400_000);

  it("keeps static exports free of any server code", async () => {
    const { id } = projects.createProject(fullInput);
    await projects.generate(id);
    await runQc(id);
    const result = await exportProject(id, { draft: true });
    expect(result.verified).toBe(true);
    const { zip, names, root } = zipNames(result.zip);
    expect(names.some((n) => n.includes("/server/") || n.endsWith(".sql"))).toBe(false);
    const pkg = JSON.parse(Buffer.from(zip[`${root}/website-source/package.json`]!).toString("utf8"));
    expect(pkg.engines.node).toBe(">=22.12");
    expect(pkg.scripts.preview).toBeDefined();
  }, 300_000);
});

describe("packs for organisations, pharmacies and suppliers", () => {
  const services = [{ name: "Sample service", summary: "Short." }];
  const products = [{ name: "Sample item", price: "₹000", summary: "Sample." }];
  const make = async (industryId: string, templateId: string) => {
    const { id } = projects.createProject({ ...dynamicInput, industryId, templateId, services, products });
    await projects.generate(id);
    return { id, site: projects.getSite(id) };
  };
  const html = (id: string, path: string) => {
    projects.buildPreview(id, "/");
    return readFileSync(join(projects.previewDir(id), path, "index.html"), "utf8");
  };
  const cases = [
    ["general-business", "business-modern", "business", "consultation-requests", "meeting"],
    ["startup", "business-modern", "business", "consultation-requests", "meeting"],
    ["corporate", "counsel-classic", "business", "consultation-requests", "meeting"],
    ["custom", "business-modern", "business", "consultation-requests", "meeting"],
    ["ngo", "business-modern", "organisation", "event-enquiries", "get-involved"],
    ["religious-organisation", "business-modern", "organisation", "event-enquiries", "get-involved"],
    ["pharmacy", "clinic-calm", "pharmacy", "product-enquiries", "ask"],
    ["manufacturer", "industry-forge", "supply", "product-enquiries", "ask"],
    ["distributor", "business-modern", "supply", "product-enquiries", "ask"],
  ] as const;
  for (const [industry, template, pack, module, page] of cases) {
    it(`gives a ${industry} website the ${pack} pack: its page and its server module`, async () => {
      const { id, site } = await make(industry, template);
      expect(site.server?.modules).toContain(module);
      expect(site.header.cta?.href).toBe(`page:${page}`);
      expect(site.pages.some((p) => p.id === page)).toBe(true);
      expect(site.server?.modules).not.toContain("online-store");
      expect(html(id, page)).toContain("<form");
    }, 120_000);
  }

  for (const [industry, template] of [["corporate", "counsel-classic"], ["ngo", "business-modern"], ["pharmacy", "clinic-calm"], ["manufacturer", "industry-forge"]] as const) {
    it(`passes the quality check and the shipped server tests as a ${industry} website`, async () => {
      const { id } = await make(industry, template);
      const report = await runQc(id);
      expect(report.checks.filter((c) => c.result === "FAIL")).toEqual([]);
      expect(report.checks.find((c) => c.name === "Visitor and owner in a real browser")?.result).toBe("PASS");
      const result = await runModuleTests(projects.siteDir(id), projects.getSite(id).server?.modules ?? []);
      expect(result.failed, result.output.split("\n").filter((l) => /not ok|error|actual|expected/.test(l)).slice(0, 40).join("\n")).toBe(0);
    }, 600_000);
  }
});

describe("invoicing in the engine", () => {
  const generate = async (change: object) => {
    const { id } = projects.createProject({ ...dynamicInput, industryId: "chartered-accountant", templateId: "counsel-classic", ...change });
    const record = await projects.generate(id);
    return { id, site: projects.getSite(id), notes: record.generated?.notes.join(" ") ?? "" };
  };

  it("adds the invoicing module to a dynamic website that asks for it, and to no other", async () => {
    const asked = await generate({ invoicing: true });
    expect(asked.site.server?.modules).toContain("invoicing");
    expect(asked.site.server?.modules).toContain("consultation-requests");
    expect((await generate({})).site.server?.modules).not.toContain("invoicing");
    const fixed = await generate({ invoicing: true, mode: "static" });
    expect(fixed.site.server).toBeUndefined();
    expect(fixed.notes).toMatch(/Invoicing was asked for but ignored/);
  });
});
