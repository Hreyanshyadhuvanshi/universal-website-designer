/** Staff screens: the orders, one order, and the pieces in stock. */
import { dateFormat } from "../../../formats";
import { z } from "zod";
import { digitsForWhatsApp } from "../../../context";
import { pick, ui } from "../../../i18n";
import { audit } from "../../accounts";
import type { AppContext } from "../../app";
import { messengerOf, payerOf, roleMay, type Route } from "../../contract";
import { formatMoment, oneLine } from "../../dates";
import { type AppRequest, type AppResponse, HttpError, redirect } from "../../http";
import { digest } from "../../security";
import { adminPage, Csrf, Notice } from "../../views";
import { SOURCE } from "./notices";
import { payBefore } from "./paying";
import { paise } from "./shop";
import { cancelOrder, choiceKey, choicesOf, find, history, linesOf, loadSetup, priceText, type OrderRow, refreshIfChanged, refreshView, releaseStock, remember, setStatus, type Status, type Stock, stockMap } from "./store";

const PAGE_SIZE = 25;
const WORDS: Record<Status, string> = { awaiting: "waiting for payment", new: "new", packed: "packed", shipped: "sent", delivered: "delivered", cancelled: "cancelled" };
const METHODS = { online: "paid online", cod: "pay on delivery", pickup: "collect at the shop" } as const;

const Badge = ({ status }: { status: Status }) => <span className={`badge badge-${status}`}>{WORDS[status]}</span>;


const VIEWS: Record<string, [string, string]> = {
  open: ["WHERE status IN ('new', 'packed')", "id"],
  waiting: ["WHERE status = 'awaiting'", "id"],
  shipped: ["WHERE status = 'shipped'", "id"],
  done: ["WHERE status = 'delivered'", "id DESC"],
  cancelled: ["WHERE status = 'cancelled'", "id DESC"],
  all: ["", "id DESC"],
};

const Tabs = ({ current }: { current: string }) => (
  <p className="actions">
    {Object.keys(VIEWS).map((v) => (
      <a key={v} href={`/admin/store-orders?view=${v}`} aria-current={current === v ? "page" : undefined}>
        {v}
      </a>
    ))}
    <a href="/admin/store-stock">Stock</a>
  </p>
);

async function list(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const asked = request.query.get("view") ?? "";
  const view = Object.hasOwn(VIEWS, asked) ? asked : "open";
  const [where, order] = VIEWS[view] as [string, string];
  const page = Math.min(Math.max(Math.trunc(Number(request.query.get("page"))) || 1, 1), 100_000);
  const total = (await app.db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM store_orders ${where}`))?.n ?? 0;
  const rows = await app.db.all<OrderRow & { pieces: number }>(`SELECT o.*, (SELECT COALESCE(SUM(qty), 0) FROM store_order_lines l WHERE l.order_id = o.id) AS pieces FROM store_orders o ${where.replace("WHERE status", "WHERE o.status")} ORDER BY ${order} LIMIT ? OFFSET ?`, PAGE_SIZE, (page - 1) * PAGE_SIZE);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  return adminPage(app, request, {
    title: "Orders",
    main: (
      <>
        {request.query.has("deleted") ? <Notice kind="ok">The order was deleted.</Notice> : null}
        <Tabs current={view} />
        <p className="hint">{total} found</p>
        {rows.length ? (
          <div className="scroll inbox">
            <table>
              <thead>
                <tr>
                  <th scope="col">Order</th>
                  <th scope="col">Received</th>
                  <th scope="col">Name</th>
                  <th scope="col">Phone</th>
                  <th scope="col">Pieces</th>
                  <th scope="col">Total</th>
                  <th scope="col">How</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className={r.status === "new" ? "new" : undefined}>
                    <td>
                      <a href={`/admin/store-orders/${r.id}`}>#{r.id}</a>
                    </td>
                    <td>{formatMoment(app, r.created_at)}</td>
                    <td>{r.name}</td>
                    <td>{r.phone}</td>
                    <td>{r.pieces}</td>
                    <td>{priceText(app, r.total)}</td>
                    <td>{METHODS[r.method]}</td>
                    <td>
                      <Badge status={r.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p>No orders here.</p>
        )}
        {pages > 1 ? (
          <p className="actions">
            {page > 1 ? <a href={`/admin/store-orders?view=${view}&page=${page - 1}`}>Previous</a> : null}
            <span>
              Page {page} of {pages}
            </span>
            {page < pages ? <a href={`/admin/store-orders?view=${view}&page=${page + 1}`}>Next</a> : null}
          </p>
        ) : null}
      </>
    ),
  });
}

async function get(app: AppContext, id: number): Promise<OrderRow> {
  const row = await find(app, id);
  if (!row) throw new HttpError(404, "That order does not exist");
  return row;
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function payText(app: AppContext, row: OrderRow): string {
  const money = priceText(app, row.total);
  const zone = app.config.env.DISPLAY_TIME_ZONE ?? "Asia/Kolkata";
  if (row.pay === "due") return `${money}, waiting. The pieces are kept until ${dateFormat("en-IN", { timeStyle: "short", timeZone: zone }).format(payBefore(row))}; the order goes ahead when the payment arrives.`;
  if (row.pay === "paid") return `${money} paid online${row.status === "cancelled" ? ". The order is cancelled: decide about a refund under Payments" : ""}`;
  if (row.pay === "expired") return `${money} was not paid in time; the pieces were released`;
  return `${money} was never paid; cancelled before paying`;
}

const ACTIONS: Record<string, { from: Status[]; to: Status; label: string; says: string }> = {
  pack: { from: ["new"], to: "packed", label: "Mark as packed", says: "marked packed" },
  unpack: { from: ["packed"], to: "new", label: "Back to new", says: "back to new" },
  deliver: { from: ["new", "packed", "shipped"], to: "delivered", label: "Mark as delivered or collected", says: "marked delivered" },
  cancel: { from: ["awaiting", "new", "packed"], to: "cancelled", label: "Cancel the order (pieces go back in stock)", says: "cancelled" },
  return: { from: ["shipped", "delivered"], to: "cancelled", label: "Returned: cancel and put the pieces back in stock", says: "returned; pieces put back in stock" },
};

async function show(request: AppRequest, app: AppContext, options: { status?: number; error?: string } = {}): Promise<AppResponse> {
  const row = await get(app, request.id);
  const session = request.session!;
  const site = app.website.current();
  const lines = await linesOf(app, row.id);
  const events = await history(app, row.id);
  const mayUpdate = roleMay(app.modules, session.user.role, "shop.update");
  const available = Object.entries(ACTIONS).filter(([, a]) => a.from.includes(row.status));
  const opening = ui(row.locale, row.status === "cancelled" ? "shopMsgCancelled" : "askWaReply");
  const message = `${opening} #${row.id} — ${site.business.name}`;
  const mayShip = row.status === "new" || row.status === "packed";
  // The invoicing module, when the website has it, writes the invoice from this order's own lines.
  const invoicing = app.modules.some((m) => m.id === "invoicing") && roleMay(app.modules, session.user.role, "invoices.write") && row.status !== "cancelled" && row.status !== "awaiting";
  const invoice = invoicing ? await app.db.get<{ id: number }>("SELECT id FROM invoices WHERE order_id = ? AND status <> 'void'", row.id) : undefined;
  return adminPage(app, request, {
    title: `Order #${row.id}`,
    status: options.status,
    main: (
      <>
        <p>
          <a href="/admin/store-orders">← All orders</a>
        </p>
        {options.error ? <Notice kind="error">{options.error}</Notice> : null}
        {request.query.has("saved") ? (
          <Notice kind="ok">
            {messengerOf(app.modules) ? (
              <>
                Saved. See <a href="/admin/messages">Messages</a> for what is sent or still waiting.
              </>
            ) : (
              "Saved. The customer is not told automatically: call or send a message."
            )}
          </Notice>
        ) : null}
        <div className="panel">
          <dl>
            <Fact label="Status">
              <Badge status={row.status} />
            </Fact>
            <Fact label="How">{METHODS[row.method]}</Fact>
            {row.pay ? <Fact label="Online payment">{payText(app, row)}</Fact> : null}
            <Fact label="Received">{formatMoment(app, row.created_at)}</Fact>
            <Fact label="Name">{row.name}</Fact>
            <Fact label="Phone">
              <a href={`tel:${row.phone.replace(/[^\d+]/g, "")}`}>{row.phone}</a>
            </Fact>
            {row.email ? (
              <Fact label="Email">
                <a href={`mailto:${row.email}`}>{row.email}</a>
              </Fact>
            ) : null}
            {row.method !== "pickup" ? <Fact label="Deliver to">{[row.address, row.city, row.pincode].filter(Boolean).join(", ")}</Fact> : null}
            {row.visitor_note ? <Fact label="The customer wrote">{row.visitor_note}</Fact> : null}
            {row.courier || row.tracking ? <Fact label="Sent with">{[row.courier, row.tracking && `tracking ${row.tracking}`].filter(Boolean).join(", ")}</Fact> : null}
            {messengerOf(app.modules) ? <Fact label="WhatsApp messages">{row.whatsapp ? "Asked for" : "Not asked for"}</Fact> : null}
          </dl>
        </div>
        <div className="scroll inbox">
          <table>
            <thead>
              <tr>
                <th scope="col">Product</th>
                <th scope="col">Choice</th>
                <th scope="col">Pieces</th>
                <th scope="col">Price</th>
                <th scope="col">Amount</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((l) => (
                <tr key={l.id}>
                  <td>{[l.name, l.code].filter(Boolean).join(" — ")}</td>
                  <td>{l.option}</td>
                  <td>{l.qty}</td>
                  <td>{priceText(app, l.price)}</td>
                  <td>{priceText(app, l.price * l.qty)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              {row.discount ? (
                <tr>
                  <td colSpan={4}>Discount code {row.coupon}</td>
                  <td>−{priceText(app, row.discount)}</td>
                </tr>
              ) : null}
              <tr>
                <td colSpan={4}>Delivery</td>
                <td>{row.delivery ? priceText(app, row.delivery) : "Free"}</td>
              </tr>
              <tr>
                <th colSpan={4} scope="row">
                  Total
                </th>
                <th>{priceText(app, row.total)}</th>
              </tr>
            </tfoot>
          </table>
        </div>
        <p>
          <a href={`https://wa.me/${digitsForWhatsApp(row.phone)}?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer">
            Open WhatsApp with a message
          </a>{" "}
          <span className="hint">You check it and press send yourself.</span>
        </p>
        {mayUpdate && available.length ? (
          <form method="post" action={`/admin/store-orders/${row.id}/status`} className="actions">
            <Csrf token={session.csrf} />
            {available.map(([action, a]) => (
              <button key={action} type="submit" name="action" value={action} className={action === "pack" ? undefined : "quiet"}>
                {a.label}
              </button>
            ))}
          </form>
        ) : null}
        {mayUpdate && mayShip ? (
          <form method="post" action={`/admin/store-orders/${row.id}/status`} className="panel narrow">
            <Csrf token={session.csrf} />
            <input type="hidden" name="action" value="ship" />
            <label>
              Courier (optional)
              <input name="courier" maxLength={100} defaultValue={row.courier} />
            </label>
            <label>
              Tracking number (optional)
              <input name="tracking" maxLength={100} defaultValue={row.tracking} />
            </label>
            <button type="submit">Mark as sent</button>
          </form>
        ) : null}
        {invoicing ? (
          invoice ? (
            <p>
              <a href={`/admin/invoices/${invoice.id}`}>Open the invoice for this order</a>
            </p>
          ) : (
            <form method="post" action={`/admin/invoices/from-order/${row.id}`} className="actions">
              <Csrf token={session.csrf} />
              <button type="submit" className="quiet">
                Write an invoice for this order
              </button>
            </form>
          )
        ) : null}
        {mayUpdate ? (
          <form method="post" action={`/admin/store-orders/${row.id}/note`} className="panel">
            <Csrf token={session.csrf} />
            <label>
              Private note (not shown to the customer)
              <textarea name="note" rows={3} maxLength={1000} defaultValue={row.staff_note} />
            </label>
            <button type="submit">Save note</button>
          </form>
        ) : null}
        <h2>History</h2>
        <ul>
          {events.map((e) => (
            <li key={`${e.at}-${e.what}`}>
              {formatMoment(app, e.at)} — {e.what}
              {e.who === "staff" ? ` (${e.name ?? "removed account"})` : ""}
            </li>
          ))}
        </ul>
        {roleMay(app.modules, session.user.role, "shop.delete") ? (
          <form method="post" action={`/admin/store-orders/${row.id}/delete`} className="panel narrow">
            <Csrf token={session.csrf} />
            <label className="check">
              <input type="checkbox" name="confirm" value="yes" required /> Delete this order permanently
            </label>
            <button type="submit" className="danger">
              Delete
            </button>
          </form>
        ) : null}
      </>
    ),
  });
}

const changed = "This order has changed in the meantime. Open it again.";
const label = oneLine(100);

async function change(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const row = await get(app, request.id);
  const userId = request.session!.user.id;
  const action = request.form.get("action") ?? "";
  if (action === "ship") {
    if (row.status !== "new" && row.status !== "packed") throw new HttpError(409, changed);
    const courier = label.safeParse(request.form.get("courier") ?? "");
    const tracking = label.safeParse(request.form.get("tracking") ?? "");
    if (!courier.success || !tracking.success) return show(request, app, { status: 400, error: "The courier and the tracking number can be up to 100 characters of plain text." });
    if (!(await setStatus(app, row, "shipped", { courier: courier.data, tracking: tracking.data }))) throw new HttpError(409, changed);
    await remember(app, row.id, "staff", "marked sent", userId);
    await audit(app.db, userId, "shop.status", `${row.id} shipped`, app.now());
    await messengerOf(app.modules)?.announce(app, SOURCE, "shipped", row.id);
    return redirect(`/admin/store-orders/${row.id}?saved=1`);
  }
  const wanted = Object.hasOwn(ACTIONS, action) ? ACTIONS[action] : undefined;
  if (!wanted?.from.includes(row.status)) throw new HttpError(409, changed);
  if (wanted.to === "cancelled") {
    const waiting = row.pay === "due";
    if (!(await cancelOrder(app, row, waiting ? { pay: "void" } : {}))) throw new HttpError(409, changed);
    // The customer is no longer asked to pay.
    if (waiting) await payerOf(app.modules)?.cancel(app, SOURCE, row.id);
    await refreshIfChanged(app);
    if (action === "cancel" && !waiting) await messengerOf(app.modules)?.announce(app, SOURCE, "cancelled", row.id);
  } else if (!(await setStatus(app, row, wanted.to))) throw new HttpError(409, changed);
  else if (wanted.to === "delivered") await refreshIfChanged(app);
  await remember(app, row.id, "staff", wanted.says, userId);
  await audit(app.db, userId, "shop.status", `${row.id} ${wanted.to}`, app.now());
  return redirect(`/admin/store-orders/${row.id}?saved=1`);
}

const staffNote = z.string().trim().max(1000);

async function note(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const row = await get(app, request.id);
  const parsed = staffNote.safeParse((request.form.get("note") ?? "").replace(/\r\n/g, "\n"));
  if (!parsed.success) return show(request, app, { status: 400, error: "The note can be up to 1000 characters." });
  await app.db.run("UPDATE store_orders SET staff_note = ?, updated_at = ? WHERE id = ?", parsed.data, app.now(), row.id);
  // The note itself stays out of the activity log.
  await audit(app.db, request.session!.user.id, "shop.note", String(row.id), app.now());
  return redirect(`/admin/store-orders/${row.id}?saved=1`);
}

// ---- stock ----

/** A fingerprint of the counts, so that a form opened before an order came in does not write over it. */
const stockVersion = (stock: Stock) =>
  digest(
    JSON.stringify([
      [...stock.products].sort(([a], [b]) => a.localeCompare(b)),
      [...stock.choices].sort(([a], [b]) => a.localeCompare(b)),
    ]),
  );

async function stockPage(request: AppRequest, app: AppContext, options: { status?: number; error?: string; values?: URLSearchParams } = {}): Promise<AppResponse> {
  const site = app.website.current();
  const { setup } = await loadSetup(app);
  const stock = await stockMap(app);
  const session = request.session!;
  const names = site.content.products;
  const shown = (name: string, fallback: string) => options.values?.get(name) ?? fallback;
  return adminPage(app, request, {
    title: "Stock",
    status: options.status,
    main: (
      <>
        <Tabs current="" />
        {options.error ? <Notice kind="error">{options.error}</Notice> : null}
        {request.query.has("saved") ? <Notice kind="ok">Saved. A product or choice with no pieces left shows as out of stock on the website.</Notice> : null}
        {setup.products.length ? null : <Notice kind="warn">No product is for sale yet. Give prices under Store setup.</Notice>}
        <p className="hint">Enter the pieces you have. Leave a box empty for something you do not count: it can always be ordered, up to the most pieces per order. A choice (a size or a colour) with a number has a count of its own; a choice with an empty box shares the product's count. Orders take pieces off by themselves; a cancelled order puts them back.</p>
        <form method="post" action="/admin/store-stock">
          <Csrf token={session.csrf} />
          <input type="hidden" name="version" value={options.values?.get("version") ?? stockVersion(stock)} />
          <div className="scroll inbox">
            <table>
              <thead>
                <tr>
                  <th scope="col">Product or choice</th>
                  <th scope="col">Price</th>
                  <th scope="col">Pieces in stock</th>
                </tr>
              </thead>
              <tbody>
                {setup.products.flatMap((sale) => {
                  const product = names.find((p) => p.id === sale.id);
                  const label = product ? pick(product.name, site.locales.default, site.locales.default) : sale.id;
                  const rows = [
                    <tr key={sale.id}>
                      <td>{product ? [label, product.code].filter(Boolean).join(" — ") : sale.id}</td>
                      <td>{priceText(app, paise(sale.price))}</td>
                      <td>
                        <input type="number" name={`s.${sale.id}`} min={0} max={1_000_000} defaultValue={shown(`s.${sale.id}`, stock.products.has(sale.id) ? String(stock.products.get(sale.id)) : "")} aria-label={`Pieces of ${label}`} />
                      </td>
                    </tr>,
                  ];
                  for (const option of product ? choicesOf(site, product) : []) {
                    const own = sale.choices.find((c) => c.option === option)?.price;
                    const name = `c.${sale.id}.${option}`;
                    rows.push(
                      <tr key={`${sale.id}|${option}`}>
                        <td>
                          <span className="muted">↳ </span>
                          {option}
                        </td>
                        <td>{priceText(app, paise(own ?? sale.price))}</td>
                        <td>
                          <input type="number" name={name} min={0} max={1_000_000} defaultValue={shown(name, stock.choices.has(choiceKey(sale.id, option)) ? String(stock.choices.get(choiceKey(sale.id, option))) : "")} aria-label={`Pieces of ${label}, ${option}`} />
                        </td>
                      </tr>,
                    );
                  }
                  return rows;
                })}
              </tbody>
            </table>
          </div>
          <button type="submit">Save the stock</button>
        </form>
      </>
    ),
  });
}

async function saveStock(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const site = app.website.current();
  const { setup } = await loadSetup(app);
  const stock = await stockMap(app);
  if (request.form.get("version") !== stockVersion(stock)) return stockPage(request, app, { status: 409, error: "The stock changed after you opened the form (an order came in or was cancelled). Open the page again.", values: request.form });
  const writes: { id: string; option: string | null; qty: number | null }[] = [];
  const wrong = () => stockPage(request, app, { status: 400, error: "Pieces in stock are whole numbers from 0 to 1,000,000.", values: request.form });
  const read = (name: string): number | null | undefined => {
    const text = (request.form.get(name) ?? "").trim();
    if (text === "") return null;
    return /^\d{1,7}$/.test(text) && Number(text) <= 1_000_000 ? Number(text) : undefined;
  };
  for (const sale of setup.products) {
    const qty = read(`s.${sale.id}`);
    if (qty === undefined) return wrong();
    writes.push({ id: sale.id, option: null, qty });
    const product = site.content.products.find((p) => p.id === sale.id);
    for (const option of product ? choicesOf(site, product) : []) {
      const own = read(`c.${sale.id}.${option}`);
      if (own === undefined) return wrong();
      writes.push({ id: sale.id, option, qty: own });
    }
  }
  for (const { id, option, qty } of writes) {
    if (option === null) {
      if (qty === null) await app.db.run("DELETE FROM store_stock WHERE product_id = ?", id);
      else await app.db.run("INSERT INTO store_stock (product_id, qty, updated_at) VALUES (?, ?, ?) ON CONFLICT (product_id) DO UPDATE SET qty = excluded.qty, updated_at = excluded.updated_at", id, qty, app.now());
    } else if (qty === null) await app.db.run("DELETE FROM store_choice_stock WHERE product_id = ? AND option = ?", id, option);
    else await app.db.run("INSERT INTO store_choice_stock (product_id, option, qty, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT (product_id, option) DO UPDATE SET qty = excluded.qty, updated_at = excluded.updated_at", id, option, qty, app.now());
  }
  await audit(app.db, request.session!.user.id, "shop.stock", `${writes.length} counts`, app.now());
  // A choice that gets or loses a count of its own changes what a page tells, so the pages are made again.
  await refreshView(app);
  return redirect("/admin/store-stock?saved=1");
}

export const adminRoutes: Route[] = [
  { method: "GET", path: "/admin/store-orders", access: "shop.read", csrf: "none", description: "List of orders", handler: list },
  { method: "GET", path: "/admin/store-orders/:id", access: "shop.read", csrf: "none", description: "One order and its history", handler: (request, app) => show(request, app) },
  { method: "POST", path: "/admin/store-orders/:id/status", access: "shop.update", csrf: "session", description: "Pack, send, deliver, cancel or take back an order", handler: change },
  { method: "POST", path: "/admin/store-orders/:id/note", access: "shop.update", csrf: "session", description: "Save the private note", handler: note },
  {
    method: "POST",
    path: "/admin/store-orders/:id/delete",
    access: "shop.delete",
    csrf: "session",
    description: "Delete an order",
    async handler(request, app) {
      if (request.form.get("confirm") !== "yes") throw new HttpError(400, "Tick the box to confirm the deletion");
      const row = await get(app, request.id);
      // Pieces of an order that is deleted before it left the shop go back first.
      if (row.status === "awaiting" || row.status === "new" || row.status === "packed") {
        await releaseStock(app, row.id);
        if (row.pay === "due") await payerOf(app.modules)?.cancel(app, SOURCE, row.id);
      }
      await app.db.run("DELETE FROM store_orders WHERE id = ?", row.id);
      await refreshIfChanged(app);
      await audit(app.db, request.session!.user.id, "shop.deleted", String(request.id), app.now());
      return redirect("/admin/store-orders?deleted=1");
    },
  },
  { method: "GET", path: "/admin/store-stock", access: "shop.stock", csrf: "none", description: "Pieces in stock", handler: (request, app) => stockPage(request, app) },
  { method: "POST", path: "/admin/store-stock", access: "shop.stock", csrf: "session", description: "Save the pieces in stock", handler: saveStock },
];
