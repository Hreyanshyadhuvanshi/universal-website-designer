/**
 * Orders, carts, stock and the store setup in the database. Pieces are taken from the stock by one
 * statement that takes them only when enough are left, so the same piece can never be sold twice,
 * and they are given back exactly once, by the statement that clears the order's hold on them.
 */
import { numberFormat } from "../../../formats";
import { payerOf } from "../../contract";
import { pick } from "../../../i18n";
import { ui } from "../../../i18n";
import { type Product, type SiteConfig, type Store, storeSchema } from "../../../schema";
import { choiceLabel, choiceList } from "../../../sections/catalogue";
import type { AppContext } from "../../app";
import { formatMoney } from "../../dates";
import { digest } from "../../security";
import { type Method, paise } from "./shop";

export const STATUSES = ["awaiting", "new", "packed", "shipped", "delivered", "cancelled"] as const;
export type Status = (typeof STATUSES)[number];
/** Orders still to be dealt with (not delivered, not cancelled) */
export const OPEN: readonly Status[] = ["awaiting", "new", "packed", "shipped"];

export interface OrderRow {
  id: number;
  created_at: number;
  updated_at: number;
  name: string;
  phone: string;
  phone_key: string;
  email: string;
  address: string;
  city: string;
  pincode: string;
  visitor_note: string;
  staff_note: string;
  method: Method;
  status: Status;
  /** "" nothing is paid online; due: waiting; paid; expired: released unpaid; void: cancelled before paying */
  pay: "" | "due" | "paid" | "expired" | "void";
  hold_until: number;
  /** Paise */
  subtotal: number;
  delivery: number;
  total: number;
  courier: string;
  tracking: string;
  locale: string;
  whatsapp: number;
  /** 1 while the pieces are taken out of the stock for this order */
  holding: number;
  /** The discount code used, or empty */
  coupon: string;
  /** Paise taken off the goods */
  discount: number;
}

export interface LineRow {
  id: number;
  order_id: number;
  product_id: string;
  name: string;
  code: string;
  option: string;
  qty: number;
  /** Paise for one piece */
  price: number;
  /** Which count the pieces came from: the product's, the choice's own, or none */
  source: Source;
}

/** The last ten digits, so that the same phone written two ways counts once. */
export const phoneKey = (phone: string) => phone.replace(/\D/g, "").slice(-10);


// ---- the setup ----

const KEEP = 50;
/** The same setup gives the same fingerprint however its products are ordered. */
export const fingerprint = (store: Store) => digest(JSON.stringify({ ...store, products: [...store.products].sort((a, b) => a.id.localeCompare(b.id)) }));
/** The setup delivered with the website */
export const fileSetup = (app: AppContext): Store => app.website.base.store ?? storeSchema.parse({});

export interface Setup {
  setup: Store;
  /** True when the owner's saved version is used instead of the file */
  saved: boolean;
  /** True when the website file's setup changed after the owner saved theirs */
  fileChanged: boolean;
}

export async function loadSetup(app: AppContext): Promise<Setup> {
  const base = fileSetup(app);
  const row = await app.db.get<{ base: string; setup: string }>("SELECT base, setup FROM store_setup ORDER BY id DESC LIMIT 1");
  if (!row) return { setup: base, saved: false, fileChanged: false };
  return { setup: storeSchema.parse(JSON.parse(row.setup)), saved: true, fileChanged: row.base !== fingerprint(base) };
}

export async function saveSetup(app: AppContext, setup: Store, userId: number): Promise<void> {
  const result = await app.db.run("INSERT INTO store_setup (created_at, user_id, base, setup) VALUES (?, ?, ?, ?)", app.now(), userId, fingerprint(fileSetup(app)), JSON.stringify(setup));
  await app.db.run("DELETE FROM store_setup WHERE id <= ?", result.lastId - KEEP);
}

export const forgetSetup = (app: AppContext) => app.db.run("DELETE FROM store_setup");

// ---- the stock ----

/** Where the pieces of a line come from: the product's count, the choice's own count, or nowhere (not counted) */
export type Source = "product" | "choice" | "";

export interface Stock {
  /** Pieces left of every product the business counts */
  products: Map<string, number>;
  /** Pieces left of every choice that has a count of its own, by `choiceKey` */
  choices: Map<string, number>;
}

export const choiceKey = (id: string, option: string) => `${id}\n${option}`;

export async function stockMap(app: AppContext): Promise<Stock> {
  const products = await app.db.all<{ product_id: string; qty: number }>("SELECT product_id, qty FROM store_stock");
  const choices = await app.db.all<{ product_id: string; option: string; qty: number }>("SELECT product_id, option, qty FROM store_choice_stock");
  return { products: new Map(products.map((r) => [r.product_id, r.qty])), choices: new Map(choices.map((r) => [choiceKey(r.product_id, r.option), r.qty])) };
}

/** The count a piece of this choice is taken from: the choice's own when it has one, else the product's. */
export const leftOf = (stock: Stock, id: string, option: string): { left: number | null; source: Source } => {
  const own = stock.choices.get(choiceKey(id, option));
  if (own !== undefined) return { left: own, source: "choice" };
  const shared = stock.products.get(id);
  return shared !== undefined ? { left: shared, source: "product" } : { left: null, source: "" };
};

/** The first count of a product or a choice is taken from the delivered file, once; later counts are the staff's. */
export async function seedStock(app: AppContext, setup: Store): Promise<void> {
  for (const sale of setup.products) {
    if (sale.stock !== null) {
      const first = await app.db.run("INSERT OR IGNORE INTO store_seen (product_id) VALUES (?)", sale.id);
      if (first.changes) await app.db.run("INSERT OR IGNORE INTO store_stock (product_id, qty, updated_at) VALUES (?, ?, ?)", sale.id, sale.stock, app.now());
    }
    for (const choice of sale.choices) {
      if (choice.stock === null) continue;
      const first = await app.db.run("INSERT OR IGNORE INTO store_choice_seen (product_id, option) VALUES (?, ?)", sale.id, choice.option);
      if (first.changes) await app.db.run("INSERT OR IGNORE INTO store_choice_stock (product_id, option, qty, updated_at) VALUES (?, ?, ?, ?)", sale.id, choice.option, choice.stock, app.now());
    }
  }
}

export interface Take {
  product_id: string;
  option: string;
  qty: number;
}

/** A take from one count: a choice by itself, or all the pieces of a product that share its count. */
interface Pull {
  source: "product" | "choice";
  product_id: string;
  option: string;
  qty: number;
}

/** What is to be taken from which count; several choices of a product that share its count are taken together. */
export const pullsOf = (lines: (Take & { source: Source })[]): Pull[] => {
  const pulls = new Map<string, Pull>();
  for (const l of lines) {
    if (l.source === "") continue;
    const key = l.source === "choice" ? `c|${choiceKey(l.product_id, l.option)}` : `p|${l.product_id}`;
    const pull = pulls.get(key) ?? { source: l.source, product_id: l.product_id, option: l.source === "choice" ? l.option : "", qty: 0 };
    pull.qty += l.qty;
    pulls.set(key, pull);
  }
  return [...pulls.values()];
};

/** Give pieces back to the counts they came from. */
export async function putBack(app: AppContext, lines: (Take & { source: Source })[]): Promise<void> {
  for (const p of pullsOf(lines)) {
    if (p.source === "choice") await app.db.run("UPDATE store_choice_stock SET qty = qty + ?, updated_at = ? WHERE product_id = ? AND option = ?", p.qty, app.now(), p.product_id, p.option);
    else await app.db.run("UPDATE store_stock SET qty = qty + ?, updated_at = ? WHERE product_id = ?", p.qty, app.now(), p.product_id);
  }
}

/** Take pieces out of the stock: all of them, or none. Returns the product that ran short, or where each line's pieces came from. */
export async function takeStock(app: AppContext, lines: Take[]): Promise<{ short: string } | { sources: Source[] }> {
  const stock = await stockMap(app);
  const sources = lines.map((l) => leftOf(stock, l.product_id, l.option).source);
  const taken: Pull[] = [];
  for (const p of pullsOf(lines.map((l, i) => ({ ...l, source: sources[i] as Source })))) {
    const done =
      p.source === "choice"
        ? await app.db.run("UPDATE store_choice_stock SET qty = qty - ?, updated_at = ? WHERE product_id = ? AND option = ? AND qty >= ?", p.qty, app.now(), p.product_id, p.option, p.qty)
        : await app.db.run("UPDATE store_stock SET qty = qty - ?, updated_at = ? WHERE product_id = ? AND qty >= ?", p.qty, app.now(), p.product_id, p.qty);
    if (!done.changes) {
      await putBack(app, taken);
      return { short: p.product_id };
    }
    taken.push(p);
  }
  return { sources };
}

/** Take the pieces of a stored order again (a payment that came after they were released). Returns the product that ran short. */
export const retakeStock = (app: AppContext, order: number): Promise<string | null> => app.db.transaction(() => takeAgain(app, order));

async function takeAgain(app: AppContext, order: number): Promise<string | null> {
  const lines = await linesOf(app, order);
  const result = await takeStock(app, lines);
  if ("short" in result) return result.short;
  // The customer paid with the discount: it is honoured even if the code's last uses went meanwhile.
  const row = await find(app, order);
  if (row?.coupon) await keepCoupon(app, row.coupon, row.phone);
  for (const [i, line] of lines.entries()) await app.db.run("UPDATE store_order_lines SET source = ? WHERE id = ?", result.sources[i] ?? "", line.id);
  return null;
}

// ---- discount codes ----

/** Orders that used a code and still hold it */
/** Online payment is offered only when the payment service takes the website's own currency in cents or paise */
export const onlineOpen = (app: AppContext): boolean => {
  const payer = payerOf(app.modules);
  if (!payer?.ready(app)) return false;
  const currency = currencyOf(app);
  if (payer.currency(app) !== currency) return false;
  try {
    return numberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits === 2;
  } catch {
    return false;
  }
};

/** The money of this website, and the amount of the smallest unit written as people read it */
export const currencyOf = (app: AppContext) => app.website.current().business.currency;
export const priceText = (app: AppContext, amount: number, locale?: string) => {
  const { business } = app.website.current();
  return formatMoney(amount, business.currency, locale, business.country);
};

export const couponUses = async (app: AppContext, code: string) => (await app.db.get<{ used: number }>("SELECT used FROM store_coupon_use WHERE code = ?", code))?.used ?? 0;

/** Count one use of a code: only while it has uses left, and once for each phone number when the code says so. Returns why not. */
export async function takeCoupon(app: AppContext, coupon: { code: string; maxUses: number; oncePerPhone: boolean }, phone: string): Promise<"used" | "phone" | null> {
  if (coupon.oncePerPhone) {
    try {
      await app.db.run("INSERT INTO store_coupon_phone (code, phone_key) VALUES (?, ?)", coupon.code, phoneKey(phone));
    } catch (error) {
      if (!/UNIQUE|constraint/i.test((error as Error).message)) throw error;
      return "phone";
    }
  }
  const done =
    coupon.maxUses > 0
      ? await app.db.run("INSERT INTO store_coupon_use (code, used) VALUES (?, 1) ON CONFLICT (code) DO UPDATE SET used = used + 1 WHERE used < ?", coupon.code, coupon.maxUses)
      : await app.db.run("INSERT INTO store_coupon_use (code, used) VALUES (?, 1) ON CONFLICT (code) DO UPDATE SET used = used + 1", coupon.code);
  if (!done.changes) {
    if (coupon.oncePerPhone) await app.db.run("DELETE FROM store_coupon_phone WHERE code = ? AND phone_key = ?", coupon.code, phoneKey(phone));
    return "used";
  }
  return null;
}

/** Count a use without the limit (an order already paid) */
export async function keepCoupon(app: AppContext, code: string, phone: string): Promise<void> {
  await app.db.run("INSERT OR IGNORE INTO store_coupon_phone (code, phone_key) VALUES (?, ?)", code, phoneKey(phone));
  await app.db.run("INSERT INTO store_coupon_use (code, used) VALUES (?, 1) ON CONFLICT (code) DO UPDATE SET used = used + 1", code);
}

export async function giveCouponBack(app: AppContext, code: string, phone: string): Promise<void> {
  await app.db.run("UPDATE store_coupon_use SET used = used - 1 WHERE code = ? AND used > 0", code);
  await app.db.run("DELETE FROM store_coupon_phone WHERE code = ? AND phone_key = ?", code, phoneKey(phone));
}

// ---- carts ----

export interface CartLine {
  product_id: string;
  option: string;
  qty: number;
}

export const cartByCookie = (app: AppContext, token: string) => (token.length > 20 && token.length < 100 ? app.db.get<{ id: number; coupon: string }>("SELECT id, coupon FROM store_carts WHERE digest = ?", digest(token)) : Promise.resolve(undefined));

export const setCartCoupon = (app: AppContext, cart: number, code: string) => app.db.run("UPDATE store_carts SET coupon = ?, updated_at = ? WHERE id = ?", code, app.now(), cart);

export const cartLines = (app: AppContext, cart: number) => app.db.all<CartLine>("SELECT product_id, option, qty FROM store_cart_lines WHERE cart_id = ? ORDER BY rowid", cart);

export const touchCart = (app: AppContext, cart: number) => app.db.run("UPDATE store_carts SET updated_at = ? WHERE id = ?", app.now(), cart);

// ---- orders ----

export interface NewOrder {
  name: string;
  phone: string;
  email: string;
  address: string;
  city: string;
  pincode: string;
  note: string;
  method: Method;
  key: string;
  locale: string;
  whatsapp: boolean;
  subtotal: number;
  delivery: number;
  /** When set the order waits for an online payment until this moment */
  holdUntil?: number;
  /** A discount code to count as used by this order, and the paise it takes off the goods */
  coupon?: { code: string; maxUses: number; oncePerPhone: boolean };
  discount?: number;
  lines: { product_id: string; name: string; code: string; option: string; qty: number; price: number }[];
}

/** Open orders of one phone number, for the limit per number */
export const openForPhone = async (app: AppContext, phone: string) => (await app.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM store_orders WHERE phone_key = ? AND status IN ('awaiting', 'new', 'packed')", phoneKey(phone)))?.n ?? 0;

/** Take the pieces and write the order. Returns the order, or the product that ran short. */
export function placeOrder(app: AppContext, order: NewOrder): Promise<{ id: number } | { short: string } | { coupon: "used" | "phone" }> {
  return app.db.transaction(() => writeOrder(app, order));
}

/** Runs inside a transaction: a failure or a stop leaves neither stock taken nor half an order. */
async function writeOrder(app: AppContext, order: NewOrder): Promise<{ id: number } | { short: string } | { coupon: "used" | "phone" }> {
  const taken = await takeStock(app, order.lines);
  if ("short" in taken) return taken;
  const stockBack = () => putBack(app, order.lines.map((l, i) => ({ ...l, source: taken.sources[i] ?? "" })));
  if (order.coupon) {
    const refused = await takeCoupon(app, order.coupon, order.phone);
    if (refused) {
      await stockBack();
      return { coupon: refused };
    }
  }
  const now = app.now();
  const discount = order.discount ?? 0;
  const waits = order.holdUntil !== undefined;
  const written = await app.db.run(
    `INSERT INTO store_orders (created_at, updated_at, name, phone, phone_key, email, address, city, pincode, visitor_note, method, status, pay, hold_until, subtotal, delivery, total, key_digest, locale, whatsapp, coupon, discount)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    now,
    now,
    order.name,
    order.phone,
    phoneKey(order.phone),
    order.email,
    order.address,
    order.city,
    order.pincode,
    order.note,
    order.method,
    waits ? "awaiting" : "new",
    waits ? "due" : "",
    order.holdUntil ?? 0,
    order.subtotal,
    order.delivery,
    order.subtotal - discount + order.delivery,
    digest(order.key),
    order.locale,
    order.whatsapp ? 1 : 0,
    order.coupon?.code ?? "",
    discount,
  );
  for (const [i, l] of order.lines.entries()) await app.db.run("INSERT INTO store_order_lines (order_id, product_id, name, code, option, qty, price, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", written.lastId, l.product_id, l.name, l.code, l.option, l.qty, l.price, taken.sources[i] ?? "");
  return { id: written.lastId };
}

export const find = (app: AppContext, id: number) => app.db.get<OrderRow>("SELECT * FROM store_orders WHERE id = ?", id);
export const linesOf = (app: AppContext, id: number) => app.db.all<LineRow>("SELECT * FROM store_order_lines WHERE order_id = ? ORDER BY id", id);

/** Give the pieces of an order back, once: only the statement that clears the hold does it. */
export const releaseStock = (app: AppContext, id: number): Promise<boolean> => app.db.transaction(() => giveBack(app, id));

async function giveBack(app: AppContext, id: number): Promise<boolean> {
  const cleared = await app.db.run("UPDATE store_orders SET holding = 0 WHERE id = ? AND holding = 1", id);
  if (!cleared.changes) return false;
  await putBack(app, await linesOf(app, id));
  const row = await find(app, id);
  if (row?.coupon) await giveCouponBack(app, row.coupon, row.phone);
  return true;
}

/** Change the status only while it is still what the caller saw. */
export async function setStatus(app: AppContext, row: OrderRow, status: Status, extra: { courier?: string; tracking?: string } = {}): Promise<boolean> {
  const done = await app.db.run("UPDATE store_orders SET status = ?, updated_at = ?, courier = COALESCE(?, courier), tracking = COALESCE(?, tracking) WHERE id = ? AND status = ?", status, app.now(), extra.courier ?? null, extra.tracking ?? null, row.id, row.status);
  return done.changes > 0;
}

/** Cancel an order and give its pieces back. `put` is false for goods that left and are not back. */
export async function cancelOrder(app: AppContext, row: OrderRow, options: { put?: boolean; pay?: OrderRow["pay"] } = {}): Promise<boolean> {
  if (!(await setStatus(app, row, "cancelled"))) return false;
  if (options.pay) await app.db.run("UPDATE store_orders SET pay = ?, hold_until = 0 WHERE id = ?", options.pay, row.id);
  if (options.put !== false) await releaseStock(app, row.id);
  return true;
}

export const remember = (app: AppContext, order: number, who: "visitor" | "staff", what: string, userId: number | null = null) => app.db.run("INSERT INTO store_events (order_id, at, user_id, who, what) VALUES (?, ?, ?, ?, ?)", order, app.now(), userId, who, what);

export const history = (app: AppContext, order: number) => app.db.all<{ at: number; who: string; what: string; name: string | null }>("SELECT e.at, e.who, e.what, u.name FROM store_events e LEFT JOIN users u ON u.id = e.user_id WHERE e.order_id = ? ORDER BY e.id", order);

// ---- what the website shows ----

interface View {
  store: Store;
  stock: Stock;
}
const views = new WeakMap<AppContext, View>();

/** The choices of a product as the shop names them: the first language's words */
export const choicesOf = (site: SiteConfig, product: Product): string[] => choiceList(site, product, site.locales.default).map((c) => c.value);

/** The website as visitors see it: prices from the setup, a lower price for the cheapest choice marked "from", and a product with no pieces left marked as out of stock. */
export function overlay(app: AppContext, site: SiteConfig): SiteConfig {
  const view = views.get(app);
  if (!view || !site.store) return site;
  const products: Product[] = [];
  const store: Store = { ...view.store, products: [] };
  for (const p of site.content.products) {
    const sale = view.store.products.find((s) => s.id === p.id);
    if (!sale) {
      products.push(p);
      continue;
    }
    const options = choicesOf(site, p);
    // A choice appears when it has its own price or its own count.
    const choices = options.flatMap((option) => {
      const set = sale.choices.find((c) => c.option === option);
      const count = view.stock.choices.get(choiceKey(sale.id, option));
      return set || count !== undefined ? [{ option, price: set?.price ?? null, stock: count ?? null }] : [];
    });
    store.products.push({ ...sale, stock: view.stock.products.get(sale.id) ?? null, choices });
    const prices = (options.length ? options : [""]).map((o) => choices.find((c) => c.option === o)?.price ?? sale.price);
    const lowest = Math.min(...prices);
    const same = lowest === Math.max(...prices);
    const price: Product["price"] = same
      ? formatMoney(paise(lowest), site.business.currency, site.locales.default, site.business.country)
      : Object.fromEntries(site.locales.list.map((l) => [l, ui(l, "shopFromPrice").replace("{price}", formatMoney(paise(lowest), site.business.currency, l, site.business.country))]));
    const gone = (options.length ? options : [""]).every((o) => leftOf(view.stock, sale.id, o).left === 0);
    products.push({ ...p, price, availability: gone ? "out" : p.availability });
  }
  return { ...site, store, content: { ...site.content, products } };
}

/** What the pages tell about the stock: which products and choices are at 0 */
const soldOut = (stock: Stock) =>
  [...[...stock.products].map(([id, qty]) => [id, qty] as const), ...[...stock.choices].map(([key, qty]) => [`c|${key}`, qty] as const)]
    .filter(([, qty]) => qty === 0)
    .map(([id]) => id)
    .sort()
    .join(",");

/** Read the setup and the stock again and show the website with them. */
export async function refreshView(app: AppContext): Promise<void> {
  const { setup } = await loadSetup(app);
  views.set(app, { store: setup, stock: await stockMap(app) });
  app.website.refresh();
}

/** After the stock changed: the website is shown again only when a product ran out or came back, since that is all the pages tell. */
export async function refreshIfChanged(app: AppContext): Promise<void> {
  const view = views.get(app);
  const stock = await stockMap(app);
  if (view && soldOut(view.stock) === soldOut(stock)) {
    views.set(app, { ...view, stock });
    return;
  }
  await refreshView(app);
}

/** A line of an order as a visitor reads it: the product and the choice in their language when the product is still in the catalogue, else as ordered. */
export const lineText = (site: SiteConfig, line: { product_id: string; name: string; option: string }, locale: string): string => {
  const product = site.content.products.find((p) => p.id === line.product_id);
  const name = (product ? pick(product.name, locale, line.name) : "") || line.name;
  const option = line.option ? choiceLabel(site, product, line.option, locale) : "";
  return option ? `${name} (${option})` : name;
};

export const name = (site: SiteConfig, product: Product) => pick(product.name, site.locales.default, site.locales.default);
