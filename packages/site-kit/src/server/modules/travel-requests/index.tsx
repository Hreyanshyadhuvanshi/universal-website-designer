/**
 * Booking, trip and ride requests: a visitor asks for dates, staff confirm or decline.
 * Free rooms, seats and vehicles are not counted, no fare is calculated, nothing is
 * confirmed automatically and nothing is paid. No identity documents are collected.
 */
import { z } from "zod";
import { digitsForWhatsApp } from "../../../context";
import { ui } from "../../../i18n";
import { emailSchema, phoneSchema } from "../../../schema";
import { LIMITS, MAX_NIGHTS, TRAVEL_KINDS, travelChoices, type TravelErrors, TravelForm, type TravelKind, travelKinds, type TravelValues } from "../../../sections/travelrequest";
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
const KIND_NAMES: Record<TravelKind, string> = { stay: "Stay", tour: "Trip", ride: "Ride" };
const CHOICE_NAMES: Record<TravelKind, string> = { stay: "Room", tour: "Package", ride: "Car" };

interface TravelRequest {
  id: number;
  created_at: number;
  updated_at: number;
  kind: TravelKind;
  name: string;
  phone: string;
  email: string;
  choice: string;
  start_date: string;
  end_date: string;
  start_time: string;
  people: number;
  children: number;
  rooms: number;
  from_place: string;
  to_place: string;
  note: string;
  confirmed_date: string;
  confirmed_end: string;
  confirmed_time: string;
  locale: string;
  status: Status;
}

const lines = (max: number) => z.string().trim().max(max).refine(noControls);
const count = (min: number, max: number) => z.string().trim().regex(/^\d{1,3}$/).transform(Number).pipe(z.number().min(min).max(max));
/** A field the kind does not have: whatever was sent is dropped. */
const none = z.string().transform(() => "");
const zero = z.string().transform(() => 0);
const common = {
  name: oneLine(100).pipe(z.string().min(1)),
  phone: z.string().trim().min(1).pipe(phoneSchema),
  email: z.string().trim().max(254).pipe(emailSchema),
  choice: oneLine(1000),
  date: z.string(),
  endDate: z.string(),
  consent: z.literal("yes"),
};
const SCHEMAS = {
  stay: z.object({ ...common, time: none, people: count(1, LIMITS.stay.people), children: count(0, LIMITS.stay.children), rooms: count(1, LIMITS.stay.rooms), from: none, to: none, note: lines(500) }),
  tour: z.object({ ...common, time: none, people: count(1, LIMITS.tour.people), children: zero, rooms: zero, from: oneLine(100), to: none, note: lines(1000) }),
  ride: z.object({ ...common, time: z.string().refine(isTime), people: count(1, LIMITS.ride.people), children: zero, rooms: zero, from: oneLine(200).pipe(z.string().min(1)), to: oneLine(200).pipe(z.string().min(1)), note: lines(500) }),
};

function settings(app: AppContext) {
  return {
    perVisitor: envNumber(app.config, "TRAVEL_REQUEST_LIMIT_PER_HOUR", 1, 1000),
    total: envNumber(app.config, "TRAVEL_REQUEST_TOTAL_PER_HOUR", 1, 100_000),
    daysAhead: envNumber(app.config, "TRAVEL_REQUEST_MAX_DAYS_AHEAD", 1, 730),
  };
}

const period = (app: AppContext) => ({ min: today(app), max: addDays(today(app), settings(app).daysAhead) });

/** Whether the second date fits the first: a stay needs a later check-out; a return is optional. */
function endFits(kind: TravelKind, start: string, end: string): boolean {
  if (kind === "stay") return isDate(end) && end > start && end <= addDays(start, MAX_NIGHTS);
  return end === "" || (isDate(end) && end >= start);
}

/** The dates that count now: the confirmed ones, otherwise those asked for. */
function current(row: TravelRequest) {
  return row.confirmed_date ? { start: row.confirmed_date, end: row.confirmed_end, time: row.confirmed_time } : { start: row.start_date, end: row.end_date, time: row.start_time };
}

function span(dates: { start: string; end: string; time: string }, locale = "en"): string {
  const first = dates.time ? `${formatDay(dates.start, locale)}, ${dates.time}` : formatDay(dates.start, locale);
  return dates.end ? `${first} – ${formatDay(dates.end, locale)}` : first;
}

const many = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;

function party(row: TravelRequest): string {
  if (row.kind !== "stay") return many(row.people, row.kind === "ride" ? "passenger" : "traveller");
  return [many(row.people, "adult"), row.children ? many(row.children, "child", "children") : "", many(row.rooms, "room")].filter(Boolean).join(", ");
}

function formPage(app: AppContext, locale: string, kind: TravelKind, values: TravelValues, errors: TravelErrors): AppResponse {
  return visitorPage(
    app,
    locale,
    app.website.current().business.name,
    (ctx) => (
      <section className={`section travelrequest travelrequest-${kind}`}>
        <div className="wrap">
          <h1>{ctx.ui("apptFixTitle")}</h1>
          <div className="box narrow">
            <TravelForm ctx={ctx} kind={kind} values={values} errors={errors} dates={period(app)} />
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
  const kind = travelKinds(site).find((k) => k === request.form.get("kind"));
  if (!kind) throw new HttpError(400, "This website does not take that kind of request");
  const done = redirect(`/travel-request/sent?lang=${locale}`);
  const limits = settings(app);
  const now = app.now();
  const visitor = digest(request.ip);

  // Every attempt is counted, so that invalid submissions cannot be repeated without end.
  const attempts = await hit(app.db, `travel-try:${visitor}`, limits.perVisitor * 6, HOUR, now);
  if (!attempts.allowed) return busyPage(app, locale, attempts.retryAfter);

  // People do not see this field; only automatic form fillers complete it.
  if (request.form.get("company_url")) return done;

  const read = (name: string, max: number) => (request.form.get(name) ?? "").slice(0, max);
  const values: TravelValues = {
    name: read("name", 200),
    phone: read("phone", 40),
    email: read("email", 300),
    choice: read("choice", 1200),
    date: read("date", 20),
    endDate: read("endDate", 20),
    time: read("time", 20),
    people: read("people", 10),
    children: read("children", 10),
    rooms: read("rooms", 10),
    from: read("from", 400),
    to: read("to", 400),
    note: (request.form.get("note") ?? "").replace(/\r\n/g, "\n").slice(0, 2000),
    consent: read("consent", 5),
  };
  const errors: TravelErrors = {};
  const parsed = SCHEMAS[kind].safeParse(values);
  if (!parsed.success) for (const issue of parsed.error.issues) errors[issue.path[0] as keyof TravelValues] = true;
  // Only what the website itself offers can be chosen.
  if (values.choice && !travelChoices(site).some((c) => c.value === values.choice)) errors.choice = true;
  const dates = period(app);
  if (!isDate(values.date) || values.date < dates.min || values.date > dates.max) errors.date = true;
  else if (!endFits(kind, values.date, values.endDate)) errors.endDate = true;
  if (!parsed.success || Object.keys(errors).length) return formPage(app, locale, kind, values, errors);

  for (const [bucket, limit] of [[`travel:${visitor}`, limits.perVisitor], ["travel-all", limits.total]] as const) {
    const result = await hit(app.db, bucket, limit, HOUR, now);
    if (!result.allowed) return busyPage(app, locale, result.retryAfter);
  }
  const { name, phone, email, choice, date, endDate, time, people, children, rooms, from, to, note } = parsed.data;
  const made = await app.db.run(
    "INSERT INTO travel_requests (created_at, updated_at, kind, name, phone, email, choice, start_date, end_date, start_time, people, children, rooms, from_place, to_place, note, locale, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new')",
    now,
    now,
    kind,
    name,
    phone,
    email,
    choice,
    date,
    endDate,
    time,
    people,
    children,
    rooms,
    from,
    to,
    note,
    locale,
  );
  await messengerOf(app.modules)?.announce(app, "travel-requests", "new", made.lastId);
  return done;
}

async function list(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const asked = request.query.get("view");
  const status = STATUSES.find((s) => s === asked);
  const upcoming = asked === "upcoming";
  const view = upcoming ? "upcoming" : status;
  const kind = TRAVEL_KINDS.find((k) => k === request.query.get("kind"));
  const page = Math.min(Math.max(Math.trunc(Number(request.query.get("page"))) || 1, 1), 100_000);
  // A stay or trip that has started but not ended is still upcoming.
  const filters = [upcoming ? "status = 'confirmed' AND MAX(confirmed_date, confirmed_end) >= ?" : status ? "status = ?" : "", kind ? "kind = ?" : ""].filter(Boolean);
  const where = filters.length ? `WHERE ${filters.join(" AND ")}` : "";
  const params = [...(upcoming ? [today(app)] : status ? [status] : []), ...(kind ? [kind] : [])];
  const order = upcoming ? "confirmed_date, confirmed_time, id" : "id DESC";
  const total = (await app.db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM travel_requests ${where}`, ...params))?.n ?? 0;
  const rows = await app.db.all<TravelRequest>(`SELECT * FROM travel_requests ${where} ORDER BY ${order} LIMIT ? OFFSET ?`, ...params, PAGE_SIZE, (page - 1) * PAGE_SIZE);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const address = (query: { view?: string; kind?: string; page?: string }) => {
    const text = new URLSearchParams(Object.entries(query).filter((e): e is [string, string] => !!e[1])).toString();
    return text ? `/admin/bookings?${text}` : "/admin/bookings";
  };
  const kinds = travelKinds(app.website.current());
  return adminPage(app, request, {
    title: "Booking requests",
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
              All kinds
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
                  <th scope="col">Dates</th>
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
                    <td>{span(current(r))}</td>
                    <td>{KIND_NAMES[r.kind]}</td>
                    <td>
                      <a href={`/admin/bookings/${r.id}`}>{r.name}</a>
                    </td>
                    <td>{r.phone}</td>
                    <td>{[r.choice, party(r)].filter(Boolean).join(" · ")}</td>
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

async function find(app: AppContext, id: number): Promise<TravelRequest> {
  const row = await app.db.get<TravelRequest>("SELECT * FROM travel_requests WHERE id = ?", id);
  if (!row) throw new HttpError(404, "That request does not exist");
  return row;
}

/**
 * Other confirmed requests of the same kind that share days with this one. A stay leaves
 * its check-out day free, so one that ends where another begins does not overlap.
 */
function overlapping(app: AppContext, row: TravelRequest, dates: { start: string; end: string }) {
  const end = dates.end || dates.start;
  const where =
    row.kind === "stay"
      ? "confirmed_date < ? AND confirmed_end > ?"
      : "confirmed_date <= ? AND MAX(confirmed_date, confirmed_end) >= ?";
  return app.db.all<TravelRequest>(`SELECT * FROM travel_requests WHERE status = 'confirmed' AND kind = ? AND ${where} AND id <> ? ORDER BY confirmed_date, confirmed_time, id LIMIT 100`, row.kind, end, dates.start, row.id);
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
  const dates = current(row);
  const others = await overlapping(app, row, dates);
  const mayUpdate = roleMay(app.modules, session.user.role, "travel.update");
  const business = app.website.current().business.name;
  const message = row.status === "confirmed" ? `${ui(row.locale, "travelWaConfirm")} ${[row.choice, span(dates, row.locale)].filter(Boolean).join(", ")} — ${business}` : "";
  const past = dates.start < today(app);
  return adminPage(app, request, {
    title: `${KIND_NAMES[row.kind]} request from ${row.name}`,
    status: options.status,
    main: (
      <>
        <p>
          <a href="/admin/bookings">← All requests</a>
        </p>
        {options.error ? <Notice kind="error">{options.error}</Notice> : null}
        {request.query.has("saved") ? <Notice kind="ok">Saved. The visitor is not told automatically: call or send a message.</Notice> : null}
        <div className="panel">
          <dl>
            <Fact label="Status">
              <span className={`badge badge-${row.status}`}>{row.status}</span>
            </Fact>
            {row.confirmed_date ? <Fact label="Confirmed for">{span(dates)}</Fact> : null}
            <Fact label="Asked for">{span({ start: row.start_date, end: row.end_date, time: row.start_time })}</Fact>
            {row.choice ? <Fact label={CHOICE_NAMES[row.kind]}>{row.choice}</Fact> : null}
            <Fact label="Party">{party(row)}</Fact>
            {row.from_place ? <Fact label={row.kind === "ride" ? "Pick-up" : "Travelling from"}>{row.from_place}</Fact> : null}
            {row.to_place ? <Fact label="Drop">{row.to_place}</Fact> : null}
            {row.note ? <Fact label="Note">{row.note}</Fact> : null}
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
            <span className="hint">Add the price and your terms, check it and press send yourself.</span>
          </p>
        ) : null}
        {mayUpdate && CAN_CONFIRM.includes(row.status) ? (
          <form method="post" action={`/admin/bookings/${row.id}/confirm`} className="panel narrow">
            <Csrf token={session.csrf} />
            <label>
              {row.kind === "stay" ? "Check-in" : "Date"}
              <input type="date" name="date" required min={today(app)} defaultValue={past ? "" : dates.start} />
            </label>
            <label>
              {row.kind === "stay" ? "Check-out" : "Return date (optional)"}
              <input type="date" name="endDate" required={row.kind === "stay"} min={today(app)} defaultValue={past ? "" : dates.end} />
            </label>
            {row.kind === "ride" ? (
              <label>
                Pick-up time
                <input type="time" name="time" required defaultValue={dates.time} />
              </label>
            ) : null}
            <button type="submit">{row.status === "confirmed" ? "Change dates" : "Confirm request"}</button>
          </form>
        ) : null}
        <h2>Also confirmed for these days</h2>
        {others.length ? (
          <ul>
            {others.map((o) => (
              <li key={o.id}>
                {span(current(o))} — <a href={`/admin/bookings/${o.id}`}>{o.name}</a>, {[o.choice, party(o)].filter(Boolean).join(" · ")}
              </li>
            ))}
          </ul>
        ) : (
          <p className="hint">Nothing else of this kind is confirmed for these days.</p>
        )}
        <p className="hint">Free rooms, seats and vehicles are not counted by the website.</p>
        {mayUpdate ? (
          <form method="post" action={`/admin/bookings/${row.id}/status`} className="actions">
            <Csrf token={session.csrf} />
            {NEXT[row.status].map((s) => (
              <button key={s} type="submit" name="status" value={s} className="quiet">
                {BUTTONS[s]}
              </button>
            ))}
          </form>
        ) : null}
        {roleMay(app.modules, session.user.role, "travel.delete") ? (
          <form method="post" action={`/admin/bookings/${row.id}/delete`} className="panel narrow">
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
  const endDate = request.form.get("endDate") ?? "";
  const time = row.kind === "ride" ? (request.form.get("time") ?? "") : "";
  if (!isDate(date) || date < today(app)) return show(request, app, { status: 400, error: "Choose a date from today onwards." });
  if (!endFits(row.kind, date, endDate)) return show(request, app, { status: 400, error: row.kind === "stay" ? `Choose a check-out date after the check-in date (up to ${MAX_NIGHTS} nights).` : "The return date cannot be before the first date." });
  if (row.kind === "ride" && !isTime(time)) return show(request, app, { status: 400, error: "Choose a pick-up time." });
  await app.db.run("UPDATE travel_requests SET status = 'confirmed', confirmed_date = ?, confirmed_end = ?, confirmed_time = ?, updated_at = ? WHERE id = ?", date, endDate, time, app.now(), row.id);
  await audit(app.db, request.session!.user.id, "travel-request.confirmed", `${row.id} ${date} ${endDate} ${time}`.trim(), app.now());
  return redirect(`/admin/bookings/${row.id}?saved=1`);
}

async function change(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const row = await find(app, request.id);
  const status = NEXT[row.status].find((s) => s === request.form.get("status"));
  if (!status) throw new HttpError(409, "This request has changed in the meantime. Open it again.");
  const clear = status === "new" || status === "declined" ? ", confirmed_date = '', confirmed_end = '', confirmed_time = ''" : "";
  await app.db.run(`UPDATE travel_requests SET status = ?, updated_at = ?${clear} WHERE id = ?`, status, app.now(), row.id);
  await audit(app.db, request.session!.user.id, "travel-request.status", `${row.id} ${status}`, app.now());
  return redirect(`/admin/bookings/${row.id}?saved=1`);
}

export const travelRequests: ServerModule = {
  id: "travel-requests",
  version: "1.0.0",
  tables: ["travel_requests"],
  permissions: [
    { id: "travel.read", description: "See booking, trip and ride requests", roles: ["owner", "manager", "employee"] },
    { id: "travel.update", description: "Confirm, decline, complete or cancel booking requests", roles: ["owner", "manager", "employee"] },
    { id: "travel.delete", description: "Delete booking requests permanently", roles: ["owner"] },
  ],
  envVars: [
    { name: "TRAVEL_REQUEST_LIMIT_PER_HOUR", description: "Most booking requests accepted from one network address in an hour.", default: "5", requiredInProduction: false, secret: false },
    { name: "TRAVEL_REQUEST_TOTAL_PER_HOUR", description: "Most booking requests accepted from everyone in an hour (protects the disk).", default: "200", requiredInProduction: false, secret: false },
    { name: "TRAVEL_REQUEST_MAX_DAYS_AHEAD", description: "How many days ahead a visitor may ask for.", default: "365", requiredInProduction: false, secret: false },
    { name: "DISPLAY_TIME_ZONE", description: "Time zone used to show dates in the admin area.", default: "Asia/Kolkata", requiredInProduction: false, secret: false },
  ],
  migrations: ["0001_travel_requests.sql"],
  migrationsDir: new URL("./migrations/", import.meta.url),
  adminLinks: [{ path: "/admin/bookings", label: "Bookings", permission: "travel.read" }],
  ...requestParts({ table: "travel_requests", label: "New booking request from the website", path: "/admin/bookings", done: ["declined", "completed", "cancelled"] }),
  async maintain(app) {
    period(app);
    formatMoment(app, app.now());
  },
  routes: [
    { method: "POST", path: "/travel-request", access: PUBLIC, csrf: "origin", description: "Receive a booking, trip or ride request", handler: receive },
    {
      method: "GET",
      path: "/travel-request/sent",
      access: PUBLIC,
      csrf: "none",
      description: "Thank-you page",
      handler(request, app) {
        const locale = request.query.get("lang") ?? "";
        return visitorPage(app, locale, app.website.current().business.name, (ctx) => (
          <section className="section">
            <div className="wrap">
              <h1>{ctx.ui("apptSentTitle")}</h1>
              <p className="lead">{ctx.ui("travelSent")}</p>
              <a className="btn btn-solid" href={ctx.pathUrl(ctx.locale === ctx.site.locales.default ? "" : `${ctx.locale}/`) || "/"}>
                {ctx.ui("backHome")}
              </a>
            </div>
          </section>
        ));
      },
    },
    { method: "GET", path: "/admin/bookings", access: "travel.read", csrf: "none", description: "List of booking requests", handler: list },
    { method: "GET", path: "/admin/bookings/:id", access: "travel.read", csrf: "none", description: "One request", handler: (request, app) => show(request, app) },
    { method: "POST", path: "/admin/bookings/:id/confirm", access: "travel.update", csrf: "session", description: "Confirm the dates", handler: confirm },
    { method: "POST", path: "/admin/bookings/:id/status", access: "travel.update", csrf: "session", description: "Decline, complete, cancel or reopen", handler: change },
    {
      method: "POST",
      path: "/admin/bookings/:id/delete",
      access: "travel.delete",
      csrf: "session",
      description: "Delete a request",
      async handler(request, app) {
        if (request.form.get("confirm") !== "yes") throw new HttpError(400, "Tick the box to confirm the deletion");
        await find(app, request.id);
        await app.db.run("DELETE FROM travel_requests WHERE id = ?", request.id);
        await audit(app.db, request.session!.user.id, "travel-request.deleted", String(request.id), app.now());
        return redirect("/admin/bookings?deleted=1");
      },
    },
  ],
};
