/**
 * Orders, carts, stock and the store setup in the database. Pieces are taken from the stock by one
 * statement that takes them only when enough are left, so the same piece can never be sold twice,
 * and they are given back exactly once, by the statement that clears the order's hold on them.
 */
import { pick } from "../../../i18n";
import { type Product, type SiteConfig, type Store, storeSchema } from "../../../schema";
import type { AppContext } from "../../app";
import { formatMoney } from "../../dates";
import { digest } from "../../security";
import type { Method } from "./shop";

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

/** Pieces left of every product the business counts */
export async function stockMap(app: AppContext): Promise<Map<string, number>> {
  const rows = await app.db.all<{ product_id: string; qty: number }>("SELECT product_id, qty FROM store_stock");
  return new Map(rows.map((r) => [r.product_id, r.qty]));
}

/** The first count of a product is taken from the delivered file, once; later counts are the staff's. */
export async function seedStock(app: AppContext, setup: Store): Promise<void> {
  for (const sale of setup.products) {
    if (sale.stock === null) continue;
    const first = await app.db.run("INSERT OR IGNORE INTO store_seen (product_id) VALUES (?)", sale.id);
    if (first.changes) await app.db.run("INSERT OR IGNORE INTO store_stock (product_id, qty, updated_at) VALUES (?, ?, ?)", sale.id, sale.stock, app.now());
  }
}

export interface Take {
  product_id: string;
  qty: number;
}

/** Pieces wanted per product, a product in several choices counted once. */
export const perProduct = (lines: Take[]): Take[] => {
  const sums = new Map<string, number>();
  for (const l of lines) sums.set(l.product_id, (sums.get(l.product_id) ?? 0) + l.qty);
  return [...sums].map(([product_id, qty]) => ({ product_id, qty }));
};

/** Give pieces back to the products that are counted. */
export async function putBack(app: AppContext, lines: Take[]): Promise<void> {
  for (const l of perProduct(lines)) await app.db.run("UPDATE store_stock SET qty = qty + ?, updated_at = ? WHERE product_id = ?", l.qty, app.now(), l.product_id);
}

/** Take pieces out of the stock: all of them, or none. Returns the product that ran short. */
export async function takeStock(app: AppContext, lines: Take[]): Promise<string | null> {
  const taken: Take[] = [];
  for (const l of perProduct(lines)) {
    const counted = await app.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM store_stock WHERE product_id = ?", l.product_id);
    if (!counted?.n) continue;
    const done = await app.db.run("UPDATE store_stock SET qty = qty - ?, updated_at = ? WHERE product_id = ? AND qty >= ?", l.qty, app.now(), l.product_id, l.qty);
    if (!done.changes) {
      await putBack(app, taken);
      return l.product_id;
    }
    taken.push(l);
  }
  return null;
}

// ---- carts ----

export interface CartLine {
  product_id: string;
  option: string;
  qty: number;
}

export const cartByCookie = (app: AppContext, token: string) => (token.length > 20 && token.length < 100 ? app.db.get<{ id: number }>("SELECT id FROM store_carts WHERE digest = ?", digest(token)) : Promise.resolve(undefined));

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
  lines: { product_id: string; name: string; code: string; option: string; qty: number; price: number }[];
}

/** Open orders of one phone number, for the limit per number */
export const openForPhone = async (app: AppContext, phone: string) => (await app.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM store_orders WHERE phone_key = ? AND status IN ('awaiting', 'new', 'packed')", phoneKey(phone)))?.n ?? 0;

/** Take the pieces and write the order. Returns the order, or the product that ran short. */
export async function placeOrder(app: AppContext, order: NewOrder): Promise<{ id: number } | { short: string }> {
  const short = await takeStock(app, order.lines);
  if (short) return { short };
  const now = app.now();
  try {
    const waits = order.holdUntil !== undefined;
    const written = await app.db.run(
      `INSERT INTO store_orders (created_at, updated_at, name, phone, phone_key, email, address, city, pincode, visitor_note, method, status, pay, hold_until, subtotal, delivery, total, key_digest, locale, whatsapp)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
      order.subtotal + order.delivery,
      digest(order.key),
      order.locale,
      order.whatsapp ? 1 : 0,
    );
    for (const l of order.lines) await app.db.run("INSERT INTO store_order_lines (order_id, product_id, name, code, option, qty, price) VALUES (?, ?, ?, ?, ?, ?, ?)", written.lastId, l.product_id, l.name, l.code, l.option, l.qty, l.price);
    return { id: written.lastId };
  } catch (error) {
    await putBack(app, order.lines);
    throw error;
  }
}

export const find = (app: AppContext, id: number) => app.db.get<OrderRow>("SELECT * FROM store_orders WHERE id = ?", id);
export const linesOf = (app: AppContext, id: number) => app.db.all<LineRow>("SELECT * FROM store_order_lines WHERE order_id = ? ORDER BY id", id);

/** Give the pieces of an order back, once: only the statement that clears the hold does it. */
export async function releaseStock(app: AppContext, id: number): Promise<boolean> {
  const cleared = await app.db.run("UPDATE store_orders SET holding = 0 WHERE id = ? AND holding = 1", id);
  if (!cleared.changes) return false;
  await putBack(app, await linesOf(app, id));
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
  stock: Map<string, number>;
}
const views = new WeakMap<AppContext, View>();

/** The website as visitors see it: prices from the setup, and a product with no pieces left marked as out of stock. */
export function overlay(app: AppContext, site: SiteConfig): SiteConfig {
  const view = views.get(app);
  if (!view || !site.store) return site;
  const store: Store = { ...view.store, products: view.store.products.map((p) => ({ ...p, stock: view.stock.get(p.id) ?? null })) };
  const sells = new Map(store.products.map((p) => [p.id, p]));
  const products: Product[] = site.content.products.map((p) => {
    const sale = sells.get(p.id);
    if (!sale) return p;
    return { ...p, price: formatMoney(sale.price * 100, "INR", site.locales.default), availability: sale.stock === 0 ? "out" : p.availability };
  });
  return { ...site, store, content: { ...site.content, products } };
}

const soldOut = (stock: Map<string, number>) => [...stock].filter(([, qty]) => qty === 0).map(([id]) => id).sort().join(",");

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

export const name = (site: SiteConfig, product: Product) => pick(product.name, site.locales.default, site.locales.default);
