/**
 * Appointment requests: a visitor asks for a date and part of the day, staff confirm an
 * exact time or decline. There are no fixed slots, and nothing is confirmed automatically.
 * No medical information is asked for.
 */
import { z } from "zod";
import { digitsForWhatsApp } from "../../../context";
import { ui } from "../../../i18n";
import { emailSchema, phoneSchema } from "../../../schema";
import { askableFor, APPOINTMENT_TIMES, type AppointmentErrors, AppointmentForm, type AppointmentTime, type AppointmentValues, choiceValue, TIME_LABELS } from "../../../sections/appointment";
import { audit } from "../../accounts";
import type { AppContext } from "../../app";
import { envNumber } from "../../config";
import { PUBLIC, roleMay, type ServerModule } from "../../contract";
import { type AppRequest, type AppResponse, HttpError, redirect } from "../../http";
import { digest, hit, noControls } from "../../security";
import { adminPage, busyPage, Csrf, Notice, visitorPage } from "../../views";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const PAGE_SIZE = 25;
const STATUSES = ["new", "confirmed", "declined", "completed", "cancelled"] as const;
type Status = (typeof STATUSES)[number];
/** What a request may become by pressing a button. Confirming has its own form. */
const NEXT: Record<Status, Status[]> = { new: ["declined"], confirmed: ["completed", "cancelled"], declined: ["new"], completed: ["new"], cancelled: ["new"] };
const BUTTONS: Record<Status, string> = { new: "Reopen", confirmed: "Confirm", declined: "Decline", completed: "Mark as completed", cancelled: "Cancel appointment" };
const CAN_CONFIRM: Status[] = ["new", "confirmed"];

interface Appointment {
  id: number;
  created_at: number;
  updated_at: number;
  name: string;
  phone: string;
  email: string;
  service: string;
  person: string;
  preferred_date: string;
  preferred_time: AppointmentTime;
  confirmed_date: string;
  confirmed_time: string;
  locale: string;
  status: Status;
}

const oneLine = (max: number) => z.string().trim().max(max).refine(noControls).refine((v) => !/[\r\n]/.test(v));

const requestSchema = z.object({
  name: oneLine(100).pipe(z.string().min(1)),
  phone: z.string().trim().min(1).pipe(phoneSchema),
  email: z.string().trim().max(254).pipe(emailSchema),
  service: oneLine(300),
  person: oneLine(300),
  date: z.string(),
  time: z.enum(APPOINTMENT_TIMES),
  consent: z.literal("yes"),
});

/** The calendar day at the business, as yyyy-mm-dd. */
const today = (app: AppContext) => new Intl.DateTimeFormat("en-CA", { timeZone: app.config.env.DISPLAY_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(app.now());
const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);

function isDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && addDays(value, 0) === value;
}

const day = (date: string, locale = "en") => new Intl.DateTimeFormat(`${locale}-IN`, { dateStyle: "medium", timeZone: "UTC" }).format(Date.parse(`${date}T00:00:00Z`));
const when = (app: AppContext, at: number) => new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: app.config.env.DISPLAY_TIME_ZONE }).format(at);
const partOfDay = (time: AppointmentTime) => ui("en", TIME_LABELS[time]);

function settings(app: AppContext) {
  return {
    perVisitor: envNumber(app.config, "APPOINTMENT_LIMIT_PER_HOUR", 1, 1000),
    total: envNumber(app.config, "APPOINTMENT_TOTAL_PER_HOUR", 1, 100_000),
    daysAhead: envNumber(app.config, "APPOINTMENT_MAX_DAYS_AHEAD", 1, 730),
  };
}

const period = (app: AppContext) => ({ min: today(app), max: addDays(today(app), settings(app).daysAhead) });

function formPage(app: AppContext, locale: string, values: AppointmentValues, errors: AppointmentErrors): AppResponse {
  return visitorPage(
    app,
    locale,
    app.website.current().business.name,
    (ctx) => (
      <section className="section appointment appointment-standard">
        <div className="wrap">
          <h1>{ctx.ui("apptFixTitle")}</h1>
          <div className="box narrow">
            <AppointmentForm ctx={ctx} values={values} errors={errors} dates={period(app)} />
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
  const done = redirect(`/appointment-request/sent?lang=${locale}`);
  const limits = settings(app);
  const now = app.now();
  const visitor = digest(request.ip);

  // Every attempt is counted, so that invalid submissions cannot be repeated without end.
  const attempts = await hit(app.db, `appointment-try:${visitor}`, limits.perVisitor * 6, HOUR, now);
  if (!attempts.allowed) return busyPage(app, locale, attempts.retryAfter);

  // People do not see this field; only automatic form fillers complete it.
  if (request.form.get("company_url")) return done;

  const read = (name: string, max: number) => (request.form.get(name) ?? "").slice(0, max);
  const values: AppointmentValues = {
    name: read("name", 200),
    phone: read("phone", 40),
    email: read("email", 300),
    service: read("service", 400),
    person: read("person", 400),
    date: read("date", 20),
    time: read("time", 20),
    consent: read("consent", 5),
  };
  const errors: AppointmentErrors = {};
  const parsed = requestSchema.safeParse(values);
  if (!parsed.success) for (const issue of parsed.error.issues) errors[issue.path[0] as keyof AppointmentValues] = true;
  const dates = period(app);
  if (!isDate(values.date) || values.date < dates.min || values.date > dates.max) errors.date = true;
  // Only what the website itself offers can be chosen.
  const offered = (list: { name: Parameters<typeof choiceValue>[1] }[], value: string) => !value || list.some((item) => choiceValue(site, item.name) === value);
  if (!offered(askableFor(site), values.service)) errors.service = true;
  if (!offered(site.content.team, values.person)) errors.person = true;
  if (!parsed.success || Object.keys(errors).length) return formPage(app, locale, values, errors);

  for (const [bucket, limit] of [[`appointment:${visitor}`, limits.perVisitor], ["appointment-all", limits.total]] as const) {
    const result = await hit(app.db, bucket, limit, HOUR, now);
    if (!result.allowed) return busyPage(app, locale, result.retryAfter);
  }
  const { name, phone, email, service, person, date, time } = parsed.data;
  await app.db.run(
    "INSERT INTO appointment_requests (created_at, updated_at, name, phone, email, service, person, preferred_date, preferred_time, locale, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new')",
    now,
    now,
    name,
    phone,
    email,
    service,
    person,
    date,
    time,
    locale,
  );
  return done;
}

async function list(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const asked = request.query.get("view");
  const status = STATUSES.find((s) => s === asked);
  const upcoming = asked === "upcoming";
  const view = upcoming ? "upcoming" : status;
  const page = Math.min(Math.max(Math.trunc(Number(request.query.get("page"))) || 1, 1), 100_000);
  const where = upcoming ? "WHERE status = 'confirmed' AND confirmed_date >= ?" : status ? "WHERE status = ?" : "";
  const params = upcoming ? [today(app)] : status ? [status] : [];
  const order = upcoming ? "confirmed_date, confirmed_time, id" : "id DESC";
  const total = (await app.db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM appointment_requests ${where}`, ...params))?.n ?? 0;
  const rows = await app.db.all<Appointment>(`SELECT * FROM appointment_requests ${where} ORDER BY ${order} LIMIT ? OFFSET ?`, ...params, PAGE_SIZE, (page - 1) * PAGE_SIZE);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const link = (n: number) => `/admin/appointments?${new URLSearchParams({ ...(view && { view }), page: String(n) })}`;
  return adminPage(app, request, {
    title: "Appointments",
    main: (
      <>
        {request.query.has("deleted") ? <Notice kind="ok">The request was deleted.</Notice> : null}
        <p className="actions">
          <a href="/admin/appointments" aria-current={view ? undefined : "page"}>
            All
          </a>
          {["upcoming", ...STATUSES].map((s) => (
            <a key={s} href={`/admin/appointments?view=${s}`} aria-current={view === s ? "page" : undefined}>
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
                  <th scope="col">Date</th>
                  <th scope="col">Name</th>
                  <th scope="col">Phone</th>
                  <th scope="col">For</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className={r.status === "new" ? "new" : undefined}>
                    <td>{r.confirmed_date ? `${day(r.confirmed_date)}, ${r.confirmed_time}` : `${day(r.preferred_date)} (${partOfDay(r.preferred_time)})`}</td>
                    <td>
                      <a href={`/admin/appointments/${r.id}`}>{r.name}</a>
                    </td>
                    <td>{r.phone}</td>
                    <td>{[r.service, r.person].filter(Boolean).join(" · ") || "—"}</td>
                    <td>
                      <span className={`badge badge-${r.status}`}>{r.status}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p>No appointment requests here.</p>
        )}
        {pages > 1 ? (
          <p className="actions">
            {page > 1 ? <a href={link(page - 1)}>Previous</a> : null}
            <span>
              Page {page} of {pages}
            </span>
            {page < pages ? <a href={link(page + 1)}>Next</a> : null}
          </p>
        ) : null}
      </>
    ),
  });
}

async function find(app: AppContext, id: number): Promise<Appointment> {
  const row = await app.db.get<Appointment>("SELECT * FROM appointment_requests WHERE id = ?", id);
  if (!row) throw new HttpError(404, "That request does not exist");
  return row;
}

async function show(request: AppRequest, app: AppContext, options: { status?: number; error?: string } = {}): Promise<AppResponse> {
  const row = await find(app, request.id);
  const session = request.session!;
  const date = row.confirmed_date || row.preferred_date;
  const sameDay = await app.db.all<Appointment>("SELECT * FROM appointment_requests WHERE status = 'confirmed' AND confirmed_date = ? AND id <> ? ORDER BY confirmed_time, id LIMIT 50", date, row.id);
  const clash = row.status === "confirmed" && sameDay.some((o) => o.confirmed_time === row.confirmed_time);
  const mayUpdate = roleMay(app.modules, session.user.role, "appointments.update");
  const business = app.website.current().business.name;
  const message = row.status === "confirmed" ? `${ui(row.locale, "apptWaConfirm")} ${day(row.confirmed_date, row.locale)}, ${row.confirmed_time} — ${business}` : "";
  return adminPage(app, request, {
    title: `Appointment request from ${row.name}`,
    status: options.status,
    main: (
      <>
        <p>
          <a href="/admin/appointments">← All appointments</a>
        </p>
        {options.error ? <Notice kind="error">{options.error}</Notice> : null}
        {request.query.has("saved") ? <Notice kind="ok">Saved. The visitor is not told automatically: call or send a message.</Notice> : null}
        {clash ? <Notice kind="warn">Another confirmed appointment has the same date and time.</Notice> : null}
        <div className="panel">
          <dl>
            <div>
              <dt>Status</dt>
              <dd>
                <span className={`badge badge-${row.status}`}>{row.status}</span>
              </dd>
            </div>
            {row.confirmed_date ? (
              <div>
                <dt>Confirmed for</dt>
                <dd>{`${day(row.confirmed_date)}, ${row.confirmed_time}`}</dd>
              </div>
            ) : null}
            <div>
              <dt>Asked for</dt>
              <dd>{`${day(row.preferred_date)} (${partOfDay(row.preferred_time)})`}</dd>
            </div>
            {row.service ? (
              <div>
                <dt>Service</dt>
                <dd>{row.service}</dd>
              </div>
            ) : null}
            {row.person ? (
              <div>
                <dt>Wants to see</dt>
                <dd>{row.person}</dd>
              </div>
            ) : null}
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
              <dt>Received</dt>
              <dd>{when(app, row.created_at)}</dd>
            </div>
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
          <form method="post" action={`/admin/appointments/${row.id}/confirm`} className="panel narrow">
            <Csrf token={session.csrf} />
            <label>
              Date
              <input type="date" name="date" required min={today(app)} defaultValue={date < today(app) ? "" : date} />
            </label>
            <label>
              Time
              <input type="time" name="time" required defaultValue={row.confirmed_time} />
            </label>
            <button type="submit">{row.status === "confirmed" ? "Change date or time" : "Confirm appointment"}</button>
          </form>
        ) : null}
        <h2>Confirmed on {day(date)}</h2>
        {sameDay.length ? (
          <ul>
            {sameDay.map((o) => (
              <li key={o.id}>
                {o.confirmed_time} — <a href={`/admin/appointments/${o.id}`}>{o.name}</a>
                {o.person ? ` (${o.person})` : ""}
              </li>
            ))}
          </ul>
        ) : (
          <p className="hint">No other confirmed appointment on this day.</p>
        )}
        {mayUpdate ? (
          <form method="post" action={`/admin/appointments/${row.id}/status`} className="actions">
            <Csrf token={session.csrf} />
            {NEXT[row.status].map((s) => (
              <button key={s} type="submit" name="status" value={s} className="quiet">
                {BUTTONS[s]}
              </button>
            ))}
          </form>
        ) : null}
        {roleMay(app.modules, session.user.role, "appointments.delete") ? (
          <form method="post" action={`/admin/appointments/${row.id}/delete`} className="panel narrow">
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
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return show(request, app, { status: 400, error: "Choose a time." });
  await app.db.run("UPDATE appointment_requests SET status = 'confirmed', confirmed_date = ?, confirmed_time = ?, updated_at = ? WHERE id = ?", date, time, app.now(), row.id);
  await audit(app.db, request.session!.user.id, "appointment.confirmed", `${row.id} ${date} ${time}`, app.now());
  return redirect(`/admin/appointments/${row.id}?saved=1`);
}

async function change(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const row = await find(app, request.id);
  const status = NEXT[row.status].find((s) => s === request.form.get("status"));
  if (!status) throw new HttpError(409, "This request has changed in the meantime. Open it again.");
  const clear = status === "new" || status === "declined" ? ", confirmed_date = '', confirmed_time = ''" : "";
  await app.db.run(`UPDATE appointment_requests SET status = ?, updated_at = ?${clear} WHERE id = ?`, status, app.now(), row.id);
  await audit(app.db, request.session!.user.id, "appointment.status", `${row.id} ${status}`, app.now());
  return redirect(`/admin/appointments/${row.id}?saved=1`);
}

export const appointmentRequests: ServerModule = {
  id: "appointment-requests",
  version: "1.0.0",
  tables: ["appointment_requests"],
  permissions: [
    { id: "appointments.read", description: "See appointment requests", roles: ["owner", "manager", "employee"] },
    { id: "appointments.update", description: "Confirm, decline, complete or cancel appointments", roles: ["owner", "manager", "employee"] },
    { id: "appointments.delete", description: "Delete appointment requests permanently", roles: ["owner"] },
  ],
  envVars: [
    { name: "APPOINTMENT_LIMIT_PER_HOUR", description: "Most appointment requests accepted from one network address in an hour.", default: "5", requiredInProduction: false, secret: false },
    { name: "APPOINTMENT_TOTAL_PER_HOUR", description: "Most appointment requests accepted from everyone in an hour (protects the disk).", default: "200", requiredInProduction: false, secret: false },
    { name: "APPOINTMENT_MAX_DAYS_AHEAD", description: "How many days ahead a visitor may ask for.", default: "60", requiredInProduction: false, secret: false },
    { name: "DISPLAY_TIME_ZONE", description: "Time zone used to show dates in the admin area.", default: "Asia/Kolkata", requiredInProduction: false, secret: false },
  ],
  migrations: ["0001_appointments.sql"],
  migrationsDir: new URL("./migrations/", import.meta.url),
  adminLinks: [{ path: "/admin/appointments", label: "Appointments", permission: "appointments.read" }],
  async maintain(app) {
    period(app);
    when(app, app.now());
  },
  routes: [
    { method: "POST", path: "/appointment-request", access: PUBLIC, csrf: "origin", description: "Receive an appointment request", handler: receive },
    {
      method: "GET",
      path: "/appointment-request/sent",
      access: PUBLIC,
      csrf: "none",
      description: "Thank-you page",
      handler(request, app) {
        const locale = request.query.get("lang") ?? "";
        return visitorPage(app, locale, app.website.current().business.name, (ctx) => (
          <section className="section">
            <div className="wrap">
              <h1>{ctx.ui("apptSentTitle")}</h1>
              <p className="lead">{ctx.ui("apptSentText")}</p>
              <a className="btn btn-solid" href={ctx.pathUrl(ctx.locale === ctx.site.locales.default ? "" : `${ctx.locale}/`) || "/"}>
                {ctx.ui("backHome")}
              </a>
            </div>
          </section>
        ));
      },
    },
    { method: "GET", path: "/admin/appointments", access: "appointments.read", csrf: "none", description: "List of appointment requests", handler: list },
    { method: "GET", path: "/admin/appointments/:id", access: "appointments.read", csrf: "none", description: "One request", handler: (request, app) => show(request, app) },
    { method: "POST", path: "/admin/appointments/:id/confirm", access: "appointments.update", csrf: "session", description: "Confirm a date and time", handler: confirm },
    { method: "POST", path: "/admin/appointments/:id/status", access: "appointments.update", csrf: "session", description: "Decline, complete, cancel or reopen", handler: change },
    {
      method: "POST",
      path: "/admin/appointments/:id/delete",
      access: "appointments.delete",
      csrf: "session",
      description: "Delete a request",
      async handler(request, app) {
        if (request.form.get("confirm") !== "yes") throw new HttpError(400, "Tick the box to confirm the deletion");
        await find(app, request.id);
        await app.db.run("DELETE FROM appointment_requests WHERE id = ?", request.id);
        await audit(app.db, request.session!.user.id, "appointment.deleted", String(request.id), app.now());
        return redirect("/admin/appointments?deleted=1");
      },
    },
  ],
};
