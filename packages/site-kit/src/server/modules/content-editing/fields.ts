/**
 * What the owner may edit, and how a submitted form becomes website content.
 * Images, page layout and design are deliberately not editable here.
 */
import { PAGE_TEXTS } from "./texts";
import { AVAILABILITY, emailSchema, type LText, phoneSchema, PROPERTY_PURPOSES, PROPERTY_STATES, PROPERTY_TYPES, type SiteConfig, webUrlSchema } from "../../../schema";

export interface Field {
  key: string;
  label: string;
  /** "text" and "long" exist once per language; the others are the same in every language */
  kind: "text" | "long" | "plain" | "phone" | "email" | "url" | "choice" | "number";
  required?: boolean;
  /** For "choice": stored value and what the owner reads */
  options?: [string, string][];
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
  /** Longer lists than usual, such as a menu */
  maxItems?: number;
  /** New items of this list need an id */
  idPrefix?: string;
  blank?: Item;
  /** The rows are fixed by the website file: nothing is added or removed, only the words change */
  fixed?: boolean;
  /** Fields that differ from row to row */
  fieldsFor?: (item: Item) => Field[];
  /** Says where a row belongs, so that the owner knows what he is editing: the page's own name, then parts that are translated */
  describe?: (item: Item, site: SiteConfig) => { name?: string; parts: string[] };
  /** Keeps only what differs from the website file, so that later changes to the file still show for the rest */
  compact?: (items: Item[], base: Item[]) => Item[];
  /** A long list is edited one group at a time (a page, for example) */
  groupOf?: (item: Item) => string;
  groups?: (site: SiteConfig) => { id: string; name?: string; label?: string }[];
}

export const fieldsOf = (section: EditableSection, item: Item | undefined): Field[] => (item && section.fieldsFor ? section.fieldsFor(item) : section.fields);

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

type ContentKey = "services" | "products" | "team" | "faqs" | "highlights" | "testimonials" | "plans" | "classes" | "batches" | "properties" | "areas" | "works";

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

const DIET_FIELD: Field = {
  key: "diet",
  label: "Food mark",
  kind: "choice",
  options: [
    ["", "No mark"],
    ["veg", "Veg"],
    ["nonveg", "Non-veg"],
    ["egg", "Contains egg"],
  ],
};

/** What the owner reads for each stored value of a listing. */
const choice = <T extends string>(key: string, label: string, values: readonly T[], names: Record<Exclude<T, "">, string>): Field => ({ key, label, kind: "choice", options: values.map((v) => [v, v === "" ? "Not said" : names[v as Exclude<T, "">]]) });

const PROPERTY_FIELDS: Field[] = [
  text("name", "Name of the property or project", true),
  choice("purpose", "For sale or rent", PROPERTY_PURPOSES, { sale: "For sale", rent: "For rent" }),
  choice("type", "Type", PROPERTY_TYPES, { apartment: "Flat or apartment", house: "House or villa", plot: "Plot or land", shop: "Shop", office: "Office", other: "Other" }),
  choice("status", "Status", PROPERTY_STATES, { ready: "Ready to move", construction: "Under construction", upcoming: "Coming soon", completed: "Completed", sold: "Sold", rented: "Rented out" }),
  text("location", "Locality"),
  text("price", "Price"),
  text("size", "Area (such as 1,200 sq ft carpet)"),
  text("configuration", "Layout (such as 2 BHK)"),
  text("summary", "Short summary"),
  long("description", "Description"),
  long("features", "Features, one point per line"),
  plain("registration", "RERA or registration number (only the real one)"),
];

const PRODUCT_FIELDS: Field[] = [text("name", "Name", true), text("summary", "Short summary"), text("price", "Price"), text("category", "Category")];
/** More to say where every product has its own page. */
const CATALOGUE_FIELDS: Field[] = [
  ...PRODUCT_FIELDS,
  choice("availability", "Availability", AVAILABILITY, { available: "Available", order: "Made to order", out: "Out of stock" }),
  text("options", "Sizes, colours or choices"),
  plain("code", "Item code"),
  long("description", "Description"),
  long("features", "Details, one point per line"),
];

/** Two headings are one when they agree in every language both of them have. */
function sameHeading(a: LText, b: LText, locale: string): boolean {
  const map = (value: LText) => (typeof value === "string" ? { [locale]: value } : value) as Record<string, string>;
  const left = map(a);
  const right = map(b);
  if (!left[locale] || left[locale] !== right[locale]) return JSON.stringify(left) === JSON.stringify(right);
  return Object.keys(left).every((l) => !right[l] || right[l] === left[l]);
}

/** The menu is edited as one list of dishes, each naming its heading; dishes with the same heading are shown together. */
const MENU: EditableSection = {
  key: "menu",
  label: "Menu",
  list: true,
  sectionType: "menu",
  maxItems: 300,
  fields: [text("category", "Menu heading (such as Starters)", true), text("name", "Item", true), text("price", "Price"), long("description", "Description"), DIET_FIELD],
  blank: { category: "", name: "", price: "", description: "", diet: "" },
  read: (site) => site.content.menu.flatMap((group) => group.items.map((item) => structuredClone({ category: group.category, ...item }) as unknown as Item)),
  write: (site, items) => {
    const groups: SiteConfig["content"]["menu"] = [];
    for (const { category, ...item } of items as unknown as (SiteConfig["content"]["menu"][number]["items"][number] & { category: LText })[]) {
      const group = groups.find((g) => sameHeading(g.category, category, site.locales.default));
      if (!group) groups.push({ category, items: [item] });
      else {
        // A new dish typed with the heading in one language only keeps the translations the heading already has.
        if (typeof category !== "string") group.category = { ...category, ...(typeof group.category === "string" ? { [site.locales.default]: group.category } : group.category) };
        group.items.push(item);
      }
    }
    site.content.menu = groups;
  },
};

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
  contentList("services", "Services", ["services", "ratelist"], [text("name", "Name", true), text("summary", "Short summary"), long("description", "Description"), text("price", "Price"), text("duration", "Duration"), text("category", "Price list heading"), text("capacity", "How many it is for (rooms, packages, cars)"), long("features", "What is included, one point per line")], { name: "", summary: "", description: "", price: "", duration: "", category: "", capacity: "", features: "", documents: "", image: "" }, "service"),
  contentList("works", "Work and projects", "works", [text("name", "Title", true), text("category", "Category (such as Weddings)"), text("when", "Date or year"), text("location", "Place"), text("summary", "Short summary"), long("description", "Description"), { key: "video", label: "Video link", kind: "url" }], { name: "", category: "", when: "", location: "", summary: "", description: "", video: "", image: "", photos: [] }, "work"),
  contentList("areas", "Areas served (only real ones)", ["serviceareas", "servicerequest"], [text("name", "Area or locality", true), text("note", "Note")], { name: "", note: "" }),
  contentList("plans", "Plans and packages", "plans", [text("name", "Name", true), text("price", "Price"), text("period", "Price covers (such as per month)"), text("summary", "Short summary"), long("features", "What is included, one point per line")], { name: "", price: "", period: "", summary: "", features: "" }),
  contentList("classes", "Class timetable", "timetable", [text("day", "Day", true), text("time", "Time", true), text("name", "Class", true), text("trainer", "Trainer")], { day: "", time: "", name: "", trainer: "" }),
  contentList("batches", "Batches", "batches", [text("name", "Batch name", true), text("course", "Course"), text("starts", "Starts (such as 5 January)"), text("days", "Days"), text("time", "Time"), text("teacher", "Teacher"), { key: "seats", label: "Seats (a whole number; empty if not limited)", kind: "number" }], { name: "", course: "", starts: "", days: "", time: "", teacher: "", seats: "" }),
  contentList("properties", "Properties and projects", "properties", PROPERTY_FIELDS, { name: "", purpose: "", type: "", status: "", location: "", price: "", size: "", configuration: "", summary: "", description: "", features: "", registration: "", image: "" }, "property"),
  MENU,
  { ...contentList("products", "Products", ["products", "catalogue"], PRODUCT_FIELDS, { name: "", summary: "", price: "", category: "", image: "", description: "", options: "", code: "", features: "", availability: "" }, "product"), maxItems: 300 },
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
  PAGE_TEXTS,
];

/** Asked for where the website has a consultation page that can show it. */
const DOCUMENTS_FIELD = long("documents", "Documents to keep ready, one per line");

export function sectionsFor(site: SiteConfig): EditableSection[] {
  const types = new Set(site.pages.flatMap((p) => p.sections.map((s) => s.type)));
  return SECTIONS.filter((s) => !s.sectionType || [s.sectionType].flat().some((type) => types.has(type))).map((s) => {
    if (s.key === "products" && types.has("catalogue")) return { ...s, fields: CATALOGUE_FIELDS };
    if (s.key === "services" && types.has("consultation")) return { ...s, fields: [...s.fields, DOCUMENTS_FIELD] };
    return s;
  });
}

export const MAX_ITEMS = 100;
export const maxItems = (section: EditableSection) => section.maxItems ?? MAX_ITEMS;
const LIMIT = { text: 300, long: 3000, plain: 120, phone: 20, email: 254, url: 500, choice: 40, number: 4 } as const;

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
  if (field.kind === "number" && value && !/^[1-9]\d*$/.test(value)) return "must be a whole number above 0";
  if (field.kind === "choice" && !field.options?.some(([option]) => option === value)) return "is not one of the choices";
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
  const rows = Math.min(Math.max(Math.trunc(Number(form.get("rows"))) || 0, 0), maxItems(section) + 1);
  const taken = new Set(current.map((i) => String(i.id ?? "")));
  const expected = section.list ? current.length : 1;
  if (rows < expected) errors.push("The form was incomplete. Reload the page and try again.");
  for (let row = 0; row < rows; row++) {
    const original = row < expected ? current[row] : undefined;
    if (section.fixed && !original) continue;
    // A row that was not on the page that was sent (one group of a long list) stays as it is.
    if (original && section.groupOf && form.get(`i${row}.shown`) !== "1") {
      items.push(original);
      continue;
    }
    if (section.list && !section.fixed && form.get(`i${row}.remove`) === "yes") continue;
    const item: Item = { ...(original ?? section.blank) };
    let empty = true;
    const rowErrors: string[] = [];
    const where = section.describe && original ? `${(([d]) => [d.name, ...d.parts].filter(Boolean).join(" › "))([section.describe(original, site)])}: ` : section.list ? `Item ${row + 1}: ` : "";
    for (const field of fieldsOf(section, original ?? section.blank)) {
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
  if (items.length > maxItems(section)) errors.push(`No more than ${maxItems(section)} items are possible`);
  return { items, errors };
}
