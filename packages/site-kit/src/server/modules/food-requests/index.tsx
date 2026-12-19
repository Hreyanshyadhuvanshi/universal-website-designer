/**
 * Table requests and order requests: a visitor asks, staff confirm or decline. There is
 * no seat or stock count, nothing is confirmed automatically and nothing is paid.
 * No delivery address is collected; staff ask for it when they confirm.
 */
import { z } from "zod";
import { digitsForWhatsApp } from "../../../context";
import { ui } from "../../../i18n";
import { emailSchema, phoneSchema } from "../../../schema";
import { HANDOVER_LABELS, HANDOVERS, MAX_GUESTS, offeredKinds, REQUEST_KINDS, type RequestErrors, RequestForm, type RequestKind, type RequestValues } from "../../../sections/foodrequest";
import { audit } from "../../accounts";
import type { AppContext } from "../../app";
import { envNumber } from "../../config";
import { messengerOf, PUBLIC, roleMay, type ServerModule } from "../../contract";
import { requestParts } from "../../request-notice";
import { addDays, formatDay, formatMoment, isDate, isTime, oneLine, today } from "../../dates";
import { type AppRequest, type AppResponse, HttpError, redirect } from "../../http";
import { digest, hit, noControls } from "../../security";
import { adminPage, busyPage, Csrf, Notice, visitorPage } from "../../views";

const HOUR = 3_600_000;
const PAGE_SIZE = 25;
const STATUSES = ["new", "confirmed", "declined", "completed", "cancelled"] as const;
type Status = (typeof STATUSES)[number];
/** What a request may become by pressing a button. Confirming has its own form. */
const NEXT: Record<Status, Status[]> = { new: ["declined"], confirmed: ["completed", "cancelled"], declined: ["new"], completed: ["new"], cancelled: ["new"] };
const BUTTONS: Record<Status, string> = { new: "Reopen", confirmed: "Confirm", declined: "Decline", completed: "Mark as completed", cancelled: "Cancel" };
const CAN_CONFIRM: Status[] = ["new", "confirmed"];
const KIND_NAMES: Record<RequestKind, string> = { table: "Table", order: "Order" };

interface FoodRequest {
  id: number;
  created_at: number;
  updated_at: number;
  kind: RequestKind;
  name: string;
  phone: string;
  email: string;
  requested_date: string;
  requested_time: string;
  guests: number;
  quantity: string;
  details: string;
  handover: (typeof HANDOVERS)[number];
  confirmed_date: string;
  confirmed_time: string;
  locale: string;
  status: Status;
}

const common = {
  name: oneLine(100).pipe(z.string().min(1)),
  phone: z.string().trim().min(1).pipe(phoneSchema),
  email: z.string().trim().max(254).pipe(emailSchema),
  date: z.string(),
  consent: z.literal("yes"),
};
const lines = (max: number) => z.string().trim().max(max).refine(noControls);
/** Only the fields of the kind asked for are kept; anything else sent along is dropped. */
const SCHEMAS = {
  table: z.object({
    ...common,
    time: z.string().refine(isTime),
    guests: z.string().trim().regex(/^\d{1,2}$/).transform(Number).pipe(z.number().min(1).max(MAX_GUESTS)),
    details: lines(500),
    quantity: z.string().transform(() => ""),
    handover: z.string().transform(() => "" as const),
  }),
  order: z.object({
    ...common,
    time: z.string().refine((v) => v === "" || isTime(v)),
    guests: z.string().transform(() => 0),
    details: lines(1000).pipe(z.string().min(1)),
    quantity: oneLine(100),
    handover: z.enum(HANDOVERS),
  }),
};

function settings(app: AppContext) {
  return {
    perVisitor: envNumber(app.config, "FOOD_REQUEST_LIMIT_PER_HOUR", 1, 1000),
    total: envNumber(app.config, "FOOD_REQUEST_TOTAL_PER_HOUR", 1, 100_000),
    daysAhead: envNumber(app.config, "FOOD_REQUEST_MAX_DAYS_AHEAD", 1, 730),
  };
}

const period = (app: AppContext) => ({ min: today(app), max: addDays(today(app), settings(app).daysAhead) });

/** The day and time that count now: the confirmed ones, otherwise those asked for. */
function wanted(row: FoodRequest, locale = "en"): string {
  const date = row.confirmed_date || row.requested_date;
  const time = row.confirmed_date ? row.confirmed_time : row.requested_time;
  return time ? `${formatDay(date, locale)}, ${time}` : formatDay(date, locale);
}

function summary(row: FoodRequest): string {
  if (row.kind === "table") return `${row.guests} ${row.guests === 1 ? "guest" : "guests"}`;
  const text = row.details.replace(/\s+/g, " ");
  return text.length > 60 ? `${text.slice(0, 60)}…` : text;
}

function formPage(app: AppContext, locale: string, kind: RequestKind, values: RequestValues, errors: RequestErrors): AppResponse {
  return visitorPage(
    app,
    locale,
    app.website.current().business.name,
    (ctx) => (
      <section className={`section foodrequest foodrequest-${kind}`}>
        <div className="wrap">
          <h1>{ctx.ui("apptFixTitle")}</h1>
          <div className="box narrow">
            <RequestForm ctx={ctx} kind={kind} values={values} errors={errors} dates={period(app)} />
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
  // Only what the website itself offers can be asked for.
  const kind = offeredKinds(site).find((k) => k === request.form.get("kind"));
  if (!kind) throw new HttpError(400, "This website does not take that kind of request");
  const done = redirect(`/food-request/sent?kind=${kind}&lang=${locale}`);
  const limits = settings(app);
  const now = app.now();
  const visitor = digest(request.ip);

  // Every attempt is counted, so that invalid submissions cannot be repeated without end.
  const attempts = await hit(app.db, `food-try:${visitor}`, limits.perVisitor * 6, HOUR, now);
  if (!attempts.allowed) return busyPage(app, locale, attempts.retryAfter);

  // People do not see this field; only automatic form fillers complete it.
  if (request.form.get("company_url")) return done;

  const read = (name: string, max: number) => (request.form.get(name) ?? "").slice(0, max);
  const values: RequestValues = {
    name: read("name", 200),
    phone: read("phone", 40),
    email: read("email", 300),
    date: read("date", 20),
    time: read("time", 20),
    guests: read("guests", 10),
    quantity: read("quantity", 200),
    details: (request.form.get("details") ?? "").replace(/\r\n/g, "\n").slice(0, 2000),
    handover: read("handover", 20),
    consent: read("consent", 5),
  };
  const errors: RequestErrors = {};
  const parsed = SCHEMAS[kind].safeParse(values);
  if (!parsed.success) for (const issue of parsed.error.issues) errors[issue.path[0] as keyof RequestValues] = true;
  const dates = period(app);
  if (!isDate(values.date) || values.date < dates.min || values.date > dates.max) errors.date = true;
  if (!parsed.success || Object.keys(errors).length) return formPage(app, locale, kind, values, errors);

  for (const [bucket, limit] of [[`food:${visitor}`, limits.perVisitor], ["food-all", limits.total]] as const) {
    const result = await hit(app.db, bucket, limit, HOUR, now);
    if (!result.allowed) return busyPage(app, locale, result.retryAfter);
  }
  const { name, phone, email, date, time, guests, quantity, details, handover } = parsed.data;
  const made = await app.db.run(
    "INSERT INTO food_requests (created_at, updated_at, kind, name, phone, email, requested_date, requested_time, guests, quantity, details, handover, locale, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new')",
    now,
    now,
    kind,
    name,
    phone,
    email,
    date,
    time,
    guests,
    quantity,
    details,
    handover,
    locale,
  );
  await messengerOf(app.modules)?.announce(app, "food-requests", "new", made.lastId);
  return done;
}

async function list(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const asked = request.query.get("view");
  const status = STATUSES.find((s) => s === asked);
  const upcoming = asked === "upcoming";
  const view = upcoming ? "upcoming" : status;
  const kind = REQUEST_KINDS.find((k) => k === request.query.get("kind"));
  const page = Math.min(Math.max(Math.trunc(Number(request.query.get("page"))) || 1, 1), 100_000);
  const filters = [upcoming ? "status = 'confirmed' AND confirmed_date >= ?" : status ? "status = ?" : "", kind ? "kind = ?" : ""].filter(Boolean);
  const where = filters.length ? `WHERE ${filters.join(" AND ")}` : "";
  const params = [...(upcoming ? [today(app)] : status ? [status] : []), ...(kind ? [kind] : [])];
  const order = upcoming ? "confirmed_date, confirmed_time, id" : "id DESC";
  const total = (await app.db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM food_requests ${where}`, ...params))?.n ?? 0;
  const rows = await app.db.all<FoodRequest>(`SELECT * FROM food_requests ${where} ORDER BY ${order} LIMIT ? OFFSET ?`, ...params, PAGE_SIZE, (page - 1) * PAGE_SIZE);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const address = (query: { view?: string; kind?: string; page?: string }) => {
    const text = new URLSearchParams(Object.entries(query).filter((e): e is [string, string] => !!e[1])).toString();
    return text ? `/admin/requests?${text}` : "/admin/requests";
  };
  const kinds = offeredKinds(app.website.current());
  return adminPage(app, request, {
    title: "Tables and orders",
    main: (
      <>
        {request.query.has("deleted") ? <Notice kind="ok">The request was deleted.</Notice> : null}
        <p className="actions">
          <a href={address({ kind })} aria-current={view ? undefined : "page"}>
            All
          </a>
          {["upcoming", ...STATUSES].map((s) => (
            <a key={s} href={address({ view: s, kind })} aria-current={view === s ? "page" : undefined}>
              {s}
            </a>
          ))}
          <span className="hint">{total} found</span>
        </p>
        {kinds.length > 1 ? (
          <p className="actions">
            <a href={address({ view })} aria-current={kind ? undefined : "page"}>
              Both kinds
            </a>
            {kinds.map((k) => (
              <a key={k} href={address({ view, kind: k })} aria-current={kind === k ? "page" : undefined}>
                {KIND_NAMES[k]}s
              </a>
            ))}
          </p>
        ) : null}
        {rows.length ? (
          <div className="scroll inbox">
            <table>
              <thead>
                <tr>
                  <th scope="col">Wanted</th>
                  <th scope="col">Kind</th>
                  <th scope="col">Name</th>
                  <th scope="col">Phone</th>
                  <th scope="col">For</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className={r.status === "new" ? "new" : undefined}>
                    <td>{wanted(r)}</td>
                    <td>{KIND_NAMES[r.kind]}</td>
                    <td>
                      <a href={`/admin/requests/${r.id}`}>{r.name}</a>
                    </td>
                    <td>{r.phone}</td>
                    <td>{summary(r)}</td>
                    <td>
                      <span className={`badge badge-${r.status}`}>{r.status}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p>No requests here.</p>
        )}
        {pages > 1 ? (
          <p className="actions">
            {page > 1 ? <a href={address({ view, kind, page: String(page - 1) })}>Previous</a> : null}
            <span>
              Page {page} of {pages}
            </span>
            {page < pages ? <a href={address({ view, kind, page: String(page + 1) })}>Next</a> : null}
          </p>
        ) : null}
      </>
    ),
  });
}

async function find(app: AppContext, id: number): Promise<FoodRequest> {
  const row = await app.db.get<FoodRequest>("SELECT * FROM food_requests WHERE id = ?", id);
  if (!row) throw new HttpError(404, "That request does not exist");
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
  const date = row.confirmed_date || row.requested_date;
  const time = row.confirmed_date ? row.confirmed_time : row.requested_time;
  const sameDay = await app.db.all<FoodRequest>("SELECT * FROM food_requests WHERE status = 'confirmed' AND confirmed_date = ? AND id <> ? ORDER BY confirmed_time, id LIMIT 100", date, row.id);
  const tables = sameDay.filter((o) => o.kind === "table");
  const guests = tables.reduce((sum, o) => sum + o.guests, 0);
  const mayUpdate = roleMay(app.modules, session.user.role, "requests.update");
  const business = app.website.current().business.name;
  const people = row.kind === "table" ? `, ${row.guests} ${ui(row.locale, "foodGuestsWord")}` : "";
  const message = row.status === "confirmed" ? `${ui(row.locale, row.kind === "table" ? "foodWaConfirmTable" : "foodWaConfirmOrder")} ${wanted(row, row.locale)}${people} — ${business}` : "";
  return adminPage(app, request, {
    title: `${KIND_NAMES[row.kind]} request from ${row.name}`,
    status: options.status,
    main: (
      <>
        <p>
          <a href="/admin/requests">← All requests</a>
        </p>
        {options.error ? <Notice kind="error">{options.error}</Notice> : null}
        {request.query.has("saved") ? <Notice kind="ok">Saved. The visitor is not told automatically: call or send a message.</Notice> : null}
        <div className="panel">
          <dl>
            <Fact label="Status">
              <span className={`badge badge-${row.status}`}>{row.status}</span>
            </Fact>
            {row.confirmed_date ? <Fact label="Confirmed for">{wanted(row)}</Fact> : null}
            <Fact label="Asked for">{row.requested_time ? `${formatDay(row.requested_date)}, ${row.requested_time}` : formatDay(row.requested_date)}</Fact>
            {row.kind === "table" ? <Fact label="Guests">{row.guests}</Fact> : null}
            {row.details ? <Fact label={row.kind === "table" ? "Note" : "Order"}>{row.details}</Fact> : null}
            {row.quantity ? <Fact label="Quantity or people">{row.quantity}</Fact> : null}
            {row.kind === "order" ? <Fact label="Pickup or delivery">{ui("en", HANDOVER_LABELS[row.handover])}</Fact> : null}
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
              Open WhatsApp with a confirmation message
            </a>{" "}
            <span className="hint">You check it and press send yourself.</span>
          </p>
        ) : null}
        {mayUpdate && CAN_CONFIRM.includes(row.status) ? (
          <form method="post" action={`/admin/requests/${row.id}/confirm`} className="panel narrow">
            <Csrf token={session.csrf} />
            <label>
              Date
              <input type="date" name="date" required min={today(app)} defaultValue={date < today(app) ? "" : date} />
            </label>
            <label>
              {row.kind === "table" ? "Time" : "Time (optional)"}
              <input type="time" name="time" required={row.kind === "table"} defaultValue={time} />
            </label>
            <button type="submit">{row.status === "confirmed" ? "Change date or time" : `Confirm ${row.kind}`}</button>
          </form>
        ) : null}
        <h2>Also confirmed on {formatDay(date)}</h2>
        {sameDay.length ? (
          <>
            <p>
              Tables: {tables.length} ({guests} guests). Orders: {sameDay.length - tables.length}.
            </p>
            <ul>
              {sameDay.map((o) => (
                <li key={o.id}>
                  {o.confirmed_time || "no time"} — <a href={`/admin/requests/${o.id}`}>{o.name}</a>, {summary(o)}
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="hint">Nothing else is confirmed on this day.</p>
        )}
        <p className="hint">Free seats and kitchen capacity are not counted by the website.</p>
        {mayUpdate ? (
          <form method="post" action={`/admin/requests/${row.id}/status`} className="actions">
            <Csrf token={session.csrf} />
            {NEXT[row.status].map((s) => (
              <button key={s} type="submit" name="status" value={s} className="quiet">
                {BUTTONS[s]}
              </button>
            ))}
          </form>
        ) : null}
        {roleMay(app.modules, session.user.role, "requests.delete") ? (
          <form method="post" action={`/admin/requests/${row.id}/delete`} className="panel narrow">
            <Csrf token={session.csrf} />
            <label className="check">
              <input type="checkbox" name="confirm" value="yes" required /> Delete this request permanently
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

async function confirm(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const row = await find(app, request.id);
  if (!CAN_CONFIRM.includes(row.status)) throw new HttpError(409, "Reopen this request before confirming it");
  const date = request.form.get("date") ?? "";
  const time = request.form.get("time") ?? "";
  if (!isDate(date) || date < today(app)) return show(request, app, { status: 400, error: "Choose a date from today onwards." });
  if (!isTime(time) && !(row.kind === "order" && time === "")) return show(request, app, { status: 400, error: "Choose a time." });
  await app.db.run("UPDATE food_requests SET status = 'confirmed', confirmed_date = ?, confirmed_time = ?, updated_at = ? WHERE id = ?", date, time, app.now(), row.id);
  await audit(app.db, request.session!.user.id, "food-request.confirmed", `${row.id} ${date} ${time}`.trim(), app.now());
  return redirect(`/admin/requests/${row.id}?saved=1`);
}

async function change(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const row = await find(app, request.id);
  const status = NEXT[row.status].find((s) => s === request.form.get("status"));
  if (!status) throw new HttpError(409, "This request has changed in the meantime. Open it again.");
  const clear = status === "new" || status === "declined" ? ", confirmed_date = '', confirmed_time = ''" : "";
  await app.db.run(`UPDATE food_requests SET status = ?, updated_at = ?${clear} WHERE id = ?`, status, app.now(), row.id);
  await audit(app.db, request.session!.user.id, "food-request.status", `${row.id} ${status}`, app.now());
  return redirect(`/admin/requests/${row.id}?saved=1`);
}

export const foodRequests: ServerModule = {
  id: "food-requests",
  version: "1.0.0",
  tables: ["food_requests"],
  permissions: [
    { id: "requests.read", description: "See table and order requests", roles: ["owner", "manager", "employee"] },
    { id: "requests.update", description: "Confirm, decline, complete or cancel requests", roles: ["owner", "manager", "employee"] },
    { id: "requests.delete", description: "Delete table and order requests permanently", roles: ["owner"] },
  ],
  envVars: [
    { name: "FOOD_REQUEST_LIMIT_PER_HOUR", description: "Most table and order requests accepted from one network address in an hour.", default: "5", requiredInProduction: false, secret: false },
    { name: "FOOD_REQUEST_TOTAL_PER_HOUR", description: "Most table and order requests accepted from everyone in an hour (protects the disk).", default: "200", requiredInProduction: false, secret: false },
    { name: "FOOD_REQUEST_MAX_DAYS_AHEAD", description: "How many days ahead a visitor may ask for.", default: "90", requiredInProduction: false, secret: false },
    { name: "DISPLAY_TIME_ZONE", description: "Time zone used to show dates in the admin area.", default: "Asia/Kolkata", requiredInProduction: false, secret: false },
  ],
  migrations: ["0001_food_requests.sql"],
  migrationsDir: new URL("./migrations/", import.meta.url),
  adminLinks: [{ path: "/admin/requests", label: "Tables and orders", permission: "requests.read" }],
  ...requestParts({ table: "food_requests", label: "New table or order request from the website", path: "/admin/requests", done: ["declined", "completed", "cancelled"] }),
  async maintain(app) {
    period(app);
    formatMoment(app, app.now());
  },
  routes: [
    { method: "POST", path: "/food-request", access: PUBLIC, csrf: "origin", description: "Receive a table or order request", handler: receive },
    {
      method: "GET",
      path: "/food-request/sent",
      access: PUBLIC,
      csrf: "none",
      description: "Thank-you page",
      handler(request, app) {
        const locale = request.query.get("lang") ?? "";
        const order = request.query.get("kind") === "order";
        return visitorPage(app, locale, app.website.current().business.name, (ctx) => (
          <section className="section">
            <div className="wrap">
              <h1>{ctx.ui("apptSentTitle")}</h1>
              <p className="lead">{ctx.ui(order ? "foodSentOrder" : "foodSentTable")}</p>
              <a className="btn btn-solid" href={ctx.pathUrl(ctx.locale === ctx.site.locales.default ? "" : `${ctx.locale}/`) || "/"}>
                {ctx.ui("backHome")}
              </a>
            </div>
          </section>
        ));
      },
    },
    { method: "GET", path: "/admin/requests", access: "requests.read", csrf: "none", description: "List of table and order requests", handler: list },
    { method: "GET", path: "/admin/requests/:id", access: "requests.read", csrf: "none", description: "One request", handler: (request, app) => show(request, app) },
    { method: "POST", path: "/admin/requests/:id/confirm", access: "requests.update", csrf: "session", description: "Confirm a date and time", handler: confirm },
    { method: "POST", path: "/admin/requests/:id/status", access: "requests.update", csrf: "session", description: "Decline, complete, cancel or reopen", handler: change },
    {
      method: "POST",
      path: "/admin/requests/:id/delete",
      access: "requests.delete",
      csrf: "session",
      description: "Delete a request",
      async handler(request, app) {
        if (request.form.get("confirm") !== "yes") throw new HttpError(400, "Tick the box to confirm the deletion");
        await find(app, request.id);
        await app.db.run("DELETE FROM food_requests WHERE id = ?", request.id);
        await audit(app.db, request.session!.user.id, "food-request.deleted", String(request.id), app.now());
        return redirect("/admin/requests?deleted=1");
      },
    },
  ],
};
