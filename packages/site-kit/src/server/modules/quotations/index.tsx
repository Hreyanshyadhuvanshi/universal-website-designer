/**
 * Quotations: staff write a quotation for a customer, issue it (it gets the next number and is then
 * locked), print it or save it as PDF with the browser, record that the customer accepted or declined
 * it, and make a draft invoice from an accepted one. The money rules are those of the invoices (whole
 * numbers only); the seller's tax number and wording are the owner's own, typed in the invoice settings.
 * A quotation is not a booking of any kind: no message is sent and no stock or time is held.
 */
import { z } from "zod";
import { LOCALE_NAMES } from "../../../i18n";
import { emailSchema } from "../../../schema";
import { audit } from "../../accounts";
import type { AppContext } from "../../app";
import { envNumber } from "../../config";
import type { ServerModule } from "../../contract";
import { addDays, formatDay, formatMoney, isDate, oneLine, today } from "../../dates";
import { type AppRequest, type AppResponse, HttpError, redirect } from "../../http";
import { noControls } from "../../security";
import { adminPage, Csrf, Notice } from "../../views";
import { hundredths, type Line, MAX_QTY, MAX_RATE, MAX_UNIT, plain, signedHundredths, totals } from "../invoicing/calc";
import { Document, type Seller } from "../invoicing/document";
import { type Invoice, keep as keepInvoiceLines, numberOf, sellerOf, settingsOf } from "../invoicing/index";

const PAGE_SIZE = 25;
const MAX_LINES = 50;
const STATUSES = ["draft", "issued", "accepted", "declined"] as const;
type Status = (typeof STATUSES)[number];
const VIEWS = ["draft", "issued", "expired", "accepted", "declined"] as const;

interface Quotation {
  id: number;
  created_at: number;
  updated_at: number;
  status: Status;
  seq: number | null;
  prefix: string;
  locale: string;
  currency: string;
  inclusive: number;
  customer_name: string;
  customer_address: string;
  customer_email: string;
  customer_tax_number: string;
  issue_date: string;
  valid_until: string;
  note: string;
  seller: string;
  net: number;
  tax: number;
  total: number;
  invoice_id: number | null;
}
interface LineRow extends Line {
  position: number;
}

const prefix = (app: AppContext) => (app.config.env.QUOTATION_PREFIX ?? "QUO-").trim() || "QUO-";
const validDays = (app: AppContext) => envNumber(app.config, "QUOTATION_VALID_DAYS", 1, 365);
const linesOf = (app: AppContext, id: number) => app.db.all<LineRow>("SELECT position, description, qty, unit, rate FROM quotation_lines WHERE quotation_id = ? ORDER BY position", id);
const money = (app: AppContext, amount: number) => {
  const { currency, country } = app.website.current().business;
  return formatMoney(amount, currency, "en", country);
};
const multiline = (max: number) => z.string().max(max).refine(noControls);

async function find(app: AppContext, id: number): Promise<Quotation> {
  const row = await app.db.get<Quotation>("SELECT * FROM quotations WHERE id = ?", id);
  if (!row) throw new HttpError(404, "That quotation does not exist");
  return row;
}

/** Issued and past its last day: nobody has to cancel it, it just reads as expired. */
const expired = (app: AppContext, row: Quotation) => row.status === "issued" && row.valid_until < today(app);
const badge = (app: AppContext, row: Quotation) => (expired(app, row) ? "expired" : row.status);

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

// ---------------------------------------------------------------- the form for a draft

type Values = Record<string, string>;

function valuesOf(app: AppContext, row: Quotation | null, lines: LineRow[], inclusive: number, rate: number): Values {
  const day = today(app);
  const values: Values = {
    customer_name: row?.customer_name ?? "",
    customer_address: row?.customer_address ?? "",
    customer_email: row?.customer_email ?? "",
    customer_tax_number: row?.customer_tax_number ?? "",
    issue_date: row?.issue_date ?? day,
    valid_until: row?.valid_until ?? addDays(day, validDays(app)),
    locale: row?.locale ?? app.website.current().locales.default,
    note: row?.note ?? "",
    inclusive: (row ? row.inclusive : inclusive) ? "yes" : "",
    default_rate: plain(rate),
  };
  lines.forEach((l, i) => {
    values[`desc${i}`] = l.description;
    values[`qty${i}`] = plain(l.qty);
    values[`unit${i}`] = (l.unit / 100).toFixed(2);
    values[`rate${i}`] = plain(l.rate);
  });
  return values;
}

function formPage(app: AppContext, request: AppRequest, options: { id: number | null; values: Values; errors?: string[]; status?: number }): AppResponse {
  const { id, values, errors } = options;
  const site = app.website.current();
  const filled = Array.from({ length: MAX_LINES }, (_, i) => i).filter((i) => (values[`desc${i}`] ?? "") || (values[`qty${i}`] ?? "") || (values[`unit${i}`] ?? "")).length;
  const rows = Math.min(MAX_LINES, filled + 3);
  const v = (name: string) => values[name] ?? "";
  return adminPage(app, request, {
    title: id ? "Edit draft quotation" : "New quotation",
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
        <form method="post" action={id ? `/admin/quotations/${id}/save` : "/admin/quotations/create"} className="panel">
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
              Quotation date
              <input name="issue_date" type="date" required defaultValue={v("issue_date")} />
            </label>
            <label>
              Valid until
              <input name="valid_until" type="date" required defaultValue={v("valid_until")} />
            </label>
          </div>
          <label>
            Language of the quotation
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
                <input name={`rate${i}`} aria-label={`Tax percent ${i + 1}`} placeholder="Tax %" inputMode="decimal" defaultValue={values[`rate${i}`] ?? (i < filled + 3 ? v("default_rate") : "")} />
              </div>
            ))}
            <p className="hint">Save to get more empty lines. At most {MAX_LINES} lines.</p>
          </fieldset>
          <label>
            Note printed on the quotation (optional, for example what is not included)
            <textarea name="note" rows={3} maxLength={1000} defaultValue={v("note")} />
          </label>
          <button type="submit">Save draft</button>
        </form>
      </>
    ),
  });
}

type Parsed = { ok: true; data: Pick<Quotation, "locale" | "inclusive" | "customer_name" | "customer_address" | "customer_email" | "customer_tax_number" | "issue_date" | "valid_until" | "note">; lines: Line[] } | { ok: false; errors: string[] };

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
  const valid_until = get("valid_until");
  if (!isDate(issue_date)) errors.push("Choose the quotation date.");
  else if (!isDate(valid_until) || valid_until < issue_date) errors.push("Choose a last day that is not before the quotation date.");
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
  if (!errors.length && totals(lines, inclusive === 1).total < 0) errors.push("The total of a quotation cannot be below 0.");
  if (errors.length) return { ok: false, errors };
  return { ok: true, data: { locale, inclusive, customer_name, customer_address, customer_email, customer_tax_number, issue_date, valid_until, note }, lines };
}

async function keep(app: AppContext, id: number, lines: Line[], inclusive: boolean): Promise<void> {
  // Only a draft is ever written: if this stops half way the person saves it again.
  for (const [position, l] of lines.entries()) {
    await app.db.run("INSERT OR REPLACE INTO quotation_lines (quotation_id, position, description, qty, unit, rate) VALUES (?, ?, ?, ?, ?, ?)", id, position, l.description, l.qty, l.unit, l.rate);
  }
  await app.db.run("DELETE FROM quotation_lines WHERE quotation_id = ? AND position >= ?", id, lines.length);
  const sum = totals(lines, inclusive);
  await app.db.run("UPDATE quotations SET net = ?, tax = ?, total = ? WHERE id = ?", sum.net, sum.tax, sum.total, id);
}

async function formFor(request: AppRequest, app: AppContext, id: number | null): Promise<AppResponse> {
  const settings = await settingsOf(app);
  if (id === null) return formPage(app, request, { id, values: valuesOf(app, null, [], settings.inclusive, settings.default_rate) });
  const row = await find(app, id);
  if (row.status !== "draft") throw new HttpError(409, "An issued quotation cannot be changed. Write a new one.");
  return formPage(app, request, { id, values: valuesOf(app, row, await linesOf(app, id), settings.inclusive, settings.default_rate) });
}

/** The new-quotation form with the customer already filled in, for example from an enquiry. Sent as a POST so that no name or address is put in a web address. Saves nothing. */
async function startFor(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const settings = await settingsOf(app);
  const values = valuesOf(app, null, [], settings.inclusive, settings.default_rate);
  for (const name of ["customer_name", "customer_address", "customer_email"]) values[name] = (request.form.get(name) ?? "").slice(0, 500);
  return formPage(app, request, { id: null, values });
}

async function write(request: AppRequest, app: AppContext, id: number | null): Promise<AppResponse> {
  const parsed = parseForm(app, request.form);
  if (!parsed.ok) return formPage(app, request, { id, values: Object.fromEntries(request.form), errors: parsed.errors, status: 400 });
  const d = parsed.data;
  const now = app.now();
  const made = await app.db.transaction(async () => {
    let made = id;
    if (made === null) {
      const result = await app.db.run(
        "INSERT INTO quotations (created_at, updated_at, locale, currency, inclusive, customer_name, customer_address, customer_email, customer_tax_number, issue_date, valid_until, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        now, now, d.locale, app.website.current().business.currency, d.inclusive, d.customer_name, d.customer_address, d.customer_email, d.customer_tax_number, d.issue_date, d.valid_until, d.note,
      );
      made = result.lastId;
    } else {
      const changed = await app.db.run(
        "UPDATE quotations SET updated_at = ?, locale = ?, inclusive = ?, customer_name = ?, customer_address = ?, customer_email = ?, customer_tax_number = ?, issue_date = ?, valid_until = ?, note = ? WHERE id = ? AND status = 'draft'",
        now, d.locale, d.inclusive, d.customer_name, d.customer_address, d.customer_email, d.customer_tax_number, d.issue_date, d.valid_until, d.note, made,
      );
      if (!changed.changes) throw new HttpError(409, "This quotation was issued in the meantime and cannot be changed.");
    }
    await keep(app, made, parsed.lines, d.inclusive === 1);
    return made;
  });
  await audit(app.db, request.session!.user.id, id === null ? "quotation.created" : "quotation.saved", String(made), now);
  return redirect(`/admin/quotations/${made}?saved=1`);
}

// ---------------------------------------------------------------- list and one quotation

async function list(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const view = VIEWS.find((v) => v === request.query.get("view"));
  const search = (request.query.get("q") ?? "").trim().slice(0, 100);
  const page = Math.min(Math.max(Math.trunc(Number(request.query.get("page"))) || 1, 1), 100_000);
  const day = today(app);
  const filters: string[] = [];
  const params: (string | number)[] = [];
  if (view === "expired") {
    filters.push("status = 'issued' AND valid_until < ?");
    params.push(day);
  } else if (view === "issued") {
    filters.push("status = 'issued' AND valid_until >= ?");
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
  const total = (await app.db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM quotations ${where}`, ...params))?.n ?? 0;
  const rows = await app.db.all<Quotation>(`SELECT * FROM quotations ${where} ORDER BY id DESC LIMIT ? OFFSET ?`, ...params, PAGE_SIZE, (page - 1) * PAGE_SIZE);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const link = (query: Record<string, string>) => `/admin/quotations?${new URLSearchParams({ ...(view && { view }), ...(search && { q: search }), ...query })}`;
  return adminPage(app, request, {
    title: "Quotations",
    main: (
      <>
        {request.query.has("deleted") ? <Notice kind="ok">The draft was deleted.</Notice> : null}
        <p className="actions">
          <a href="/admin/quotations" aria-current={view ? undefined : "page"}>
            All
          </a>
          {VIEWS.map((v) => (
            <a key={v} className="view" href={`/admin/quotations?view=${v}`} aria-current={view === v ? "page" : undefined}>
              {v}
            </a>
          ))}
          <a href="/admin/quotations/new">New quotation</a>
          <span className="hint">{`${total} found`}</span>
        </p>
        <form method="get" action="/admin/quotations" className="actions">
          {view ? <input type="hidden" name="view" value={view} /> : null}
          <label>
            Search by customer or number
            <input type="search" name="q" defaultValue={search} maxLength={100} />
          </label>
          <button type="submit">Search</button>
        </form>
        {rows.length ? (
          <div className="scroll inbox">
            <table>
              <thead>
                <tr>
                  <th scope="col">Number</th>
                  <th scope="col">Customer</th>
                  <th scope="col">Valid until</th>
                  <th scope="col">Total</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <a href={`/admin/quotations/${r.id}`}>{r.seq ? numberOf(r) : "Draft"}</a>
                    </td>
                    <td>{r.customer_name}</td>
                    <td>{formatDay(r.valid_until)}</td>
                    <td>{money(app, r.total)}</td>
                    <td>
                      <span className={`badge badge-quote-${badge(app, r)}`}>{badge(app, r)}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p>No quotations here.</p>
        )}
        {pages > 1 ? (
          <p className="actions">
            {page > 1 ? <a href={link({ page: String(page - 1) })}>Previous</a> : null}
            <span>
              Page {page} of {pages}
            </span>
            {page < pages ? <a href={link({ page: String(page + 1) })}>Next</a> : null}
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
  const invoicing = app.modules.some((m) => m.id === "invoicing");
  return adminPage(app, request, {
    title: draft ? "Draft quotation" : `Quotation ${numberOf(row)}`,
    status: problem ? 400 : 200,
    main: (
      <>
        {problem ? <Notice kind="error">{problem}</Notice> : null}
        {request.query.has("saved") ? <Notice kind="ok">Saved.</Notice> : null}
        <div className="panel">
          <dl>
            <Fact label="Status">
              <span className={`badge badge-quote-${badge(app, row)}`}>{badge(app, row)}</span>
            </Fact>
            <Fact label="Customer">{[row.customer_name, row.customer_address].filter(Boolean).join("\n")}</Fact>
            <Fact label="Quotation date">{formatDay(row.issue_date)}</Fact>
            <Fact label="Valid until">{formatDay(row.valid_until)}</Fact>
            {row.inclusive ? <Fact label="Prices">Include the tax</Fact> : null}
            <Fact label="Total">{money(app, row.total)}</Fact>
            <Fact label="Tax">{money(app, row.tax)}</Fact>
            {row.invoice_id ? (
              <Fact label="Invoice">
                <a href={`/admin/invoices/${row.invoice_id}`}>{`Invoice #${row.invoice_id}`}</a>
              </Fact>
            ) : null}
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
          <a href={`/admin/quotations/${row.id}/print`}>Open the printable quotation</a>
          {draft ? <a href={`/admin/quotations/${row.id}/edit`}>Edit</a> : null}
        </p>
        {draft ? (
          <>
            <form method="post" action={`/admin/quotations/${row.id}/issue`} className="panel narrow">
              <Csrf token={session.csrf} />
              <p className="hint">Issuing gives the quotation its number and locks it. After that it can only be accepted or declined. Nothing is sent: print it or save it as PDF and give it to the customer yourself.</p>
              <button type="submit">Issue quotation</button>
            </form>
            <form method="post" action={`/admin/quotations/${row.id}/delete`} className="panel narrow">
              <Csrf token={session.csrf} />
              <label className="check">
                <input type="checkbox" name="confirm" value="yes" required /> Delete this draft permanently
              </label>
              <button type="submit" className="danger">
                Delete
              </button>
            </form>
          </>
        ) : null}
        {row.status === "issued" ? (
          <form method="post" className="actions">
            <Csrf token={session.csrf} />
            <button type="submit" formAction={`/admin/quotations/${row.id}/accept`}>
              The customer accepted
            </button>
            <button type="submit" formAction={`/admin/quotations/${row.id}/decline`} className="quiet">
              The customer declined
            </button>
          </form>
        ) : null}
        {row.status === "accepted" && !row.invoice_id && invoicing ? (
          <form method="post" action={`/admin/quotations/${row.id}/invoice`} className="panel narrow">
            <Csrf token={session.csrf} />
            <p className="hint">This writes a draft invoice with the same customer and lines. You check it and issue it yourself.</p>
            <button type="submit">Make a draft invoice</button>
          </form>
        ) : null}
      </>
    ),
  });
}

// ---------------------------------------------------------------- moving between states

async function issue(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const row = await find(app, request.id);
  if (row.status !== "draft") throw new HttpError(409, "This quotation was issued already.");
  if (!(await linesOf(app, row.id)).length) return show(request, app, "Add at least one line before issuing the quotation.");
  const seller = sellerOf(app, await settingsOf(app), row.locale);
  // One statement takes the next number, so two people issuing together can never get the same one.
  const done = await app.db.run("UPDATE quotations SET status = 'issued', seq = COALESCE((SELECT MAX(seq) FROM quotations), 0) + 1, prefix = ?, seller = ?, updated_at = ? WHERE id = ? AND status = 'draft'", prefix(app), JSON.stringify(seller), app.now(), row.id);
  if (!done.changes) throw new HttpError(409, "This quotation was issued in the meantime.");
  await audit(app.db, request.session!.user.id, "quotation.issued", `${row.id} ${numberOf(await find(app, row.id))}`, app.now());
  return redirect(`/admin/quotations/${row.id}?saved=1`);
}

async function move(request: AppRequest, app: AppContext, to: "accepted" | "declined"): Promise<AppResponse> {
  const changed = await app.db.run("UPDATE quotations SET status = ?, updated_at = ? WHERE id = ? AND status = 'issued'", to, app.now(), request.id);
  if (!changed.changes) {
    await find(app, request.id);
    throw new HttpError(409, "This quotation has changed in the meantime. Open it again.");
  }
  await audit(app.db, request.session!.user.id, `quotation.${to}`, String(request.id), app.now());
  return redirect(`/admin/quotations/${request.id}?saved=1`);
}

async function remove(request: AppRequest, app: AppContext): Promise<AppResponse> {
  if (request.form.get("confirm") !== "yes") throw new HttpError(400, "Tick the box to confirm the deletion");
  const gone = await app.db.run("DELETE FROM quotations WHERE id = ? AND status = 'draft'", request.id);
  if (!gone.changes) {
    await find(app, request.id);
    throw new HttpError(409, "Only a draft can be deleted.");
  }
  await audit(app.db, request.session!.user.id, "quotation.deleted", String(request.id), app.now());
  return redirect("/admin/quotations?deleted=1");
}

async function print(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const row = await find(app, request.id);
  const seller: Seller = row.seller ? (JSON.parse(row.seller) as Seller) : sellerOf(app, await settingsOf(app), row.locale);
  // The invoice page draws it: the same fields, with the last day of the offer where the due date is.
  const asInvoice: Invoice = { ...row, status: "issued", order_id: null, due_date: row.valid_until, paid_on: "", paid_how: "", void_reason: "" };
  return adminPage(app, request, {
    title: row.seq ? `Quotation ${numberOf(row)}` : "Draft quotation (preview)",
    main: (
      <>
        <p className="hint noprint">To keep it as a PDF or to print it, use the browser's print command (Ctrl+P) and choose Save as PDF or a printer. The menu and this line are not printed.</p>
        <p className="noprint">
          <a href={`/admin/quotations/${row.id}`}>Back to the quotation</a>
        </p>
        <Document invoice={asInvoice} lines={await linesOf(app, row.id)} seller={seller} business={app.website.current().business} quotation />
      </>
    ),
  });
}

/** A draft invoice with the customer and the lines of an accepted quotation, which staff then check and issue. */
async function toInvoice(request: AppRequest, app: AppContext): Promise<AppResponse> {
  if (!app.modules.some((m) => m.id === "invoicing")) throw new HttpError(404, "This website has no invoicing");
  const row = await find(app, request.id);
  if (row.invoice_id) return redirect(`/admin/invoices/${row.invoice_id}`);
  if (row.status !== "accepted") throw new HttpError(409, "An invoice is written from a quotation the customer accepted.");
  const settings = await settingsOf(app);
  const day = today(app);
  const now = app.now();
  // Invoice, lines and the link from the quotation are written together; a second press finds the link.
  const made = await app.db.transaction(async () => {
    const current = await find(app, row.id);
    if (current.invoice_id) return null;
    const id = (
      await app.db.run(
        "INSERT INTO invoices (created_at, updated_at, locale, currency, inclusive, customer_name, customer_address, customer_email, customer_tax_number, issue_date, due_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        now, now, row.locale, row.currency, row.inclusive, row.customer_name, row.customer_address, row.customer_email, row.customer_tax_number, day, addDays(day, settings.due_days),
      )
    ).lastId;
    await keepInvoiceLines(app, id, await linesOf(app, row.id), row.inclusive === 1);
    await app.db.run("UPDATE quotations SET invoice_id = ?, updated_at = ? WHERE id = ?", id, now, row.id);
    return id;
  });
  if (made === null) return redirect(`/admin/invoices/${(await find(app, row.id)).invoice_id}`);
  await audit(app.db, request.session!.user.id, "quotation.to-invoice", `${row.id} invoice ${made}`, now);
  return redirect(`/admin/invoices/${made}?saved=1`);
}

export const quotations: ServerModule = {
  id: "quotations",
  version: "1.1.0",
  tables: ["quotations", "quotation_lines"],
  permissions: [
    { id: "quotations.read", description: "See quotations and print them", roles: ["owner", "manager"] },
    { id: "quotations.write", description: "Write, issue, accept, decline and delete draft quotations, and make a draft invoice from an accepted one", roles: ["owner", "manager"] },
  ],
  envVars: [
    { name: "QUOTATION_PREFIX", description: "Text before the number of every quotation, for example QUO-.", default: "QUO-", requiredInProduction: false, secret: false },
    { name: "QUOTATION_VALID_DAYS", description: "How many days a new quotation is valid, as suggested on the form.", default: "30", requiredInProduction: false, secret: false },
    { name: "DISPLAY_TIME_ZONE", description: "Time zone used to show dates in the admin area.", default: "Asia/Kolkata", requiredInProduction: false, secret: false },
  ],
  migrations: ["0001_quotations.sql"],
  migrationsDir: new URL("./migrations/", import.meta.url),
  people: { table: "quotations", who: "customer_name", path: "/admin/quotations", day: "issue_date", phone: false, email: "customer_email", number: "CASE WHEN seq THEN prefix || printf('%04d', seq) ELSE '' END", shortNumber: "seq" },
  adminLinks: [{ path: "/admin/quotations", label: "Quotations", permission: "quotations.read" }],
  async maintain(app) {
    // Fails at start, not on the first quotation, when a setting is wrong.
    today(app);
    validDays(app);
    prefix(app);
  },
  routes: [
    { method: "GET", path: "/admin/quotations", access: "quotations.read", csrf: "none", description: "List of quotations", handler: list },
    { method: "GET", path: "/admin/quotations/new", access: "quotations.write", csrf: "none", description: "Form for a new quotation", handler: (request, app) => formFor(request, app, null) },
    { method: "POST", path: "/admin/quotations/start", access: "quotations.write", csrf: "session", description: "New quotation form with the customer filled in", handler: startFor },
    { method: "POST", path: "/admin/quotations/create", access: "quotations.write", csrf: "session", description: "Save a new draft quotation", handler: (request, app) => write(request, app, null) },
    { method: "GET", path: "/admin/quotations/:id", access: "quotations.read", csrf: "none", description: "One quotation", handler: (request, app) => show(request, app) },
    { method: "GET", path: "/admin/quotations/:id/edit", access: "quotations.write", csrf: "none", description: "Form for a draft quotation", handler: (request, app) => formFor(request, app, request.id) },
    { method: "POST", path: "/admin/quotations/:id/save", access: "quotations.write", csrf: "session", description: "Save a draft quotation", handler: (request, app) => write(request, app, request.id) },
    { method: "GET", path: "/admin/quotations/:id/print", access: "quotations.read", csrf: "none", description: "Printable quotation", handler: print },
    { method: "POST", path: "/admin/quotations/:id/issue", access: "quotations.write", csrf: "session", description: "Give the quotation its number and lock it", handler: issue },
    { method: "POST", path: "/admin/quotations/:id/accept", access: "quotations.write", csrf: "session", description: "Record that the customer accepted", handler: (request, app) => move(request, app, "accepted") },
    { method: "POST", path: "/admin/quotations/:id/decline", access: "quotations.write", csrf: "session", description: "Record that the customer declined", handler: (request, app) => move(request, app, "declined") },
    { method: "POST", path: "/admin/quotations/:id/invoice", access: "quotations.write", csrf: "session", description: "Write a draft invoice from an accepted quotation", handler: toInvoice },
    { method: "POST", path: "/admin/quotations/:id/delete", access: "quotations.write", csrf: "session", description: "Delete a draft", handler: remove },
  ],
};
