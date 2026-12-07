/**
 * Conversion between the wizard's plain text boxes and project input.
 * Lists use one line per item with " | " between columns.
 * "English // हिन्दी" in any value supplies both languages.
 * What a plan includes is typed with ";" between the points and stored one point per line.
 */
export type Text = string | Record<string, string>;

/**
 * The languages a text "A // B // C" is written in, in that order. English comes first, then Hindi, then the
 * others as they were chosen. The wizard sets this from the languages of the website.
 */
let textLanguages = ["en", "hi"];
export function setTextLanguages(selected: string[]): void {
  const order = [...(selected.includes("en") ? ["en"] : []), ...(selected.includes("hi") ? ["hi"] : []), ...selected.filter((l) => l !== "en" && l !== "hi")];
  textLanguages = order.length >= 2 ? order : ["en", "hi"];
}
export const textLanguageOrder = () => textLanguages;

export function toText(value: string): Text {
  const parts = value.split(/\s\/\/\s/).map((p) => p.trim());
  const filled = parts.map((p, i) => [textLanguages[i], p] as const).filter(([l, p], i) => l && (p || i === 0));
  return filled.length > 1 ? Object.fromEntries(filled) : parts[0] ?? "";
}

export function fromText(value: Text | undefined): string {
  if (!value) return "";
  if (typeof value === "string") return value;
  const keys = [...textLanguages, ...Object.keys(value).filter((k) => !textLanguages.includes(k))];
  return keys
    .map((k) => value[k] ?? "")
    .join(" // ")
    .replace(/( \/\/ )+$/, "");
}

const rows = (text: string) =>
  text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => l.split("|").map((c) => c.trim()));

/** Countries and currencies the wizard offers; any other code can be set in input.json */
export const COUNTRIES: [string, string][] = [
  ["IN", "India"], ["US", "United States"], ["GB", "United Kingdom"], ["CA", "Canada"], ["AU", "Australia"], ["NZ", "New Zealand"], ["AE", "United Arab Emirates"], ["SA", "Saudi Arabia"], ["QA", "Qatar"],
  ["SG", "Singapore"], ["MY", "Malaysia"], ["ID", "Indonesia"], ["TH", "Thailand"], ["PH", "Philippines"], ["VN", "Vietnam"], ["JP", "Japan"], ["KR", "South Korea"], ["HK", "Hong Kong"],
  ["DE", "Germany"], ["FR", "France"], ["ES", "Spain"], ["IT", "Italy"], ["NL", "Netherlands"], ["PT", "Portugal"], ["IE", "Ireland"], ["CH", "Switzerland"], ["SE", "Sweden"], ["PL", "Poland"],
  ["BR", "Brazil"], ["MX", "Mexico"], ["ZA", "South Africa"], ["NG", "Nigeria"], ["KE", "Kenya"], ["EG", "Egypt"], ["TR", "Turkey"], ["PK", "Pakistan"], ["BD", "Bangladesh"], ["LK", "Sri Lanka"], ["NP", "Nepal"],
];
export const CURRENCIES: [string, string][] = [
  ["INR", "Indian rupee"], ["USD", "US dollar"], ["EUR", "Euro"], ["GBP", "Pound sterling"], ["CAD", "Canadian dollar"], ["AUD", "Australian dollar"], ["NZD", "New Zealand dollar"], ["AED", "UAE dirham"],
  ["SAR", "Saudi riyal"], ["QAR", "Qatari riyal"], ["SGD", "Singapore dollar"], ["MYR", "Malaysian ringgit"], ["IDR", "Indonesian rupiah"], ["THB", "Thai baht"], ["PHP", "Philippine peso"], ["VND", "Vietnamese dong"],
  ["JPY", "Japanese yen"], ["KRW", "South Korean won"], ["HKD", "Hong Kong dollar"], ["CHF", "Swiss franc"], ["SEK", "Swedish krona"], ["PLN", "Polish zloty"], ["BRL", "Brazilian real"], ["MXN", "Mexican peso"],
  ["ZAR", "South African rand"], ["NGN", "Nigerian naira"], ["KES", "Kenyan shilling"], ["EGP", "Egyptian pound"], ["TRY", "Turkish lira"], ["PKR", "Pakistani rupee"], ["BDT", "Bangladeshi taka"], ["LKR", "Sri Lankan rupee"], ["NPR", "Nepalese rupee"],
];

/** Languages the wizard lists; any other two-letter code can be added. Buttons and messages of the website are in English and Hindi only. */
export const LANGUAGES: [string, string][] = [
  ["en", "English"], ["hi", "Hindi"], ["es", "Spanish"], ["fr", "French"], ["de", "German"], ["pt", "Portuguese"], ["it", "Italian"], ["nl", "Dutch"], ["ar", "Arabic"], ["bn", "Bengali"],
  ["ta", "Tamil"], ["te", "Telugu"], ["mr", "Marathi"], ["gu", "Gujarati"], ["ur", "Urdu"], ["id", "Indonesian"], ["ms", "Malay"], ["th", "Thai"], ["vi", "Vietnamese"], ["ja", "Japanese"],
  ["ko", "Korean"], ["zh", "Chinese"], ["ru", "Russian"], ["tr", "Turkish"], ["pl", "Polish"], ["sv", "Swedish"],
];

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

/** Sections that show the same list as the plainer one they take the place of */
const SHOWS_SAME: Record<string, string> = { catalogue: "products", ratelist: "services" };

/** True when the profession pack takes this list off the website, so the wizard need not ask for it. */
export function listReplaced(pack: any, key: string): boolean {
  const inserts: any[] = pack?.inserts ?? [];
  if (!inserts.some((i) => i.replace && i.after === key)) return false;
  return !inserts.some((i) => i.sections.some((s: any) => SHOWS_SAME[s.type] === key));
}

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

/** The three booking boxes of the wizard, as typed. */
export interface BookingText {
  services: string;
  people: string;
  closed: string;
}

const WEEK = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const SHOWN = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
/** Position in the Monday-first week to the stored number, where 0 is Sunday, and back */
const stored = (position: number) => (position + 1) % 7;
const position = (day: number) => (day + 6) % 7;

function minutes(cell: string, what: string, line: string, empty?: number): number {
  if (!cell && empty !== undefined) return empty;
  const value = Number(cell);
  if (!cell || !Number.isInteger(value)) throw new Error(`Booking: give ${what} as a number of minutes in "${line}"`);
  return value;
}

/** "Mon-Sat", "Mon, Wed" or "daily" */
function daysOf(cell: string, line: string): number[] {
  if (/^(daily|every ?day|all)$/i.test(cell)) return WEEK.map((_, i) => stored(i));
  const found = (word: string) => {
    const at = WEEK.indexOf(word.trim().slice(0, 3).toLowerCase());
    if (at < 0) throw new Error(`Booking: "${word.trim()}" is not a day in "${line}". Write days as Mon-Sat or Mon, Wed.`);
    return at;
  };
  return cell.split(",").flatMap((part) => {
    const [first = "", last] = part.split(/\s*(?:-|–|\bto\b)\s*/);
    const from = found(first);
    const to = last === undefined ? from : found(last);
    return Array.from({ length: ((to - from + 7) % 7) + 1 }, (_, i) => stored((from + i) % 7));
  });
}

const clock = (value: string, line: string) => {
  const match = /^(\d{1,2})[:.](\d{2})$/.exec(value.trim());
  if (!match) throw new Error(`Booking: write times as 10:00-13:00 (24 hours) in "${line}"`);
  return `${(match[1] as string).padStart(2, "0")}:${match[2]}`;
};

function timesOf(cell: string, line: string): { from: string; to: string }[] {
  return cell.split(",").map((range) => {
    const [from = "", to = ""] = range.split(/\s*(?:-|–|\bto\b)\s*/);
    return { from: clock(from, line), to: clock(to, line) };
  });
}

/** Names are matched in any language, so the first wording is enough to point at somebody. */
const firstWording = (value: string) => (value.split(/\s\/\/\s/)[0] ?? "").trim();
const names = (cell: string) => cell.split(";").map(firstWording).filter(Boolean);

export function parseBooking(text: BookingText): { services: any[]; people: any[]; closed: any[] } {
  const services = rows(text.services).map((cells) => {
    const line = cells.join(" | ");
    return { name: firstWording(cells[0] ?? ""), minutes: minutes(cells[1] ?? "", "the length", line), buffer: minutes(cells[2] ?? "", "the gap", line, 0) };
  });
  const people: { name: Text; services: string[]; hours: { day: number; from: string; to: string }[] }[] = [];
  for (const cells of rows(text.people)) {
    const [name = "", days = "", times = "", offered = ""] = cells;
    const line = cells.join(" | ");
    if (!name) throw new Error(`Booking: a name is missing in "${line}"`);
    if (!days !== !times) throw new Error(`Booking: give both the days and the times in "${line}"`);
    // Further lines with the same name add working times, such as a different Saturday.
    let person = people.find((p) => fromText(p.name) === fromText(toText(name)));
    if (!person) {
      person = { name: toText(name), services: [], hours: [] };
      people.push(person);
    }
    person.services = [...new Set([...person.services, ...names(offered)])];
    if (days) for (const day of daysOf(days, line)) for (const range of timesOf(times, line)) person.hours.push({ day, ...range });
  }
  const closed = rows(text.closed).map(([from = "", to = "", person = "", note = ""]) => ({ from, to: to || from, person: firstWording(person), note }));
  return { services, people, closed };
}

/** The two class seat boxes of the wizard, as typed. */
export interface SeatsText {
  classes: string;
  closed: string;
}

const wholeNumber = (cell: string, what: string, line: string, empty?: number): number => {
  const value = Number(cell.replace(/^₹\s*/, "").replace(/,/g, ""));
  if (!cell && empty !== undefined) return empty;
  if (!cell || !Number.isInteger(value)) throw new Error(`Class seats: give ${what} as a whole number in "${line}"`);
  return value;
};

/** One class a line: name | days or one date | start | minutes | seats | trainer | price | advance (rupees, or a percentage) */
export function parseSeats(text: SeatsText): { classes: any[]; closed: any[] } {
  const classes = rows(text.classes).map((cells) => {
    const [name = "", when = "", start = "", length = "", seats = "", trainer = "", price = "", advance = ""] = cells;
    const line = cells.join(" | ");
    if (!name) throw new Error(`Class seats: a name is missing in "${line}"`);
    const once = /^\d{4}-\d{2}-\d{2}$/.test(when);
    try {
      return {
        name: toText(name),
        trainer: toText(trainer),
        days: once || !when ? [] : [...new Set(daysOf(when, line))],
        date: once ? when : "",
        time: clock(start, line),
        minutes: wholeNumber(length, "the length in minutes", line),
        seats: wholeNumber(seats, "the number of seats", line),
        price: wholeNumber(price, "the price", line, 0),
        advanceFixed: advance.endsWith("%") ? 0 : wholeNumber(advance, "the advance", line, 0),
        advancePercent: advance.endsWith("%") ? wholeNumber(advance.slice(0, -1).trim(), "the advance percentage", line) : 0,
      };
    } catch (error) {
      throw new Error((error as Error).message.replace(/^Booking:/, "Class seats:"));
    }
  });
  const closed = rows(text.closed).map(([from = "", to = "", className = "", note = ""]) => ({ from, to: to || from, class: firstWording(className), note }));
  return { classes, closed };
}

export function formatSeats(seats: any): SeatsText {
  const classes = (seats?.classes ?? [])
    .map((c: any) => {
      const when = c.date || dayList([...(c.days ?? [])].map(position).sort((a: number, b: number) => a - b));
      const advance = c.advancePercent ? `${c.advancePercent}%` : c.advanceFixed || "";
      return [fromText(c.name), when, c.time, c.minutes, c.seats, fromText(c.trainer), c.price || "", advance].join(" | ").replace(/( \| )+$/, "");
    })
    .join("\n");
  const closed = (seats?.closed ?? []).map((c: any) => [c.from, c.to === c.from ? "" : c.to, c.class, c.note].join(" | ").replace(/( \| )+$/, "")).join("\n");
  return { classes, closed };
}

/** The three table boxes of the wizard, as typed. */
export interface TablesText {
  tables: string;
  hours: string;
  closed: string;
}

const tableNumber = (cell: string, what: string, line: string, empty?: number): number => {
  const value = Number(cell);
  if (!cell && empty !== undefined) return empty;
  if (!cell || !Number.isInteger(value)) throw new Error(`Tables: give ${what} as a whole number in "${line}"`);
  return value;
};

/** Kinds of table a line: name | guests at one table | how many such tables. Times a line: days | first-latest arrival, second range. */
export function parseTables(text: TablesText): { tables: any[]; hours: any[]; closed: any[] } {
  const tables = rows(text.tables).map((cells) => {
    const [name = "", seats = "", count = ""] = cells;
    const line = cells.join(" | ");
    if (!name) throw new Error(`Tables: a name is missing in "${line}"`);
    return { name: toText(name), seats: tableNumber(seats, "the guests at one table", line), count: tableNumber(count, "how many tables there are", line, 1) };
  });
  const hours = rows(text.hours).flatMap((cells) => {
    const [days = "", times = ""] = cells;
    const line = cells.join(" | ");
    try {
      return daysOf(days, line).flatMap((day) => timesOf(times, line).map((range) => ({ day, ...range })));
    } catch (error) {
      throw new Error((error as Error).message.replace(/^Booking:/, "Tables:"));
    }
  });
  const closed = rows(text.closed).map(([from = "", to = "", note = ""]) => ({ from, to: to || from, note }));
  return { tables, hours, closed };
}

export function formatTables(tables: any): TablesText {
  const kinds = (tables?.tables ?? []).map((k: any) => [fromText(k.name), k.seats, k.count].join(" | ")).join("\n");
  const byTimes = new Map<string, number[]>();
  for (let at = 0; at < 7; at++) {
    const times = (tables?.hours ?? [])
      .filter((h: any) => position(h.day) === at)
      .map((h: any) => `${h.from}-${h.to}`)
      .sort()
      .join(", ");
    if (times) byTimes.set(times, [...(byTimes.get(times) ?? []), at]);
  }
  const hours = [...byTimes].map(([times, days]) => [dayList(days), times].join(" | ")).join("\n");
  const closed = (tables?.closed ?? []).map((c: any) => [c.from, c.to === c.from ? "" : c.to, c.note].join(" | ").replace(/( \| )+$/, "")).join("\n");
  return { tables: kinds, hours, closed };
}

/** The three store boxes of the wizard, as typed. */
export interface StoreText {
  products: string;
  choices: string;
  coupons: string;
}

const storeNumber = (cell: string, what: string, line: string, empty?: number | null): number | null => {
  if (!cell && empty !== undefined) return empty;
  const value = Number(cell.replace(/^₹\s*/, "").replace(/,/g, ""));
  if (!cell || !Number.isInteger(value)) throw new Error(`Online store: give ${what} as a whole number in "${line}"`);
  return value;
};

/** Money as typed: digits with at most two decimals; a currency sign or code in front is ignored. */
const storeMoney = (cell: string, what: string, line: string, empty?: number | null): number | null => {
  if (!cell && empty !== undefined) return empty;
  const text = cell.replace(/^[^\d.-]+/, "").replace(/,/g, "").trim();
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(text)) throw new Error(`Online store: give ${what} as an amount with at most two decimals in "${line}"`);
  return Number(text);
};

const yesNo = (cell: string, what: string, line: string, empty: boolean): boolean => {
  const word = cell.toLowerCase();
  if (!word) return empty;
  if (["yes", "y", "on"].includes(word)) return true;
  if (["no", "n", "off"].includes(word)) return false;
  throw new Error(`Online store: write yes or no for ${what} in "${line}"`);
};

/**
 * Products for sale, one a line: name of a product of the list | price (up to two decimals) | pieces in stock (empty: not counted).
 * Choices, one a line: product | choice as the product lists it | its own price (empty: the product's) | its own pieces (empty: shares the product's).
 * Discount codes, one a line: code | 10% or an amount | smallest order | most a percent takes off | first day | last day | orders allowed in all | one order for each phone (yes or no) | on (yes or no).
 */
export function parseStore(text: StoreText): { products: any[]; coupons: any[] } {
  const products: any[] = rows(text.products).map((cells) => {
    const [name = "", price = "", stock = ""] = cells;
    const line = cells.join(" | ");
    if (!name) throw new Error(`Online store: a product name is missing in "${line}"`);
    return { product: name, price: storeMoney(price, "the price", line), stock: storeNumber(stock, "the pieces in stock", line, null) };
  });
  for (const cells of rows(text.choices)) {
    const [name = "", option = "", price = "", stock = ""] = cells;
    const line = cells.join(" | ");
    const found = products.find((p) => p.product.toLowerCase() === name.toLowerCase());
    if (!found) throw new Error(`Online store: the choice "${line}" names a product that is not in the list of products for sale`);
    if (!option) throw new Error(`Online store: a choice is missing in "${line}"`);
    const own = storeMoney(price, "the price", line, null);
    const pieces = storeNumber(stock, "the pieces in stock", line, null);
    if (own === null && pieces === null) throw new Error(`Online store: give the choice a price or a number of pieces, or leave it out: "${line}"`);
    found.choices = [...(found.choices ?? []), { option, price: own, stock: pieces }];
  }
  const coupons = rows(text.coupons).map((cells) => {
    const [code = "", value = "", minOrder = "", maxDiscount = "", from = "", to = "", maxUses = "", perPhone = "", on = ""] = cells;
    const line = cells.join(" | ");
    if (!code) throw new Error(`Online store: a discount code is missing in "${line}"`);
    const percent = value.trim().endsWith("%");
    return {
      code,
      kind: percent ? "percent" : "amount",
      value: percent ? storeNumber(value.replace(/%$/, "").trim(), "the percent", line) : storeMoney(value, "the discount (like 10% or 100)", line),
      minOrder: storeMoney(minOrder, "the smallest order", line, 0),
      maxDiscount: storeMoney(maxDiscount, "the most a percent takes off", line, 0),
      from,
      to,
      maxUses: storeNumber(maxUses, "the orders allowed in all", line, 0),
      oncePerPhone: yesNo(perPhone, "one order for each phone", line, true),
      active: yesNo(on, "on", line, true),
    };
  });
  return { products, coupons };
}

export function formatStore(store: any, names: Map<string, string> = new Map()): StoreText {
  const trim = (cells: unknown[]) => cells.join(" | ").replace(/( \| )+$/, "");
  const nameOf = (p: any) => p.product ?? names.get(p.id) ?? p.id;
  const products = (store?.products ?? []).map((p: any) => trim([nameOf(p), p.price, p.stock ?? ""])).join("\n");
  const choices = (store?.products ?? [])
    .flatMap((p: any) => (p.choices ?? []).map((c: any) => trim([nameOf(p), c.option, c.price ?? "", c.stock ?? ""])))
    .join("\n");
  const coupons = (store?.coupons ?? [])
    .map((c: any) => trim([c.code, c.kind === "percent" ? `${c.value}%` : c.value, c.minOrder || "", c.maxDiscount || "", c.from ?? "", c.to ?? "", c.maxUses || "", c.oncePerPhone === false ? "no" : "", c.active === false ? "no" : ""]))
    .join("\n");
  return { products, choices, coupons };
}

/** The two room boxes of the wizard, as typed. */
export interface RoomsText {
  rooms: string;
  closed: string;
}

const roomNumber = (cell: string, what: string, line: string, empty?: number): number => {
  const value = Number(cell.replace(/^₹\s*/, "").replace(/,/g, ""));
  if (!cell && empty !== undefined) return empty;
  if (!cell || !Number.isInteger(value)) throw new Error(`Rooms: give ${what} as a whole number in "${line}"`);
  return value;
};

/** One kind of room a line: name | guests one room holds | how many such rooms | price of a night | advance (rupees, or a percentage) */
export function parseRooms(text: RoomsText): { rooms: any[]; closed: any[] } {
  const rooms = rows(text.rooms).map((cells) => {
    const [name = "", guests = "", count = "", price = "", advance = ""] = cells;
    const line = cells.join(" | ");
    if (!name) throw new Error(`Rooms: a name is missing in "${line}"`);
    return {
      name: toText(name),
      guests: roomNumber(guests, "the guests one room holds", line),
      count: roomNumber(count, "how many such rooms there are", line, 1),
      price: roomNumber(price, "the price of a night", line, 0),
      advanceFixed: advance.endsWith("%") ? 0 : roomNumber(advance, "the advance", line, 0),
      advancePercent: advance.endsWith("%") ? roomNumber(advance.slice(0, -1).trim(), "the advance percentage", line) : 0,
    };
  });
  const closed = rows(text.closed).map(([from = "", to = "", room = "", note = ""]) => ({ from, to: to || from, room: firstWording(room), note }));
  return { rooms, closed };
}

export function formatRooms(rooms: any): RoomsText {
  const kinds = (rooms?.rooms ?? [])
    .map((r: any) => {
      const advance = r.advancePercent ? `${r.advancePercent}%` : r.advanceFixed || "";
      return [fromText(r.name), r.guests, r.count, r.price || "", advance].join(" | ").replace(/( \| )+$/, "");
    })
    .join("\n");
  const names = new Map<string, string>((rooms?.rooms ?? []).map((r: any) => [r.id, fromText(r.name)]));
  const closed = (rooms?.closed ?? []).map((c: any) => [c.from, c.to === c.from ? "" : c.to, names.get(c.room) ?? c.room, c.note].join(" | ").replace(/( \| )+$/, "")).join("\n");
  return { rooms: kinds, closed };
}

/** [0,1,2,5] (Monday first) becomes "Mon-Wed, Sat" */
function dayList(days: number[]): string {
  const runs: number[][] = [];
  for (const day of days) {
    const run = runs.at(-1);
    if (run && day === (run.at(-1) as number) + 1) run.push(day);
    else runs.push([day]);
  }
  return runs.map((run) => (run.length > 2 ? `${SHOWN[run[0] as number]}-${SHOWN[run.at(-1) as number]}` : run.map((d) => SHOWN[d]).join(", "))).join(", ");
}

export function formatBooking(booking: any): BookingText {
  const services = (booking?.services ?? []).map((s: any) => [s.name, s.minutes, s.buffer || ""].join(" | ").replace(/( \| )+$/, "")).join("\n");
  const people = (booking?.people ?? [])
    .flatMap((p: any) => {
      const byTimes = new Map<string, number[]>();
      for (let at = 0; at < 7; at++) {
        const times = (p.hours ?? [])
          .filter((h: any) => position(h.day) === at)
          .map((h: any) => `${h.from}-${h.to}`)
          .sort()
          .join(", ");
        if (times) byTimes.set(times, [...(byTimes.get(times) ?? []), at]);
      }
      const lines = byTimes.size ? [...byTimes].map(([times, days]) => [dayList(days), times]) : [["", ""]];
      return lines.map(([days, times], i) => [fromText(p.name), days, times, i ? "" : (p.services ?? []).join("; ")].join(" | ").replace(/( \| )+$/, ""));
    })
    .join("\n");
  const closed = (booking?.closed ?? []).map((c: any) => [c.from, c.to === c.from ? "" : c.to, c.person, c.note].join(" | ").replace(/( \| )+$/, "")).join("\n");
  return { services, people, closed };
}
