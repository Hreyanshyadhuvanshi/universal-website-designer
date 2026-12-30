/** Industry, template and module registries. Adding a JSON file extends the engine. */
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { registry as sections } from "@uwe/site-kit/sections/index";
import { checkModule, moduleContractSchema, type ServerModule } from "@uwe/site-kit/server/contract";
import { serverModules } from "@uwe/site-kit/server/modules/index";
import { type Link, linkSchema, pageSchema, sectionSchema, SHOWROOM_VARIANTS, textSchema, themeSchema } from "@uwe/site-kit/schema";
import { z } from "zod";
import { ENGINE_ROOT, readJson } from "./paths";

export const MODES = ["static", "dynamic", "booking", "ecommerce", "catalogue", "custom"] as const;
export type Mode = (typeof MODES)[number];
/** Modes the engine can really generate today. */
export const AVAILABLE_MODES: readonly Mode[] = ["static", "dynamic", "catalogue"];

export const industrySchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string(),
  category: z.string(),
  schemaType: z.string().regex(/^[A-Za-z]+$/),
  templates: z.array(z.string()).min(1),
  modules: z.array(z.string()).default([]),
  complianceNotes: z.array(z.string()).default([]),
  /** Profession pack that adds its own page and server modules to any template */
  pack: z.string().optional(),
});
export type Industry = z.infer<typeof industrySchema>;

const templatePageSchema = pageSchema.extend({
  /** Drop the whole page when this content list is empty. */
  requires: z.enum(["services", "products", "menu", "team", "gallery", "faqs", "testimonials", "highlights", "works"]).optional(),
});
export type TemplatePage = z.infer<typeof templatePageSchema>;

export const templateSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string(),
  version: z.string(),
  description: z.string(),
  style: z.string(),
  supportedIndustries: z.array(z.string()),
  supportedModes: z.array(z.enum(MODES)),
  optionalModules: z.array(z.string()).default([]),
  theme: themeSchema,
  header: z.object({ variant: z.enum(["classic", "centered", "bar", "minimal", "solid", "blend", "pill"]), cta: linkSchema.optional() }),
  footer: z.object({ variant: z.enum(["columns", "centered", "compact", "solid"]), note: textSchema.default("") }),
  features: z.object({ serviceDetailPages: z.boolean().default(false) }).default({ serviceDetailPages: false }),
  pages: z.array(templatePageSchema).min(1),
});
export type Template = z.infer<typeof templateSchema>;

export const packSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string(),
  description: z.string(),
  /** A template that already has this section keeps its own pages and buttons */
  sectionType: z.string(),
  /** Added to dynamic websites that have the section, unless server modules were chosen by hand */
  dynamicModules: z.array(z.string()).default([]),
  cta: linkSchema,
  page: templatePageSchema,
  /** Pages added only to a template that has no page with the same id */
  extraPages: z.array(templatePageSchema).default([]),
  /** English labels of a template's contact-page buttons that promise what the pack's page does; the pack's button takes their place */
  replacesButtons: z.array(z.string()).default([]),
  /** A template's titles, menu names and button labels with this English wording take the pack's wording */
  retitle: z.record(z.string(), textSchema).default({}),
  /** Sections the pack puts into pages the template already has (the home page when it has no such page) */
  inserts: z
    .array(
      z.object({
        page: z.string(),
        /** Placed after the first section of this type, otherwise before the closing call to action */
        after: z.string(),
        /** Where to go instead of the end when the page has no section of that type */
        orAfter: z.string().optional(),
        /** Take that section's place instead */
        replace: z.boolean().default(false),
        /** When taking a place, keep the title, buttons and other settings the design gave that section */
        keepProps: z.boolean().default(false),
        sections: z.array(sectionSchema).min(1),
      }),
    )
    .default([]),
  /** What a dynamic website gets instead when it takes bookings: the section and server modules in place of the request ones */
  booking: z.object({ sectionType: z.string(), dynamicModules: z.array(z.string()).min(1), retitle: z.record(z.string(), textSchema).default({}) }).strict().optional(),
  /** True when the pack's class timetable can sell seats on a dynamic website (the class-seats module) */
  seats: z.boolean().default(false),
  /** True when the pack's table request can book tables on a dynamic website (the table-bookings module) */
  tables: z.boolean().default(false),
  /** True when the pack's stay request can book rooms by the night on a dynamic website (the room-bookings module) */
  rooms: z.boolean().default(false),
  /** Wording that takes the place of the request wording once the website really books tables or rooms */
  onlineRetitle: z.record(z.string(), textSchema).default({}),
  /** True when the pack's product list can sell online on a dynamic website (the online-store module) */
  store: z.boolean().default(false),
});
export type Pack = z.infer<typeof packSchema>;

export const moduleSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string(),
  version: z.string(),
  status: z.enum(["available", "planned"]),
  phase: z.number().int(),
  modes: z.array(z.enum(MODES)),
  dependencies: z.array(z.string()).default([]),
  requiredTables: z.array(z.string()).default([]),
  configSchema: z.record(z.string(), z.string()).default({}),
  components: z.array(z.string()).default([]),
  tests: z.array(z.string()).default([]),
  documentation: z.string(),
  /** Routes, permissions, environment variables and migrations of modules with a server part. */
  ...moduleContractSchema.shape,
  server: z.boolean().default(false),
});
export type ModuleDef = z.infer<typeof moduleSchema>;

function loadFolder<T extends { id: string }>(folder: string, schema: z.ZodType<T>): T[] {
  const dir = join(ENGINE_ROOT, folder);
  if (!existsSync(dir)) return [];
  const items: T[] = [];
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".json")).sort()) {
    const raw = readJson(join(dir, file));
    for (const entry of Array.isArray(raw) ? raw : [raw]) {
      const parsed = schema.safeParse(entry);
      if (!parsed.success) throw new Error(`Invalid entry in ${folder}/${file}: ${z.prettifyError(parsed.error)}`);
      if (items.some((i) => i.id === parsed.data.id)) throw new Error(`Duplicate id "${parsed.data.id}" in ${folder}`);
      items.push(parsed.data);
    }
  }
  return items;
}

export const loadIndustries = (): Industry[] => loadFolder("industries", industrySchema);
export const loadTemplates = (): Template[] => loadFolder("templates", templateSchema);
export const loadPacks = (): Pack[] => loadFolder("packs", packSchema);

export function getPack(id: string): Pack {
  const found = loadPacks().find((p) => p.id === id);
  if (!found) throw new Error(`Unknown profession pack "${id}"`);
  return found;
}

const english = (text: Link["label"]) => (typeof text === "string" ? text : (text.en ?? ""));

/** Titles, menu names and button labels with a listed English wording take the new wording. */
export function retitle(template: Pick<Template, "header" | "pages">, words: Pack["retitle"]): void {
  const renamed = <T extends Link["label"]>(text: T) => structuredClone(words[english(text)] ?? text) as T;
  if (template.header.cta) template.header.cta.label = renamed(template.header.cta.label);
  for (const page of template.pages) {
    page.navLabel = renamed(page.navLabel);
    page.title = renamed(page.title);
    for (const section of page.sections) {
      if (section.props.title) section.props.title = renamed(section.props.title);
      for (const button of [section.props.primary, section.props.secondary]) if (button) button.label = renamed(button.label);
    }
  }
}

/** The same pages, with times that can be booked in place of the request form. */
export function asBooking(template: Template, pack: Pack): Template {
  const booking = pack.booking;
  if (!booking) return template;
  const result = structuredClone(template);
  for (const section of result.pages.flatMap((p) => p.sections)) if (section.type === pack.sectionType) section.type = booking.sectionType;
  retitle(result, booking.retitle);
  return result;
}

/** The template with the pack's page before the contact page, its call to action in front and its sections in place. */
export function withPack(template: Template, pack: Pack): Template {
  // A shop floor only shows products; the list and the enquiry page still have to come from the pack.
  if (template.pages.some((p) => p.sections.some((s) => s.type === pack.sectionType && !SHOWROOM_VARIANTS.includes(s.variant)))) return template;
  const result = structuredClone(template);
  for (const extra of pack.extraPages) {
    if (result.pages.some((p) => p.id === extra.id)) continue;
    const at = result.pages.findIndex((p) => p.id === "contact");
    result.pages.splice(at < 0 ? result.pages.length : at, 0, structuredClone(extra));
  }
  const contact = result.pages.findIndex((p) => p.id === "contact");
  // The header button leads there; a menu entry as well would crowd the bar. Minimal headers have no button.
  result.pages.splice(contact < 0 ? result.pages.length : contact, 0, { ...structuredClone(pack.page), inNav: template.header.variant === "minimal" });
  result.header.cta = structuredClone(pack.cta);
  // The pages the pack adds get the same page heading as the design's own inner pages.
  const heading = template.pages.flatMap((p) => p.sections).find((s) => s.type === "pagehead")?.variant;
  if (heading) {
    const added = new Set([pack.page.id, ...pack.extraPages.map((p) => p.id)]);
    for (const page of result.pages.filter((p) => added.has(p.id))) {
      for (const section of page.sections) if (section.type === "pagehead") section.variant = heading;
    }
  }
  retitle(result, pack.retitle);
  for (const section of result.pages.flatMap((p) => p.sections)) {
    for (const key of ["primary", "secondary"] as const) {
      const button = section.props[key];
      if (button?.href === "page:contact" && pack.replacesButtons.includes(english(button.label))) section.props[key] = structuredClone(pack.cta);
    }
  }
  const hero = result.pages.find((p) => p.slug === "")?.sections.find((s) => s.type === "hero");
  if (hero) hero.props.primary = structuredClone(pack.cta);
  for (const insert of pack.inserts) {
    const page = result.pages.find((p) => p.id === insert.page) ?? result.pages.find((p) => p.slug === "");
    if (!page) continue;
    const added = structuredClone(insert.sections).filter((s) => !page.sections.some((x) => x.type === s.type));
    if (!added.length) continue;
    const anchor = page.sections.findIndex((s) => s.type === insert.after);
    const closing = page.sections.findIndex((s) => s.type === "cta");
    const replaced = insert.replace ? page.sections[anchor] : undefined;
    if (replaced && insert.keepProps && added[0]) added[0].props = { ...added[0].props, ...replaced.props };
    const other = page.sections.findIndex((s) => s.type === insert.orAfter);
    if (anchor >= 0) page.sections.splice(insert.replace ? anchor : anchor + 1, insert.replace ? 1 : 0, ...added);
    else if (other >= 0) page.sections.splice(other + 1, 0, ...added);
    else page.sections.splice(closing < 0 ? page.sections.length : closing, 0, ...added);
  }
  return result;
}
/**
 * The technical contract of a server module is declared once, in its code inside
 * site-kit, and copied into the registry here, so the two can never disagree.
 */
function withServerContract(module: ModuleDef): ModuleDef {
  const code: ServerModule | undefined = serverModules[module.id];
  if (!code) {
    if (module.server || module.routes.length || module.migrations.length) throw new Error(`Module "${module.id}" declares a server part but has no code in site-kit`);
    return module;
  }
  if (module.status !== "available") throw new Error(`Module "${module.id}" has server code but is not marked available`);
  const contract = checkModule(code);
  return { ...module, ...contract, version: code.version, requiredTables: code.tables, server: true };
}

export function loadModules(): ModuleDef[] {
  const modules = loadFolder("modules", moduleSchema).map(withServerContract);
  for (const id of Object.keys(serverModules)) if (!modules.some((m) => m.id === id)) throw new Error(`Server module "${id}" is missing from the modules/ registry`);
  return modules;
}

export function getIndustry(id: string): Industry {
  const found = loadIndustries().find((i) => i.id === id);
  if (!found) throw new Error(`Unknown industry "${id}"`);
  return found;
}

export function getTemplate(id: string): Template {
  const found = loadTemplates().find((t) => t.id === id);
  if (!found) throw new Error(`Unknown template "${id}"`);
  return found;
}

export function templateComponents(template: Template): string[] {
  const used = new Set(template.pages.flatMap((p) => p.sections.map((s) => `${s.type}/${s.variant}`)));
  return [...used].sort();
}

export const componentCatalogue = () =>
  Object.values(sections).map((s) => ({ type: s.type, version: s.version, variants: s.variants, description: s.description }));

/** Add dependencies, detect cycles and refuse modules that are not built yet. */
export function resolveModules(requested: string[], all: ModuleDef[] = loadModules()): ModuleDef[] {
  const byId = new Map(all.map((m) => [m.id, m]));
  const ordered: ModuleDef[] = [];
  const visiting = new Set<string>();
  const visit = (id: string, chain: string[]) => {
    if (ordered.some((m) => m.id === id)) return;
    const mod = byId.get(id);
    if (!mod) throw new Error(`Unknown module "${id}"${chain.length ? ` (required by ${chain.at(-1)})` : ""}`);
    if (visiting.has(id)) throw new Error(`Circular module dependency: ${[...chain, id].join(" → ")}`);
    visiting.add(id);
    for (const dep of mod.dependencies) visit(dep, [...chain, id]);
    visiting.delete(id);
    ordered.push(mod);
  };
  for (const id of requested) visit(id, []);
  return ordered;
}

export function assertModulesAvailable(modules: ModuleDef[]): void {
  const planned = modules.filter((m) => m.status !== "available");
  if (planned.length) {
    throw new Error(`These modules are not built yet: ${planned.map((m) => `${m.name} (Phase ${m.phase})`).join(", ")}. Remove them to generate a website now.`);
  }
}
