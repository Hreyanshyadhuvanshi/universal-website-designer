/** Staff screens: the list, the day's register of each class, one booking, and adding a booking taken on the phone. */
import { z } from "zod";
import { digitsForWhatsApp } from "../../../context";
import { pick, ui } from "../../../i18n";
import { emailSchema, phoneSchema, type SeatClass } from "../../../schema";
import { audit } from "../../accounts";
import type { AppContext } from "../../app";
import { messengerOf, payerOf, roleMay, type Route } from "../../contract";
import { addDays, formatMoney, formatMoment, isDate, oneLine } from "../../dates";
import { type AppRequest, type AppResponse, HttpError, redirect } from "../../http";
import { noControls } from "../../security";
import { adminPage, Csrf, Notice } from "../../views";
import { formatDate, formatTime, toMinutes, wallClock } from "./clock";
import { SOURCE } from "./notices";
import { payBefore } from "./paying";
import { channelsFor } from "./public";
import { classesOn, classOf, closedOn } from "./sessions";
import { clockNow, heldBetween, heldKey, history, loadSetup, OPEN, placeBooking, remember, type SeatRow, setStatus, type Status, takeSeats } from "./store";

const PAGE_SIZE = 25;
const NEXT: Record<Status, [Status, string][]> = {
  pending: [["confirmed", "Confirm"], ["declined", "Decline"], ["cancelled", "Cancel"]],
  confirmed: [["completed", "Mark as attended"], ["missed", "Did not come"], ["cancelled", "Cancel"]],
  completed: [["confirmed", "Back to confirmed"]],
  missed: [["confirmed", "Back to confirmed"]],
  declined: [["confirmed", "Restore and confirm"]],
  cancelled: [["confirmed", "Restore and confirm"]],
};
const WORDS: Record<Status, string> = { pending: "waiting", confirmed: "confirmed", completed: "attended", missed: "did not come", declined: "declined", cancelled: "cancelled" };
const GONE: readonly Status[] = ["declined", "cancelled"];

const Badge = ({ status, pay = "" }: { status: Status; pay?: SeatRow["pay"] }) => <span className={`badge badge-${status}`}>{pay === "due" && status === "pending" ? "waiting for payment" : WORDS[status]}</span>;
const span = (row: Pick<SeatRow, "start" | "minutes">) => `${formatTime(row.start)} – ${formatTime(row.start + row.minutes)}`;
const nameOf = (app: AppContext, name: Parameters<typeof pick>[0]) => pick(name, app.website.current().locales.default, app.website.current().locales.default);

function Table({ rows }: { rows: SeatRow[] }) {
  return (
    <div className="scroll inbox">
      <table>
        <thead>
          <tr>
            <th scope="col">Day and time</th>
            <th scope="col">Name</th>
            <th scope="col">Phone</th>
            <th scope="col">Class</th>
            <th scope="col">Seats</th>
            <th scope="col">Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className={r.status === "pending" && r.pay !== "due" ? "new" : undefined}>
              <td>{`${formatDate(r.date)}, ${formatTime(r.start)}`}</td>
              <td>
                <a href={`/admin/class-seats/${r.id}`}>{r.name}</a>
              </td>
              <td>{r.phone}</td>
              <td>{r.class_name}</td>
              <td>{r.seats}</td>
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
    <a href="/admin/class-seats/sessions" aria-current={current === "sessions" ? "page" : undefined}>
      Classes by day
    </a>
    {["upcoming", "waiting", "today", "past", "cancelled", "all"].map((v) => (
      <a key={v} href={`/admin/class-seats?view=${v}`} aria-current={current === v ? "page" : undefined}>
        {v}
      </a>
    ))}
    <a href="/admin/class-seats/new">Add a booking</a>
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
  const total = (await app.db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM seat_bookings ${where}`, ...params))?.n ?? 0;
  const rows = await app.db.all<SeatRow>(`SELECT * FROM seat_bookings ${where} ORDER BY ${order} LIMIT ? OFFSET ?`, ...params, PAGE_SIZE, (page - 1) * PAGE_SIZE);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  return adminPage(app, request, {
    title: "Class bookings",
    main: (
      <>
        {request.query.has("deleted") ? <Notice kind="ok">The booking was deleted.</Notice> : null}
        <Tabs current={view} />
        <p className="hint">{total} found</p>
        {rows.length ? <Table rows={rows} /> : <p>No bookings here.</p>}
        {pages > 1 ? (
          <p className="actions">
            {page > 1 ? <a href={`/admin/class-seats?view=${view}&page=${page - 1}`}>Previous</a> : null}
            <span>
              Page {page} of {pages}
            </span>
            {page < pages ? <a href={`/admin/class-seats?view=${view}&page=${page + 1}`}>Next</a> : null}
          </p>
        ) : null}
      </>
    ),
  });
}

/** One day: every class held, the seats taken and who is coming. */
async function sessions(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const { setup } = await loadSetup(app);
  const today = clockNow(app).date;
  const asked = request.query.get("date") ?? "";
  const date = isDate(asked) && asked > "2000" && asked < "2200" ? asked : today;
  const rows = await app.db.all<SeatRow>("SELECT * FROM seat_bookings WHERE date = ? AND status NOT IN ('declined', 'cancelled') ORDER BY start, id LIMIT 2000", date);
  const held = await heldBetween(app, date, date);
  const link = (day: string) => `/admin/class-seats/sessions?date=${day}`;
  const here = classesOn(setup, date);
  // Bookings of a class that is not held that day any more are still shown.
  const stray = rows.filter((r) => !here.some((c) => c.id === r.class_id));
  const closed = setup.closed.find((c) => !c.class && c.from <= date && date <= c.to);
  return adminPage(app, request, {
    title: formatDate(date),
    main: (
      <>
        <Tabs current="sessions" />
        <p className="actions">
          <a href={link(addDays(date, -1))}>← Earlier</a>
          <a href={link(today)}>Today</a>
          <a href={link(addDays(date, 1))}>Later →</a>
        </p>
        {closed ? <Notice kind="warn">Closed {closed.note}</Notice> : null}
        <div className="days">
          {here.map((entry) => {
            const mine = rows.filter((r) => r.class_id === entry.id);
            const taken = held.get(heldKey(entry.id, date)) ?? 0;
            return (
              <section key={entry.id}>
                <h2>
                  {nameOf(app, entry.name)} <span className="hint">{`${formatTime(toMinutes(entry.time))} · ${taken} of ${entry.seats} seats taken${taken > entry.seats ? " (more than there are)" : ""}`}</span>
                </h2>
                {mine.length ? <Table rows={mine} /> : <p className="hint">Nobody has booked.</p>}
                {date >= today ? (
                  <p>
                    <a href={`/admin/class-seats/new?class=${entry.id}&date=${date}`}>Add a booking to this class</a>
                  </p>
                ) : null}
              </section>
            );
          })}
          {stray.length ? (
            <section>
              <h2>Not held any more</h2>
              <Table rows={stray} />
            </section>
          ) : null}
          {here.length || stray.length ? null : <p>No class is held on this day.</p>}
        </div>
      </>
    ),
  });
}

const staffSchema = z.object({
  name: oneLine(100).pipe(z.string().min(1)),
  phone: z.string().trim().min(1).pipe(phoneSchema),
  email: z.string().trim().max(254).pipe(emailSchema),
  count: z.string().regex(/^\d{1,3}$/).transform(Number).pipe(z.number().min(1).max(500)),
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
    title: "Add a class booking",
    status: options.status,
    main: (
      <>
        <p>
          <a href="/admin/class-seats">← All class bookings</a>
        </p>
        {options.error ? <Notice kind="error">{options.error}</Notice> : null}
        {setup.classes.length ? (
          <form method="post" action="/admin/class-seats/new" className="panel narrow">
            <Csrf token={session.csrf} />
            <label>
              Class
              <select name="class" defaultValue={input.get("class") ?? setup.classes[0]?.id}>
                {setup.classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {nameOf(app, c.name)} · {c.time}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Day (the class must be held that day)
              <input type="date" name="date" required min={today} defaultValue={date} />
            </label>
            <label>
              Seats
              <input type="number" name="count" required min={1} max={500} defaultValue={input.get("count") ?? "1"} />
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
            {channels.whatsapp ? (
              <label className="check">
                <input type="checkbox" name="whatsapp" value="yes" defaultChecked={input.get("whatsapp") === "yes"} /> They agreed to WhatsApp messages about this booking
              </label>
            ) : null}
            <button type="submit">Book (confirmed)</button>
          </form>
        ) : (
          <p>No class is set up yet. Add one under Class times.</p>
        )}
      </>
    ),
  });
}

async function create(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const { setup } = await loadSetup(app);
  const read = (name: string) => request.form.get(name) ?? "";
  const refuse = (status: number, error: string) => newForm(request, app, { status, error });
  const entry = classOf(setup, read("class"));
  if (!entry) return refuse(400, "Choose a class.");
  const date = read("date");
  if (!isDate(date) || date < clockNow(app).date) return refuse(400, "Choose a day from today onwards.");
  if (!classesOn(setup, date).some((c) => c.id === entry.id)) return refuse(400, "That class is not held on that day.");
  const parsed = staffSchema.safeParse({ name: read("name"), phone: read("phone"), email: read("email"), count: read("count") });
  if (!parsed.success) return refuse(400, "Give a name, a phone number and the seats; the email address must be correct if filled in.");
  const id = await takeSeats(app, {
    name: parsed.data.name,
    phone: parsed.data.phone,
    email: parsed.data.email,
    classId: entry.id,
    className: nameOf(app, entry.name),
    date,
    start: toMinutes(entry.time),
    minutes: entry.minutes,
    seats: parsed.data.count,
    capacity: entry.seats,
    status: "confirmed",
    source: "staff",
    key: "",
    locale: app.website.current().locales.default,
    whatsapp: read("whatsapp") === "yes",
  });
  if (!id) return refuse(409, `There are not enough seats left in ${nameOf(app, entry.name)} on that day.`);
  await remember(app, id, "staff", "added by staff", request.session!.user.id);
  await audit(app.db, request.session!.user.id, "seats.added", `${id} ${date} ${entry.id}`, app.now());
  await messengerOf(app.modules)?.announce(app, SOURCE, "confirmed", id);
  return redirect(`/admin/class-seats/${id}?saved=1`);
}

async function find(app: AppContext, id: number): Promise<SeatRow> {
  const row = await app.db.get<SeatRow>("SELECT * FROM seat_bookings WHERE id = ?", id);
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
function advanceText(app: AppContext, row: SeatRow): string {
  const money = formatMoney(row.pay_amount, payerOf(app.modules)?.currency(app) ?? "INR");
  const zone = app.config.env.DISPLAY_TIME_ZONE ?? "Asia/Kolkata";
  if (row.pay === "due") return `${money}, waiting. The seats are held until ${formatTime(wallClock(zone, payBefore(row)).minutes)}; they are confirmed by the payment itself.`;
  if (row.pay === "paid") return `${money} paid${row.status === "cancelled" || row.status === "declined" ? ". The booking is cancelled: decide about a refund under Payments" : ""}`;
  if (row.pay === "expired") return `${money} was not paid in time; the seats were released`;
  return `${money} was never paid; cancelled before paying`;
}

async function show(request: AppRequest, app: AppContext, options: { status?: number; error?: string } = {}): Promise<AppResponse> {
  const row = await find(app, request.id);
  const session = request.session!;
  const site = app.website.current();
  const { setup } = await loadSetup(app);
  const today = clockNow(app).date;
  const mayUpdate = roleMay(app.modules, session.user.role, "seats.update");
  const events = await history(app, row.id);
  const listed = classOf(setup, row.class_id);
  const about = [listed ? pick(listed.name, row.locale, site.locales.default) : row.class_name, formatDate(row.date, row.locale), formatTime(row.start, row.locale)].join(", ");
  const opening = ui(row.locale, row.status === "confirmed" ? "bookWaConfirm" : GONE.includes(row.status) ? "bookWaCancel" : "askWaReply");
  const message = `${opening} ${about} — ${site.business.name}`;
  // Seats that wait for their advance are confirmed by the payment, not by a person.
  const actions = NEXT[row.status].filter(([to]) => !(row.pay === "due" && to === "confirmed") && (to === "completed" || to === "missed" ? row.date <= today : GONE.includes(row.status) ? row.date >= today : true));
  const held = classOf(setup, row.class_id) && !closedOn(setup, row.class_id, row.date);
  return adminPage(app, request, {
    title: `Booking of ${row.name}`,
    status: options.status,
    main: (
      <>
        <p>
          <a href="/admin/class-seats">← All class bookings</a> · <a href={`/admin/class-seats/sessions?date=${row.date}`}>That day</a>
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
        {OPEN.includes(row.status) && !held ? <Notice kind="warn">This class is no longer held that day. Call the visitor, then move or cancel the booking.</Notice> : null}
        <div className="panel">
          <dl>
            <Fact label="Status">
              <Badge status={row.status} pay={row.pay} />
            </Fact>
            {row.pay ? <Fact label="Advance payment">{advanceText(app, row)}</Fact> : null}
            <Fact label="Day and time">
              {formatDate(row.date)}, {span(row)}
            </Fact>
            <Fact label="Class">{row.class_name}</Fact>
            <Fact label="Seats">{row.seats}</Fact>
            <Fact label="Phone">
              <a href={`tel:${row.phone.replace(/[^\d+]/g, "")}`}>{row.phone}</a>
            </Fact>
            {row.email ? (
              <Fact label="Email">
                <a href={`mailto:${row.email}`}>{row.email}</a>
              </Fact>
            ) : null}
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
          <form method="post" action={`/admin/class-seats/${row.id}/status`} className="actions">
            <Csrf token={session.csrf} />
            {actions.map(([to, label]) => (
              <button key={to} type="submit" name="status" value={to} className={to === "confirmed" ? undefined : "quiet"}>
                {label}
              </button>
            ))}
          </form>
        ) : null}
        {mayUpdate && OPEN.includes(row.status) ? (
          <form method="post" action={`/admin/class-seats/${row.id}/move`} className="panel narrow">
            <Csrf token={session.csrf} />
            <label>
              Class
              <select name="class" defaultValue={row.class_id}>
                {listed ? null : <option value={row.class_id}>{row.class_name}</option>}
                {setup.classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {nameOf(app, c.name)} · {c.time}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Day
              <input type="date" name="date" required min={today} defaultValue={row.date < today ? "" : row.date} />
            </label>
            <button type="submit" className="quiet">
              Move the booking
            </button>
          </form>
        ) : null}
        {mayUpdate ? (
          <form method="post" action={`/admin/class-seats/${row.id}/note`} className="panel">
            <Csrf token={session.csrf} />
            <label>
              Private note (not shown to the visitor; no medical records)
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
        {roleMay(app.modules, session.user.role, "seats.delete") ? (
          <form method="post" action={`/admin/class-seats/${row.id}/delete`} className="panel narrow">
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

const placeOf = (entry: SeatClass, app: AppContext, date: string, status: Status) => ({ classId: entry.id, className: nameOf(app, entry.name), date, start: toMinutes(entry.time), minutes: entry.minutes, capacity: entry.seats, status });

async function change(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const row = await find(app, request.id);
  const { setup } = await loadSetup(app);
  const today = clockNow(app).date;
  const wanted = NEXT[row.status].find(([to]) => to === request.form.get("status"))?.[0];
  if (!wanted) throw new HttpError(409, changed);
  if (row.pay === "due" && wanted === "confirmed") throw new HttpError(409, "These seats are held until the advance is paid. They are confirmed when the payment arrives.");
  if ((wanted === "completed" || wanted === "missed") && row.date > today) throw new HttpError(409, "That day has not come yet");
  if (GONE.includes(row.status)) {
    // The seats may have been given to somebody else since.
    if (row.date < today) throw new HttpError(409, "That day has passed");
    const entry = classOf(setup, row.class_id);
    const back = entry ? await placeBooking(app, row, { classId: row.class_id, className: row.class_name, date: row.date, start: row.start, minutes: row.minutes, capacity: entry.seats, status: wanted }) : false;
    if (!back) return show(request, app, { status: 409, error: "There are not enough seats left in that class now. Add a new booking for another class or day." });
  } else if (!(await setStatus(app, row, wanted))) throw new HttpError(409, changed);
  await remember(app, row.id, "staff", `marked ${WORDS[wanted]}`, request.session!.user.id);
  await audit(app.db, request.session!.user.id, "seats.status", `${row.id} ${wanted}`, app.now());
  if (row.pay === "due" && GONE.includes(wanted)) {
    // The visitor is no longer asked to pay.
    await app.db.run("UPDATE seat_bookings SET pay = 'void', hold_until = 0 WHERE id = ? AND pay = 'due'", row.id);
    await payerOf(app.modules)?.cancel(app, SOURCE, row.id);
  }
  // Marking a past class attended or missed is the office's own record; nobody is written to.
  if (wanted === "confirmed" && row.status !== "completed" && row.status !== "missed") await messengerOf(app.modules)?.announce(app, SOURCE, "confirmed", row.id);
  if (GONE.includes(wanted)) await messengerOf(app.modules)?.announce(app, SOURCE, "cancelled", row.id);
  return redirect(`/admin/class-seats/${row.id}?saved=1`);
}

async function move(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const row = await find(app, request.id);
  if (!OPEN.includes(row.status)) throw new HttpError(409, changed);
  const { setup } = await loadSetup(app);
  const date = request.form.get("date") ?? "";
  const entry = classOf(setup, request.form.get("class") ?? "");
  if (!isDate(date) || date < clockNow(app).date) return show(request, app, { status: 400, error: "Choose a day from today onwards." });
  if (!entry) return show(request, app, { status: 400, error: "Choose a class." });
  if (!classesOn(setup, date).some((c) => c.id === entry.id)) return show(request, app, { status: 400, error: "That class is not held on that day. Nothing was changed." });
  if (!(await placeBooking(app, row, placeOf(entry, app, date, row.status)))) return show(request, app, { status: 409, error: `There are not enough seats left in ${nameOf(app, entry.name)} on that day. Nothing was changed.` });
  const what = `moved from ${row.class_name}, ${formatDate(row.date)} ${formatTime(row.start)} to ${nameOf(app, entry.name)}, ${formatDate(date)} ${formatTime(toMinutes(entry.time))}`;
  await remember(app, row.id, "staff", what, request.session!.user.id);
  await audit(app.db, request.session!.user.id, "seats.moved", `${row.id} ${date} ${entry.id}`, app.now());
  if (date !== row.date || entry.id !== row.class_id) await messengerOf(app.modules)?.announce(app, SOURCE, "moved", row.id);
  return redirect(`/admin/class-seats/${row.id}?saved=1`);
}

const staffNote = z.string().trim().max(1000).refine(noControls);

async function note(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const row = await find(app, request.id);
  const parsed = staffNote.safeParse((request.form.get("note") ?? "").replace(/\r\n/g, "\n"));
  if (!parsed.success) return show(request, app, { status: 400, error: "The note can be up to 1000 characters of plain text." });
  await app.db.run("UPDATE seat_bookings SET staff_note = ?, updated_at = ? WHERE id = ?", parsed.data, app.now(), row.id);
  // The note itself stays out of the activity log.
  await audit(app.db, request.session!.user.id, "seats.note", String(row.id), app.now());
  return redirect(`/admin/class-seats/${row.id}?saved=1`);
}

export const adminRoutes: Route[] = [
  { method: "GET", path: "/admin/class-seats", access: "seats.read", csrf: "none", description: "List of class bookings", handler: list },
  { method: "GET", path: "/admin/class-seats/sessions", access: "seats.read", csrf: "none", description: "The classes of one day with their seats and who is coming", handler: sessions },
  { method: "GET", path: "/admin/class-seats/new", access: "seats.update", csrf: "none", description: "Form to add a class booking", handler: (request, app) => newForm(request, app) },
  { method: "POST", path: "/admin/class-seats/new", access: "seats.update", csrf: "session", description: "Add a class booking taken by staff", handler: create },
  { method: "GET", path: "/admin/class-seats/:id", access: "seats.read", csrf: "none", description: "One class booking and its history", handler: (request, app) => show(request, app) },
  { method: "POST", path: "/admin/class-seats/:id/status", access: "seats.update", csrf: "session", description: "Confirm, decline, mark attended, cancel or restore", handler: change },
  { method: "POST", path: "/admin/class-seats/:id/move", access: "seats.update", csrf: "session", description: "Move to another class or day", handler: move },
  { method: "POST", path: "/admin/class-seats/:id/note", access: "seats.update", csrf: "session", description: "Save the private note", handler: note },
  {
    method: "POST",
    path: "/admin/class-seats/:id/delete",
    access: "seats.delete",
    csrf: "session",
    description: "Delete a class booking",
    async handler(request, app) {
      if (request.form.get("confirm") !== "yes") throw new HttpError(400, "Tick the box to confirm the deletion");
      await find(app, request.id);
      await app.db.run("DELETE FROM seat_bookings WHERE id = ?", request.id);
      await audit(app.db, request.session!.user.id, "seats.deleted", String(request.id), app.now());
      return redirect("/admin/class-seats?deleted=1");
    },
  },
];

