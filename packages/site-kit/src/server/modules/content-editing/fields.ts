/**
 * What the owner may edit, and how a submitted form becomes website content.
 * Images, page layout and design are deliberately not editable here.
 */
import { emailSchema, type LText, phoneSchema, type SiteConfig, webUrlSchema } from "../../../schema";

export interface Field {
  key: string;
  label: string;
  /** "text" and "long" exist once per language; the others are the same in every language */
  kind: "text" | "long" | "plain" | "phone" | "email" | "url";
  required?: boolean;
}

export type Item = Record<string, unknown>;

export interface EditableSection {
  key: string;
  label: string;
  /** Lists have several items; the others are one group of fields */
  list: boolean;
  fields: Field[];
  /** Shown only when a page of this website has a section of one of these types */
  sectionType?: string | string[];
  read: (site: SiteConfig) => Item[];
  write: (site: SiteConfig, items: Item[]) => void;
  /** New items of this list need an id */
  idPrefix?: string;
  blank?: Item;
}

const text = (key: string, label: string, required = false): Field => ({ key, label, kind: "text", required });
const long = (key: string, label: string, required = false): Field => ({ key, label, kind: "long", required });
const plain = (key: string, label: string, required = false): Field => ({ key, label, kind: "plain", required });

const BUSINESS_FIELDS: Field[] = [
  plain("name", "Business name", true),
  text("tagline", "Tagline"),
  long("description", "About the business"),
  { key: "phone", label: "Phone", kind: "phone" },
  { key: "whatsapp", label: "WhatsApp number", kind: "phone" },
  { key: "email", label: "Public email address", kind: "email" },
  text("address", "Street address"),
  plain("city", "City"),
  plain("region", "State"),
  plain("postalCode", "PIN code"),
  { key: "mapUrl", label: "Map link", kind: "url" },
];

const SOCIAL_FIELDS: Field[] = ["facebook", "instagram", "youtube", "linkedin", "x"].map((key) => ({ key, label: key === "x" ? "X" : key.charAt(0).toUpperCase() + key.slice(1), kind: "url" }));

type ContentKey = "services" | "products" | "team" | "faqs" | "highlights" | "testimonials" | "plans" | "classes";

function contentList(key: ContentKey, label: string, sectionType: string | string[], fields: Field[], blank: Item, idPrefix?: string): EditableSection {
  return {
    key,
    label,
    list: true,
    fields,
    sectionType,
    blank,
    idPrefix,
    read: (site) => structuredClone(site.content[key]) as unknown as Item[],
    write: (site, items) => {
      (site.content as unknown as Record<string, unknown>)[key] = items;
    },
  };
}

export const SECTIONS: EditableSection[] = [
  {
    key: "business",
    label: "Business details",
    list: false,
    fields: BUSINESS_FIELDS,
    read: (site) => [Object.fromEntries(BUSINESS_FIELDS.map((f) => [f.key, (site.business as unknown as Item)[f.key]]))],
    write: (site, [item]) => {
      Object.assign(site.business, item);
    },
  },
  {
    key: "hours",
    label: "Opening hours",
    list: true,
    fields: [text("days", "Days", true), text("time", "Time", true)],
    blank: { days: "", time: "" },
    read: (site) => structuredClone(site.business.hours) as unknown as Item[],
    write: (site, items) => {
      site.business.hours = items as unknown as SiteConfig["business"]["hours"];
    },
  },
  {
    key: "social",
    label: "Social media links",
    list: false,
    fields: SOCIAL_FIELDS,
    read: (site) => [{ ...site.business.social }],
    write: (site, [item]) => {
      site.business.social = Object.fromEntries(Object.entries(item ?? {}).filter(([, v]) => v)) as SiteConfig["business"]["social"];
    },
  },
  contentList("services", "Services", ["services", "ratelist"], [text("name", "Name", true), text("summary", "Short summary"), long("description", "Description"), text("price", "Price"), text("duration", "Duration"), text("category", "Price list heading")], { name: "", summary: "", description: "", price: "", duration: "", category: "", image: "" }, "service"),
  contentList("plans", "Plans and packages", "plans", [text("name", "Name", true), text("price", "Price"), text("period", "Price covers (such as per month)"), text("summary", "Short summary"), long("features", "What is included, one point per line")], { name: "", price: "", period: "", summary: "", features: "" }),
  contentList("classes", "Class timetable", "timetable", [text("day", "Day", true), text("time", "Time", true), text("name", "Class", true), text("trainer", "Trainer")], { day: "", time: "", name: "", trainer: "" }),
  contentList("products", "Products", "products", [text("name", "Name", true), text("summary", "Short summary"), text("price", "Price"), text("category", "Category")], { name: "", summary: "", price: "", category: "", image: "" }, "product"),
  contentList(
    "team",
    "Team",
    "team",
    [text("name", "Name", true), text("role", "Role"), long("bio", "About this person"), text("qualifications", "Qualifications"), plain("registration", "Registration number"), text("timings", "Available days and times")],
    { name: "", role: "", bio: "", image: "", qualifications: "", registration: "", timings: "" },
  ),
  contentList("faqs", "Questions and answers", "faq", [text("q", "Question", true), long("a", "Answer", true)], { q: "", a: "" }),
  contentList("highlights", "Highlights", "highlights", [text("title", "Title", true), text("text", "Text")], { title: "", text: "" }),
  contentList("testimonials", "Customer quotes (real ones only)", "testimonials", [long("quote", "Quote", true), text("name", "Customer name", true), text("source", "Source")], { quote: "", name: "", source: "" }),
];

export function sectionsFor(site: SiteConfig): EditableSection[] {
  const types = new Set(site.pages.flatMap((p) => p.sections.map((s) => s.type)));
  return SECTIONS.filter((s) => !s.sectionType || [s.sectionType].flat().some((type) => types.has(type)));
}

export const MAX_ITEMS = 100;
const LIMIT = { text: 300, long: 3000, plain: 120, phone: 20, email: 254, url: 500 } as const;

export const isLocalised = (field: Field) => field.kind === "text" || field.kind === "long";

export const inputName = (row: number, field: Field, locale = "") => `i${row}.${field.key}${locale ? `.${locale}` : ""}`;

/** What the input for one language shows. */
export function shown(value: unknown, locale: string, site: SiteConfig): string {
  if (typeof value === "string") return locale === site.locales.default ? value : "";
  const map = (value ?? {}) as Record<string, string>;
  if (site.locales.list.length === 1) return map[locale] || Object.values(map).find(Boolean) || "";
  return map[locale] ?? "";
}

const clean = (value: string | null) => (value ?? "").replace(/\r\n/g, "\n").trim();

function readLocalised(form: URLSearchParams, row: number, field: Field, original: unknown, site: SiteConfig): LText {
  const entries = site.locales.list.map((l) => [l, clean(form.get(inputName(row, field, l)))] as const);
  // Untouched fields keep exactly their stored shape.
  if (original !== undefined && entries.every(([l, v]) => v === shown(original, l, site).trim())) return original as LText;
  const filled = entries.filter(([, v]) => v);
  const others = Object.entries(typeof original === "object" && original ? (original as Record<string, string>) : {}).filter(([l]) => !site.locales.list.includes(l));
  if (!others.length) {
    if (!filled.length) return "";
    if (filled.length === 1 && filled[0]?.[0] === site.locales.default) return filled[0][1];
  }
  return Object.fromEntries([...others, ...filled]);
}

function problemWith(field: Field, value: string): string {
  if (value.length > LIMIT[field.kind]) return `is longer than ${LIMIT[field.kind]} characters`;
  if (field.kind === "phone" && !phoneSchema.safeParse(value).success) return "is not a valid phone number";
  if (field.kind === "email" && !emailSchema.safeParse(value).success) return "is not a valid email address";
  if (field.kind === "url" && !webUrlSchema.safeParse(value).success) return "must start with http:// or https://";
  return "";
}

function newId(prefix: string, name: LText, taken: Set<string>): string {
  const label = typeof name === "string" ? name : (name.en ?? "");
  const base = label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48).replace(/-+$/, "") || prefix;
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
  taken.add(id);
  return id;
}

export interface Submitted {
  items: Item[];
  errors: string[];
}

/** Rows are matched to stored items by their position; the caller has checked that the list is unchanged. */
export function readSubmitted(form: URLSearchParams, section: EditableSection, current: Item[], site: SiteConfig): Submitted {
  const errors: string[] = [];
  const items: Item[] = [];
  const rows = Math.min(Math.max(Math.trunc(Number(form.get("rows"))) || 0, 0), MAX_ITEMS + 1);
  const taken = new Set(current.map((i) => String(i.id ?? "")));
  const expected = section.list ? current.length : 1;
  if (rows < expected) errors.push("The form was incomplete. Reload the page and try again.");
  for (let row = 0; row < rows; row++) {
    const original = row < expected ? current[row] : undefined;
    if (section.list && form.get(`i${row}.remove`) === "yes") continue;
    const item: Item = { ...(original ?? section.blank) };
    let empty = true;
    const rowErrors: string[] = [];
    const where = section.list ? `Item ${row + 1}: ` : "";
    for (const field of section.fields) {
      const value = isLocalised(field) ? readLocalised(form, row, field, original?.[field.key], site) : clean(form.get(inputName(row, field)));
      const parts = typeof value === "string" ? [value] : Object.values(value);
      if (parts.some(Boolean)) empty = false;
      else if (field.required) rowErrors.push(`${where}${field.label} is required`);
      for (const part of parts) {
        const problem = problemWith(field, part);
        if (problem) rowErrors.push(`${where}${field.label} ${problem}`);
      }
      item[field.key] = value;
    }
    // The spare row for a new entry is ignored while it is completely empty.
    if (!original && empty) continue;
    errors.push(...rowErrors);
    if (!original && section.idPrefix) item.id = newId(section.idPrefix, item.name as LText, taken);
    items.push(item);
  }
  if (items.length > MAX_ITEMS) errors.push(`No more than ${MAX_ITEMS} items are possible`);
  return { items, errors };
}
