/** Public enquiry form, stored enquiries and the admin list. */
import { z } from "zod";
import { emailSchema, phoneSchema } from "../../../schema";
import { type EnquiryErrors, type EnquiryValues, EnquiryForm } from "../../../sections/contact";
import { audit } from "../../accounts";
import type { AppContext } from "../../app";
import { envNumber } from "../../config";
import { PUBLIC, roleMay, type ServerModule } from "../../contract";
import { type AppRequest, type AppResponse, HttpError, redirect } from "../../http";
import { digest, hit } from "../../security";
import { adminPage, Csrf, Notice, visitorPage } from "../../views";

const HOUR = 3_600_000;
const PAGE_SIZE = 25;
const STATUSES = ["new", "read", "closed"] as const;
type Status = (typeof STATUSES)[number];

interface Enquiry {
  id: number;
  created_at: number;
  updated_at: number;
  name: string;
  phone: string;
  email: string;
  message: string;
  locale: string;
  status: Status;
}

/** Line breaks and tabs are fine; other control characters are not text a person typed. */
const noControls = (value: string) => Array.from(value, (c) => c.charCodeAt(0)).every((c) => c === 9 || c === 10 || (c >= 32 && c !== 127));

const enquirySchema = z.object({
  name: z.string().trim().min(1).max(100).refine(noControls).refine((v) => !/[\r\n]/.test(v)),
  phone: z.string().trim().min(1).pipe(phoneSchema),
  email: z.string().trim().max(254).pipe(emailSchema),
  message: z.string().trim().min(1).max(2000).refine(noControls),
});

function enquiriesAllowed(app: AppContext) {
  return {
    perVisitor: envNumber(app.config, "ENQUIRY_LIMIT_PER_HOUR", 1, 1000),
    total: envNumber(app.config, "ENQUIRY_TOTAL_PER_HOUR", 1, 100_000),
  };
}

function busyPage(app: AppContext, locale: string, retryAfter: number): AppResponse {
  return visitorPage(
    app,
    locale,
    app.website.current().business.name,
    (ctx) => (
      <section className="section">
        <div className="wrap">
          <h1>{ctx.ui("tooManyTitle")}</h1>
          <p className="lead">{ctx.ui("tooManyText")}</p>
          <a className="btn btn-solid" href={ctx.pageUrl("home")}>
            {ctx.ui("backHome")}
          </a>
        </div>
      </section>
    ),
    429,
    { "Retry-After": String(retryAfter) },
  );
}

function formPage(app: AppContext, locale: string, values: EnquiryValues, errors: EnquiryErrors): AppResponse {
  const site = app.website.current();
  const language = site.locales.list.includes(locale) ? locale : site.locales.default;
  return visitorPage(
    app,
    language,
    site.business.name,
    (ctx) => (
      <section className="section contact contact-cards">
        <div className="wrap">
          <h1>{ctx.ui("enquiryFixTitle")}</h1>
          <div className="side">
            <EnquiryForm ctx={ctx} values={values} errors={errors} />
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
  const done = redirect(`/enquiry/sent?lang=${locale}`);
  const limits = enquiriesAllowed(app);
  const now = app.now();
  const visitor = digest(request.ip);

  // Every attempt is counted, so that invalid submissions cannot be repeated without end.
  const attempts = await hit(app.db, `enquiry-try:${visitor}`, limits.perVisitor * 6, HOUR, now);
  if (!attempts.allowed) return busyPage(app, locale, attempts.retryAfter);

  // People do not see this field; only automatic form fillers complete it.
  if (request.form.get("company_url")) return done;

  const values: EnquiryValues = {
    name: (request.form.get("name") ?? "").slice(0, 200),
    phone: (request.form.get("phone") ?? "").slice(0, 40),
    email: (request.form.get("email") ?? "").slice(0, 300),
    message: (request.form.get("message") ?? "").replace(/\r\n/g, "\n").slice(0, 4000),
  };
  const parsed = enquirySchema.safeParse(values);
  if (!parsed.success) {
    const errors: EnquiryErrors = {};
    for (const issue of parsed.error.issues) errors[issue.path[0] as keyof EnquiryErrors] = true;
    return formPage(app, locale, values, errors);
  }

  for (const [bucket, limit] of [[`enquiry:${visitor}`, limits.perVisitor], ["enquiry-all", limits.total]] as const) {
    const result = await hit(app.db, bucket, limit, HOUR, now);
    if (!result.allowed) return busyPage(app, locale, result.retryAfter);
  }
  const { name, phone, email, message } = parsed.data;
  await app.db.run("INSERT INTO enquiries (created_at, updated_at, name, phone, email, message, locale, status) VALUES (?, ?, ?, ?, ?, ?, ?, 'new')", now, now, name, phone, email, message, locale);
  return done;
}

function when(app: AppContext, at: number): string {
  return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: app.config.env.DISPLAY_TIME_ZONE }).format(at);
}

async function list(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const filter = STATUSES.find((s) => s === request.query.get("status"));
  const page = Math.min(Math.max(Math.trunc(Number(request.query.get("page"))) || 1, 1), 100_000);
  const where = filter ? "WHERE status = ?" : "";
  const params = filter ? [filter] : [];
  const total = (await app.db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM enquiries ${where}`, ...params))?.n ?? 0;
  const rows = await app.db.all<Enquiry>(`SELECT * FROM enquiries ${where} ORDER BY id DESC LIMIT ? OFFSET ?`, ...params, PAGE_SIZE, (page - 1) * PAGE_SIZE);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const link = (n: number) => `/admin/enquiries?${new URLSearchParams({ ...(filter && { status: filter }), page: String(n) })}`;
  return adminPage(app, request, {
    title: "Enquiries",
    main: (
      <>
        {request.query.has("deleted") ? <Notice kind="ok">The enquiry was deleted.</Notice> : null}
        <p className="actions">
          <a href="/admin/enquiries" aria-current={filter ? undefined : "page"}>
            All
          </a>
          {STATUSES.map((s) => (
            <a key={s} href={`/admin/enquiries?status=${s}`} aria-current={filter === s ? "page" : undefined}>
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
                  <th scope="col">Received</th>
                  <th scope="col">Name</th>
                  <th scope="col">Phone</th>
                  <th scope="col">Message</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className={r.status === "new" ? "new" : undefined}>
                    <td>{when(app, r.created_at)}</td>
                    <td>
                      <a href={`/admin/enquiries/${r.id}`}>{r.name}</a>
                    </td>
                    <td>{r.phone}</td>
                    <td>{r.message.length > 80 ? `${r.message.slice(0, 80)}…` : r.message}</td>
                    <td>
                      <span className={`badge badge-${r.status}`}>{r.status}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p>No enquiries here yet.</p>
        )}
        {pages > 1 ? (
          <p className="actions">
            {page > 1 ? <a href={link(page - 1)}>Newer</a> : null}
            <span>
              Page {page} of {pages}
            </span>
            {page < pages ? <a href={link(page + 1)}>Older</a> : null}
          </p>
        ) : null}
      </>
    ),
  });
}

async function find(app: AppContext, id: number): Promise<Enquiry> {
  const row = await app.db.get<Enquiry>("SELECT * FROM enquiries WHERE id = ?", id);
  if (!row) throw new HttpError(404, "That enquiry does not exist");
  return row;
}

async function show(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const row = await find(app, request.id);
  const session = request.session!;
  return adminPage(app, request, {
    title: `Enquiry from ${row.name}`,
    main: (
      <>
        <p>
          <a href="/admin/enquiries">← All enquiries</a>
        </p>
        <div className="panel">
          <dl>
            <div>
              <dt>Received</dt>
              <dd>{when(app, row.created_at)}</dd>
            </div>
            <div>
              <dt>Phone</dt>
              <dd>
                <a href={`tel:${row.phone.replace(/[^\d+]/g, "")}`}>{row.phone}</a>
              </dd>
            </div>
            {row.email ? (
              <div>
                <dt>Email</dt>
                <dd>
                  <a href={`mailto:${row.email}`}>{row.email}</a>
                </dd>
              </div>
            ) : null}
            <div>
              <dt>Message</dt>
              <dd>{row.message}</dd>
            </div>
            <div>
              <dt>Status</dt>
              <dd>
                <span className={`badge badge-${row.status}`}>{row.status}</span>
              </dd>
            </div>
          </dl>
        </div>
        {roleMay(app.modules, session.user.role, "enquiries.update") ? (
          <form method="post" action={`/admin/enquiries/${row.id}/status`} className="actions">
            <Csrf token={session.csrf} />
            {STATUSES.filter((s) => s !== row.status).map((s) => (
              <button key={s} type="submit" name="status" value={s} className="quiet">
                Mark as {s}
              </button>
            ))}
          </form>
        ) : null}
        {roleMay(app.modules, session.user.role, "enquiries.delete") ? (
          <form method="post" action={`/admin/enquiries/${row.id}/delete`} className="panel narrow">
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

export const enquiryManagement: ServerModule = {
  id: "enquiry-management",
  version: "1.0.0",
  tables: ["enquiries"],
  permissions: [
    { id: "enquiries.read", description: "See enquiries", roles: ["owner", "manager", "employee"] },
    { id: "enquiries.update", description: "Mark enquiries as new, read or closed", roles: ["owner", "manager", "employee"] },
    { id: "enquiries.delete", description: "Delete enquiries permanently", roles: ["owner"] },
  ],
  envVars: [
    { name: "ENQUIRY_LIMIT_PER_HOUR", description: "Most enquiries accepted from one network address in an hour.", default: "5", requiredInProduction: false, secret: false },
    { name: "ENQUIRY_TOTAL_PER_HOUR", description: "Most enquiries accepted from everyone in an hour (protects the disk).", default: "200", requiredInProduction: false, secret: false },
    { name: "DISPLAY_TIME_ZONE", description: "Time zone used to show dates in the admin area.", default: "Asia/Kolkata", requiredInProduction: false, secret: false },
  ],
  migrations: ["0001_enquiries.sql"],
  migrationsDir: new URL("./migrations/", import.meta.url),
  adminLinks: [{ path: "/admin/enquiries", label: "Enquiries", permission: "enquiries.read" }],
  async maintain(app) {
    enquiriesAllowed(app);
    when(app, app.now());
  },
  routes: [
    { method: "POST", path: "/enquiry", access: PUBLIC, csrf: "origin", description: "Receive the contact form", handler: receive },
    {
      method: "GET",
      path: "/enquiry/sent",
      access: PUBLIC,
      csrf: "none",
      description: "Thank-you page",
      handler(request, app) {
        const locale = request.query.get("lang") ?? "";
        return visitorPage(app, locale, app.website.current().business.name, (ctx) => (
          <section className="section">
            <div className="wrap">
              <h1>{ctx.ui("enquirySentTitle")}</h1>
              <p className="lead">{ctx.ui("enquirySentText")}</p>
              <a className="btn btn-solid" href={ctx.pathUrl(ctx.locale === ctx.site.locales.default ? "" : `${ctx.locale}/`) || "/"}>
                {ctx.ui("backHome")}
              </a>
            </div>
          </section>
        ));
      },
    },
    { method: "GET", path: "/admin/enquiries", access: "enquiries.read", csrf: "none", description: "List of enquiries", handler: list },
    { method: "GET", path: "/admin/enquiries/:id", access: "enquiries.read", csrf: "none", description: "One enquiry", handler: show },
    {
      method: "POST",
      path: "/admin/enquiries/:id/status",
      access: "enquiries.update",
      csrf: "session",
      description: "Change the status of an enquiry",
      async handler(request, app) {
        const status = STATUSES.find((s) => s === request.form.get("status"));
        if (!status) throw new HttpError(400, "Unknown status");
        await find(app, request.id);
        await app.db.run("UPDATE enquiries SET status = ?, updated_at = ? WHERE id = ?", status, app.now(), request.id);
        await audit(app.db, request.session!.user.id, "enquiry.status", `${request.id} ${status}`, app.now());
        return redirect(`/admin/enquiries/${request.id}`);
      },
    },
    {
      method: "POST",
      path: "/admin/enquiries/:id/delete",
      access: "enquiries.delete",
      csrf: "session",
      description: "Delete an enquiry",
      async handler(request, app) {
        if (request.form.get("confirm") !== "yes") throw new HttpError(400, "Tick the box to confirm the deletion");
        await find(app, request.id);
        await app.db.run("DELETE FROM enquiries WHERE id = ?", request.id);
        await audit(app.db, request.session!.user.id, "enquiry.deleted", String(request.id), app.now());
        return redirect("/admin/enquiries?deleted=1");
      },
    },
  ],
};
