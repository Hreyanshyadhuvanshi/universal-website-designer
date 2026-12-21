/**
 * Reviews: visitors write one, staff read it and approve or hide it, and only approved reviews are shown.
 * Nothing is ever written by the agency or edited by staff, so what the page shows is what people said.
 */
import { createContext } from "../../../context";
import { type ReviewErrors, type ReviewRow, ReviewsView, type ReviewValues } from "../../../sections/reviews";
import { audit } from "../../accounts";
import type { AppContext } from "../../app";
import { envNumber } from "../../config";
import { messengerOf, PUBLIC, roleMay, type ServerModule } from "../../contract";
import { type AppRequest, type AppResponse, HttpError, redirect } from "../../http";
import { requestParts } from "../../request-notice";
import { digest, hit } from "../../security";
import { adminPage, busyPage, Csrf, Notice, visitorPage } from "../../views";

const HOUR = 3_600_000;
const PAGE_SIZE = 25;
/** How many approved reviews the public page lists (the average counts all of them). */
const SHOWN = 50;
/** Reviews waiting for staff; beyond this the form is closed until some are dealt with, so the disk cannot be filled. */
const MAX_WAITING = 500;
const STATUSES = ["pending", "approved", "hidden"] as const;
type Status = (typeof STATUSES)[number];

interface Review {
  id: number;
  created_at: number;
  updated_at: number;
  name: string;
  phone: string;
  rating: number;
  body: string;
  locale: string;
  status: Status;
}

const limits = (app: AppContext) => ({ perVisitor: envNumber(app.config, "REVIEW_LIMIT_PER_HOUR", 1, 1000), total: envNumber(app.config, "REVIEW_TOTAL_PER_HOUR", 1, 100_000) });
const zone = (app: AppContext) => app.config.env.DISPLAY_TIME_ZONE;
const staffDate = (app: AppContext, at: number) => new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: zone(app) }).format(at);
const language = (app: AppContext, asked: string) => {
  const site = app.website.current();
  return site.locales.list.includes(asked) ? asked : site.locales.default;
};

async function publicPage(app: AppContext, locale: string, extra: { values?: ReviewValues; errors?: ReviewErrors; sent?: boolean; status?: number }): Promise<AppResponse> {
  const site = app.website.current();
  const stats = await app.db.get<{ n: number; avg: number | null }>("SELECT COUNT(*) AS n, AVG(rating) AS avg FROM reviews WHERE status = 'approved'");
  const found = await app.db.all<Review>("SELECT * FROM reviews WHERE status = 'approved' ORDER BY id DESC LIMIT ?", SHOWN);
  const day = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: zone(app) });
  const rows: ReviewRow[] = found.map((r) => ({ name: r.name, rating: r.rating, body: r.body, date: day.format(r.created_at) }));
  return visitorPage(
    app,
    locale,
    createContext(site, locale, null, "", "/").ui("reviewsTitle"),
    (ctx) => <ReviewsView ctx={ctx} rows={rows} count={stats?.n ?? 0} average={stats?.avg ?? 0} values={extra.values} errors={extra.errors} sent={extra.sent} />,
    extra.status ?? 200,
  );
}

async function receive(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const locale = language(app, request.form.get("locale") ?? "");
  const done = redirect(`/reviews?sent=1&lang=${locale}`);
  const allowed = limits(app);
  const now = app.now();
  const visitor = digest(request.ip);

  // Every attempt is counted, so that invalid submissions cannot be repeated without end.
  const attempts = await hit(app.db, `review-try:${visitor}`, allowed.perVisitor * 6, HOUR, now);
  if (!attempts.allowed) return busyPage(app, locale, attempts.retryAfter);
  // People do not see this field; only automatic form fillers complete it.
  if (request.form.get("company_url")) return done;

  const name = (request.form.get("name") ?? "").trim();
  const body = (request.form.get("body") ?? "").trim();
  const rating = Number(request.form.get("rating"));
  const values: ReviewValues = { name: name.slice(0, 100), rating: request.form.get("rating") ?? "", body: body.slice(0, 1000), consent: request.form.get("consent") ?? "" };
  const errors: ReviewErrors = {
    ...(name.length < 1 || name.length > 100 ? { name: true } : {}),
    ...(!Number.isInteger(rating) || rating < 1 || rating > 5 ? { rating: true } : {}),
    ...(body.length < 5 || body.length > 1000 ? { body: true } : {}),
    ...(values.consent !== "yes" ? { consent: true } : {}),
  };
  if (Object.keys(errors).length) return publicPage(app, locale, { values, errors, status: 400 });

  for (const [bucket, limit] of [[`review:${visitor}`, allowed.perVisitor], ["review-all", allowed.total]] as const) {
    const result = await hit(app.db, bucket, limit, HOUR, now);
    if (!result.allowed) return busyPage(app, locale, result.retryAfter);
  }
  const waiting = (await app.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM reviews WHERE status = 'pending'"))?.n ?? 0;
  if (waiting >= MAX_WAITING) return busyPage(app, locale, HOUR / 1000);
  const made = await app.db.run("INSERT INTO reviews (created_at, updated_at, name, rating, body, locale, status) VALUES (?, ?, ?, ?, ?, ?, 'pending')", now, now, name, rating, body, locale);
  await messengerOf(app.modules)?.announce(app, "reviews", "new", made.lastId);
  return done;
}

// --- staff ---------------------------------------------------------------------------------

const stars = (n: number) => `${"★".repeat(n)}${"☆".repeat(5 - n)}`;

async function list(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const status = STATUSES.find((s) => s === request.query.get("status"));
  const page = Math.min(Math.max(Math.trunc(Number(request.query.get("page"))) || 1, 1), 100_000);
  const clause = status ? "WHERE status = ?" : "";
  const params = status ? [status] : [];
  const total = (await app.db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM reviews ${clause}`, ...params))?.n ?? 0;
  const rows = await app.db.all<Review>(`SELECT * FROM reviews ${clause} ORDER BY id DESC LIMIT ? OFFSET ?`, ...params, PAGE_SIZE, (page - 1) * PAGE_SIZE);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const link = (query: Record<string, string>) => `/admin/reviews?${new URLSearchParams({ ...(status && { status }), ...query })}`;
  return adminPage(app, request, {
    title: "Reviews",
    main: (
      <>
        {request.query.has("deleted") ? <Notice kind="ok">The review was deleted.</Notice> : null}
        <p className="actions">
          <a href="/admin/reviews" aria-current={status ? undefined : "page"}>
            All
          </a>
          {STATUSES.map((s) => (
            <a key={s} href={link({ status: s })} aria-current={status === s ? "page" : undefined}>
              {s}
            </a>
          ))}
          <span className="hint">{`${total} found`}</span>
        </p>
        {rows.length ? (
          <div className="scroll inbox">
            <table>
              <thead>
                <tr>
                  <th scope="col">Received</th>
                  <th scope="col">Rating</th>
                  <th scope="col">Who</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className={r.status === "pending" ? "new" : undefined}>
                    <td>{staffDate(app, r.created_at)}</td>
                    <td>
                      <span aria-label={`${r.rating} / 5`}>{stars(r.rating)}</span>
                    </td>
                    <td>
                      <a href={`/admin/reviews/${r.id}`}>{r.name}</a>
                    </td>
                    <td>
                      <span className={`badge badge-${r.status}`}>{r.status}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p>No reviews here yet.</p>
        )}
        {pages > 1 ? (
          <p className="actions">
            {page > 1 ? <a href={link({ page: String(page - 1) })}>Newer</a> : null}
            <span className="hint">{`Page ${page} of ${pages}`}</span>
            {page < pages ? <a href={link({ page: String(page + 1) })}>Older</a> : null}
          </p>
        ) : null}
      </>
    ),
  });
}

async function find(app: AppContext, id: number): Promise<Review> {
  const row = await app.db.get<Review>("SELECT * FROM reviews WHERE id = ?", id);
  if (!row) throw new HttpError(404, "That review does not exist");
  return row;
}

async function show(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const row = await find(app, request.id);
  const session = request.session!;
  return adminPage(app, request, {
    title: `Review by ${row.name}`,
    main: (
      <>
        <p>
          <a href="/admin/reviews">← All reviews</a>
        </p>
        <div className="panel">
          <dl>
            <div>
              <dt>Received</dt>
              <dd>{staffDate(app, row.created_at)}</dd>
            </div>
            <div>
              <dt>Name</dt>
              <dd className="words">{row.name}</dd>
            </div>
            <div>
              <dt>Rating</dt>
              <dd>{`${stars(row.rating)} (${row.rating} / 5)`}</dd>
            </div>
            <div>
              <dt>Review</dt>
              <dd className="words" style={{ whiteSpace: "pre-line" }}>
                {row.body}
              </dd>
            </div>
            <div>
              <dt>Status</dt>
              <dd>
                <span className={`badge badge-${row.status}`}>{row.status}</span>
              </dd>
            </div>
          </dl>
        </div>
        <p className="hint">Only approved reviews are shown on the website. The words cannot be changed here: approve it as it is, or hide it.</p>
        {roleMay(app.modules, session.user.role, "reviews.update") ? (
          <form method="post" action={`/admin/reviews/${row.id}/status`} className="actions">
            <Csrf token={session.csrf} />
            {STATUSES.filter((s) => s !== row.status).map((s) => (
              <button key={s} type="submit" name="status" value={s} className="quiet">
                {s === "approved" ? "Approve and show" : s === "hidden" ? "Hide" : "Back to waiting"}
              </button>
            ))}
          </form>
        ) : null}
        {roleMay(app.modules, session.user.role, "reviews.delete") ? (
          <form method="post" action={`/admin/reviews/${row.id}/delete`} className="panel narrow">
            <Csrf token={session.csrf} />
            <label className="check">
              <input type="checkbox" name="confirm" value="yes" required /> Delete this review permanently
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

export const reviews: ServerModule = {
  id: "reviews",
  version: "1.0.0",
  tables: ["reviews"],
  permissions: [
    { id: "reviews.read", description: "Read the reviews visitors wrote", roles: ["owner", "manager", "employee"] },
    { id: "reviews.update", description: "Approve a review so that it is shown, or hide it", roles: ["owner", "manager"] },
    { id: "reviews.delete", description: "Delete reviews permanently", roles: ["owner"] },
  ],
  envVars: [
    { name: "REVIEW_LIMIT_PER_HOUR", description: "Most reviews accepted from one network address in an hour.", default: "3", requiredInProduction: false, secret: false },
    { name: "REVIEW_TOTAL_PER_HOUR", description: "Most reviews accepted from everyone in an hour (protects the disk).", default: "100", requiredInProduction: false, secret: false },
    { name: "DISPLAY_TIME_ZONE", description: "Time zone used to show dates.", default: "Asia/Kolkata", requiredInProduction: false, secret: false },
  ],
  migrations: ["0001_reviews.sql"],
  migrationsDir: new URL("./migrations/", import.meta.url),
  adminLinks: [{ path: "/admin/reviews", label: "Reviews", permission: "reviews.read" }],
  // Only a hidden review is ever cleared out when old requests are deleted: an approved one is shown on the website.
  ...requestParts({ table: "reviews", who: "name", label: "New review from the website", path: "/admin/reviews", done: ["hidden"] }),
  async maintain(app) {
    limits(app);
    staffDate(app, app.now());
  },
  routes: [
    {
      method: "GET",
      path: "/reviews",
      access: PUBLIC,
      csrf: "none",
      description: "Approved reviews and the form to write one",
      handler: (request, app) => publicPage(app, language(app, request.query.get("lang") ?? ""), { sent: request.query.get("sent") === "1" }),
    },
    { method: "POST", path: "/reviews", access: PUBLIC, csrf: "origin", maxBody: 16 * 1024, description: "Receive a review", handler: receive },
    { method: "GET", path: "/admin/reviews", access: "reviews.read", csrf: "none", description: "Reviews waiting for a decision and the others", handler: list },
    { method: "GET", path: "/admin/reviews/:id", access: "reviews.read", csrf: "none", description: "One review", handler: show },
    {
      method: "POST",
      path: "/admin/reviews/:id/status",
      access: "reviews.update",
      csrf: "session",
      description: "Approve, hide or put back a review",
      async handler(request, app) {
        const status = STATUSES.find((s) => s === request.form.get("status"));
        if (!status) throw new HttpError(400, "Unknown status");
        await find(app, request.id);
        await app.db.run("UPDATE reviews SET status = ?, updated_at = ? WHERE id = ?", status, app.now(), request.id);
        await audit(app.db, request.session!.user.id, "reviews.status", `${request.id} ${status}`, app.now());
        return redirect(`/admin/reviews/${request.id}`);
      },
    },
    {
      method: "POST",
      path: "/admin/reviews/:id/delete",
      access: "reviews.delete",
      csrf: "session",
      description: "Delete a review",
      async handler(request, app) {
        if (request.form.get("confirm") !== "yes") throw new HttpError(400, "Tick the box to confirm the deletion");
        await find(app, request.id);
        await app.db.run("DELETE FROM reviews WHERE id = ?", request.id);
        await audit(app.db, request.session!.user.id, "reviews.deleted", String(request.id), app.now());
        return redirect("/admin/reviews?deleted=1");
      },
    },
  ],
};
