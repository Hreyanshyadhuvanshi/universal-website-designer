/**
 * Invoicing: staff write an invoice for a customer, issue it (it gets the next number and is then
 * locked), print it or save it as PDF with the browser, and record that it was paid or cancel it.
 * The business's own tax number and wording are typed in by the owner; nothing is guessed from a
 * country. No online payment, no e-invoicing portal, no credit notes, and no message is sent.
 */
import { z } from "zod";
import { LOCALE_NAMES, ui } from "../../../i18n";
import { emailSchema } from "../../../schema";
import { audit } from "../../accounts";
import type { AppContext } from "../../app";
import type { ServerModule } from "../../contract";
import { addDays, formatDay, formatMoney, isDate, oneLine, today } from "../../dates";
import { type AppRequest, type AppResponse, HttpError, redirect } from "../../http";
import { noControls } from "../../security";
import { adminPage, Csrf, Notice } from "../../views";
import { hundredths, type Line, MAX_QTY, MAX_RATE, MAX_UNIT, plain, signedHundredths, totals } from "./calc";
import { Document, type Seller } from "./document";

const PAGE_SIZE = 25;
export const MAX_LINES = 50;
const STATUSES = ["draft", "issued", "paid", "void"] as const;
type Status = (typeof STATUSES)[number];
const VIEWS = ["draft", "issued", "overdue", "paid", "void"] as const;

export interface Invoice {
  id: number;
  created_at: number;
  updated_at: number;
  status: Status;
  seq: number | null;
  prefix: string;
  locale: string;
  currency: string;
  inclusive: number;
  order_id: number | null;
  customer_name: string;
  customer_address: string;
  customer_email: string;
  customer_tax_number: string;
  issue_date: string;
  due_date: string;
  note: string;
  seller: string;
  net: number;
  tax: number;
  total: number;
  paid_on: string;
  paid_how: string;
  void_reason: string;
}
export interface Settings {
  legal_name: string;
  tax_label: string;
  tax_number: string;
  prefix: string;
  first_number: number;
  default_rate: number;
  inclusive: number;
  due_days: number;
  payment_note: string;
  footer_note: string;
}
interface LineRow extends Line {
  position: number;
}

export const numberOf = (invoice: Pick<Invoice, "seq" | "prefix">) => (invoice.seq ? `${invoice.prefix}${String(invoice.seq).padStart(4, "0")}` : "");

export const settingsOf = (app: AppContext) => app.db.get<Settings>("SELECT * FROM invoice_settings WHERE id = 1") as Promise<Settings>;
const linesOf = (app: AppContext, id: number) => app.db.all<LineRow>("SELECT position, description, qty, unit, rate FROM invoice_lines WHERE invoice_id = ? ORDER BY position", id);
const money = (app: AppContext, amount: number) => {
  const { currency, country } = app.website.current().business;
  return formatMoney(amount, currency, "en", country);
};
const multiline = (max: number) => z.string().max(max).refine(noControls);

async function find(app: AppContext, id: number): Promise<Invoice> {
  const row = await app.db.get<Invoice>("SELECT * FROM invoices WHERE id = ?", id);
  if (!row) throw new HttpError(404, "That invoice does not exist");
  return row;
}

/** What the invoice says about the seller, taken when it is issued and kept. */
export function sellerOf(app: AppContext, settings: Settings, locale: string): Seller {
  const site = app.website.current();
  const { business } = site;
  const text = (value: string | Record<string, string>) => (typeof value === "string" ? value : (value[locale] ?? value[site.locales.default] ?? ""));
  return {
    name: settings.legal_name || business.name,
    address: [text(business.address), business.city, business.region, business.postalCode].filter(Boolean).join(", "),
    phone: business.phone,
    email: business.email,
    taxLabel: settings.tax_label,
    taxNumber: settings.tax_number,
    paymentNote: settings.payment_note,
    footerNote: settings.footer_note,
  };
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

const overdue = (app: AppContext, row: Invoice) => row.status === "issued" && row.due_date < today(app);
const badge = (app: AppContext, row: Invoice) => (overdue(app, row) ? "overdue" : row.status);

// ---------------------------------------------------------------- the form for a draft

type Values = Record<string, string>;

function valuesOf(app: AppContext, row: Invoice | null, lines: LineRow[], settings: Settings): Values {
  const site = app.website.current();
  const day = today(app);
  const values: Values = {
    customer_name: row?.customer_name ?? "",
    customer_address: row?.customer_address ?? "",
    customer_email: row?.customer_email ?? "",
    customer_tax_number: row?.customer_tax_number ?? "",
    issue_date: row?.issue_date ?? day,
    due_date: row?.due_date ?? addDays(day, settings.due_days),
    locale: row?.locale ?? site.locales.default,
    note: row?.note ?? "",
    inclusive: (row ? row.inclusive : settings.inclusive) ? "yes" : "",
  };
  lines.forEach((l, i) => {
    values[`desc${i}`] = l.description;
    values[`qty${i}`] = plain(l.qty);
    values[`unit${i}`] = (l.unit / 100).toFixed(2);
    values[`rate${i}`] = plain(l.rate);
  });
  return values;
}

function formPage(app: AppContext, request: AppRequest, options: { id: number | null; values: Values; settings: Settings; errors?: string[]; status?: number }): AppResponse {
  const { id, values, settings, errors } = options;
  const site = app.website.current();
  const filled = Array.from({ length: MAX_LINES }, (_, i) => i).filter((i) => (values[`desc${i}`] ?? "") || (values[`qty${i}`] ?? "") || (values[`unit${i}`] ?? "")).length;
  const rows = Math.min(MAX_LINES, filled + 3);
  const v = (name: string) => values[name] ?? "";
  return adminPage(app, request, {
    title: id ? "Edit draft invoice" : "New invoice",
    status: options.status,
    main: (
      <>
        {errors?.length ? (
          <Notice kind="error">
            {errors.map((e) => (
              <span key={e}>
                {e}
                <br />
              </span>
            ))}
          </Notice>
        ) : null}
        <form method="post" action={id ? `/admin/invoices/${id}/save` : "/admin/invoices/create"} className="panel">
          <Csrf token={request.session!.csrf} />
          <label>
            Customer name
            <input name="customer_name" required maxLength={200} defaultValue={v("customer_name")} />
          </label>
          <label>
            Customer address (printed)
            <textarea name="customer_address" rows={3} maxLength={500} defaultValue={v("customer_address")} />
          </label>
          <div className="pair">
            <label>
              Customer email (optional)
              <input name="customer_email" type="email" maxLength={254} defaultValue={v("customer_email")} />
            </label>
            <label>
              Customer tax number (optional)
              <input name="customer_tax_number" maxLength={40} defaultValue={v("customer_tax_number")} />
            </label>
          </div>
          <div className="pair">
            <label>
              Invoice date
              <input name="issue_date" type="date" required defaultValue={v("issue_date")} />
            </label>
            <label>
              Due date
              <input name="due_date" type="date" required defaultValue={v("due_date")} />
            </label>
          </div>
          <label>
            Language of the invoice
            <select name="locale" defaultValue={v("locale")}>
              {site.locales.list.map((code) => (
                <option key={code} value={code}>
                  {LOCALE_NAMES[code] ?? code}
                </option>
              ))}
            </select>
          </label>
          <label className="check">
            <input type="checkbox" name="inclusive" value="yes" defaultChecked={v("inclusive") === "yes"} /> The prices below already include the tax (the tax is taken out of them instead of being added)
          </label>
          <fieldset className="lines">
            <legend>Lines (a minus sign in the price makes a discount; leave a line empty to skip it)</legend>
            {Array.from({ length: rows }, (_, i) => (
              <div className="line" key={i}>
                <input name={`desc${i}`} aria-label={`Description ${i + 1}`} placeholder="Description" maxLength={200} defaultValue={v(`desc${i}`)} />
                <input name={`qty${i}`} aria-label={`Quantity ${i + 1}`} placeholder="Quantity" inputMode="decimal" defaultValue={v(`qty${i}`)} />
                <input name={`unit${i}`} aria-label={`Price of one ${i + 1}`} placeholder="Price of one" inputMode="decimal" defaultValue={v(`unit${i}`)} />
                <input name={`rate${i}`} aria-label={`Tax percent ${i + 1}`} placeholder="Tax %" inputMode="decimal" defaultValue={values[`rate${i}`] ?? (i < filled + 3 ? plain(settings.default_rate) : "")} />
              </div>
            ))}
            <p className="hint">Save to get more empty lines. At most {MAX_LINES} lines.</p>
          </fieldset>
          <label>
            Note printed on the invoice (optional)
            <textarea name="note" rows={3} maxLength={1000} defaultValue={v("note")} />
          </label>
          <button type="submit">Save draft</button>
        </form>
      </>
    ),
  });
}

type Parsed = { ok: true; data: Omit<Invoice, "id" | "created_at" | "updated_at" | "status" | "seq" | "prefix" | "currency" | "seller" | "order_id" | "paid_on" | "paid_how" | "void_reason" | "net" | "tax" | "total">; lines: Line[] } | { ok: false; errors: string[] };

function parseForm(app: AppContext, form: URLSearchParams): Parsed {
  const site = app.website.current();
  const errors: string[] = [];
  const get = (name: string) => (form.get(name) ?? "").replace(/\r\n/g, "\n");
  const check = <T,>(schema: z.ZodType<T>, name: string, message: string, fallback: T): T => {
    const result = schema.safeParse(get(name));
    if (!result.success) errors.push(message);
    return result.success ? result.data : fallback;
  };
  const customer_name = check(oneLine(200).pipe(z.string().min(1)), "customer_name", "Write the customer's name (one line).", "");
  const customer_address = check(multiline(500), "customer_address", "The address can be up to 500 characters of plain text.", "").trim();
  const customer_email = check(z.string().trim().max(254).pipe(emailSchema), "customer_email", "The customer's email address does not look right.", "");
  const customer_tax_number = check(oneLine(40), "customer_tax_number", "The customer's tax number can be up to 40 characters.", "");
  const note = check(multiline(1000), "note", "The note can be up to 1000 characters of plain text.", "").trim();
  const issue_date = get("issue_date");
  const due_date = get("due_date");
  if (!isDate(issue_date)) errors.push("Choose the invoice date.");
  else if (!isDate(due_date) || due_date < issue_date) errors.push("Choose a due date that is not before the invoice date.");
  const locale = site.locales.list.includes(get("locale")) ? get("locale") : site.locales.default;
  const inclusive = get("inclusive") === "yes" ? 1 : 0;

  const lines: Line[] = [];
  for (let i = 0; i < MAX_LINES; i++) {
    const [description, qty, unit, rate] = ["desc", "qty", "unit", "rate"].map((k) => get(`${k}${i}`).trim());
    if (!description && !qty && !unit) continue;
    const parsed = { qty: hundredths(qty ?? "", MAX_QTY, 1), unit: signedHundredths(unit ?? "", MAX_UNIT), rate: rate ? hundredths(rate, MAX_RATE) : 0 };
    const oneDescription = oneLine(200).pipe(z.string().min(1)).safeParse(description);
    if (!oneDescription.success) errors.push(`Line ${i + 1}: write what it is for (one line, up to 200 characters).`);
    if (parsed.qty === null) errors.push(`Line ${i + 1}: the quantity is a number above 0, with at most two decimals.`);
    if (parsed.unit === null) errors.push(`Line ${i + 1}: the price is a number with at most two decimals (with a minus sign for a discount).`);
    if (parsed.rate === null) errors.push(`Line ${i + 1}: the tax is a percentage from 0 to 100.`);
    if (oneDescription.success && parsed.qty !== null && parsed.unit !== null && parsed.rate !== null) lines.push({ description: oneDescription.data, qty: parsed.qty, unit: parsed.unit, rate: parsed.rate });
  }
  if (!errors.length && totals(lines, inclusive === 1).total < 0) errors.push("The total of an invoice cannot be below 0.");
  if (errors.length) return { ok: false, errors };
  return { ok: true, data: { locale, inclusive, customer_name, customer_address, customer_email, customer_tax_number, issue_date, due_date, note }, lines };
}

export async function keep(app: AppContext, id: number, lines: Line[], inclusive: boolean): Promise<void> {
  for (const [position, l] of lines.entries()) {
    await app.db.run("INSERT OR REPLACE INTO invoice_lines (invoice_id, position, description, qty, unit, rate) VALUES (?, ?, ?, ?, ?, ?)", id, position, l.description, l.qty, l.unit, l.rate);
  }
  await app.db.run("DELETE FROM invoice_lines WHERE invoice_id = ? AND position >= ?", id, lines.length);
  const sum = totals(lines, inclusive);
  await app.db.run("UPDATE invoices SET net = ?, tax = ?, total = ? WHERE id = ?", sum.net, sum.tax, sum.total, id);
}

async function formFor(request: AppRequest, app: AppContext, id: number | null): Promise<AppResponse> {
  const settings = await settingsOf(app);
  if (id === null) return formPage(app, request, { id, values: valuesOf(app, null, [], settings), settings });
  const row = await find(app, id);
  if (row.status !== "draft") throw new HttpError(409, "An issued invoice cannot be changed. Cancel it and write a new one.");
  return formPage(app, request, { id, values: valuesOf(app, row, await linesOf(app, id), settings), settings });
}

async function write(request: AppRequest, app: AppContext, id: number | null): Promise<AppResponse> {
  const settings = await settingsOf(app);
  const parsed = parseForm(app, request.form);
  if (!parsed.ok) return formPage(app, request, { id, values: Object.fromEntries(request.form), settings, errors: parsed.errors, status: 400 });
  const d = parsed.data;
  const now = app.now();
  const invoice = await app.db.transaction(async () => {
    let invoice = id;
    if (invoice === null) {
      const made = await app.db.run(
        "INSERT INTO invoices (created_at, updated_at, locale, currency, inclusive, customer_name, customer_address, customer_email, customer_tax_number, issue_date, due_date, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        now, now, d.locale, app.website.current().business.currency, d.inclusive, d.customer_name, d.customer_address, d.customer_email, d.customer_tax_number, d.issue_date, d.due_date, d.note,
      );
      invoice = made.lastId;
    } else {
      const changed = await app.db.run(
        "UPDATE invoices SET updated_at = ?, locale = ?, inclusive = ?, customer_name = ?, customer_address = ?, customer_email = ?, customer_tax_number = ?, issue_date = ?, due_date = ?, note = ? WHERE id = ? AND status = 'draft'",
        now, d.locale, d.inclusive, d.customer_name, d.customer_address, d.customer_email, d.customer_tax_number, d.issue_date, d.due_date, d.note, invoice,
      );
      if (!changed.changes) throw new HttpError(409, "This invoice was issued in the meantime and cannot be changed.");
    }
    await keep(app, invoice, parsed.lines, d.inclusive === 1);
    return invoice;
  });
  await audit(app.db, request.session!.user.id, id === null ? "invoice.created" : "invoice.saved", String(invoice), now);
  return redirect(`/admin/invoices/${invoice}?saved=1`);
}

// ---------------------------------------------------------------- lists and one invoice

async function list(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const view = VIEWS.find((v) => v === request.query.get("view"));
  const search = (request.query.get("q") ?? "").trim().slice(0, 100);
  const page = Math.min(Math.max(Math.trunc(Number(request.query.get("page"))) || 1, 1), 100_000);
  const day = today(app);
  const filters: string[] = [];
  const params: (string | number)[] = [];
  if (view === "overdue") {
    filters.push("status = 'issued' AND due_date < ?");
    params.push(day);
  } else if (view) {
    filters.push("status = ?");
    params.push(view);
  }
  if (search) {
    filters.push("(customer_name LIKE ? ESCAPE '\\' OR prefix || printf('%04d', seq) LIKE ? ESCAPE '\\')");
    const like = `%${search.replace(/[\\%_]/g, "\\$&")}%`;
    params.push(like, like);
  }
  const where = filters.length ? `WHERE ${filters.join(" AND ")}` : "";
  const total = (await app.db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM invoices ${where}`, ...params))?.n ?? 0;
  const rows = await app.db.all<Invoice>(`SELECT * FROM invoices ${where} ORDER BY id DESC LIMIT ? OFFSET ?`, ...params, PAGE_SIZE, (page - 1) * PAGE_SIZE);
  const sum = (await app.db.get<{ open: number; late: number }>("SELECT COALESCE(SUM(total), 0) AS open, COALESCE(SUM(CASE WHEN due_date < ? THEN total ELSE 0 END), 0) AS late FROM invoices WHERE status = 'issued'", day))!;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const address = (query: { view?: string; q?: string; page?: string }) => {
    const text = new URLSearchParams(Object.entries(query).filter((e): e is [string, string] => !!e[1])).toString();
    return text ? `/admin/invoices?${text}` : "/admin/invoices";
  };
  return adminPage(app, request, {
    title: "Invoices",
    main: (
      <>
        {request.query.has("deleted") ? <Notice kind="ok">The draft was deleted.</Notice> : null}
        <p className="actions">
          <a href="/admin/invoices/new">New invoice</a>
          <a href="/admin/invoice-settings">Invoice settings</a>
        </p>
        <p>
          Waiting to be paid: <strong>{money(app, sum.open)}</strong>
        </p>
        <p>
          Of which late: <strong>{money(app, sum.late)}</strong>
        </p>
        <form method="get" action="/admin/invoices" className="actions">
          {view ? <input type="hidden" name="view" value={view} /> : null}
          <input name="q" aria-label="Search" placeholder="Customer or invoice number" defaultValue={search} maxLength={100} />
          <button type="submit" className="quiet">
            Search
          </button>
        </form>
        <p className="actions">
          <a href={address({ q: search })} aria-current={view ? undefined : "page"}>
            All
          </a>
          {VIEWS.map((s) => (
            <a key={s} href={address({ view: s, q: search })} aria-current={view === s ? "page" : undefined}>
              {s}
            </a>
          ))}
          <span className="hint">{total} found</span>
        </p>
        {rows.length ? (
          <div className="scroll inbox">
            <table>
              <thead>
                <tr>
                  <th scope="col">Number</th>
                  <th scope="col">Customer</th>
                  <th scope="col">Date</th>
                  <th scope="col">Total</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <a href={`/admin/invoices/${r.id}`}>{numberOf(r) || "Draft"}</a>
                    </td>
                    <td>{r.customer_name}</td>
                    <td>{formatDay(r.issue_date)}</td>
                    <td>{money(app, r.total)}</td>
                    <td>
                      <span className={`badge badge-invoice-${badge(app, r)}`}>{badge(app, r)}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p>No invoices here.</p>
        )}
        {pages > 1 ? (
          <p className="actions">
            {page > 1 ? <a href={address({ view, q: search, page: String(page - 1) })}>Previous</a> : null}
            <span>
              Page {page} of {pages}
            </span>
            {page < pages ? <a href={address({ view, q: search, page: String(page + 1) })}>Next</a> : null}
          </p>
        ) : null}
      </>
    ),
  });
}

async function show(request: AppRequest, app: AppContext, problem?: string): Promise<AppResponse> {
  const row = await find(app, request.id);
  const lines = await linesOf(app, row.id);
  const session = request.session!;
  const draft = row.status === "draft";
  return adminPage(app, request, {
    title: draft ? "Draft invoice" : `Invoice ${numberOf(row)}`,
    status: problem ? 400 : 200,
    main: (
      <>
        {problem ? <Notice kind="error">{problem}</Notice> : null}
        {request.query.has("saved") ? <Notice kind="ok">Saved.</Notice> : null}
        <div className="panel">
          <dl>
            <Fact label="Status">
              <span className={`badge badge-invoice-${badge(app, row)}`}>{badge(app, row)}</span>
            </Fact>
            <Fact label="Customer">{[row.customer_name, row.customer_address].filter(Boolean).join("\n")}</Fact>
            <Fact label="Invoice date">{formatDay(row.issue_date)}</Fact>
            <Fact label="Due date">{formatDay(row.due_date)}</Fact>
            {row.order_id ? (
              <Fact label="From order">
                <a href={`/admin/store-orders/${row.order_id}`}>{`Order #${row.order_id}`}</a>
              </Fact>
            ) : null}
            {row.inclusive ? <Fact label="Prices">Include the tax</Fact> : null}
            <Fact label="Total">{money(app, row.total)}</Fact>
            <Fact label="Tax">{money(app, row.tax)}</Fact>
            {row.paid_on ? <Fact label="Paid">{`${formatDay(row.paid_on)}${row.paid_how ? `, ${row.paid_how}` : ""}`}</Fact> : null}
            {row.void_reason ? <Fact label="Cancelled because">{row.void_reason}</Fact> : null}
          </dl>
        </div>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">Description</th>
                <th scope="col">Quantity</th>
                <th scope="col">Price of one</th>
                <th scope="col">Tax %</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((l) => (
                <tr key={l.position}>
                  <td>{l.description}</td>
                  <td>{plain(l.qty)}</td>
                  <td>{money(app, l.unit)}</td>
                  <td>{plain(l.rate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="actions">
          <a href={`/admin/invoices/${row.id}/print`}>Open the printable invoice</a>
          {draft ? <a href={`/admin/invoices/${row.id}/edit`}>Edit</a> : null}
        </p>
        {draft ? (
          <form method="post" action={`/admin/invoices/${row.id}/issue`} className="panel narrow">
            <Csrf token={session.csrf} />
            <p className="hint">Issuing gives the invoice its number and locks it. After that it can only be marked as paid or cancelled.</p>
            <button type="submit">Issue invoice</button>
          </form>
        ) : null}
        {row.status === "issued" ? (
          <>
            <form method="post" action={`/admin/invoices/${row.id}/pay`} className="panel narrow">
              <Csrf token={session.csrf} />
              <label>
                Date paid
                <input type="date" name="paid_on" required defaultValue={today(app)} />
              </label>
              <label>
                How it was paid (optional, for example bank transfer or cash)
                <input name="paid_how" maxLength={100} />
              </label>
              <button type="submit">Mark as paid</button>
            </form>
            <form method="post" action={`/admin/invoices/${row.id}/void`} className="panel narrow">
              <Csrf token={session.csrf} />
              <label>
                Why is it cancelled?
                <input name="reason" required maxLength={200} />
              </label>
              <button type="submit" className="danger">
                Cancel invoice
              </button>
            </form>
          </>
        ) : null}
        {row.status === "paid" ? (
          <form method="post" action={`/admin/invoices/${row.id}/unpay`} className="actions">
            <Csrf token={session.csrf} />
            <button type="submit" className="quiet">
              It was not paid after all
            </button>
          </form>
        ) : null}
        {draft ? (
          <form method="post" action={`/admin/invoices/${row.id}/delete`} className="panel narrow">
            <Csrf token={session.csrf} />
            <label className="check">
              <input type="checkbox" name="confirm" value="yes" required /> Delete this draft permanently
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

// ---------------------------------------------------------------- moving between states

async function issue(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const row = await find(app, request.id);
  if (row.status !== "draft") throw new HttpError(409, "This invoice was issued already.");
  if (!(await linesOf(app, row.id)).length) return show(request, app, "Add at least one line before issuing the invoice.");
  const settings = await settingsOf(app);
  const seller = sellerOf(app, settings, row.locale);
  // One statement takes the next number, so two people issuing together can never get the same one.
  const done = await app.db.run(
    "UPDATE invoices SET status = 'issued', seq = MAX(COALESCE((SELECT MAX(seq) FROM invoices), 0), (SELECT first_number FROM invoice_settings WHERE id = 1) - 1) + 1, prefix = ?, seller = ?, updated_at = ? WHERE id = ? AND status = 'draft'",
    settings.prefix, JSON.stringify(seller), app.now(), row.id,
  );
  if (!done.changes) throw new HttpError(409, "This invoice was issued in the meantime.");
  const issued = await find(app, row.id);
  await audit(app.db, request.session!.user.id, "invoice.issued", `${row.id} ${numberOf(issued)}`, app.now());
  return redirect(`/admin/invoices/${row.id}?saved=1`);
}

async function move(request: AppRequest, app: AppContext, from: Status, to: Status, set: string, params: (string | number)[], action: string): Promise<AppResponse> {
  const changed = await app.db.run(`UPDATE invoices SET status = ?, ${set}, updated_at = ? WHERE id = ? AND status = ?`, to, ...params, app.now(), request.id, from);
  if (!changed.changes) {
    await find(app, request.id);
    throw new HttpError(409, "This invoice has changed in the meantime. Open it again.");
  }
  await audit(app.db, request.session!.user.id, action, String(request.id), app.now());
  return redirect(`/admin/invoices/${request.id}?saved=1`);
}

const pay = (request: AppRequest, app: AppContext) => {
  const on = request.form.get("paid_on") ?? "";
  const how = oneLine(100).safeParse(request.form.get("paid_how") ?? "");
  if (!isDate(on) || !how.success) return show(request, app, "Choose the date it was paid and describe how in one short line.");
  return move(request, app, "issued", "paid", "paid_on = ?, paid_how = ?", [on, how.data], "invoice.paid");
};
const unpay = (request: AppRequest, app: AppContext) => move(request, app, "paid", "issued", "paid_on = '', paid_how = ''", [], "invoice.unpaid");
const cancel = (request: AppRequest, app: AppContext) => {
  const reason = oneLine(200).pipe(z.string().min(1)).safeParse(request.form.get("reason") ?? "");
  if (!reason.success) return show(request, app, "Write why the invoice is cancelled, in one short line.");
  return move(request, app, "issued", "void", "void_reason = ?", [reason.data], "invoice.cancelled");
};

async function remove(request: AppRequest, app: AppContext): Promise<AppResponse> {
  if (request.form.get("confirm") !== "yes") throw new HttpError(400, "Tick the box to confirm the deletion");
  const gone = await app.db.run("DELETE FROM invoices WHERE id = ? AND status = 'draft'", request.id);
  if (!gone.changes) {
    await find(app, request.id);
    throw new HttpError(409, "Only a draft can be deleted. An issued invoice is cancelled instead.");
  }
  await audit(app.db, request.session!.user.id, "invoice.deleted", String(request.id), app.now());
  return redirect("/admin/invoices?deleted=1");
}

async function print(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const row = await find(app, request.id);
  const business = app.website.current().business;
  const seller: Seller = row.seller ? (JSON.parse(row.seller) as Seller) : sellerOf(app, await settingsOf(app), row.locale);
  return adminPage(app, request, {
    title: row.seq ? `Invoice ${numberOf(row)}` : "Draft invoice (preview)",
    main: (
      <>
        <p className="hint noprint">To keep it as a PDF or to print it, use the browser's print command (Ctrl+P) and choose Save as PDF or a printer. The menu and this line are not printed.</p>
        <p className="noprint">
          <a href={`/admin/invoices/${row.id}`}>Back to the invoice</a>
        </p>
        <Document invoice={row} lines={await linesOf(app, row.id)} seller={seller} business={business} />
      </>
    ),
  });
}

// ---------------------------------------------------------------- from an online-store order

interface OrderRow {
  id: number;
  name: string;
  email: string;
  address: string;
  city: string;
  pincode: string;
  status: string;
  locale: string;
  delivery: number;
  discount: number;
  coupon: string;
}

/** A draft invoice for a shop order, which staff then check, correct and issue. Reads the online store's own tables. */
async function fromOrder(request: AppRequest, app: AppContext): Promise<AppResponse> {
  if (!app.modules.some((m) => m.id === "online-store")) throw new HttpError(404, "This website has no online store");
  const order = await app.db.get<OrderRow>("SELECT * FROM store_orders WHERE id = ?", request.id);
  if (!order) throw new HttpError(404, "That order does not exist");
  const live = () => app.db.get<{ id: number }>("SELECT id FROM invoices WHERE order_id = ? AND status <> 'void'", order.id);
  const existing = await live();
  if (existing) return redirect(`/admin/invoices/${existing.id}`);
  if (order.status === "cancelled" || order.status === "awaiting") throw new HttpError(409, "An invoice is written for an order that was not cancelled and is not still waiting for its payment.");

  const site = app.website.current();
  const settings = await settingsOf(app);
  const locale = site.locales.list.includes(order.locale) ? order.locale : site.locales.default;
  const rate = settings.default_rate;
  const items = await app.db.all<{ name: string; option: string; qty: number; price: number }>("SELECT name, option, qty, price FROM store_order_lines WHERE order_id = ? ORDER BY id", order.id);
  const lines: Line[] = items.map((i) => ({ description: (i.option ? `${i.name} (${i.option})` : i.name).slice(0, 200), qty: i.qty * 100, unit: i.price, rate }));
  if (order.delivery > 0) lines.push({ description: ui(locale, "invDelivery"), qty: 100, unit: order.delivery, rate });
  if (order.discount > 0) lines.push({ description: `${ui(locale, "invDiscount")}${order.coupon ? ` (${order.coupon})` : ""}`.slice(0, 200), qty: 100, unit: -order.discount, rate });
  const day = today(app);
  const address = [order.address, `${order.city} ${order.pincode}`.trim()].filter(Boolean).join("\n").slice(0, 500);
  const now = app.now();
  let made: number;
  try {
    made = await app.db.transaction(async () => {
      const id = (
        await app.db.run(
          "INSERT INTO invoices (created_at, updated_at, locale, currency, inclusive, order_id, customer_name, customer_address, customer_email, issue_date, due_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
          now, now, locale, site.business.currency, settings.inclusive, order.id, order.name.slice(0, 200), address, order.email, day, addDays(day, settings.due_days),
        )
      ).lastId;
      await keep(app, id, lines, settings.inclusive === 1);
      return id;
    });
  } catch {
    // Two people pressed the button together: the other one's invoice is the invoice.
    const other = await live();
    if (other) return redirect(`/admin/invoices/${other.id}`);
    throw new HttpError(409, "The invoice could not be written. Try again.");
  }
  await audit(app.db, request.session!.user.id, "invoice.from-order", `${made} order ${order.id}`, now);
  return redirect(`/admin/invoices/${made}?saved=1`);
}

// ---------------------------------------------------------------- settings

const settingsSchema = z.object({
  legal_name: oneLine(200),
  tax_label: oneLine(20).pipe(z.string().min(1)),
  tax_number: oneLine(40),
  prefix: z.string().regex(/^[A-Za-z0-9._/-]{0,12}$/),
  first_number: z.coerce.number().int().min(1).max(999_999_999),
  due_days: z.coerce.number().int().min(0).max(365),
  payment_note: multiline(500),
  footer_note: multiline(500),
});

async function settingsPage(request: AppRequest, app: AppContext, problem?: string, values?: Record<string, string>): Promise<AppResponse> {
  const s = await settingsOf(app);
  const v = (name: Exclude<keyof Settings, "inclusive">) => values?.[name] ?? (name === "default_rate" ? plain(s.default_rate) : String(s[name]));
  const inclusive = values ? values.inclusive === "yes" : s.inclusive === 1;
  const used = (await app.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM invoices WHERE seq IS NOT NULL"))?.n ?? 0;
  return adminPage(app, request, {
    title: "Invoice settings",
    status: problem ? 400 : 200,
    main: (
      <>
        {problem ? <Notice kind="error">{problem}</Notice> : null}
        {request.query.has("saved") ? <Notice kind="ok">Saved. Invoices already issued keep the details they were issued with.</Notice> : null}
        <p className="hint">Write only what is true and what your accountant or the tax office of your country asks for. The website does not know the rules of any country and checks no tax number.</p>
        <form method="post" action="/admin/invoice-settings/save" className="panel">
          <Csrf token={request.session!.csrf} />
          <label>
            Name of the business on invoices (empty: the website's business name)
            <input name="legal_name" maxLength={200} defaultValue={v("legal_name")} />
          </label>
          <div className="pair">
            <label>
              Name of the tax (for example GST, VAT, Sales tax)
              <input name="tax_label" required maxLength={20} defaultValue={v("tax_label")} />
            </label>
            <label>
              The business's own tax number (empty: not printed)
              <input name="tax_number" maxLength={40} defaultValue={v("tax_number")} />
            </label>
          </div>
          <div className="pair">
            <label>
              Start of the invoice number (letters, digits and . _ / -)
              <input name="prefix" maxLength={12} defaultValue={v("prefix")} />
            </label>
            <label>
              First number to use{used ? " (only matters before the first invoice is issued)" : ""}
              <input name="first_number" type="number" min={1} max={999999999} required defaultValue={v("first_number")} />
            </label>
          </div>
          <div className="pair">
            <label>
              Usual tax percentage for a new line
              <input name="default_rate" inputMode="decimal" defaultValue={v("default_rate")} />
            </label>
            <label>
              Days to pay
              <input name="due_days" type="number" min={0} max={365} required defaultValue={v("due_days")} />
            </label>
          </div>
          <label className="check">
            <input type="checkbox" name="inclusive" value="yes" defaultChecked={inclusive} /> Prices on a new invoice already include the tax (usual for shops; the tax is then taken out of the price)
          </label>
          <label>
            How to pay (printed, for example your bank details)
            <textarea name="payment_note" rows={3} maxLength={500} defaultValue={v("payment_note")} />
          </label>
          <label>
            Last line of every invoice (optional)
            <textarea name="footer_note" rows={2} maxLength={500} defaultValue={v("footer_note")} />
          </label>
          <button type="submit">Save settings</button>
        </form>
      </>
    ),
  });
}

async function saveSettings(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const form = Object.fromEntries(request.form) as Record<string, string>;
  const clean: Record<string, string> = { ...form, payment_note: (form.payment_note ?? "").replace(/\r\n/g, "\n").trim(), footer_note: (form.footer_note ?? "").replace(/\r\n/g, "\n").trim() };
  const parsed = settingsSchema.safeParse(clean);
  const rate = hundredths(clean.default_rate ?? "", MAX_RATE);
  if (!parsed.success || rate === null) return settingsPage(request, app, "Please check the settings: the tax percentage is a number from 0 to 100, the number prefix has at most 12 letters, digits or . _ / -.", form);
  const s = parsed.data;
  await app.db.run(
    "UPDATE invoice_settings SET legal_name = ?, tax_label = ?, tax_number = ?, prefix = ?, first_number = ?, default_rate = ?, inclusive = ?, due_days = ?, payment_note = ?, footer_note = ?, updated_at = ? WHERE id = 1",
    s.legal_name, s.tax_label, s.tax_number, s.prefix, s.first_number, rate, form.inclusive === "yes" ? 1 : 0, s.due_days, s.payment_note, s.footer_note, app.now(),
  );
  await audit(app.db, request.session!.user.id, "invoice.settings", "", app.now());
  return redirect("/admin/invoice-settings?saved=1");
}

export const invoicing: ServerModule = {
  id: "invoicing",
  version: "1.0.0",
  tables: ["invoices", "invoice_lines", "invoice_settings"],
  permissions: [
    { id: "invoices.read", description: "See invoices and print them", roles: ["owner", "manager"] },
    { id: "invoices.write", description: "Write, issue, mark as paid, cancel and delete draft invoices", roles: ["owner", "manager"] },
    { id: "invoices.settings", description: "Change the invoice settings: tax number, number, wording", roles: ["owner"] },
  ],
  envVars: [{ name: "DISPLAY_TIME_ZONE", description: "Time zone used to show dates in the admin area.", default: "Asia/Kolkata", requiredInProduction: false, secret: false }],
  migrations: ["0001_invoicing.sql"],
  migrationsDir: new URL("./migrations/", import.meta.url),
  people: { table: "invoices", who: "customer_name", path: "/admin/invoices", day: "issue_date", phone: false, email: "customer_email", number: "CASE WHEN seq THEN prefix || printf('%04d', seq) ELSE '' END", shortNumber: "seq" },
  adminLinks: [{ path: "/admin/invoices", label: "Invoices", permission: "invoices.read" }],
  async maintain(app) {
    // Fails at start, not on the first invoice, when the time zone is wrong.
    today(app);
  },
  routes: [
    { method: "GET", path: "/admin/invoices", access: "invoices.read", csrf: "none", description: "List of invoices", handler: list },
    { method: "GET", path: "/admin/invoices/new", access: "invoices.write", csrf: "none", description: "Form for a new invoice", handler: (request, app) => formFor(request, app, null) },
    { method: "POST", path: "/admin/invoices/create", access: "invoices.write", csrf: "session", description: "Save a new draft invoice", handler: (request, app) => write(request, app, null) },
    { method: "GET", path: "/admin/invoices/:id", access: "invoices.read", csrf: "none", description: "One invoice", handler: (request, app) => show(request, app) },
    { method: "GET", path: "/admin/invoices/:id/edit", access: "invoices.write", csrf: "none", description: "Form for a draft invoice", handler: (request, app) => formFor(request, app, request.id) },
    { method: "POST", path: "/admin/invoices/:id/save", access: "invoices.write", csrf: "session", description: "Save a draft invoice", handler: (request, app) => write(request, app, request.id) },
    { method: "GET", path: "/admin/invoices/:id/print", access: "invoices.read", csrf: "none", description: "Printable invoice", handler: print },
    { method: "POST", path: "/admin/invoices/from-order/:id", access: "invoices.write", csrf: "session", description: "Write a draft invoice for an online-store order", handler: fromOrder },
    { method: "POST", path: "/admin/invoices/:id/issue", access: "invoices.write", csrf: "session", description: "Give the invoice its number and lock it", handler: issue },
    { method: "POST", path: "/admin/invoices/:id/pay", access: "invoices.write", csrf: "session", description: "Record that it was paid", handler: pay },
    { method: "POST", path: "/admin/invoices/:id/unpay", access: "invoices.write", csrf: "session", description: "Undo a payment record", handler: unpay },
    { method: "POST", path: "/admin/invoices/:id/void", access: "invoices.write", csrf: "session", description: "Cancel an issued invoice", handler: cancel },
    { method: "POST", path: "/admin/invoices/:id/delete", access: "invoices.write", csrf: "session", description: "Delete a draft", handler: remove },
    { method: "GET", path: "/admin/invoice-settings", access: "invoices.settings", csrf: "none", description: "Invoice settings", handler: (request, app) => settingsPage(request, app) },
    { method: "POST", path: "/admin/invoice-settings/save", access: "invoices.settings", csrf: "session", description: "Save the invoice settings", handler: saveSettings },
  ],
};
