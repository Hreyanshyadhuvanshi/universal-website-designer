/** Staff screens: the list, the plan of a day, one booking, and adding a booking taken on the phone. */
import { z } from "zod";
import { digitsForWhatsApp } from "../../../context";
import { pick, ui } from "../../../i18n";
import { emailSchema, phoneSchema } from "../../../schema";
import { audit } from "../../accounts";
import type { AppContext } from "../../app";
import { messengerOf, payerOf, roleMay, type Route } from "../../contract";
import { addDays, formatMoney, formatMoment, isDate, oneLine } from "../../dates";
import { type AppRequest, type AppResponse, HttpError, redirect } from "../../http";
import { noControls } from "../../security";
import { adminPage, Csrf, Notice } from "../../views";
import { formatDate, formatTime, toClock, toMinutes, wallClock } from "./clock";
import { SOURCE } from "./notices";
import { payBefore } from "./paying";
import { channelsFor } from "./public";
import { clockNow, history, loadSetup, namer, OPEN, placeBooking, remember, setStatus, type Status, type TableRow, takeTable } from "./store";
import { closedOn, fitting, kindOf } from "./tables";

const PAGE_SIZE = 25;
const NEXT: Record<Status, [Status, string][]> = {
  pending: [["confirmed", "Confirm"], ["declined", "Decline"], ["cancelled", "Cancel"]],
  confirmed: [["completed", "Mark as arrived"], ["missed", "Did not come"], ["cancelled", "Cancel"]],
  completed: [["confirmed", "Back to confirmed"]],
  missed: [["confirmed", "Back to confirmed"]],
  declined: [["confirmed", "Restore and confirm"]],
  cancelled: [["confirmed", "Restore and confirm"]],
};
const WORDS: Record<Status, string> = { pending: "waiting", confirmed: "confirmed", completed: "arrived", missed: "did not come", declined: "declined", cancelled: "cancelled" };
const GONE: readonly Status[] = ["declined", "cancelled"];

const Badge = ({ status, pay = "" }: { status: Status; pay?: TableRow["pay"] }) => <span className={`badge badge-${status}`}>{pay === "due" && status === "pending" ? "waiting for payment" : WORDS[status]}</span>;
const span = (row: Pick<TableRow, "start" | "until">) => `${formatTime(row.start)} – ${formatTime(row.until)}`;

function Table({ rows }: { rows: TableRow[] }) {
  return (
    <div className="scroll inbox">
      <table>
        <thead>
          <tr>
            <th scope="col">Day and time</th>
            <th scope="col">Name</th>
            <th scope="col">Phone</th>
            <th scope="col">Guests</th>
            <th scope="col">Table</th>
            <th scope="col">Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className={r.status === "pending" && r.pay !== "due" ? "new" : undefined}>
              <td>{`${formatDate(r.date)}, ${formatTime(r.start)}`}</td>
              <td>
                <a href={`/admin/table-bookings/${r.id}`}>{r.name}</a>
              </td>
              <td>{r.phone}</td>
              <td>{r.guests}</td>
              <td>{r.table_name}</td>
              <td>
                <Badge status={r.status} pay={r.pay} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const Tabs = ({ current }: { current: string }) => (
  <p className="actions">
    <a href="/admin/table-bookings/day" aria-current={current === "day" ? "page" : undefined}>
      Plan of a day
    </a>
    {["upcoming", "waiting", "today", "past", "cancelled", "all"].map((v) => (
      <a key={v} href={`/admin/table-bookings?view=${v}`} aria-current={current === v ? "page" : undefined}>
        {v}
      </a>
    ))}
    <a href="/admin/table-bookings/new">Add a booking</a>
  </p>
);

async function list(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const today = clockNow(app).date;
  const open = "status IN ('pending', 'confirmed') AND date >= ?";
  const views: Record<string, [string, string[], string]> = {
    upcoming: [`WHERE ${open}`, [today], "date, start, id"],
    waiting: ["WHERE status = 'pending' AND date >= ?", [today], "date, start, id"],
    today: ["WHERE date = ? AND status NOT IN ('declined', 'cancelled')", [today], "start, id"],
    past: ["WHERE date < ?", [today], "date DESC, start DESC, id DESC"],
    cancelled: ["WHERE status IN ('declined', 'cancelled')", [], "date DESC, start DESC, id DESC"],
    all: ["", [], "id DESC"],
  };
  const asked = request.query.get("view") ?? "";
  const view = Object.hasOwn(views, asked) ? asked : "upcoming";
  const [where, params, order] = views[view] as [string, string[], string];
  const page = Math.min(Math.max(Math.trunc(Number(request.query.get("page"))) || 1, 1), 100_000);
  const total = (await app.db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM table_bookings ${where}`, ...params))?.n ?? 0;
  const rows = await app.db.all<TableRow>(`SELECT * FROM table_bookings ${where} ORDER BY ${order} LIMIT ? OFFSET ?`, ...params, PAGE_SIZE, (page - 1) * PAGE_SIZE);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  return adminPage(app, request, {
    title: "Table bookings",
    main: (
      <>
        {request.query.has("deleted") ? <Notice kind="ok">The booking was deleted.</Notice> : null}
        <Tabs current={view} />
        <p className="hint">{total} found</p>
        {rows.length ? <Table rows={rows} /> : <p>No bookings here.</p>}
        {pages > 1 ? (
          <p className="actions">
            {page > 1 ? <a href={`/admin/table-bookings?view=${view}&page=${page - 1}`}>Previous</a> : null}
            <span>
              Page {page} of {pages}
            </span>
            {page < pages ? <a href={`/admin/table-bookings?view=${view}&page=${page + 1}`}>Next</a> : null}
          </p>
        ) : null}
      </>
    ),
  });
}

/** One day: every booking in the order of arrival, with the tables and the guests expected. */
async function plan(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const { setup } = await loadSetup(app);
  const today = clockNow(app).date;
  const asked = request.query.get("date") ?? "";
  const date = isDate(asked) && asked > "2000" && asked < "2200" ? asked : today;
  const rows = await app.db.all<TableRow>("SELECT * FROM table_bookings WHERE date = ? AND status NOT IN ('declined', 'cancelled') ORDER BY start, id LIMIT 2000", date);
  const link = (day: string) => `/admin/table-bookings/day?date=${day}`;
  const closed = closedOn(setup, date);
  const guests = rows.reduce((sum, r) => sum + r.guests, 0);
  const tables = setup.tables.reduce((sum, k) => sum + k.count, 0);
  return adminPage(app, request, {
    title: formatDate(date),
    main: (
      <>
        <Tabs current="day" />
        <p className="actions">
          <a href={link(addDays(date, -1))}>← Earlier</a>
          <a href={link(today)}>Today</a>
          <a href={link(addDays(date, 1))}>Later →</a>
        </p>
        {closed ? <Notice kind="warn">Closed {closed.note}</Notice> : null}
        <p className="hint">{`Bookings: ${rows.length}. Guests expected: ${guests}. Tables in all: ${tables}.`}</p>
        {rows.length ? <Table rows={rows} /> : <p className="hint">Nobody has booked.</p>}
        {date >= today ? (
          <p>
            <a href={`/admin/table-bookings/new?date=${date}`}>Add a booking on this day</a>
          </p>
        ) : null}
      </>
    ),
  });
}

const staffSchema = z.object({
  name: oneLine(100).pipe(z.string().min(1)),
  phone: z.string().trim().min(1).pipe(phoneSchema),
  email: z.string().trim().max(254).pipe(emailSchema),
  guests: z.string().regex(/^\d{1,2}$/).transform(Number).pipe(z.number().min(1).max(50)),
  time: z.string().regex(/^\d{2}:\d{2}$/),
  note: oneLine(200),
});

async function newForm(request: AppRequest, app: AppContext, options: { status?: number; error?: string } = {}): Promise<AppResponse> {
  const { setup } = await loadSetup(app);
  const input = request.method === "POST" ? request.form : request.query;
  const today = clockNow(app).date;
  const asked = input.get("date") ?? "";
  const date = isDate(asked) && asked >= today ? asked : today;
  const session = request.session!;
  const channels = await channelsFor(app);
  return adminPage(app, request, {
    title: "Add a table booking",
    status: options.status,
    main: (
      <>
        <p>
          <a href="/admin/table-bookings">← All table bookings</a>
        </p>
        {options.error ? <Notice kind="error">{options.error}</Notice> : null}
        {setup.tables.length ? (
          <form method="post" action="/admin/table-bookings/new" className="panel narrow">
            <Csrf token={session.csrf} />
            <label>
              Day
              <input type="date" name="date" required min={today} defaultValue={date} />
            </label>
            <label>
              Time the party arrives
              <input type="time" name="time" required defaultValue={input.get("time") ?? ""} />
            </label>
            <label>
              Guests
              <input type="number" name="guests" required min={1} max={50} defaultValue={input.get("guests") ?? "2"} />
            </label>
            <label>
              Table
              <select name="table" defaultValue={input.get("table") ?? ""}>
                <option value="">Any table that fits</option>
                {setup.tables.map((k) => (
                  <option key={k.id} value={k.id}>
                    {pick(k.name, app.website.current().locales.default, app.website.current().locales.default)} (up to {k.seats})
                  </option>
                ))}
              </select>
            </label>
            <label>
              Name
              <input name="name" required maxLength={100} defaultValue={input.get("name") ?? ""} />
            </label>
            <label>
              Phone
              <input name="phone" type="tel" required maxLength={20} defaultValue={input.get("phone") ?? ""} />
            </label>
            <label>
              Email (optional)
              <input name="email" type="email" maxLength={254} defaultValue={input.get("email") ?? ""} />
            </label>
            <label>
              Note for the staff (optional)
              <input name="note" maxLength={200} defaultValue={input.get("note") ?? ""} />
            </label>
            {channels.whatsapp ? (
              <label className="check">
                <input type="checkbox" name="whatsapp" value="yes" defaultChecked={input.get("whatsapp") === "yes"} /> They agreed to WhatsApp messages about this booking
              </label>
            ) : null}
            <button type="submit">Book (confirmed)</button>
          </form>
        ) : (
          <p>No table is set up yet. Add one under Table times.</p>
        )}
      </>
    ),
  });
}

async function create(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const { setup } = await loadSetup(app);
  const read = (name: string) => request.form.get(name) ?? "";
  const refuse = (status: number, error: string) => newForm(request, app, { status, error });
  const date = read("date");
  if (!isDate(date) || date < clockNow(app).date) return refuse(400, "Choose a day from today onwards.");
  const parsed = staffSchema.safeParse({ name: read("name"), phone: read("phone"), email: read("email"), guests: read("guests"), time: read("time"), note: read("note") });
  if (!parsed.success) return refuse(400, "Give a name, a phone number, the guests and the time; the email address must be correct if filled in.");
  const wanted = read("table");
  if (wanted && !kindOf(setup, wanted)) return refuse(400, "Choose a table.");
  const tables = fitting(setup, parsed.data.guests).filter((t) => !wanted || t.kind.id === wanted);
  if (!tables.length) return refuse(409, "No table holds that many guests.");
  const id = await takeTable(
    app,
    {
      name: parsed.data.name,
      phone: parsed.data.phone,
      email: parsed.data.email,
      date,
      start: toMinutes(parsed.data.time),
      minutes: setup.stayMinutes,
      guests: parsed.data.guests,
      status: "confirmed",
      source: "staff",
      key: "",
      visitorNote: parsed.data.note,
      locale: app.website.current().locales.default,
      whatsapp: read("whatsapp") === "yes",
    },
    tables,
    namer(app),
  );
  if (!id) return refuse(409, "No table is free at that time for that many guests. Try another time or table.");
  await remember(app, id, "staff", "added by staff", request.session!.user.id);
  await audit(app.db, request.session!.user.id, "tables.added", `${id} ${date} ${parsed.data.time}`, app.now());
  await messengerOf(app.modules)?.announce(app, SOURCE, "confirmed", id);
  return redirect(`/admin/table-bookings/${id}?saved=1`);
}

async function find(app: AppContext, id: number): Promise<TableRow> {
  const row = await app.db.get<TableRow>("SELECT * FROM table_bookings WHERE id = ?", id);
  if (!row) throw new HttpError(404, "That booking does not exist");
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

/** What staff read about the advance of one booking */
function advanceText(app: AppContext, row: TableRow): string {
  const money = formatMoney(row.pay_amount, payerOf(app.modules)?.currency(app) ?? "INR");
  const zone = app.config.env.DISPLAY_TIME_ZONE ?? "Asia/Kolkata";
  if (row.pay === "due") return `${money}, waiting. The table is held until ${formatTime(wallClock(zone, payBefore(row)).minutes)}; it is confirmed by the payment itself.`;
  if (row.pay === "paid") return `${money} paid${row.status === "cancelled" || row.status === "declined" ? ". The booking is cancelled: decide about a refund under Payments" : ""}`;
  if (row.pay === "expired") return `${money} was not paid in time; the table was released`;
  return `${money} was never paid; cancelled before paying`;
}

async function show(request: AppRequest, app: AppContext, options: { status?: number; error?: string } = {}): Promise<AppResponse> {
  const row = await find(app, request.id);
  const session = request.session!;
  const site = app.website.current();
  const { setup } = await loadSetup(app);
  const today = clockNow(app).date;
  const mayUpdate = roleMay(app.modules, session.user.role, "tables.update");
  const events = await history(app, row.id);
  const about = [formatDate(row.date, row.locale), formatTime(row.start, row.locale), `${row.guests}`].join(", ");
  const opening = ui(row.locale, row.status === "confirmed" ? "bookWaConfirm" : GONE.includes(row.status) ? "bookWaCancel" : "askWaReply");
  const message = `${opening} ${about} — ${site.business.name}`;
  // A table that waits for its advance is confirmed by the payment, not by a person.
  const actions = NEXT[row.status].filter(([to]) => !(row.pay === "due" && to === "confirmed") && (to === "completed" || to === "missed" ? row.date <= today : GONE.includes(row.status) ? row.date >= today : true));
  const listed = kindOf(setup, row.table_id);
  const fits = !!listed && row.unit <= listed.count && listed.seats >= row.guests && !closedOn(setup, row.date);
  return adminPage(app, request, {
    title: `Booking of ${row.name}`,
    status: options.status,
    main: (
      <>
        <p>
          <a href="/admin/table-bookings">← All table bookings</a> · <a href={`/admin/table-bookings/day?date=${row.date}`}>That day</a>
        </p>
        {options.error ? <Notice kind="error">{options.error}</Notice> : null}
        {request.query.has("saved") ? (
          <Notice kind="ok">
            {messengerOf(app.modules) ? (
              <>
                Saved. See <a href="/admin/messages">Messages</a> for what is sent or still waiting.
              </>
            ) : (
              "Saved. The visitor is not told automatically: call or send a message."
            )}
          </Notice>
        ) : null}
        {OPEN.includes(row.status) && !fits ? <Notice kind="warn">This table is no longer there, is too small for the party, or the restaurant is closed that day. Call the visitor, then move or cancel the booking.</Notice> : null}
        <div className="panel">
          <dl>
            <Fact label="Status">
              <Badge status={row.status} pay={row.pay} />
            </Fact>
            {row.pay ? <Fact label="Advance payment">{advanceText(app, row)}</Fact> : null}
            <Fact label="Day and time">
              {formatDate(row.date)}, {span(row)}
            </Fact>
            <Fact label="Guests">{row.guests}</Fact>
            <Fact label="Table">{row.table_name}</Fact>
            <Fact label="Phone">
              <a href={`tel:${row.phone.replace(/[^\d+]/g, "")}`}>{row.phone}</a>
            </Fact>
            {row.email ? (
              <Fact label="Email">
                <a href={`mailto:${row.email}`}>{row.email}</a>
              </Fact>
            ) : null}
            {row.visitor_note ? <Fact label="The visitor wrote">{row.visitor_note}</Fact> : null}
            {messengerOf(app.modules) ? <Fact label="WhatsApp messages">{row.whatsapp ? "Asked for" : "Not asked for"}</Fact> : null}
            <Fact label="Came from">{row.source === "website" ? "The website" : "Staff"}</Fact>
          </dl>
        </div>
        <p>
          <a href={`https://wa.me/${digitsForWhatsApp(row.phone)}?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer">
            Open WhatsApp with a message
          </a>{" "}
          <span className="hint">You check it and press send yourself.</span>
        </p>
        {mayUpdate ? (
          <form method="post" action={`/admin/table-bookings/${row.id}/status`} className="actions">
            <Csrf token={session.csrf} />
            {actions.map(([to, label]) => (
              <button key={to} type="submit" name="status" value={to} className={to === "confirmed" ? undefined : "quiet"}>
                {label}
              </button>
            ))}
          </form>
        ) : null}
        {mayUpdate && OPEN.includes(row.status) ? (
          <form method="post" action={`/admin/table-bookings/${row.id}/move`} className="panel narrow">
            <Csrf token={session.csrf} />
            <label>
              Day
              <input type="date" name="date" required min={today} defaultValue={row.date < today ? "" : row.date} />
            </label>
            <label>
              Time the party arrives
              <input type="time" name="time" required defaultValue={toClock(row.start)} />
            </label>
            <label>
              Guests
              <input type="number" name="guests" required min={1} max={50} defaultValue={row.guests} />
            </label>
            <button type="submit" className="quiet">
              Move the booking
            </button>
          </form>
        ) : null}
        {mayUpdate ? (
          <form method="post" action={`/admin/table-bookings/${row.id}/note`} className="panel">
            <Csrf token={session.csrf} />
            <label>
              Private note (not shown to the visitor)
              <textarea name="note" rows={3} maxLength={1000} defaultValue={row.staff_note} />
            </label>
            <button type="submit">Save note</button>
          </form>
        ) : null}
        <h2>History</h2>
        <ul>
          {events.map((e) => (
            <li key={`${e.at}-${e.what}`}>
              {formatMoment(app, e.at)} — {e.what}
              {e.who === "staff" ? ` (${e.name ?? "removed account"})` : ""}
            </li>
          ))}
        </ul>
        {roleMay(app.modules, session.user.role, "tables.delete") ? (
          <form method="post" action={`/admin/table-bookings/${row.id}/delete`} className="panel narrow">
            <Csrf token={session.csrf} />
            <label className="check">
              <input type="checkbox" name="confirm" value="yes" required /> Delete this booking permanently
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

const changed = "This booking has changed in the meantime. Open it again.";

async function change(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const row = await find(app, request.id);
  const { setup } = await loadSetup(app);
  const today = clockNow(app).date;
  const wanted = NEXT[row.status].find(([to]) => to === request.form.get("status"))?.[0];
  if (!wanted) throw new HttpError(409, changed);
  if (row.pay === "due" && wanted === "confirmed") throw new HttpError(409, "This table is held until the advance is paid. It is confirmed when the payment arrives.");
  if ((wanted === "completed" || wanted === "missed") && row.date > today) throw new HttpError(409, "That day has not come yet");
  if (GONE.includes(row.status)) {
    // The table may have been given to somebody else since.
    if (row.date < today) throw new HttpError(409, "That day has passed");
    const back = await placeBooking(app, row, { date: row.date, start: row.start, minutes: row.minutes, guests: row.guests, status: wanted }, fitting(setup, row.guests), namer(app));
    if (!back) return show(request, app, { status: 409, error: "No table is free at that time any more. Add a new booking for another time." });
  } else if (!(await setStatus(app, row, wanted))) throw new HttpError(409, changed);
  await remember(app, row.id, "staff", `marked ${WORDS[wanted]}`, request.session!.user.id);
  await audit(app.db, request.session!.user.id, "tables.status", `${row.id} ${wanted}`, app.now());
  if (row.pay === "due" && GONE.includes(wanted)) {
    // The visitor is no longer asked to pay.
    await app.db.run("UPDATE table_bookings SET pay = 'void', hold_until = 0 WHERE id = ? AND pay = 'due'", row.id);
    await payerOf(app.modules)?.cancel(app, SOURCE, row.id);
  }
  // Marking a past booking arrived or missed is the office's own record; nobody is written to.
  if (wanted === "confirmed" && row.status !== "completed" && row.status !== "missed") await messengerOf(app.modules)?.announce(app, SOURCE, "confirmed", row.id);
  if (GONE.includes(wanted)) await messengerOf(app.modules)?.announce(app, SOURCE, "cancelled", row.id);
  return redirect(`/admin/table-bookings/${row.id}?saved=1`);
}

async function move(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const row = await find(app, request.id);
  if (!OPEN.includes(row.status)) throw new HttpError(409, changed);
  const { setup } = await loadSetup(app);
  const date = request.form.get("date") ?? "";
  const time = request.form.get("time") ?? "";
  const guests = Math.trunc(Number(request.form.get("guests")));
  if (!isDate(date) || date < clockNow(app).date) return show(request, app, { status: 400, error: "Choose a day from today onwards." });
  if (!/^\d{2}:\d{2}$/.test(time) || !(guests >= 1 && guests <= 50)) return show(request, app, { status: 400, error: "Give the time and the number of guests." });
  const start = toMinutes(time);
  const tables = fitting(setup, guests);
  if (!(await placeBooking(app, row, { date, start, minutes: row.minutes, guests, status: row.status }, tables, namer(app)))) return show(request, app, { status: 409, error: "No table is free at that time for that many guests. Nothing was changed." });
  await remember(app, row.id, "staff", `moved from ${formatDate(row.date)} ${formatTime(row.start)} for ${row.guests} to ${formatDate(date)} ${formatTime(start)} for ${guests}`, request.session!.user.id);
  await audit(app.db, request.session!.user.id, "tables.moved", `${row.id} ${date} ${time}`, app.now());
  if (date !== row.date || start !== row.start || guests !== row.guests) await messengerOf(app.modules)?.announce(app, SOURCE, "moved", row.id);
  return redirect(`/admin/table-bookings/${row.id}?saved=1`);
}

const staffNote = z.string().trim().max(1000).refine(noControls);

async function note(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const row = await find(app, request.id);
  const parsed = staffNote.safeParse((request.form.get("note") ?? "").replace(/\r\n/g, "\n"));
  if (!parsed.success) return show(request, app, { status: 400, error: "The note can be up to 1000 characters of plain text." });
  await app.db.run("UPDATE table_bookings SET staff_note = ?, updated_at = ? WHERE id = ?", parsed.data, app.now(), row.id);
  // The note itself stays out of the activity log.
  await audit(app.db, request.session!.user.id, "tables.note", String(row.id), app.now());
  return redirect(`/admin/table-bookings/${row.id}?saved=1`);
}

export const adminRoutes: Route[] = [
  { method: "GET", path: "/admin/table-bookings", access: "tables.read", csrf: "none", description: "List of table bookings", handler: list },
  { method: "GET", path: "/admin/table-bookings/day", access: "tables.read", csrf: "none", description: "The bookings of one day with the guests expected", handler: plan },
  { method: "GET", path: "/admin/table-bookings/new", access: "tables.update", csrf: "none", description: "Form to add a table booking", handler: (request, app) => newForm(request, app) },
  { method: "POST", path: "/admin/table-bookings/new", access: "tables.update", csrf: "session", description: "Add a table booking taken by staff", handler: create },
  { method: "GET", path: "/admin/table-bookings/:id", access: "tables.read", csrf: "none", description: "One table booking and its history", handler: (request, app) => show(request, app) },
  { method: "POST", path: "/admin/table-bookings/:id/status", access: "tables.update", csrf: "session", description: "Confirm, decline, mark arrived, cancel or restore", handler: change },
  { method: "POST", path: "/admin/table-bookings/:id/move", access: "tables.update", csrf: "session", description: "Move to another day, time or party size", handler: move },
  { method: "POST", path: "/admin/table-bookings/:id/note", access: "tables.update", csrf: "session", description: "Save the private note", handler: note },
  {
    method: "POST",
    path: "/admin/table-bookings/:id/delete",
    access: "tables.delete",
    csrf: "session",
    description: "Delete a table booking",
    async handler(request, app) {
      if (request.form.get("confirm") !== "yes") throw new HttpError(400, "Tick the box to confirm the deletion");
      await find(app, request.id);
      await app.db.run("DELETE FROM table_bookings WHERE id = ?", request.id);
      await audit(app.db, request.session!.user.id, "tables.deleted", String(request.id), app.now());
      return redirect("/admin/table-bookings?deleted=1");
    },
  },
];
