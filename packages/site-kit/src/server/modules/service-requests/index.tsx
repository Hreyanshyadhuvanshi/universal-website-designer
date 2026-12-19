/**
 * Service requests: a visitor describes a job and gives the address (or a pick-up and a delivery
 * address); staff fix a day and a person, follow the job until it is done, and keep a private
 * note. Nothing is confirmed automatically, nothing is priced or paid, and no identity documents
 * are collected.
 */
import { z } from "zod";
import { digitsForWhatsApp } from "../../../context";
import { pick, ui } from "../../../i18n";
import { emailSchema, phoneSchema } from "../../../schema";
import { areaNames, JOB_TIME_LABELS, JOB_TIMES, type JobErrors, type JobKind, type JobTime, type JobValues, MAX_ADDRESS, MAX_DETAILS, offeredKinds, ServiceRequestForm } from "../../../sections/servicerequest";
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
const STATUSES = ["new", "scheduled", "working", "waiting", "done", "cancelled", "declined"] as const;
type Status = (typeof STATUSES)[number];
/** What a job may become by pressing a button. Fixing a day has its own form. */
const NEXT: Record<Status, Status[]> = { new: ["declined"], scheduled: ["working", "waiting", "done", "cancelled"], working: ["waiting", "done", "cancelled"], waiting: ["working", "done", "cancelled"], done: ["new"], cancelled: ["new"], declined: ["new"] };
const BUTTONS: Record<Status, string> = { new: "Reopen", scheduled: "Fix the day", working: "Work started", waiting: "Waiting (parts or customer)", done: "Mark as done", cancelled: "Cancel job", declined: "Decline" };
const CAN_SCHEDULE: Status[] = ["new", "scheduled", "waiting"];
/** Jobs that still occupy their day. */
const ON_THE_DAY = "status IN ('scheduled', 'working')";

interface Job {
  id: number;
  created_at: number;
  updated_at: number;
  kind: JobKind;
  name: string;
  phone: string;
  email: string;
  service_id: string;
  service_name: string;
  area: string;
  address: string;
  destination: string;
  details: string;
  preferred_date: string;
  preferred_time: JobTime;
  scheduled_date: string;
  scheduled_time: string;
  assigned_to: string;
  staff_note: string;
  locale: string;
  status: Status;
}

const freeText = (max: number) => z.string().trim().max(max).refine(noControls);
const requestSchema = z.object({
  name: oneLine(100).pipe(z.string().min(1)),
  phone: z.string().trim().min(1).pipe(phoneSchema),
  email: z.string().trim().max(254).pipe(emailSchema),
  service: oneLine(200),
  area: oneLine(100),
  address: freeText(MAX_ADDRESS).pipe(z.string().min(1)),
  destination: freeText(MAX_ADDRESS),
  details: freeText(MAX_DETAILS).pipe(z.string().min(1)),
  date: z.string(),
  time: z.enum(JOB_TIMES),
  consent: z.literal("yes"),
});
const staffNote = freeText(2000);
const worker = oneLine(100);

const partOfDay = (time: JobTime) => ui("en", JOB_TIME_LABELS[time]);

function settings(app: AppContext) {
  return {
    perVisitor: envNumber(app.config, "SERVICE_REQUEST_LIMIT_PER_HOUR", 1, 1000),
    total: envNumber(app.config, "SERVICE_REQUEST_TOTAL_PER_HOUR", 1, 100_000),
    daysAhead: envNumber(app.config, "SERVICE_REQUEST_MAX_DAYS_AHEAD", 1, 730),
  };
}

const period = (app: AppContext) => ({ min: today(app), max: addDays(today(app), settings(app).daysAhead) });

const asked = (row: Job) => `${formatDay(row.preferred_date)}, ${partOfDay(row.preferred_time)}`;
const when = (row: Job) => (row.scheduled_date ? `${formatDay(row.scheduled_date)}, ${row.scheduled_time}` : asked(row));
const place = (row: Job) => (row.kind === "move" ? `${row.address} → ${row.destination}` : row.area || row.address);
const short = (text: string) => (text.length > 60 ? `${text.slice(0, 60)}…` : text);

function formPage(app: AppContext, locale: string, kind: JobKind, values: JobValues, errors: JobErrors): AppResponse {
  return visitorPage(
    app,
    locale,
    app.website.current().business.name,
    (ctx) => (
      <section className={`section servicerequest servicerequest-${kind} jobbox`}>
        <div className="wrap">
          <h1>{ctx.ui("apptFixTitle")}</h1>
          <div className="box narrow">
            <ServiceRequestForm ctx={ctx} kind={kind} values={values} errors={errors} dates={period(app)} />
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
  const done = redirect(`/service-request/sent?lang=${locale}`);
  const limits = settings(app);
  const now = app.now();
  const visitor = digest(request.ip);

  // Every attempt is counted, so that invalid submissions cannot be repeated without end.
  const attempts = await hit(app.db, `job-try:${visitor}`, limits.perVisitor * 6, HOUR, now);
  if (!attempts.allowed) return busyPage(app, locale, attempts.retryAfter);

  // People do not see this field; only automatic form fillers complete it.
  if (request.form.get("company_url")) return done;

  const kind = offeredKinds(site).find((k) => k === request.form.get("kind"));
  if (!kind) throw new HttpError(400, "This website does not take that kind of request");

  const read = (name: string, max: number) => (request.form.get(name) ?? "").slice(0, max);
  const long = (name: string, max: number) => (request.form.get(name) ?? "").replace(/\r\n/g, "\n").slice(0, max * 2);
  const values: JobValues = {
    name: read("name", 200),
    phone: read("phone", 40),
    email: read("email", 300),
    service: read("service", 250),
    area: kind === "job" ? read("area", 200) : "",
    address: long("address", MAX_ADDRESS),
    destination: kind === "move" ? long("destination", MAX_ADDRESS) : "",
    details: long("details", MAX_DETAILS),
    date: read("date", 20),
    time: read("time", 20),
    consent: read("consent", 5),
  };
  const errors: JobErrors = {};
  const parsed = requestSchema.safeParse(values);
  if (!parsed.success) for (const issue of parsed.error.issues) errors[issue.path[0] as keyof JobValues] = true;
  if (kind === "move" && !values.destination.trim()) errors.destination = true;
  // Only what the business lists can be chosen.
  const chosen = values.service ? site.content.services.find((s) => s.id === values.service) : undefined;
  if (values.service && !chosen) errors.service = true;
  const areas = areaNames(site);
  if (values.area && areas.length && !areas.includes(values.area)) errors.area = true;
  const dates = period(app);
  if (!isDate(values.date) || values.date < dates.min || values.date > dates.max) errors.date = true;
  if (!parsed.success || Object.keys(errors).length) return formPage(app, locale, kind, values, errors);

  for (const [bucket, limit] of [[`job:${visitor}`, limits.perVisitor], ["job-all", limits.total]] as const) {
    const result = await hit(app.db, bucket, limit, HOUR, now);
    if (!result.allowed) return busyPage(app, locale, result.retryAfter);
  }
  const { name, phone, email, area, address, destination, details, date, time } = parsed.data;
  const made = await app.db.run(
    "INSERT INTO service_requests (created_at, updated_at, kind, name, phone, email, service_id, service_name, area, address, destination, details, preferred_date, preferred_time, locale, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new')",
    now,
    now,
    kind,
    name,
    phone,
    email,
    chosen?.id ?? "",
    chosen ? pick(chosen.name, site.locales.default, site.locales.default) : "",
    area,
    address,
    destination,
    details,
    date,
    time,
    locale,
  );
  await messengerOf(app.modules)?.announce(app, "service-requests", "new", made.lastId);
  return done;
}

async function list(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const wanted = request.query.get("view");
  const status = STATUSES.find((s) => s === wanted);
  const special = wanted === "today" || wanted === "upcoming" ? wanted : undefined;
  const view = special ?? status;
  const area = (request.query.get("area") ?? "").slice(0, 100);
  const page = Math.min(Math.max(Math.trunc(Number(request.query.get("page"))) || 1, 1), 100_000);
  const byView = special === "today" ? `${ON_THE_DAY} AND scheduled_date = ?` : special ? `${ON_THE_DAY} AND scheduled_date >= ?` : status ? "status = ?" : "";
  const filters = [byView, area ? "area = ?" : ""].filter(Boolean);
  const where = filters.length ? `WHERE ${filters.join(" AND ")}` : "";
  const params = [...(special ? [today(app)] : status ? [status] : []), ...(area ? [area] : [])];
  const order = special ? "scheduled_date, scheduled_time, id" : "id DESC";
  const total = (await app.db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM service_requests ${where}`, ...params))?.n ?? 0;
  const rows = await app.db.all<Job>(`SELECT * FROM service_requests ${where} ORDER BY ${order} LIMIT ? OFFSET ?`, ...params, PAGE_SIZE, (page - 1) * PAGE_SIZE);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const address = (query: { view?: string; area?: string; page?: string }) => {
    const text = new URLSearchParams(Object.entries(query).filter((e): e is [string, string] => !!e[1])).toString();
    return text ? `/admin/jobs?${text}` : "/admin/jobs";
  };
  return adminPage(app, request, {
    title: "Service requests",
    main: (
      <>
        {request.query.has("deleted") ? <Notice kind="ok">The request was deleted.</Notice> : null}
        <p className="actions">
          <a href={address({ area })} aria-current={view ? undefined : "page"}>
            All
          </a>
          {["today", "upcoming", ...STATUSES].map((s) => (
            <a key={s} href={address({ view: s, area })} aria-current={view === s ? "page" : undefined}>
              {s}
            </a>
          ))}
          <span className="hint">{total} found</span>
        </p>
        {area ? (
          <p>
            Showing {area} only. <a href={address({ view })}>Show all areas</a>
          </p>
        ) : null}
        {rows.length ? (
          <div className="scroll inbox">
            <table>
              <thead>
                <tr>
                  <th scope="col">Day</th>
                  <th scope="col">Name</th>
                  <th scope="col">Phone</th>
                  <th scope="col">Work</th>
                  <th scope="col">Place</th>
                  <th scope="col">With</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className={r.status === "new" ? "new" : undefined}>
                    <td>{when(r)}</td>
                    <td>
                      <a href={`/admin/jobs/${r.id}`}>{r.name}</a>
                    </td>
                    <td>{r.phone}</td>
                    <td>{r.service_name || short(r.details)}</td>
                    <td>{short(place(r))}</td>
                    <td>{r.assigned_to}</td>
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
            {page > 1 ? <a href={address({ view, area, page: String(page - 1) })}>Previous</a> : null}
            <span>
              Page {page} of {pages}
            </span>
            {page < pages ? <a href={address({ view, area, page: String(page + 1) })}>Next</a> : null}
          </p>
        ) : null}
      </>
    ),
  });
}

async function find(app: AppContext, id: number): Promise<Job> {
  const row = await app.db.get<Job>("SELECT * FROM service_requests WHERE id = ?", id);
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
  const site = app.website.current();
  const day = row.scheduled_date || row.preferred_date;
  const others = await app.db.all<Job>(`SELECT * FROM service_requests WHERE ${ON_THE_DAY} AND scheduled_date = ? AND id <> ? ORDER BY scheduled_time, id LIMIT 100`, day, row.id);
  const mayUpdate = roleMay(app.modules, session.user.role, "jobs.update");
  const service = site.content.services.find((s) => s.id === row.service_id);
  const work = service ? pick(service.name, row.locale, site.locales.default) : row.service_name;
  const message = row.status === "scheduled" ? `${ui(row.locale, row.kind === "move" ? "moveWaConfirm" : "jobWaConfirm")} ${[work, `${formatDay(row.scheduled_date, row.locale)}, ${row.scheduled_time}`].filter(Boolean).join(", ")} — ${site.business.name}` : "";
  return adminPage(app, request, {
    title: `${row.kind === "move" ? "Pick-up" : "Service"} request from ${row.name}`,
    status: options.status,
    main: (
      <>
        <p>
          <a href="/admin/jobs">← All requests</a>
        </p>
        {options.error ? <Notice kind="error">{options.error}</Notice> : null}
        {request.query.has("saved") ? <Notice kind="ok">Saved. The visitor is not told automatically: call or send a message.</Notice> : null}
        <div className="panel">
          <dl>
            <Fact label="Status">
              <span className={`badge badge-${row.status}`}>{row.status}</span>
            </Fact>
            {row.scheduled_date ? <Fact label="Fixed for">{`${formatDay(row.scheduled_date)}, ${row.scheduled_time}`}</Fact> : null}
            {row.assigned_to ? <Fact label="With">{row.assigned_to}</Fact> : null}
            <Fact label="Asked for">{asked(row)}</Fact>
            <Fact label="Service">{row.service_name || "Not chosen"}</Fact>
            <Fact label={row.kind === "move" ? "To be moved" : "Work described"}>{row.details}</Fact>
            {row.kind === "move" ? (
              <>
                <Fact label="Pick up at">{row.address}</Fact>
                <Fact label="Deliver to">{row.destination}</Fact>
              </>
            ) : (
              <>
                <Fact label="Address">{row.address}</Fact>
                {row.area ? (
                  <Fact label="Area">
                    {row.area} <a href={`/admin/jobs?area=${encodeURIComponent(row.area)}`}>All requests there</a>
                  </Fact>
                ) : null}
              </>
            )}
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
            <span className="hint">Add your charges and terms, check it and press send yourself.</span>
          </p>
        ) : null}
        {mayUpdate && CAN_SCHEDULE.includes(row.status) ? (
          <form method="post" action={`/admin/jobs/${row.id}/schedule`} className="panel narrow">
            <Csrf token={session.csrf} />
            <label>
              Day of the work
              <input type="date" name="date" required min={today(app)} defaultValue={day < today(app) ? "" : day} />
            </label>
            <label>
              Time
              <input type="time" name="time" required defaultValue={row.scheduled_time} />
            </label>
            <label>
              Who will go (optional, not shown to the visitor)
              <input name="assigned" maxLength={100} defaultValue={row.assigned_to} />
            </label>
            <button type="submit">{row.status === "scheduled" ? "Change" : "Fix the day"}</button>
          </form>
        ) : null}
        {mayUpdate ? (
          <form method="post" action={`/admin/jobs/${row.id}/status`} className="actions">
            <Csrf token={session.csrf} />
            {NEXT[row.status].map((s) => (
              <button key={s} type="submit" name="status" value={s} className="quiet">
                {BUTTONS[s]}
              </button>
            ))}
          </form>
        ) : null}
        {mayUpdate ? (
          <form method="post" action={`/admin/jobs/${row.id}/note`} className="panel">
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
        <h2>Other work on {formatDay(day)}</h2>
        {others.length ? (
          <ul>
            {others.map((o) => (
              <li key={o.id}>
                {o.scheduled_time} — <a href={`/admin/jobs/${o.id}`}>{o.name}</a>
                {o.assigned_to ? `, with ${o.assigned_to}` : ""}
                {o.area ? `, ${o.area}` : ""}
              </li>
            ))}
          </ul>
        ) : (
          <p className="hint">No other work is fixed for that day.</p>
        )}
        {roleMay(app.modules, session.user.role, "jobs.delete") ? (
          <form method="post" action={`/admin/jobs/${row.id}/delete`} className="panel narrow">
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

async function schedule(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const row = await find(app, request.id);
  if (!CAN_SCHEDULE.includes(row.status)) throw new HttpError(409, "The day of this job cannot be changed now. Open it again.");
  const date = request.form.get("date") ?? "";
  const time = request.form.get("time") ?? "";
  const assigned = worker.safeParse(request.form.get("assigned") ?? "");
  if (!isDate(date) || date < today(app)) return show(request, app, { status: 400, error: "Choose a date from today onwards." });
  if (!isTime(time)) return show(request, app, { status: 400, error: "Choose a time." });
  if (!assigned.success) return show(request, app, { status: 400, error: "The name can be up to 100 characters." });
  await app.db.run("UPDATE service_requests SET status = 'scheduled', scheduled_date = ?, scheduled_time = ?, assigned_to = ?, updated_at = ? WHERE id = ?", date, time, assigned.data, app.now(), row.id);
  await audit(app.db, request.session!.user.id, "service-request.scheduled", `${row.id} ${date} ${time}`, app.now());
  return redirect(`/admin/jobs/${row.id}?saved=1`);
}

async function note(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const row = await find(app, request.id);
  const parsed = staffNote.safeParse((request.form.get("note") ?? "").replace(/\r\n/g, "\n"));
  if (!parsed.success) return show(request, app, { status: 400, error: "The note can be up to 2000 characters of plain text." });
  await app.db.run("UPDATE service_requests SET staff_note = ?, updated_at = ? WHERE id = ?", parsed.data, app.now(), row.id);
  // The note itself stays out of the activity log.
  await audit(app.db, request.session!.user.id, "service-request.note", String(row.id), app.now());
  return redirect(`/admin/jobs/${row.id}?saved=1`);
}

async function change(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const row = await find(app, request.id);
  const status = NEXT[row.status].find((s) => s === request.form.get("status"));
  if (!status) throw new HttpError(409, "This request has changed in the meantime. Open it again.");
  const clear = status === "new" || status === "declined" ? ", scheduled_date = '', scheduled_time = '', assigned_to = ''" : "";
  await app.db.run(`UPDATE service_requests SET status = ?, updated_at = ?${clear} WHERE id = ?`, status, app.now(), row.id);
  await audit(app.db, request.session!.user.id, "service-request.status", `${row.id} ${status}`, app.now());
  return redirect(`/admin/jobs/${row.id}?saved=1`);
}

export const serviceRequests: ServerModule = {
  id: "service-requests",
  version: "1.0.0",
  tables: ["service_requests"],
  permissions: [
    { id: "jobs.read", description: "See service requests and their addresses", roles: ["owner", "manager", "employee"] },
    { id: "jobs.update", description: "Fix days, follow jobs and keep notes", roles: ["owner", "manager", "employee"] },
    { id: "jobs.delete", description: "Delete service requests permanently", roles: ["owner"] },
  ],
  envVars: [
    { name: "SERVICE_REQUEST_LIMIT_PER_HOUR", description: "Most service requests accepted from one network address in an hour.", default: "5", requiredInProduction: false, secret: false },
    { name: "SERVICE_REQUEST_TOTAL_PER_HOUR", description: "Most service requests accepted from everyone in an hour (protects the disk).", default: "200", requiredInProduction: false, secret: false },
    { name: "SERVICE_REQUEST_MAX_DAYS_AHEAD", description: "How many days ahead a visitor may ask for.", default: "60", requiredInProduction: false, secret: false },
    { name: "DISPLAY_TIME_ZONE", description: "Time zone used to show dates in the admin area.", default: "Asia/Kolkata", requiredInProduction: false, secret: false },
  ],
  migrations: ["0001_service_requests.sql"],
  migrationsDir: new URL("./migrations/", import.meta.url),
  adminLinks: [{ path: "/admin/jobs", label: "Service requests", permission: "jobs.read" }],
  ...requestParts({ table: "service_requests", label: "New service request from the website", path: "/admin/jobs", done: ["done", "cancelled", "declined"] }),
  async maintain(app) {
    period(app);
    formatMoment(app, app.now());
  },
  routes: [
    { method: "POST", path: "/service-request", access: PUBLIC, csrf: "origin", description: "Receive a service or pick-up request", handler: receive },
    {
      method: "GET",
      path: "/service-request/sent",
      access: PUBLIC,
      csrf: "none",
      description: "Thank-you page",
      handler(request, app) {
        const locale = request.query.get("lang") ?? "";
        return visitorPage(app, locale, app.website.current().business.name, (ctx) => (
          <section className="section">
            <div className="wrap">
              <h1>{ctx.ui("apptSentTitle")}</h1>
              <p className="lead">{ctx.ui("jobSent")}</p>
              <a className="btn btn-solid" href={ctx.pathUrl(ctx.locale === ctx.site.locales.default ? "" : `${ctx.locale}/`) || "/"}>
                {ctx.ui("backHome")}
              </a>
            </div>
          </section>
        ));
      },
    },
    { method: "GET", path: "/admin/jobs", access: "jobs.read", csrf: "none", description: "List of service requests", handler: list },
    { method: "GET", path: "/admin/jobs/:id", access: "jobs.read", csrf: "none", description: "One request", handler: (request, app) => show(request, app) },
    { method: "POST", path: "/admin/jobs/:id/schedule", access: "jobs.update", csrf: "session", description: "Fix or change the day", handler: schedule },
    { method: "POST", path: "/admin/jobs/:id/note", access: "jobs.update", csrf: "session", description: "Save the private note", handler: note },
    { method: "POST", path: "/admin/jobs/:id/status", access: "jobs.update", csrf: "session", description: "Follow the job: started, waiting, done, cancelled, declined or reopened", handler: change },
    {
      method: "POST",
      path: "/admin/jobs/:id/delete",
      access: "jobs.delete",
      csrf: "session",
      description: "Delete a request",
      async handler(request, app) {
        if (request.form.get("confirm") !== "yes") throw new HttpError(400, "Tick the box to confirm the deletion");
        await find(app, request.id);
        await app.db.run("DELETE FROM service_requests WHERE id = ?", request.id);
        await audit(app.db, request.session!.user.id, "service-request.deleted", String(request.id), app.now());
        return redirect("/admin/jobs?deleted=1");
      },
    },
  ],
};
