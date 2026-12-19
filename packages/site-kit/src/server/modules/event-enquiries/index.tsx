/**
 * Enquiries about event dates and projects: a visitor asks; staff reply, hold or book the
 * days, see what else is held or booked then, and keep a private note. Nothing is booked
 * automatically, no availability is shown to visitors and nothing is paid.
 */
import { z } from "zod";
import { digitsForWhatsApp } from "../../../context";
import { pick, ui } from "../../../i18n";
import { emailSchema, phoneSchema } from "../../../schema";
import { type EnquiryErrors, type EnquiryKind, type EnquiryValues, EventEnquiryForm, MAX_ABOUT, MAX_EVENT_DAYS, MAX_GUESTS, MAX_PLACE, offeredEnquiries } from "../../../sections/eventenquiry";
import { audit } from "../../accounts";
import type { AppContext } from "../../app";
import { envNumber } from "../../config";
import { messengerOf, PUBLIC, roleMay, type ServerModule } from "../../contract";
import { requestParts } from "../../request-notice";
import { addDays, formatDay, formatMoment, isDate, oneLine, today } from "../../dates";
import { type AppRequest, type AppResponse, HttpError, redirect } from "../../http";
import { digest, hit, noControls } from "../../security";
import { adminPage, busyPage, Csrf, Notice, visitorPage } from "../../views";

const HOUR = 3_600_000;
const PAGE_SIZE = 25;
const STATUSES = ["new", "replied", "held", "booked", "completed", "cancelled", "closed"] as const;
type Status = (typeof STATUSES)[number];
/** What an enquiry may become by pressing a button. Holding and booking have their own form, with days. */
const NEXT: Record<Status, Status[]> = { new: ["replied", "closed"], replied: ["closed"], held: ["replied", "cancelled"], booked: ["completed", "cancelled"], completed: ["new"], cancelled: ["new"], closed: ["new"] };
const BUTTONS: Record<Status, string> = { new: "Reopen", replied: "Mark as replied", held: "Hold the date", booked: "Mark as booked", completed: "Mark as completed", cancelled: "Cancel", closed: "Close" };
const CAN_DATE: Status[] = ["new", "replied", "held", "booked"];
/** Enquiries that occupy days. */
const TAKEN = "status IN ('held', 'booked')";

interface Enquiry {
  id: number;
  created_at: number;
  updated_at: number;
  kind: EnquiryKind;
  name: string;
  phone: string;
  email: string;
  service_id: string;
  service_name: string;
  event_date: string;
  end_date: string;
  place: string;
  guests: number;
  details: string;
  held_from: string;
  held_to: string;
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
  date: z.string(),
  endDate: z.string(),
  place: oneLine(MAX_PLACE),
  guests: z.string().trim(),
  details: freeText(MAX_ABOUT),
  consent: z.literal("yes"),
});
const staffNote = freeText(2000);

function settings(app: AppContext) {
  return {
    perVisitor: envNumber(app.config, "EVENT_ENQUIRY_LIMIT_PER_HOUR", 1, 1000),
    total: envNumber(app.config, "EVENT_ENQUIRY_TOTAL_PER_HOUR", 1, 100_000),
    daysAhead: envNumber(app.config, "EVENT_ENQUIRY_MAX_DAYS_AHEAD", 1, 3650),
  };
}

const period = (app: AppContext) => ({ min: today(app), max: addDays(today(app), settings(app).daysAhead) });

/** A day, or the first and last day of something longer. */
const span = (from: string, to: string, locale = "en") => (from ? [from, to !== from ? to : ""].filter(Boolean).map((d) => formatDay(d, locale)).join(" – ") : "");
const when = (row: Enquiry) => span(row.held_from, row.held_to) || span(row.event_date, row.end_date) || "No date";
const short = (text: string) => (text.length > 60 ? `${text.slice(0, 60)}…` : text);

function formPage(app: AppContext, locale: string, kind: EnquiryKind, values: EnquiryValues, errors: EnquiryErrors): AppResponse {
  return visitorPage(
    app,
    locale,
    app.website.current().business.name,
    (ctx) => (
      <section className={`section eventenquiry eventenquiry-${kind} eventbox`}>
        <div className="wrap">
          <h1>{ctx.ui("apptFixTitle")}</h1>
          <div className="box narrow">
            <EventEnquiryForm ctx={ctx} kind={kind} values={values} errors={errors} dates={period(app)} />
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
  const done = redirect(`/event-enquiry/sent?lang=${locale}`);
  const limits = settings(app);
  const now = app.now();
  const visitor = digest(request.ip);

  // Every attempt is counted, so that invalid submissions cannot be repeated without end.
  const attempts = await hit(app.db, `event-try:${visitor}`, limits.perVisitor * 6, HOUR, now);
  if (!attempts.allowed) return busyPage(app, locale, attempts.retryAfter);

  // People do not see this field; only automatic form fillers complete it.
  if (request.form.get("company_url")) return done;

  const kind = offeredEnquiries(site).find((k) => k === request.form.get("kind"));
  if (!kind) throw new HttpError(400, "This website does not take that kind of enquiry");
  const event = kind === "event";

  const read = (name: string, max: number) => (request.form.get(name) ?? "").slice(0, max);
  const values: EnquiryValues = {
    name: read("name", 200),
    phone: read("phone", 40),
    email: read("email", 300),
    service: read("service", 250),
    date: read("date", 20),
    endDate: event ? read("endDate", 20) : "",
    place: event ? read("place", 300) : "",
    guests: event ? read("guests", 20) : "",
    details: (request.form.get("details") ?? "").replace(/\r\n/g, "\n").slice(0, MAX_ABOUT * 2),
    consent: read("consent", 5),
  };
  const errors: EnquiryErrors = {};
  const parsed = requestSchema.safeParse(values);
  if (!parsed.success) for (const issue of parsed.error.issues) errors[issue.path[0] as keyof EnquiryValues] = true;
  // Only what the business lists can be chosen.
  const chosen = values.service ? site.content.services.find((s) => s.id === values.service) : undefined;
  if (values.service && !chosen) errors.service = true;
  // A project needs a description; an event needs one unless a service says what it is about.
  if (!values.details.trim() && (!event || !chosen)) errors.details = true;
  const dates = period(app);
  const within = (date: string) => isDate(date) && date >= dates.min && date <= dates.max;
  if (event ? !within(values.date) : values.date && !within(values.date)) errors.date = true;
  if (values.endDate && !(isDate(values.endDate) && !errors.date && values.endDate >= values.date && values.endDate <= addDays(values.date, MAX_EVENT_DAYS))) errors.endDate = true;
  const guests = values.guests.trim();
  if (guests && !(/^\d{1,6}$/.test(guests) && Number(guests) >= 1 && Number(guests) <= MAX_GUESTS)) errors.guests = true;
  if (!parsed.success || Object.keys(errors).length) return formPage(app, locale, kind, values, errors);

  for (const [bucket, limit] of [[`event:${visitor}`, limits.perVisitor], ["event-all", limits.total]] as const) {
    const result = await hit(app.db, bucket, limit, HOUR, now);
    if (!result.allowed) return busyPage(app, locale, result.retryAfter);
  }
  const { name, phone, email, date, endDate, place, details } = parsed.data;
  const made = await app.db.run(
    "INSERT INTO event_enquiries (created_at, updated_at, kind, name, phone, email, service_id, service_name, event_date, end_date, place, guests, details, locale, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new')",
    now,
    now,
    kind,
    name,
    phone,
    email,
    chosen?.id ?? "",
    chosen ? pick(chosen.name, site.locales.default, site.locales.default) : "",
    date,
    endDate === date ? "" : endDate,
    place,
    Number(guests || 0),
    details,
    locale,
  );
  await messengerOf(app.modules)?.announce(app, "event-enquiries", "new", made.lastId);
  return done;
}

async function list(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const wanted = request.query.get("view");
  const status = STATUSES.find((s) => s === wanted);
  const upcoming = wanted === "upcoming";
  const view = upcoming ? "upcoming" : status;
  const page = Math.min(Math.max(Math.trunc(Number(request.query.get("page"))) || 1, 1), 100_000);
  const where = upcoming ? `WHERE ${TAKEN} AND held_to >= ?` : status ? "WHERE status = ?" : "";
  const params = upcoming ? [today(app)] : status ? [status] : [];
  const order = upcoming ? "held_from, id" : "id DESC";
  const total = (await app.db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM event_enquiries ${where}`, ...params))?.n ?? 0;
  const rows = await app.db.all<Enquiry>(`SELECT * FROM event_enquiries ${where} ORDER BY ${order} LIMIT ? OFFSET ?`, ...params, PAGE_SIZE, (page - 1) * PAGE_SIZE);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const address = (query: { view?: string; page?: string }) => {
    const text = new URLSearchParams(Object.entries(query).filter((e): e is [string, string] => !!e[1])).toString();
    return text ? `/admin/events?${text}` : "/admin/events";
  };
  return adminPage(app, request, {
    title: "Events and projects",
    main: (
      <>
        {request.query.has("deleted") ? <Notice kind="ok">The enquiry was deleted.</Notice> : null}
        <p className="actions">
          <a href={address({})} aria-current={view ? undefined : "page"}>
            All
          </a>
          {["upcoming", ...STATUSES].map((s) => (
            <a key={s} href={address({ view: s })} aria-current={view === s ? "page" : undefined}>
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
                  <th scope="col">About</th>
                  <th scope="col">Place</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className={r.status === "new" ? "new" : undefined}>
                    <td>{when(r)}</td>
                    <td>
                      <a href={`/admin/events/${r.id}`}>{r.name}</a>
                    </td>
                    <td>{r.phone}</td>
                    <td>{r.service_name || short(r.details)}</td>
                    <td>{r.place}</td>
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
            {page > 1 ? <a href={address({ view, page: String(page - 1) })}>Previous</a> : null}
            <span>
              Page {page} of {pages}
            </span>
            {page < pages ? <a href={address({ view, page: String(page + 1) })}>Next</a> : null}
          </p>
        ) : null}
      </>
    ),
  });
}

async function find(app: AppContext, id: number): Promise<Enquiry> {
  const row = await app.db.get<Enquiry>("SELECT * FROM event_enquiries WHERE id = ?", id);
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
  const event = row.kind === "event";
  const from = row.held_from || row.event_date;
  const to = row.held_from ? row.held_to : row.end_date || row.event_date;
  const others = from ? await app.db.all<Enquiry>(`SELECT * FROM event_enquiries WHERE ${TAKEN} AND held_from <= ? AND held_to >= ? AND id <> ? ORDER BY held_from, id LIMIT 100`, to, from, row.id) : [];
  const mayUpdate = roleMay(app.modules, session.user.role, "events.update");
  const service = site.content.services.find((s) => s.id === row.service_id);
  const about = service ? pick(service.name, row.locale, site.locales.default) : row.service_name;
  const taken = row.status === "held" || row.status === "booked";
  const opening = ui(row.locale, row.status === "held" ? "eventWaHeld" : row.status === "booked" ? "eventWaBooked" : "askWaReply");
  const message = `${opening} ${[about, taken ? span(row.held_from, row.held_to, row.locale) : ""].filter(Boolean).join(", ")} — ${site.business.name}`;
  return adminPage(app, request, {
    title: `${event ? "Event" : "Project"} enquiry from ${row.name}`,
    status: options.status,
    main: (
      <>
        <p>
          <a href="/admin/events">← All enquiries</a>
        </p>
        {options.error ? <Notice kind="error">{options.error}</Notice> : null}
        {request.query.has("saved") ? <Notice kind="ok">Saved. The visitor is not told automatically: call or send a message.</Notice> : null}
        <div className="panel">
          <dl>
            <Fact label="Status">
              <span className={`badge badge-${row.status}`}>{row.status}</span>
            </Fact>
            {row.held_from ? <Fact label={row.status === "held" ? "Held for" : "Booked for"}>{span(row.held_from, row.held_to)}</Fact> : null}
            <Fact label={event ? "Event date asked about" : "Needed by"}>{span(row.event_date, row.end_date) || "Not said"}</Fact>
            <Fact label="Service">{row.service_name || "Not chosen"}</Fact>
            {row.place ? <Fact label="Place">{row.place}</Fact> : null}
            {row.guests ? <Fact label="Guests">{row.guests}</Fact> : null}
            {row.details ? <Fact label="In their words">{row.details}</Fact> : null}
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
        <p>
          <a href={`https://wa.me/${digitsForWhatsApp(row.phone)}?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer">
            {taken ? "Open WhatsApp with a confirmation message" : "Open WhatsApp with a reply started"}
          </a>{" "}
          <span className="hint">Add price and terms yourself, check it and press send.</span>
        </p>
        {mayUpdate && CAN_DATE.includes(row.status) ? (
          <form method="post" action={`/admin/events/${row.id}/dates`} className="panel narrow">
            <Csrf token={session.csrf} />
            <label>
              {event ? "First day" : "Day agreed"}
              <input type="date" name="from" required min={today(app)} defaultValue={from < today(app) ? "" : from} />
            </label>
            {event ? (
              <label>
                Last day (only if more than one)
                <input type="date" name="to" min={today(app)} defaultValue={to !== from && to >= today(app) ? to : ""} />
              </label>
            ) : null}
            <div className="actions">
              {event && row.status !== "booked" ? (
                <button type="submit" name="as" value="held" className="quiet">
                  {row.status === "held" ? "Change the held days" : "Hold the date"}
                </button>
              ) : null}
              <button type="submit" name="as" value="booked">
                {row.status === "booked" ? "Change the booked days" : "Mark as booked"}
              </button>
            </div>
          </form>
        ) : null}
        {mayUpdate ? (
          <form method="post" action={`/admin/events/${row.id}/status`} className="actions">
            <Csrf token={session.csrf} />
            {NEXT[row.status].map((s) => (
              <button key={s} type="submit" name="status" value={s} className="quiet">
                {row.status === "held" && s === "replied" ? "Release the date" : BUTTONS[s]}
              </button>
            ))}
          </form>
        ) : null}
        {mayUpdate ? (
          <form method="post" action={`/admin/events/${row.id}/note`} className="panel">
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
        {from ? (
          <>
            <h2>Also held or booked on {span(from, to)}</h2>
            {others.length ? (
              <ul>
                {others.map((o) => (
                  <li key={o.id}>
                    {span(o.held_from, o.held_to)} — <a href={`/admin/events/${o.id}`}>{o.name}</a> ({o.status})
                  </li>
                ))}
              </ul>
            ) : (
              <p className="hint">Nothing else is held or booked then.</p>
            )}
          </>
        ) : null}
        {roleMay(app.modules, session.user.role, "events.delete") ? (
          <form method="post" action={`/admin/events/${row.id}/delete`} className="panel narrow">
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

async function setDays(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const row = await find(app, request.id);
  const as = request.form.get("as");
  // Only events are held, and a booking does not slip back to being merely held.
  const allowed = as === "booked" || (as === "held" && row.kind === "event" && row.status !== "booked");
  if (!CAN_DATE.includes(row.status) || !allowed) throw new HttpError(409, "This enquiry has changed in the meantime. Open it again.");
  const from = request.form.get("from") ?? "";
  const to = (row.kind === "event" && request.form.get("to")) || from;
  if (!isDate(from) || from < today(app)) return show(request, app, { status: 400, error: "Choose a first day from today onwards." });
  if (!isDate(to) || to < from || to > addDays(from, MAX_EVENT_DAYS)) return show(request, app, { status: 400, error: `The last day must follow the first, at most ${MAX_EVENT_DAYS} days later.` });
  await app.db.run("UPDATE event_enquiries SET status = ?, held_from = ?, held_to = ?, updated_at = ? WHERE id = ?", as as string, from, to, app.now(), row.id);
  await audit(app.db, request.session!.user.id, `event-enquiry.${as}`, `${row.id} ${from} ${to}`, app.now());
  return redirect(`/admin/events/${row.id}?saved=1`);
}

async function note(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const row = await find(app, request.id);
  const parsed = staffNote.safeParse((request.form.get("note") ?? "").replace(/\r\n/g, "\n"));
  if (!parsed.success) return show(request, app, { status: 400, error: "The note can be up to 2000 characters of plain text." });
  await app.db.run("UPDATE event_enquiries SET staff_note = ?, updated_at = ? WHERE id = ?", parsed.data, app.now(), row.id);
  // The note itself stays out of the activity log.
  await audit(app.db, request.session!.user.id, "event-enquiry.note", String(row.id), app.now());
  return redirect(`/admin/events/${row.id}?saved=1`);
}

async function change(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const row = await find(app, request.id);
  const status = NEXT[row.status].find((s) => s === request.form.get("status"));
  if (!status) throw new HttpError(409, "This enquiry has changed in the meantime. Open it again.");
  // Days that are no longer held or booked are given up; a finished or cancelled booking keeps them on record.
  const release = status === "new" || status === "replied" || status === "closed" ? ", held_from = '', held_to = ''" : "";
  await app.db.run(`UPDATE event_enquiries SET status = ?, updated_at = ?${release} WHERE id = ?`, status, app.now(), row.id);
  await audit(app.db, request.session!.user.id, "event-enquiry.status", `${row.id} ${status}`, app.now());
  return redirect(`/admin/events/${row.id}?saved=1`);
}

export const eventEnquiries: ServerModule = {
  id: "event-enquiries",
  version: "1.0.0",
  tables: ["event_enquiries"],
  permissions: [
    { id: "events.read", description: "See event and project enquiries", roles: ["owner", "manager", "employee"] },
    { id: "events.update", description: "Reply, hold or book days and keep notes", roles: ["owner", "manager", "employee"] },
    { id: "events.delete", description: "Delete event and project enquiries permanently", roles: ["owner"] },
  ],
  envVars: [
    { name: "EVENT_ENQUIRY_LIMIT_PER_HOUR", description: "Most event or project enquiries accepted from one network address in an hour.", default: "5", requiredInProduction: false, secret: false },
    { name: "EVENT_ENQUIRY_TOTAL_PER_HOUR", description: "Most event or project enquiries accepted from everyone in an hour (protects the disk).", default: "200", requiredInProduction: false, secret: false },
    { name: "EVENT_ENQUIRY_MAX_DAYS_AHEAD", description: "How many days ahead a visitor may ask about.", default: "730", requiredInProduction: false, secret: false },
    { name: "DISPLAY_TIME_ZONE", description: "Time zone used to show dates in the admin area.", default: "Asia/Kolkata", requiredInProduction: false, secret: false },
  ],
  migrations: ["0001_event_enquiries.sql"],
  migrationsDir: new URL("./migrations/", import.meta.url),
  adminLinks: [{ path: "/admin/events", label: "Events and projects", permission: "events.read" }],
  ...requestParts({ table: "event_enquiries", label: "New event or project enquiry from the website", path: "/admin/events", done: ["completed", "cancelled", "closed"] }),
  async maintain(app) {
    period(app);
    formatMoment(app, app.now());
  },
  routes: [
    { method: "POST", path: "/event-enquiry", access: PUBLIC, csrf: "origin", description: "Receive an event or project enquiry", handler: receive },
    {
      method: "GET",
      path: "/event-enquiry/sent",
      access: PUBLIC,
      csrf: "none",
      description: "Thank-you page",
      handler(request, app) {
        const locale = request.query.get("lang") ?? "";
        return visitorPage(app, locale, app.website.current().business.name, (ctx) => (
          <section className="section">
            <div className="wrap">
              <h1>{ctx.ui("apptSentTitle")}</h1>
              <p className="lead">{ctx.ui("eventSent")}</p>
              <a className="btn btn-solid" href={ctx.pathUrl(ctx.locale === ctx.site.locales.default ? "" : `${ctx.locale}/`) || "/"}>
                {ctx.ui("backHome")}
              </a>
            </div>
          </section>
        ));
      },
    },
    { method: "GET", path: "/admin/events", access: "events.read", csrf: "none", description: "List of event and project enquiries", handler: list },
    { method: "GET", path: "/admin/events/:id", access: "events.read", csrf: "none", description: "One enquiry", handler: (request, app) => show(request, app) },
    { method: "POST", path: "/admin/events/:id/dates", access: "events.update", csrf: "session", description: "Hold or book the days", handler: setDays },
    { method: "POST", path: "/admin/events/:id/note", access: "events.update", csrf: "session", description: "Save the private note", handler: note },
    { method: "POST", path: "/admin/events/:id/status", access: "events.update", csrf: "session", description: "Mark replied, release, complete, cancel, close or reopen", handler: change },
    {
      method: "POST",
      path: "/admin/events/:id/delete",
      access: "events.delete",
      csrf: "session",
      description: "Delete an enquiry",
      async handler(request, app) {
        if (request.form.get("confirm") !== "yes") throw new HttpError(400, "Tick the box to confirm the deletion");
        await find(app, request.id);
        await app.db.run("DELETE FROM event_enquiries WHERE id = ?", request.id);
        await audit(app.db, request.session!.user.id, "event-enquiry.deleted", String(request.id), app.now());
        return redirect("/admin/events?deleted=1");
      },
    },
  ],
};
