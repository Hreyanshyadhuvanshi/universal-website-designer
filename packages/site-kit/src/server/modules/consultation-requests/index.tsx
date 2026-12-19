/**
 * Consultation requests: a visitor asks for a day, staff confirm a time, decline, mark it done
 * or cancel, and keep a private note. Nothing is confirmed automatically, nothing is paid, and
 * no documents or identity numbers are collected.
 */
import { z } from "zod";
import { digitsForWhatsApp } from "../../../context";
import { pick, ui } from "../../../i18n";
import { emailSchema, phoneSchema, type Service, type SiteConfig } from "../../../schema";
import { CONSULT_TIME_LABELS, CONSULT_TIMES, ConsultationForm, type ConsultErrors, type ConsultTime, type ConsultValues, MAX_MATTER, MEETING_LABELS, MEETINGS } from "../../../sections/consultation";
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
const BUTTONS: Record<Status, string> = { new: "Reopen", confirmed: "Confirm", declined: "Decline", completed: "Mark as done", cancelled: "Cancel consultation" };
const CAN_CONFIRM: Status[] = ["new", "confirmed"];

interface Consultation {
  id: number;
  created_at: number;
  updated_at: number;
  name: string;
  phone: string;
  email: string;
  organisation: string;
  service_id: string;
  service_name: string;
  meeting: (typeof MEETINGS)[number];
  preferred_date: string;
  preferred_time: ConsultTime;
  matter: string;
  confirmed_date: string;
  confirmed_time: string;
  staff_note: string;
  locale: string;
  status: Status;
}

const requestSchema = z.object({
  name: oneLine(100).pipe(z.string().min(1)),
  phone: z.string().trim().min(1).pipe(phoneSchema),
  email: z.string().trim().max(254).pipe(emailSchema),
  organisation: oneLine(100),
  service: oneLine(200),
  meeting: z.enum(MEETINGS),
  date: z.string(),
  time: z.enum(CONSULT_TIMES),
  matter: z.string().trim().max(MAX_MATTER).refine(noControls),
  consent: z.literal("yes"),
});
const staffNote = z.string().trim().max(2000).refine(noControls);

const partOfDay = (time: ConsultTime) => ui("en", CONSULT_TIME_LABELS[time]);
const meetingName = (meeting: Consultation["meeting"]) => (meeting ? ui("en", MEETING_LABELS[meeting]) : "No preference");

function settings(app: AppContext) {
  return {
    perVisitor: envNumber(app.config, "CONSULTATION_REQUEST_LIMIT_PER_HOUR", 1, 1000),
    total: envNumber(app.config, "CONSULTATION_REQUEST_TOTAL_PER_HOUR", 1, 100_000),
    daysAhead: envNumber(app.config, "CONSULTATION_REQUEST_MAX_DAYS_AHEAD", 1, 730),
  };
}

const period = (app: AppContext) => ({ min: today(app), max: addDays(today(app), settings(app).daysAhead) });

const asked = (row: Consultation) => `${formatDay(row.preferred_date)}, ${partOfDay(row.preferred_time)}`;
const when = (row: Consultation) => (row.confirmed_date ? `${formatDay(row.confirmed_date)}, ${row.confirmed_time}` : asked(row));

const inLanguage = (site: SiteConfig, value: Service["name"], locale: string) => pick(value, locale, site.locales.default);
const lines = (text: string) => text.split("\n").map((l) => l.trim()).filter(Boolean);

function formPage(app: AppContext, locale: string, values: ConsultValues, errors: ConsultErrors, empty: boolean): AppResponse {
  return visitorPage(
    app,
    locale,
    app.website.current().business.name,
    (ctx) => (
      <section className="section consultation consultation-request consultbox">
        <div className="wrap">
          <h1>{ctx.ui("apptFixTitle")}</h1>
          <div className="box narrow">
            <ConsultationForm ctx={ctx} values={values} errors={errors} empty={empty} dates={period(app)} />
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
  const done = redirect(`/consultation-request/sent?lang=${locale}`);
  const limits = settings(app);
  const now = app.now();
  const visitor = digest(request.ip);

  // Every attempt is counted, so that invalid submissions cannot be repeated without end.
  const attempts = await hit(app.db, `consult-try:${visitor}`, limits.perVisitor * 6, HOUR, now);
  if (!attempts.allowed) return busyPage(app, locale, attempts.retryAfter);

  // People do not see this field; only automatic form fillers complete it.
  if (request.form.get("company_url")) return done;

  const read = (name: string, max: number) => (request.form.get(name) ?? "").slice(0, max);
  const values: ConsultValues = {
    name: read("name", 200),
    phone: read("phone", 40),
    email: read("email", 300),
    organisation: read("organisation", 200),
    service: read("service", 250),
    meeting: read("meeting", 20),
    date: read("date", 20),
    time: read("time", 20),
    matter: (request.form.get("matter") ?? "").replace(/\r\n/g, "\n").slice(0, MAX_MATTER * 2),
    consent: read("consent", 5),
  };
  const errors: ConsultErrors = {};
  const parsed = requestSchema.safeParse(values);
  if (!parsed.success) for (const issue of parsed.error.issues) errors[issue.path[0] as keyof ConsultValues] = true;
  // Only what the business lists can be chosen.
  const chosen = values.service ? site.content.services.find((s) => s.id === values.service) : undefined;
  if (values.service && !chosen) errors.service = true;
  // Without a service the office needs to be told what it is about.
  const empty = !values.service && !values.matter.trim();
  if (empty) errors.matter = true;
  const dates = period(app);
  if (!isDate(values.date) || values.date < dates.min || values.date > dates.max) errors.date = true;
  if (!parsed.success || Object.keys(errors).length) return formPage(app, locale, values, errors, empty);

  for (const [bucket, limit] of [[`consult:${visitor}`, limits.perVisitor], ["consult-all", limits.total]] as const) {
    const result = await hit(app.db, bucket, limit, HOUR, now);
    if (!result.allowed) return busyPage(app, locale, result.retryAfter);
  }
  const { name, phone, email, organisation, meeting, date, time, matter } = parsed.data;
  const made = await app.db.run(
    "INSERT INTO consultation_requests (created_at, updated_at, name, phone, email, organisation, service_id, service_name, meeting, preferred_date, preferred_time, matter, locale, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new')",
    now,
    now,
    name,
    phone,
    email,
    organisation,
    chosen?.id ?? "",
    chosen ? inLanguage(site, chosen.name, site.locales.default) : "",
    meeting,
    date,
    time,
    matter,
    locale,
  );
  await messengerOf(app.modules)?.announce(app, "consultation-requests", "new", made.lastId);
  return done;
}

/** What the table shows when no service was chosen: the start of what the visitor wrote. */
const subject = (row: Consultation) => row.service_name || (row.matter.length > 60 ? `${row.matter.slice(0, 60)}…` : row.matter);

async function list(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const wanted = request.query.get("view");
  const status = STATUSES.find((s) => s === wanted);
  const upcoming = wanted === "upcoming";
  const view = upcoming ? "upcoming" : status;
  const service = (request.query.get("service") ?? "").slice(0, 200);
  const page = Math.min(Math.max(Math.trunc(Number(request.query.get("page"))) || 1, 1), 100_000);
  const filters = [upcoming ? "status = 'confirmed' AND confirmed_date >= ?" : status ? "status = ?" : "", service ? "service_id = ?" : ""].filter(Boolean);
  const where = filters.length ? `WHERE ${filters.join(" AND ")}` : "";
  const params = [...(upcoming ? [today(app)] : status ? [status] : []), ...(service ? [service] : [])];
  const order = upcoming ? "confirmed_date, confirmed_time, id" : "id DESC";
  const total = (await app.db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM consultation_requests ${where}`, ...params))?.n ?? 0;
  const rows = await app.db.all<Consultation>(`SELECT * FROM consultation_requests ${where} ORDER BY ${order} LIMIT ? OFFSET ?`, ...params, PAGE_SIZE, (page - 1) * PAGE_SIZE);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const address = (query: { view?: string; service?: string; page?: string }) => {
    const text = new URLSearchParams(Object.entries(query).filter((e): e is [string, string] => !!e[1])).toString();
    return text ? `/admin/consultations?${text}` : "/admin/consultations";
  };
  return adminPage(app, request, {
    title: "Consultation requests",
    main: (
      <>
        {request.query.has("deleted") ? <Notice kind="ok">The request was deleted.</Notice> : null}
        <p className="actions">
          <a href={address({ service })} aria-current={view ? undefined : "page"}>
            All
          </a>
          {["upcoming", ...STATUSES].map((s) => (
            <a key={s} href={address({ view: s, service })} aria-current={view === s ? "page" : undefined}>
              {s}
            </a>
          ))}
          <span className="hint">{total} found</span>
        </p>
        {service ? (
          <p>
            Showing one service only. <a href={address({ view })}>Show all services</a>
          </p>
        ) : null}
        {rows.length ? (
          <div className="scroll inbox">
            <table>
              <thead>
                <tr>
                  <th scope="col">Consultation</th>
                  <th scope="col">Name</th>
                  <th scope="col">Phone</th>
                  <th scope="col">About</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className={r.status === "new" ? "new" : undefined}>
                    <td>{when(r)}</td>
                    <td>
                      <a href={`/admin/consultations/${r.id}`}>{r.name}</a>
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
          <p>No requests here.</p>
        )}
        {pages > 1 ? (
          <p className="actions">
            {page > 1 ? <a href={address({ view, service, page: String(page - 1) })}>Previous</a> : null}
            <span>
              Page {page} of {pages}
            </span>
            {page < pages ? <a href={address({ view, service, page: String(page + 1) })}>Next</a> : null}
          </p>
        ) : null}
      </>
    ),
  });
}

async function find(app: AppContext, id: number): Promise<Consultation> {
  const row = await app.db.get<Consultation>("SELECT * FROM consultation_requests WHERE id = ?", id);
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

/** The confirmation staff send themselves, in the visitor's language, with the listed papers. */
function confirmation(site: SiteConfig, row: Consultation): string {
  const service = site.content.services.find((s) => s.id === row.service_id);
  const name = service ? inLanguage(site, service.name, row.locale) : row.service_name;
  const papers = service ? lines(inLanguage(site, service.documents, row.locale)) : [];
  const first = `${ui(row.locale, "consultWaConfirm")} ${[name, `${formatDay(row.confirmed_date, row.locale)}, ${row.confirmed_time}`].filter(Boolean).join(", ")} — ${site.business.name}`;
  return papers.length ? [first, "", ui(row.locale, "consultWaBring"), ...papers.map((p) => `• ${p}`)].join("\n") : first;
}

async function show(request: AppRequest, app: AppContext, options: { status?: number; error?: string } = {}): Promise<AppResponse> {
  const row = await find(app, request.id);
  const session = request.session!;
  const site = app.website.current();
  const day = row.confirmed_date || row.preferred_date;
  const others = await app.db.all<Consultation>("SELECT * FROM consultation_requests WHERE status = 'confirmed' AND confirmed_date = ? AND id <> ? ORDER BY confirmed_time, id LIMIT 100", day, row.id);
  const mayUpdate = roleMay(app.modules, session.user.role, "consultations.update");
  const message = row.status === "confirmed" ? confirmation(site, row) : "";
  // The service may have been renamed or removed since the request arrived.
  const service = site.content.services.find((s) => s.id === row.service_id);
  const papers = service ? lines(inLanguage(site, service.documents, site.locales.default)) : [];
  return adminPage(app, request, {
    title: `Consultation request from ${row.name}`,
    status: options.status,
    main: (
      <>
        <p>
          <a href="/admin/consultations">← All requests</a>
        </p>
        {options.error ? <Notice kind="error">{options.error}</Notice> : null}
        {request.query.has("saved") ? <Notice kind="ok">Saved. The visitor is not told automatically: call or send a message.</Notice> : null}
        <div className="panel">
          <dl>
            <Fact label="Status">
              <span className={`badge badge-${row.status}`}>{row.status}</span>
            </Fact>
            {row.confirmed_date ? <Fact label="Confirmed for">{`${formatDay(row.confirmed_date)}, ${row.confirmed_time}`}</Fact> : null}
            <Fact label="Asked for">{asked(row)}</Fact>
            <Fact label="Service">
              {row.service_name || "Not chosen"}
              {row.service_id ? (
                <>
                  {" "}
                  {service ? "" : "(no longer listed)"} <a href={`/admin/consultations?service=${encodeURIComponent(row.service_id)}`}>All requests for it</a>
                </>
              ) : null}
            </Fact>
            <Fact label="Would like to talk">{meetingName(row.meeting)}</Fact>
            {row.matter ? <Fact label="About, in the visitor's words">{row.matter}</Fact> : null}
            {row.organisation ? <Fact label="Business or organisation">{row.organisation}</Fact> : null}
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
        {papers.length ? (
          <>
            <h2>Documents listed for this service</h2>
            <ul>
              {papers.map((paper) => (
                <li key={paper}>{paper}</li>
              ))}
            </ul>
          </>
        ) : null}
        {message ? (
          <p>
            <a href={`https://wa.me/${digitsForWhatsApp(row.phone)}?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer">
              Open WhatsApp with a confirmation message
            </a>{" "}
            <span className="hint">Check it, add the place or meeting link and press send yourself.</span>
          </p>
        ) : null}
        {mayUpdate && CAN_CONFIRM.includes(row.status) ? (
          <form method="post" action={`/admin/consultations/${row.id}/confirm`} className="panel narrow">
            <Csrf token={session.csrf} />
            <label>
              Consultation date
              <input type="date" name="date" required min={today(app)} defaultValue={day < today(app) ? "" : day} />
            </label>
            <label>
              Consultation time
              <input type="time" name="time" required defaultValue={row.confirmed_time} />
            </label>
            <button type="submit">{row.status === "confirmed" ? "Change time" : "Confirm consultation"}</button>
          </form>
        ) : null}
        {mayUpdate ? (
          <form method="post" action={`/admin/consultations/${row.id}/note`} className="panel">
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
        <h2>Also confirmed that day</h2>
        {others.length ? (
          <ul>
            {others.map((o) => (
              <li key={o.id}>
                {o.confirmed_time} — <a href={`/admin/consultations/${o.id}`}>{o.name}</a>
                {o.service_name ? `, ${o.service_name}` : ""}
              </li>
            ))}
          </ul>
        ) : (
          <p className="hint">No other consultation is confirmed for that day.</p>
        )}
        {mayUpdate ? (
          <form method="post" action={`/admin/consultations/${row.id}/status`} className="actions">
            <Csrf token={session.csrf} />
            {NEXT[row.status].map((s) => (
              <button key={s} type="submit" name="status" value={s} className="quiet">
                {BUTTONS[s]}
              </button>
            ))}
          </form>
        ) : null}
        {roleMay(app.modules, session.user.role, "consultations.delete") ? (
          <form method="post" action={`/admin/consultations/${row.id}/delete`} className="panel narrow">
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
  if (!isTime(time)) return show(request, app, { status: 400, error: "Choose a time." });
  await app.db.run("UPDATE consultation_requests SET status = 'confirmed', confirmed_date = ?, confirmed_time = ?, updated_at = ? WHERE id = ?", date, time, app.now(), row.id);
  await audit(app.db, request.session!.user.id, "consultation.confirmed", `${row.id} ${date} ${time}`, app.now());
  return redirect(`/admin/consultations/${row.id}?saved=1`);
}

async function note(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const row = await find(app, request.id);
  const parsed = staffNote.safeParse((request.form.get("note") ?? "").replace(/\r\n/g, "\n"));
  if (!parsed.success) return show(request, app, { status: 400, error: "The note can be up to 2000 characters of plain text." });
  await app.db.run("UPDATE consultation_requests SET staff_note = ?, updated_at = ? WHERE id = ?", parsed.data, app.now(), row.id);
  // The note itself stays out of the activity log.
  await audit(app.db, request.session!.user.id, "consultation.note", String(row.id), app.now());
  return redirect(`/admin/consultations/${row.id}?saved=1`);
}

async function change(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const row = await find(app, request.id);
  const status = NEXT[row.status].find((s) => s === request.form.get("status"));
  if (!status) throw new HttpError(409, "This request has changed in the meantime. Open it again.");
  const clear = status === "new" || status === "declined" ? ", confirmed_date = '', confirmed_time = ''" : "";
  await app.db.run(`UPDATE consultation_requests SET status = ?, updated_at = ?${clear} WHERE id = ?`, status, app.now(), row.id);
  await audit(app.db, request.session!.user.id, "consultation.status", `${row.id} ${status}`, app.now());
  return redirect(`/admin/consultations/${row.id}?saved=1`);
}

export const consultationRequests: ServerModule = {
  id: "consultation-requests",
  version: "1.0.0",
  tables: ["consultation_requests"],
  permissions: [
    { id: "consultations.read", description: "See consultation requests", roles: ["owner", "manager", "employee"] },
    { id: "consultations.update", description: "Confirm, decline, complete or cancel consultations and keep notes", roles: ["owner", "manager", "employee"] },
    { id: "consultations.delete", description: "Delete consultation requests permanently", roles: ["owner"] },
  ],
  envVars: [
    { name: "CONSULTATION_REQUEST_LIMIT_PER_HOUR", description: "Most consultation requests accepted from one network address in an hour.", default: "5", requiredInProduction: false, secret: false },
    { name: "CONSULTATION_REQUEST_TOTAL_PER_HOUR", description: "Most consultation requests accepted from everyone in an hour (protects the disk).", default: "200", requiredInProduction: false, secret: false },
    { name: "CONSULTATION_REQUEST_MAX_DAYS_AHEAD", description: "How many days ahead a visitor may ask for.", default: "90", requiredInProduction: false, secret: false },
    { name: "DISPLAY_TIME_ZONE", description: "Time zone used to show dates in the admin area.", default: "Asia/Kolkata", requiredInProduction: false, secret: false },
  ],
  migrations: ["0001_consultation_requests.sql"],
  migrationsDir: new URL("./migrations/", import.meta.url),
  adminLinks: [{ path: "/admin/consultations", label: "Consultations", permission: "consultations.read" }],
  ...requestParts({ table: "consultation_requests", label: "New consultation request from the website", path: "/admin/consultations", done: ["declined", "completed", "cancelled"] }),
  async maintain(app) {
    period(app);
    formatMoment(app, app.now());
  },
  routes: [
    { method: "POST", path: "/consultation-request", access: PUBLIC, csrf: "origin", description: "Receive a consultation request", handler: receive },
    {
      method: "GET",
      path: "/consultation-request/sent",
      access: PUBLIC,
      csrf: "none",
      description: "Thank-you page",
      handler(request, app) {
        const locale = request.query.get("lang") ?? "";
        return visitorPage(app, locale, app.website.current().business.name, (ctx) => (
          <section className="section">
            <div className="wrap">
              <h1>{ctx.ui("apptSentTitle")}</h1>
              <p className="lead">{ctx.ui("consultSent")}</p>
              <a className="btn btn-solid" href={ctx.pathUrl(ctx.locale === ctx.site.locales.default ? "" : `${ctx.locale}/`) || "/"}>
                {ctx.ui("backHome")}
              </a>
            </div>
          </section>
        ));
      },
    },
    { method: "GET", path: "/admin/consultations", access: "consultations.read", csrf: "none", description: "List of consultation requests", handler: list },
    { method: "GET", path: "/admin/consultations/:id", access: "consultations.read", csrf: "none", description: "One request", handler: (request, app) => show(request, app) },
    { method: "POST", path: "/admin/consultations/:id/confirm", access: "consultations.update", csrf: "session", description: "Confirm the consultation", handler: confirm },
    { method: "POST", path: "/admin/consultations/:id/note", access: "consultations.update", csrf: "session", description: "Save the private note", handler: note },
    { method: "POST", path: "/admin/consultations/:id/status", access: "consultations.update", csrf: "session", description: "Decline, complete, cancel or reopen", handler: change },
    {
      method: "POST",
      path: "/admin/consultations/:id/delete",
      access: "consultations.delete",
      csrf: "session",
      description: "Delete a request",
      async handler(request, app) {
        if (request.form.get("confirm") !== "yes") throw new HttpError(400, "Tick the box to confirm the deletion");
        await find(app, request.id);
        await app.db.run("DELETE FROM consultation_requests WHERE id = ?", request.id);
        await audit(app.db, request.session!.user.id, "consultation.deleted", String(request.id), app.now());
        return redirect("/admin/consultations?deleted=1");
      },
    },
  ],
};
