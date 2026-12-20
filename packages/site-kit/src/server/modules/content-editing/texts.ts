/**
 * The words written on the pages themselves: page names, headings, paragraphs, button labels and the footer.
 * Each text is one row; the rows are fixed by the website file (the owner changes the words, not where they are).
 */
import type { LText, SiteConfig } from "../../../schema";
import type { EditableSection, Field, Item } from "./fields";

const PAGE_FIELDS: Field[] = [
  { key: "title", label: "Page title", kind: "text", required: true },
  { key: "navLabel", label: "Menu name", kind: "text", required: true },
  { key: "description", label: "Short description for search engines", kind: "long" },
];
const SHORT: Field[] = [{ key: "text", label: "Text", kind: "text" }];
const LONG: Field[] = [{ key: "text", label: "Text", kind: "long" }];

const SITE = "@site";
const HEADER = "@header";
const FOOTER = "@footer";

const SECTION_NAMES: Record<string, string> = {
  hero: "Top of the page",
  pagehead: "Page heading",
  about: "About",
  services: "Services",
  products: "Products",
  steps: "Steps",
  highlights: "Highlights",
  gallery: "Gallery",
  team: "Team",
  testimonials: "Customer quotes",
  faq: "Questions and answers",
  cta: "Call to action",
  contact: "Contact",
  customform: "Form",
  legal: "Privacy notice",
};

const PART_NAMES: Record<string, string> = {
  eyebrow: "Small heading above",
  title: "Heading",
  text: "Paragraph",
  "primary.label": "Main button",
  "secondary.label": "Second button",
};

const isLong = (part: string) => part === "text" || part.endsWith(".text");

/** Every text of the pages that the website file has, in the order of the pages. */
export function readTexts(site: SiteConfig): Item[] {
  const out: Item[] = [];
  for (const page of site.pages) {
    out.push({ slot: page.id, title: page.title, navLabel: page.navLabel, description: page.description });
    for (const section of page.sections) {
      const p = section.props;
      const add = (part: string, text: LText | undefined) => {
        if (text !== undefined) out.push({ slot: `${page.id}/${section.id}/${part}`, text });
      };
      add("eyebrow", p.eyebrow);
      add("title", p.title);
      add("text", p.text);
      add("primary.label", p.primary?.label);
      add("secondary.label", p.secondary?.label);
      p.items?.forEach((item, i) => {
        add(`items.${i}.title`, item.title);
        add(`items.${i}.text`, item.text);
      });
    }
  }
  if (site.header.cta) out.push({ slot: HEADER, text: site.header.cta.label });
  out.push({ slot: FOOTER, text: site.footer.note });
  return structuredClone(out);
}

/** A saved text whose place is gone from the file (a section was taken out) is left out. */
export function writeTexts(site: SiteConfig, items: Item[]): void {
  for (const item of items) {
    const slot = String(item.slot);
    const text = item.text as LText;
    if (slot === FOOTER) site.footer.note = text;
    else if (slot === HEADER) {
      if (site.header.cta) site.header.cta.label = text;
    } else {
      const [pageId, sectionId, part = ""] = slot.split("/");
      const page = site.pages.find((p) => p.id === pageId);
      if (!page) continue;
      if (sectionId === undefined) {
        page.title = item.title as LText;
        page.navLabel = item.navLabel as LText;
        page.description = item.description as LText;
        continue;
      }
      const props = page.sections.find((s) => s.id === sectionId)?.props;
      if (!props) continue;
      const numbered = /^items\.(\d+)\.(title|text)$/.exec(part);
      if (numbered) {
        const entry = props.items?.[Number(numbered[1])];
        if (entry) entry[numbered[2] as "title" | "text"] = text;
      } else if (part === "primary.label" || part === "secondary.label") {
        const link = props[part === "primary.label" ? "primary" : "secondary"];
        if (link) link.label = text;
      } else if (part === "eyebrow" || part === "title" || part === "text") {
        props[part] = text;
      }
    }
  }
}

const plain = (site: SiteConfig, text: LText) => (typeof text === "string" ? text : (text[site.locales.default] ?? Object.values(text).find(Boolean) ?? ""));
const pageOf = (site: SiteConfig, item: Item) => site.pages.find((p) => p.id === String(item.slot).split("/")[0]);

export const PAGE_TEXTS: EditableSection = {
  key: "texts",
  label: "Words on the pages",
  list: true,
  fixed: true,
  maxItems: 800,
  fields: PAGE_FIELDS,
  blank: { slot: "", text: "" },
  read: readTexts,
  write: writeTexts,
  compact: (items, base) => items.filter((item, i) => JSON.stringify(item) !== JSON.stringify(base[i])),
  fieldsFor: (item) => (String(item.slot).includes("/") || String(item.slot).startsWith("@") ? (isLong(String(item.slot).split("/")[2] ?? "") ? LONG : SHORT) : PAGE_FIELDS),
  groupOf: (item) => (String(item.slot).startsWith("@") ? SITE : String(item.slot).split("/")[0] ?? ""),
  groups: (site) => [...site.pages.map((p) => ({ id: p.id, name: plain(site, p.title) || p.id })), { id: SITE, label: "Header and footer" }],
  describe(item, site) {
    const slot = String(item.slot);
    if (slot === HEADER) return { parts: ["Header", "Button"] };
    if (slot === FOOTER) return { parts: ["Footer", "Note under the page"] };
    const page = pageOf(site, item);
    const name = page ? plain(site, page.title) || page.id : undefined;
    const [, sectionId, part = ""] = slot.split("/");
    if (sectionId === undefined) return { name, parts: ["Page names"] };
    const section = page?.sections.find((s) => s.id === sectionId);
    const same = page?.sections.filter((s) => s.type === section?.type).length ?? 1;
    const numbered = /^items\.(\d+)\.(title|text)$/.exec(part);
    return {
      name,
      parts: [`${SECTION_NAMES[section?.type ?? ""] ?? "Part of the page"}${same > 1 ? ` (${sectionId})` : ""}`, numbered ? (numbered[2] === "title" ? "Item heading" : "Item text") : (PART_NAMES[part] ?? "Text"), ...(numbered ? [`${Number(numbered[1]) + 1}`] : [])],
    };
  },
};
