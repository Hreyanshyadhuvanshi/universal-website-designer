/**
 * Conversion between the wizard's plain text boxes and project input.
 * Lists use one line per item with " | " between columns.
 * "English // हिन्दी" in any value supplies both languages.
 * What a plan includes is typed with ";" between the points and stored one point per line.
 */
export type Text = string | Record<string, string>;

export function toText(value: string): Text {
  const [en = "", hi] = value.split(/\s\/\/\s/);
  return hi?.trim() ? { en: en.trim(), hi: hi.trim() } : value.trim();
}

export function fromText(value: Text | undefined): string {
  if (!value) return "";
  if (typeof value === "string") return value;
  return value.hi ? `${value.en ?? ""} // ${value.hi}` : (value.en ?? "");
}

const rows = (text: string) =>
  text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => l.split("|").map((c) => c.trim()));

export const LISTS = {
  services: ["name", "summary", "price", "duration", "image", "category", "capacity", "features", "documents"],
  products: ["name", "summary", "price", "category", "image", "availability", "options", "code", "features"],
  team: ["name", "role", "bio", "image", "qualifications", "registration", "timings"],
  faqs: ["q", "a"],
  highlights: ["title", "text"],
  testimonials: ["quote", "name", "source"],
  hours: ["days", "time"],
  plans: ["name", "price", "period", "summary", "features"],
  classes: ["day", "time", "name", "trainer"],
  batches: ["name", "course", "starts", "days", "time", "teacher"],
  areas: ["name", "note"],
  works: ["name", "category", "when", "location", "summary", "image", "photos", "video"],
  properties: ["name", "purpose", "type", "location", "price", "size", "configuration", "status", "summary", "features", "registration", "image"],
} as const;
export type ListKey = keyof typeof LISTS;

const eachLanguage = (value: Text, change: (v: string) => string): Text => (typeof value === "string" ? change(value) : Object.fromEntries(Object.entries(value).map(([l, v]) => [l, change(v)])));
const toLines = (value: Text) => eachLanguage(value, (v) => v.split(";").map((p) => p.trim()).filter(Boolean).join("\n"));
const fromLines = (value: Text | undefined) => (value ? eachLanguage(value, (v) => v.split("\n").join("; ")) : value);
/** Columns typed as "first; second" and kept one per line. */
const POINTS = ["features", "documents"];

export function parseList(key: ListKey, text: string, previous: any[] = []): any[] {
  const columns = LISTS[key];
  return rows(text).map((cells) => {
    const entries = columns.map((c, i) => {
      const cell = cells[i] ?? "";
      // File names, numbers and fixed choices are the same in every language.
      if (["image", "registration", "purpose", "type", "status", "availability", "code", "video"].includes(c)) return [c, cell] as const;
      if (c === "photos") return [c, cell.split(";").map((p) => p.trim()).filter(Boolean)] as const;
      return [c, POINTS.includes(c) ? toLines(toText(cell)) : toText(cell)] as const;
    });
    const item = Object.fromEntries(entries) as Record<string, unknown>;
    // Keep fields the text box cannot show (such as long descriptions).
    const old = previous.find((p) => fromText(p[columns[0]]) === fromText(item[columns[0]] as Text));
    return old ? { ...old, ...item } : item;
  });
}

export function formatList(key: ListKey, items: any[] = []): string {
  const cell = (item: any, c: string) => (c === "photos" ? (item.photos ?? []).join("; ") : fromText(POINTS.includes(c) ? fromLines(item[c]) : item[c]));
  return items.map((item) => LISTS[key].map((c) => cell(item, c)).join(" | ").replace(/( \| )+$/, "")).join("\n");
}

const DIET_WORDS: Record<string, string> = { "": "", veg: "veg", "non-veg": "nonveg", "non veg": "nonveg", nonveg: "nonveg", egg: "egg" };
/** Anything else is passed on unchanged, so that the check of the whole form reports it. */
const dietOf = (word: string) => DIET_WORDS[word.toLowerCase()] ?? word;

export function parseMenu(text: string): any[] {
  const groups: { category: Text; items: any[] }[] = [];
  for (const line of text.split("\n").map((l) => l.trim()).filter(Boolean)) {
    if (line.startsWith("#")) {
      groups.push({ category: toText(line.replace(/^#+\s*/, "")), items: [] });
      continue;
    }
    if (!groups.length) groups.push({ category: "Menu", items: [] });
    const [name = "", price = "", description = "", diet = ""] = line.split("|").map((c) => c.trim());
    groups.at(-1)?.items.push({ name: toText(name), price: toText(price), description: toText(description), diet: dietOf(diet) });
  }
  return groups.filter((g) => g.items.length);
}

export function formatMenu(groups: any[] = []): string {
  return groups
    .map((g) => [`# ${fromText(g.category)}`, ...g.items.map((i: any) => [i.name, i.price, i.description, i.diet === "nonveg" ? "non-veg" : i.diet].map(fromText).join(" | ").replace(/( \| )+$/, ""))].join("\n"))
    .join("\n");
}
