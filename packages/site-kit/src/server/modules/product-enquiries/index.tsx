/**
 * Product enquiries: a visitor asks about a product or sends a list; staff reply themselves,
 * mark what happened and keep a private note. Nothing is ordered, reserved, counted or paid.
 */
import { z } from "zod";
import { digitsForWhatsApp } from "../../../context";
import { ui } from "../../../i18n";
import { emailSchema, phoneSchema } from "../../../schema";
import { type AskErrors, AskForm, type AskValues, MAX_MESSAGE, productTitle } from "../../../sections/catalogue";
import { audit } from "../../accounts";
import type { AppContext } from "../../app";
import { envNumber } from "../../config";
import { messengerOf, PUBLIC, roleMay, type ServerModule } from "../../contract";
import { requestParts } from "../../request-notice";
import { formatMoment, oneLine } from "../../dates";
import { type AppRequest, type AppResponse, HttpError, redirect } from "../../http";
import { digest, hit, noControls } from "../../security";
import { adminPage, busyPage, Csrf, Notice, visitorPage } from "../../views";

const HOUR = 3_600_000;
const PAGE_SIZE = 25;
const STATUSES = ["new", "replied", "waiting", "completed", "closed"] as const;
type Status = (typeof STATUSES)[number];
/** What an enquiry may become by pressing a button. */
const NEXT: Record<Status, Status[]> = { new: ["replied", "waiting", "closed"], replied: ["waiting", "completed", "closed"], waiting: ["replied", "completed", "closed"], completed: ["new"], closed: ["new"] };
const BUTTONS: Record<Status, string> = { new: "Reopen", replied: "Mark as replied", waiting: "Waiting for stock", completed: "Mark as completed", closed: "Close" };

interface Enquiry {
  id: number;
  created_at: number;
  updated_at: number;
  name: string;
  phone: string;
  email: string;
  product_id: string;
  product_name: string;
  wanted_option: string;
  quantity: string;
  message: string;
  staff_note: string;
  locale: string;
  status: Status;
}

const requestSchema = z.object({
  name: oneLine(100).pipe(z.string().min(1)),
  phone: z.string().trim().min(1).pipe(phoneSchema),
  email: z.string().trim().max(254).pipe(emailSchema),
  product: oneLine(200),
  option: oneLine(100),
  quantity: oneLine(40),
  message: z.string().trim().max(MAX_MESSAGE).refine(noControls),
  consent: z.literal("yes"),
});
const staffNote = z.string().trim().max(2000).refine(noControls);

function settings(app: AppContext) {
  return {
    perVisitor: envNumber(app.config, "PRODUCT_ENQUIRY_LIMIT_PER_HOUR", 1, 1000),
    total: envNumber(app.config, "PRODUCT_ENQUIRY_TOTAL_PER_HOUR", 1, 100_000),
  };
}

function formPage(app: AppContext, locale: string, values: AskValues, errors: AskErrors, empty: boolean): AppResponse {
  return visitorPage(
    app,
    locale,
    app.website.current().business.name,
    (ctx) => (
      <section className="section catalogue catalogue-request askbox">
        <div className="wrap">
          <h1>{ctx.ui("apptFixTitle")}</h1>
          <div className="box narrow">
            <AskForm ctx={ctx} values={values} errors={errors} empty={empty} />
          </div>
        </div>
      </section>
    ),
    400,
  );
}

async function receive(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const site = app.website.current();
  const requested = request.form.get("locale") ?? "";
  const locale = site.locales.list.includes(requested) ? requested : site.locales.default;
  const done = redirect(`/product-enquiry/sent?lang=${locale}`);
  const limits = settings(app);
  const now = app.now();
  const visitor = digest(request.ip);

  // Every attempt is counted, so that invalid submissions cannot be repeated without end.
  const attempts = await hit(app.db, `product-try:${visitor}`, limits.perVisitor * 6, HOUR, now);
  if (!attempts.allowed) return busyPage(app, locale, attempts.retryAfter);

  // People do not see this field; only automatic form fillers complete it.
  if (request.form.get("company_url")) return done;

  const read = (name: string, max: number) => (request.form.get(name) ?? "").slice(0, max);
  const values: AskValues = {
    name: read("name", 200),
    phone: read("phone", 40),
    email: read("email", 300),
    product: read("product", 250),
    option: read("option", 200),
    quantity: read("quantity", 100),
    message: (request.form.get("message") ?? "").replace(/\r\n/g, "\n").slice(0, MAX_MESSAGE * 2),
    consent: read("consent", 5),
  };
  const errors: AskErrors = {};
  const parsed = requestSchema.safeParse(values);
  if (!parsed.success) for (const issue of parsed.error.issues) errors[issue.path[0] as keyof AskValues] = true;
  // Only what the shop lists can be chosen.
  const chosen = values.product ? site.content.products.find((p) => p.id === values.product) : undefined;
  if (values.product && !chosen) errors.product = true;
  // Without a product the shop needs to be told what is wanted.
  const empty = !values.product && !values.message.trim();
  if (empty) errors.message = true;
  if (!parsed.success || Object.keys(errors).length) return formPage(app, locale, values, errors, empty);

  for (const [bucket, limit] of [[`product:${visitor}`, limits.perVisitor], ["product-all", limits.total]] as const) {
    const result = await hit(app.db, bucket, limit, HOUR, now);
    if (!result.allowed) return busyPage(app, locale, result.retryAfter);
  }
  const { name, phone, email, option, quantity, message } = parsed.data;
  const made = await app.db.run(
    "INSERT INTO product_enquiries (created_at, updated_at, name, phone, email, product_id, product_name, wanted_option, quantity, message, locale, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new')",
    now,
    now,
    name,
    phone,
    email,
    chosen?.id ?? "",
    chosen ? productTitle(site, chosen) : "",
    option,
    quantity,
    message,
    locale,
  );
  await messengerOf(app.modules)?.announce(app, "product-enquiries", "new", made.lastId);
  return done;
}

/** What the table shows when no product was chosen: the start of what the visitor wrote. */
const subject = (row: Enquiry) => row.product_name || (row.message.length > 60 ? `${row.message.slice(0, 60)}…` : row.message);

async function list(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const view = STATUSES.find((s) => s === request.query.get("view"));
  const product = (request.query.get("product") ?? "").slice(0, 200);
  const page = Math.min(Math.max(Math.trunc(Number(request.query.get("page"))) || 1, 1), 100_000);
  const filters = [view ? "status = ?" : "", product ? "product_id = ?" : ""].filter(Boolean);
  const where = filters.length ? `WHERE ${filters.join(" AND ")}` : "";
  const params = [...(view ? [view] : []), ...(product ? [product] : [])];
  const total = (await app.db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM product_enquiries ${where}`, ...params))?.n ?? 0;
  const rows = await app.db.all<Enquiry>(`SELECT * FROM product_enquiries ${where} ORDER BY id DESC LIMIT ? OFFSET ?`, ...params, PAGE_SIZE, (page - 1) * PAGE_SIZE);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const address = (query: { view?: string; product?: string; page?: string }) => {
    const text = new URLSearchParams(Object.entries(query).filter((e): e is [string, string] => !!e[1])).toString();
    return text ? `/admin/product-enquiries?${text}` : "/admin/product-enquiries";
  };
  return adminPage(app, request, {
    title: "Product enquiries",
    main: (
      <>
        {request.query.has("deleted") ? <Notice kind="ok">The enquiry was deleted.</Notice> : null}
        <p className="actions">
          <a href={address({ product })} aria-current={view ? undefined : "page"}>
            All
          </a>
          {STATUSES.map((s) => (
            <a key={s} href={address({ view: s, product })} aria-current={view === s ? "page" : undefined}>
              {s}
            </a>
          ))}
          <span className="hint">{total} found</span>
        </p>
        {product ? (
          <p>
            Showing one product only. <a href={address({ view })}>Show all products</a>
          </p>
        ) : null}
        {rows.length ? (
          <div className="scroll inbox">
            <table>
              <thead>
                <tr>
                  <th scope="col">Received</th>
                  <th scope="col">Name</th>
                  <th scope="col">Phone</th>
                  <th scope="col">About</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className={r.status === "new" ? "new" : undefined}>
                    <td>{formatMoment(app, r.created_at)}</td>
                    <td>
                      <a href={`/admin/product-enquiries/${r.id}`}>{r.name}</a>
                    </td>
                    <td>{r.phone}</td>
                    <td>{subject(r)}</td>
                    <td>
                      <span className={`badge badge-${r.status}`}>{r.status}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p>No enquiries here.</p>
        )}
        {pages > 1 ? (
          <p className="actions">
            {page > 1 ? <a href={address({ view, product, page: String(page - 1) })}>Previous</a> : null}
            <span>
              Page {page} of {pages}
            </span>
            {page < pages ? <a href={address({ view, product, page: String(page + 1) })}>Next</a> : null}
          </p>
        ) : null}
      </>
    ),
  });
}

async function find(app: AppContext, id: number): Promise<Enquiry> {
  const row = await app.db.get<Enquiry>("SELECT * FROM product_enquiries WHERE id = ?", id);
  if (!row) throw new HttpError(404, "That enquiry does not exist");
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

async function show(request: AppRequest, app: AppContext, options: { status?: number; error?: string } = {}): Promise<AppResponse> {
  const row = await find(app, request.id);
  const session = request.session!;
  const site = app.website.current();
  const mayUpdate = roleMay(app.modules, session.user.role, "product-enquiries.update");
  const open = row.status !== "completed" && row.status !== "closed";
  const message = open ? `${[ui(row.locale, "askWaReply"), row.product_name].filter(Boolean).join(" ")} — ${site.business.name}` : "";
  // The product may have changed or been removed since the enquiry arrived.
  const now = site.content.products.find((p) => p.id === row.product_id);
  return adminPage(app, request, {
    title: `Enquiry from ${row.name}`,
    status: options.status,
    main: (
      <>
        <p>
          <a href="/admin/product-enquiries">← All enquiries</a>
        </p>
        {options.error ? <Notice kind="error">{options.error}</Notice> : null}
        {request.query.has("saved") ? <Notice kind="ok">Saved. The visitor is not told automatically: call or send a message.</Notice> : null}
        <div className="panel">
          <dl>
            <Fact label="Status">
              <span className={`badge badge-${row.status}`}>{row.status}</span>
            </Fact>
            <Fact label="Product">
              {row.product_name || "Not chosen"}
              {row.product_id ? (
                <>
                  {" "}
                  {!now ? "(no longer listed)" : now.availability === "out" ? "(now marked out of stock)" : ""} <a href={`/admin/product-enquiries?product=${encodeURIComponent(row.product_id)}`}>All enquiries about it</a>
                </>
              ) : null}
            </Fact>
            {row.wanted_option ? <Fact label="Size, colour or choice">{row.wanted_option}</Fact> : null}
            {row.quantity ? <Fact label="Quantity">{row.quantity}</Fact> : null}
            {row.message ? <Fact label="Message">{row.message}</Fact> : null}
            <Fact label="Phone">
              <a href={`tel:${row.phone.replace(/[^\d+]/g, "")}`}>{row.phone}</a>
            </Fact>
            {row.email ? (
              <Fact label="Email">
                <a href={`mailto:${row.email}`}>{row.email}</a>
              </Fact>
            ) : null}
            <Fact label="Received">{formatMoment(app, row.created_at)}</Fact>
          </dl>
        </div>
        {message ? (
          <p>
            <a href={`https://wa.me/${digitsForWhatsApp(row.phone)}?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer">
              Open WhatsApp with a reply started
            </a>{" "}
            <span className="hint">Write the price and availability yourself, check it and press send.</span>
          </p>
        ) : null}
        {mayUpdate ? (
          <form method="post" action={`/admin/product-enquiries/${row.id}/status`} className="actions">
            <Csrf token={session.csrf} />
            {NEXT[row.status].map((s) => (
              <button key={s} type="submit" name="status" value={s} className="quiet">
                {BUTTONS[s]}
              </button>
            ))}
          </form>
        ) : null}
        {mayUpdate ? (
          <form method="post" action={`/admin/product-enquiries/${row.id}/note`} className="panel">
            <Csrf token={session.csrf} />
            <label>
              Private note (not shown to the visitor)
              <textarea name="note" rows={4} maxLength={2000} defaultValue={row.staff_note} />
            </label>
            <button type="submit">Save note</button>
          </form>
        ) : row.staff_note ? (
          <div className="panel">
            <dl>
              <Fact label="Private note">{row.staff_note}</Fact>
            </dl>
          </div>
        ) : null}
        {roleMay(app.modules, session.user.role, "product-enquiries.delete") ? (
          <form method="post" action={`/admin/product-enquiries/${row.id}/delete`} className="panel narrow">
            <Csrf token={session.csrf} />
            <label className="check">
              <input type="checkbox" name="confirm" value="yes" required /> Delete this enquiry permanently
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

async function note(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const row = await find(app, request.id);
  const parsed = staffNote.safeParse((request.form.get("note") ?? "").replace(/\r\n/g, "\n"));
  if (!parsed.success) return show(request, app, { status: 400, error: "The note can be up to 2000 characters of plain text." });
  await app.db.run("UPDATE product_enquiries SET staff_note = ?, updated_at = ? WHERE id = ?", parsed.data, app.now(), row.id);
  // The note itself stays out of the activity log.
  await audit(app.db, request.session!.user.id, "product-enquiry.note", String(row.id), app.now());
  return redirect(`/admin/product-enquiries/${row.id}?saved=1`);
}

async function change(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const row = await find(app, request.id);
  const status = NEXT[row.status].find((s) => s === request.form.get("status"));
  if (!status) throw new HttpError(409, "This enquiry has changed in the meantime. Open it again.");
  await app.db.run("UPDATE product_enquiries SET status = ?, updated_at = ? WHERE id = ?", status, app.now(), row.id);
  await audit(app.db, request.session!.user.id, "product-enquiry.status", `${row.id} ${status}`, app.now());
  return redirect(`/admin/product-enquiries/${row.id}?saved=1`);
}

export const productEnquiries: ServerModule = {
  id: "product-enquiries",
  version: "1.0.0",
  tables: ["product_enquiries"],
  permissions: [
    { id: "product-enquiries.read", description: "See product enquiries", roles: ["owner", "manager", "employee"] },
    { id: "product-enquiries.update", description: "Mark product enquiries and keep notes", roles: ["owner", "manager", "employee"] },
    { id: "product-enquiries.delete", description: "Delete product enquiries permanently", roles: ["owner"] },
  ],
  envVars: [
    { name: "PRODUCT_ENQUIRY_LIMIT_PER_HOUR", description: "Most product enquiries accepted from one network address in an hour.", default: "5", requiredInProduction: false, secret: false },
    { name: "PRODUCT_ENQUIRY_TOTAL_PER_HOUR", description: "Most product enquiries accepted from everyone in an hour (protects the disk).", default: "200", requiredInProduction: false, secret: false },
    { name: "DISPLAY_TIME_ZONE", description: "Time zone used to show dates in the admin area.", default: "Asia/Kolkata", requiredInProduction: false, secret: false },
  ],
  migrations: ["0001_product_enquiries.sql"],
  migrationsDir: new URL("./migrations/", import.meta.url),
  adminLinks: [{ path: "/admin/product-enquiries", label: "Product enquiries", permission: "product-enquiries.read" }],
  ...requestParts({ table: "product_enquiries", label: "New product enquiry from the website", path: "/admin/product-enquiries", done: ["completed", "closed"] }),
  async maintain(app) {
    settings(app);
    formatMoment(app, app.now());
  },
  routes: [
    { method: "POST", path: "/product-enquiry", access: PUBLIC, csrf: "origin", description: "Receive a product enquiry", handler: receive },
    {
      method: "GET",
      path: "/product-enquiry/sent",
      access: PUBLIC,
      csrf: "none",
      description: "Thank-you page",
      handler(request, app) {
        const locale = request.query.get("lang") ?? "";
        return visitorPage(app, locale, app.website.current().business.name, (ctx) => (
          <section className="section">
            <div className="wrap">
              <h1>{ctx.ui("apptSentTitle")}</h1>
              <p className="lead">{ctx.ui("askSent")}</p>
              <a className="btn btn-solid" href={ctx.pathUrl(ctx.locale === ctx.site.locales.default ? "" : `${ctx.locale}/`) || "/"}>
                {ctx.ui("backHome")}
              </a>
            </div>
          </section>
        ));
      },
    },
    { method: "GET", path: "/admin/product-enquiries", access: "product-enquiries.read", csrf: "none", description: "List of product enquiries", handler: list },
    { method: "GET", path: "/admin/product-enquiries/:id", access: "product-enquiries.read", csrf: "none", description: "One enquiry", handler: (request, app) => show(request, app) },
    { method: "POST", path: "/admin/product-enquiries/:id/note", access: "product-enquiries.update", csrf: "session", description: "Save the private note", handler: note },
    { method: "POST", path: "/admin/product-enquiries/:id/status", access: "product-enquiries.update", csrf: "session", description: "Mark as replied, waiting, completed or closed, or reopen", handler: change },
    {
      method: "POST",
      path: "/admin/product-enquiries/:id/delete",
      access: "product-enquiries.delete",
      csrf: "session",
      description: "Delete an enquiry",
      async handler(request, app) {
        if (request.form.get("confirm") !== "yes") throw new HttpError(400, "Tick the box to confirm the deletion");
        await find(app, request.id);
        await app.db.run("DELETE FROM product_enquiries WHERE id = ?", request.id);
        await audit(app.db, request.session!.user.id, "product-enquiry.deleted", String(request.id), app.now());
        return redirect("/admin/product-enquiries?deleted=1");
      },
    },
  ],
};
