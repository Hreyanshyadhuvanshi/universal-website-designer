/** Staff screens: the list, the calendar, one booking, and adding a booking taken on the phone. */
import { z } from "zod";
import { digitsForWhatsApp } from "../../../context";
import { pick, ui } from "../../../i18n";
import { type Booking, emailSchema, phoneSchema } from "../../../schema";
import { audit } from "../../accounts";
import type { AppContext } from "../../app";
import { messengerOf, payerOf, roleMay, type Route } from "../../contract";
import { addDays, formatMoment, formatMoney, isDate, isTime, oneLine } from "../../dates";
import { type AppRequest, type AppResponse, HttpError, redirect } from "../../http";
import { noControls } from "../../security";
import { adminPage, Csrf, Notice } from "../../views";
import { formatDate, formatTime } from "./format";
import { SOURCE } from "./notices";
import { payBefore } from "./paying";
import { channelsFor } from "./public";
import { closedOn, freeTimes, hoursOn, moment, offerOf, peopleFor, toClock, toMinutes, wallClock } from "./slots";
import { type BookingRow, busyBetween, clockNow, history, loadSetup, OPEN, placeBooking, remember, setStatus, type Status, takeTime } from "./store";

const PAGE_SIZE = 25;
const NEXT: Record<Status, [Status, string][]> = {
  pending: [["confirmed", "Confirm"], ["declined", "Decline"], ["cancelled", "Cancel"]],
  confirmed: [["completed", "Mark as completed"], ["missed", "Did not come"], ["cancelled", "Cancel"]],
  completed: [["confirmed", "Back to confirmed"]],
  missed: [["confirmed", "Back to confirmed"]],
  declined: [["confirmed", "Restore and confirm"]],
  cancelled: [["confirmed", "Restore and confirm"]],
};
const WORDS: Record<Status, string> = { pending: "waiting", confirmed: "confirmed", completed: "completed", missed: "did not come", declined: "declined", cancelled: "cancelled" };
const GONE: readonly Status[] = ["declined", "cancelled"];

const Badge = ({ status, pay = "" }: { status: Status; pay?: BookingRow["pay"] }) => (
  <span className={`badge badge-${status}`}>{pay === "due" && status === "pending" ? "waiting for payment" : WORDS[status]}</span>
);
const span = (row: BookingRow) => `${formatTime(row.start)} – ${formatTime(row.start + row.minutes)}`;
const nameOf = (app: AppContext, name: Parameters<typeof pick>[0]) => pick(name, app.website.current().locales.default, app.website.current().locales.default);
/** The services that have a length, with the names the website shows now */
const serviceChoices = (app: AppContext, setup: Booking) =>
  setup.services.flatMap((offer) => {
    const service = app.website.current().content.services.find((s) => s.id === offer.service);
    return service ? [{ offer, name: nameOf(app, service.name) }] : [];
  });

function Table({ rows, dated = true }: { rows: BookingRow[]; dated?: boolean }) {
  return (
    <div className="scroll inbox">
      <table>
        <thead>
          <tr>
            <th scope="col">{dated ? "Day and time" : "Time"}</th>
            <th scope="col">Name</th>
            <th scope="col">Phone</th>
            <th scope="col">Service</th>
            <th scope="col">With</th>
            <th scope="col">Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className={r.status === "pending" && r.pay !== "due" ? "new" : undefined}>
              <td>{dated ? `${formatDate(r.date)}, ${formatTime(r.start)}` : span(r)}</td>
              <td>
                <a href={`/admin/appointment-bookings/${r.id}`}>{r.name}</a>
              </td>
              <td>{r.phone}</td>
              <td>{r.service_name}</td>
              <td>{r.person_name}</td>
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
    <a href="/admin/appointment-bookings/calendar" aria-current={current === "calendar" ? "page" : undefined}>
      Calendar
    </a>
    {["upcoming", "waiting", "today", "past", "cancelled", "all"].map((v) => (
      <a key={v} href={`/admin/appointment-bookings?view=${v}`} aria-current={current === v ? "page" : undefined}>
        {v}
      </a>
    ))}
    <a href="/admin/appointment-bookings/new">Add a booking</a>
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
  const total = (await app.db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM bookings ${where}`, ...params))?.n ?? 0;
  const rows = await app.db.all<BookingRow>(`SELECT * FROM bookings ${where} ORDER BY ${order} LIMIT ? OFFSET ?`, ...params, PAGE_SIZE, (page - 1) * PAGE_SIZE);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  return adminPage(app, request, {
    title: "Bookings",
    main: (
      <>
        {request.query.has("deleted") ? <Notice kind="ok">The booking was deleted.</Notice> : null}
        <Tabs current={view} />
        <p className="hint">{total} found</p>
        {rows.length ? <Table rows={rows} /> : <p>No bookings here.</p>}
        {pages > 1 ? (
          <p className="actions">
            {page > 1 ? <a href={`/admin/appointment-bookings?view=${view}&page=${page - 1}`}>Previous</a> : null}
            <span>
              Page {page} of {pages}
            </span>
            {page < pages ? <a href={`/admin/appointment-bookings?view=${view}&page=${page + 1}`}>Next</a> : null}
          </p>
        ) : null}
      </>
    ),
  });
}

async function calendar(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const { setup } = await loadSetup(app);
  const today = clockNow(app).date;
  const asked = request.query.get("date") ?? "";
  const first = isDate(asked) && asked > "2000" && asked < "2200" ? asked : today;
  const week = request.query.get("view") !== "day";
  const days = Array.from({ length: week ? 7 : 1 }, (_, i) => addDays(first, i));
  const rows = await app.db.all<BookingRow>("SELECT * FROM bookings WHERE date >= ? AND date <= ? AND status NOT IN ('declined', 'cancelled') ORDER BY date, start, id LIMIT 2000", first, days.at(-1) as string);
  const link = (date: string, view = week ? "week" : "day") => `/admin/appointment-bookings/calendar?view=${view}&date=${date}`;
  const everyone = (date: string) => setup.closed.filter((c) => !c.person && c.from <= date && date <= c.to);
  return adminPage(app, request, {
    title: week ? `Week from ${formatDate(first)}` : formatDate(first),
    main: (
      <>
        <Tabs current="calendar" />
        <p className="actions">
          <a href={link(addDays(first, week ? -7 : -1))}>← Earlier</a>
          <a href={link(today)}>Today</a>
          <a href={link(addDays(first, week ? 7 : 1))}>Later →</a>
          <a href={link(first, week ? "day" : "week")}>{week ? "Show one day" : "Show a week"}</a>
        </p>
        {week ? (
          <div className="days">
            {days.map((date) => {
              const here = rows.filter((r) => r.date === date);
              return (
                <section key={date}>
                  <h2>
                    <a href={link(date, "day")}>{formatDate(date)}</a>
                    <span className="hint">{everyone(date).length ? `Closed ${everyone(date)[0]?.note}` : `${here.length} booked`}</span>
                  </h2>
                  {here.length ? <Table rows={here} dated={false} /> : null}
                </section>
              );
            })}
          </div>
        ) : (
          <div className="days">
            {[...setup.people.map((p) => ({ id: p.id, name: nameOf(app, p.name), person: p })), ...[...new Map(rows.filter((r) => !setup.people.some((p) => p.id === r.person_id)).map((r) => [r.person_id, { id: r.person_id, name: `${r.person_name} (no longer listed)`, person: undefined }])).values()]].map(({ id, name, person }) => {
              const closed = closedOn(setup, id, first);
              const ranges = person ? hoursOn(person, first) : [];
              const here = rows.filter((r) => r.person_id === id);
              return (
                <section key={id}>
                  <h2>
                    {name}
                    <span className="hint">{closed ? `Closed ${closed.note}` : ranges.length ? ranges.map((r) => `${formatTime(toMinutes(r.from))} – ${formatTime(toMinutes(r.to))}`).join(", ") : "No working time"}</span>
                  </h2>
                  {here.length ? <Table rows={here} dated={false} /> : <p className="hint">Nothing booked.</p>}
                  {first >= today ? (
                    <p>
                      <a href={`/admin/appointment-bookings/new?person=${id}&date=${first}`}>Add a booking with {name}</a>
                    </p>
                  ) : null}
                </section>
              );
            })}
            {setup.people.length ? null : <p>Nobody takes bookings yet. Add people under Booking times.</p>}
          </div>
        )}
      </>
    ),
  });
}

const staffSchema = z.object({
  name: oneLine(100).pipe(z.string().min(1)),
  phone: z.string().trim().min(1).pipe(phoneSchema),
  email: z.string().trim().max(254).pipe(emailSchema),
});

async function newForm(request: AppRequest, app: AppContext, options: { status?: number; error?: string } = {}): Promise<AppResponse> {
  const { setup } = await loadSetup(app);
  const input = request.method === "POST" ? request.form : request.query;
  const today = clockNow(app).date;
  const services = serviceChoices(app, setup);
  const chosen = services.find((s) => s.offer.service === input.get("service"));
  const person = setup.people.find((p) => p.id === input.get("person"));
  const asked = input.get("date") ?? "";
  const date = isDate(asked) && asked >= today ? asked : today;
  const people = chosen ? peopleFor(setup, chosen.offer.service) : [];
  const free =
    chosen && input.has("date")
      ? freeTimes(setup, chosen.offer, person ? people.filter((p) => p.id === person.id) : people, date, await busyBetween(app, date, date), moment(today, clockNow(app).minutes))
      : null;
  const session = request.session!;
  const channels = await channelsFor(app);
  return adminPage(app, request, {
    title: "Add a booking",
    status: options.status,
    main: (
      <>
        <p>
          <a href="/admin/appointment-bookings">← All bookings</a>
        </p>
        {options.error ? <Notice kind="error">{options.error}</Notice> : null}
        {services.length ? (
          <form method="get" action="/admin/appointment-bookings/new" className="panel narrow">
            <label>
              Service
              <select name="service" defaultValue={chosen?.offer.service}>
                {services.map((s) => (
                  <option key={s.offer.service} value={s.offer.service}>
                    {s.name} · {s.offer.minutes} minutes
                  </option>
                ))}
              </select>
            </label>
            <label>
              With
              <select name="person" defaultValue={person?.id ?? ""}>
                <option value="">Anyone</option>
                {setup.people.map((p) => (
                  <option key={p.id} value={p.id}>
                    {nameOf(app, p.name)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Day
              <input type="date" name="date" required min={today} defaultValue={date} />
            </label>
            <button type="submit" className="quiet">
              Show free times
            </button>
          </form>
        ) : (
          <p>No service has a length yet. Set it under Booking times.</p>
        )}
        {chosen && free ? (
          <>
            <p>
              Free within working hours on {formatDate(date)}: {free.size ? [...free.keys()].map((m) => formatTime(m)).join(", ") : "nothing"}
            </p>
            <form method="post" action="/admin/appointment-bookings/new" className="panel narrow">
              <Csrf token={session.csrf} />
              <input type="hidden" name="service" value={chosen.offer.service} />
              <input type="hidden" name="date" value={date} />
              <label>
                Time (may be outside working hours; never on top of another booking)
                <input type="time" name="time" required defaultValue={input.get("time") ?? (free.size ? toClock([...free.keys()][0] as number) : "")} />
              </label>
              <label>
                With
                <select name="person" required defaultValue={person?.id ?? [...free.values()][0]?.[0]}>
                  {(person && !people.includes(person) ? [person, ...people] : people).map((p) => (
                    <option key={p.id} value={p.id}>
                      {nameOf(app, p.name)}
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
              {channels.whatsapp ? (
                <label className="check">
                  <input type="checkbox" name="whatsapp" value="yes" defaultChecked={input.get("whatsapp") === "yes"} /> They agreed to WhatsApp messages about this appointment
                </label>
              ) : null}
              <button type="submit">Book (confirmed)</button>
            </form>
          </>
        ) : null}
      </>
    ),
  });
}

async function create(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const { setup } = await loadSetup(app);
  const read = (name: string) => request.form.get(name) ?? "";
  const refuse = (status: number, error: string) => newForm(request, app, { status, error });
  const offer = offerOf(setup, read("service"));
  const service = serviceChoices(app, setup).find((s) => s.offer.service === read("service"));
  const person = setup.people.find((p) => p.id === read("person"));
  if (!offer || !service || !person) return refuse(400, "Choose a service and a person.");
  const date = read("date");
  const time = read("time");
  if (!isDate(date) || date < clockNow(app).date) return refuse(400, "Choose a day from today onwards.");
  if (!isTime(time)) return refuse(400, "Choose a time.");
  const parsed = staffSchema.safeParse({ name: read("name"), phone: read("phone"), email: read("email") });
  if (!parsed.success) return refuse(400, "Give a name and a phone number; the email address must be correct if filled in.");
  const id = await takeTime(app, {
    ...parsed.data,
    serviceId: offer.service,
    serviceName: service.name,
    personId: person.id,
    personName: nameOf(app, person.name),
    date,
    start: toMinutes(time),
    minutes: offer.minutes,
    buffer: offer.buffer,
    status: "confirmed",
    source: "staff",
    key: "",
    locale: app.website.current().locales.default,
    whatsapp: read("whatsapp") === "yes",
  });
  if (!id) return refuse(409, `${nameOf(app, person.name)} is not free then. Choose another time or person.`);
  await remember(app, id, "staff", "added by staff", request.session!.user.id);
  await audit(app.db, request.session!.user.id, "booking.added", `${id} ${date} ${time}`, app.now());
  await messengerOf(app.modules)?.announce(app, SOURCE, "confirmed", id);
  return redirect(`/admin/appointment-bookings/${id}?saved=1`);
}

async function find(app: AppContext, id: number): Promise<BookingRow> {
  const row = await app.db.get<BookingRow>("SELECT * FROM bookings WHERE id = ?", id);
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

async function show(request: AppRequest, app: AppContext, options: { status?: number; error?: string } = {}): Promise<AppResponse> {
  const row = await find(app, request.id);
  const session = request.session!;
  const site = app.website.current();
  const { setup } = await loadSetup(app);
  const today = clockNow(app).date;
  const mayUpdate = roleMay(app.modules, session.user.role, "bookings.update");
  const events = await history(app, row.id);
  const service = site.content.services.find((s) => s.id === row.service_id);
  const about = [service ? pick(service.name, row.locale, site.locales.default) : row.service_name, formatDate(row.date, row.locale), formatTime(row.start, row.locale)].join(", ");
  const opening = ui(row.locale, row.status === "confirmed" ? "bookWaConfirm" : GONE.includes(row.status) ? "bookWaCancel" : "askWaReply");
  const message = `${opening} ${about} — ${site.business.name}`;
  // A time that waits for its advance is confirmed by the payment, not by a person.
  const actions = NEXT[row.status].filter(([to]) => !(row.pay === "due" && to === "confirmed") && (to === "completed" || to === "missed" ? row.date <= today : GONE.includes(row.status) ? row.date >= today : true));
  return adminPage(app, request, {
    title: `Booking of ${row.name}`,
    status: options.status,
    main: (
      <>
        <p>
          <a href="/admin/appointment-bookings">← All bookings</a> · <a href={`/admin/appointment-bookings/calendar?view=day&date=${row.date}`}>That day</a>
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
        {OPEN.includes(row.status) && closedOn(setup, row.person_id, row.date) ? <Notice kind="warn">This day is now marked as closed. Call the visitor, then move or cancel the booking.</Notice> : null}
        <div className="panel">
          <dl>
            <Fact label="Status">
              <Badge status={row.status} pay={row.pay} />
            </Fact>
            {row.pay ? <Fact label="Advance payment">{advanceText(app, row)}</Fact> : null}
            <Fact label="Day and time">
              {formatDate(row.date)}, {span(row)}
            </Fact>
            <Fact label="Service">{row.service_name}</Fact>
            <Fact label="With">{row.person_name}</Fact>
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
          <form method="post" action={`/admin/appointment-bookings/${row.id}/status`} className="actions">
            <Csrf token={session.csrf} />
            {actions.map(([to, label]) => (
              <button key={to} type="submit" name="status" value={to} className={to === "confirmed" ? undefined : "quiet"}>
                {label}
              </button>
            ))}
          </form>
        ) : null}
        {mayUpdate && OPEN.includes(row.status) ? (
          <form method="post" action={`/admin/appointment-bookings/${row.id}/move`} className="panel narrow">
            <Csrf token={session.csrf} />
            <label>
              Day
              <input type="date" name="date" required min={today} defaultValue={row.date < today ? "" : row.date} />
            </label>
            <label>
              Time
              <input type="time" name="time" required defaultValue={toClock(row.start)} />
            </label>
            <label>
              With
              <select name="person" defaultValue={row.person_id}>
                {setup.people.some((p) => p.id === row.person_id) ? null : <option value={row.person_id}>{row.person_name}</option>}
                {setup.people.map((p) => (
                  <option key={p.id} value={p.id}>
                    {nameOf(app, p.name)}
                  </option>
                ))}
              </select>
            </label>
            <button type="submit" className="quiet">
              Move the appointment
            </button>
          </form>
        ) : null}
        {mayUpdate ? (
          <form method="post" action={`/admin/appointment-bookings/${row.id}/note`} className="panel">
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
        {roleMay(app.modules, session.user.role, "bookings.delete") ? (
          <form method="post" action={`/admin/appointment-bookings/${row.id}/delete`} className="panel narrow">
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

/** What staff read about the advance of one booking */
function advanceText(app: AppContext, row: BookingRow): string {
  const money = formatMoney(row.pay_amount, payerOf(app.modules)?.currency(app) ?? "INR");
  const zone = app.config.env.DISPLAY_TIME_ZONE ?? "Asia/Kolkata";
  if (row.pay === "due") return `${money}, waiting. The time is held until ${formatTime(wallClock(zone, payBefore(row)).minutes)}; it is confirmed by the payment itself.`;
  if (row.pay === "paid") return `${money} paid${row.status === "cancelled" || row.status === "declined" ? ". The booking is cancelled: decide about a refund under Payments" : ""}`;
  if (row.pay === "expired") return `${money} was not paid in time; the time was released`;
  return `${money} was never paid; cancelled before paying`;
}

async function change(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const row = await find(app, request.id);
  const today = clockNow(app).date;
  const wanted = NEXT[row.status].find(([to]) => to === request.form.get("status"))?.[0];
  if (!wanted) throw new HttpError(409, changed);
  if (row.pay === "due" && wanted === "confirmed") throw new HttpError(409, "This time is held until the advance is paid. It is confirmed when the payment arrives.");
  if ((wanted === "completed" || wanted === "missed") && row.date > today) throw new HttpError(409, "That day has not come yet");
  if (GONE.includes(row.status)) {
    // The time may have been given to somebody else since.
    if (row.date < today) throw new HttpError(409, "That day has passed");
    if (!(await placeBooking(app, row, { date: row.date, start: row.start, personId: row.person_id, personName: row.person_name, status: wanted }))) return show(request, app, { status: 409, error: "That time has been taken since. Add a new booking at another time." });
  } else if (!(await setStatus(app, row, wanted))) throw new HttpError(409, changed);
  await remember(app, row.id, "staff", `marked ${WORDS[wanted]}`, request.session!.user.id);
  await audit(app.db, request.session!.user.id, "booking.status", `${row.id} ${wanted}`, app.now());
  if (row.pay === "due" && GONE.includes(wanted)) {
    // The visitor is no longer asked to pay.
    await app.db.run("UPDATE bookings SET pay = 'void', hold_until = 0 WHERE id = ? AND pay = 'due'", row.id);
    await payerOf(app.modules)?.cancel(app, SOURCE, row.id);
  }
  // Marking a past visit completed or missed is the office's own record; nobody is written to.
  if (wanted === "confirmed" && row.status !== "completed" && row.status !== "missed") await messengerOf(app.modules)?.announce(app, SOURCE, "confirmed", row.id);
  if (GONE.includes(wanted)) await messengerOf(app.modules)?.announce(app, SOURCE, "cancelled", row.id);
  return redirect(`/admin/appointment-bookings/${row.id}?saved=1`);
}

async function move(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const row = await find(app, request.id);
  if (!OPEN.includes(row.status)) throw new HttpError(409, changed);
  const { setup } = await loadSetup(app);
  const date = request.form.get("date") ?? "";
  const time = request.form.get("time") ?? "";
  const id = request.form.get("person") ?? "";
  const person = setup.people.find((p) => p.id === id);
  const personName = person ? nameOf(app, person.name) : id === row.person_id ? row.person_name : "";
  if (!isDate(date) || date < clockNow(app).date) return show(request, app, { status: 400, error: "Choose a day from today onwards." });
  if (!isTime(time)) return show(request, app, { status: 400, error: "Choose a time." });
  if (!personName) return show(request, app, { status: 400, error: "Choose a person." });
  if (!(await placeBooking(app, row, { date, start: toMinutes(time), personId: id, personName, status: row.status }))) return show(request, app, { status: 409, error: `${personName} is not free then. Nothing was changed.` });
  const what = `moved from ${formatDate(row.date)} ${formatTime(row.start)} (${row.person_name}) to ${formatDate(date)} ${formatTime(toMinutes(time))} (${personName})`;
  await remember(app, row.id, "staff", what, request.session!.user.id);
  await audit(app.db, request.session!.user.id, "booking.moved", `${row.id} ${date} ${time}`, app.now());
  if (date !== row.date || toMinutes(time) !== row.start || id !== row.person_id) await messengerOf(app.modules)?.announce(app, SOURCE, "moved", row.id);
  return redirect(`/admin/appointment-bookings/${row.id}?saved=1`);
}

const staffNote = z.string().trim().max(1000).refine(noControls);

async function note(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const row = await find(app, request.id);
  const parsed = staffNote.safeParse((request.form.get("note") ?? "").replace(/\r\n/g, "\n"));
  if (!parsed.success) return show(request, app, { status: 400, error: "The note can be up to 1000 characters of plain text." });
  await app.db.run("UPDATE bookings SET staff_note = ?, updated_at = ? WHERE id = ?", parsed.data, app.now(), row.id);
  // The note itself stays out of the activity log.
  await audit(app.db, request.session!.user.id, "booking.note", String(row.id), app.now());
  return redirect(`/admin/appointment-bookings/${row.id}?saved=1`);
}

export const adminRoutes: Route[] = [
  { method: "GET", path: "/admin/appointment-bookings", access: "bookings.read", csrf: "none", description: "List of bookings", handler: list },
  { method: "GET", path: "/admin/appointment-bookings/calendar", access: "bookings.read", csrf: "none", description: "Week and day calendar", handler: calendar },
  { method: "GET", path: "/admin/appointment-bookings/new", access: "bookings.update", csrf: "none", description: "Form to add a booking", handler: (request, app) => newForm(request, app) },
  { method: "POST", path: "/admin/appointment-bookings/new", access: "bookings.update", csrf: "session", description: "Add a booking taken by staff", handler: create },
  { method: "GET", path: "/admin/appointment-bookings/:id", access: "bookings.read", csrf: "none", description: "One booking and its history", handler: (request, app) => show(request, app) },
  { method: "POST", path: "/admin/appointment-bookings/:id/status", access: "bookings.update", csrf: "session", description: "Confirm, decline, complete, cancel or restore", handler: change },
  { method: "POST", path: "/admin/appointment-bookings/:id/move", access: "bookings.update", csrf: "session", description: "Move to another day, time or person", handler: move },
  { method: "POST", path: "/admin/appointment-bookings/:id/note", access: "bookings.update", csrf: "session", description: "Save the private note", handler: note },
  {
    method: "POST",
    path: "/admin/appointment-bookings/:id/delete",
    access: "bookings.delete",
    csrf: "session",
    description: "Delete a booking",
    async handler(request, app) {
      if (request.form.get("confirm") !== "yes") throw new HttpError(400, "Tick the box to confirm the deletion");
      await find(app, request.id);
      await app.db.run("DELETE FROM bookings WHERE id = ?", request.id);
      await audit(app.db, request.session!.user.id, "booking.deleted", String(request.id), app.now());
      return redirect("/admin/appointment-bookings?deleted=1");
    },
  },
];
