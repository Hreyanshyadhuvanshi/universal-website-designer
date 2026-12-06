/** Staff screens: the list, the register of a day, one booking, and adding a booking taken on the phone. */
import { z } from "zod";
import { digitsForWhatsApp } from "../../../context";
import { pick, ui } from "../../../i18n";
import { emailSchema, phoneSchema, type Rooms } from "../../../schema";
import { audit } from "../../accounts";
import type { AppContext } from "../../app";
import { messengerOf, payerOf, roleMay, type Route } from "../../contract";
import { addDays, formatMoney, formatMoment, isDate, oneLine } from "../../dates";
import { type AppRequest, type AppResponse, HttpError, redirect } from "../../http";
import { noControls } from "../../security";
import { adminPage, Csrf, Notice } from "../../views";
import { formatDate, formatStay, formatTime, nightsBetween, wallClock } from "./clock";
import { SOURCE } from "./notices";
import { payBefore } from "./paying";
import { channelsFor } from "./public";
import { closedFor, fitting, freeUnits, kindOf, totalOf } from "./rooms";
import { busyBetween, type Candidate, clockNow, history, loadSetup, namer, OPEN, placeBooking, remember, type RoomRow, setStatus, type Status, takeRoom } from "./store";

const PAGE_SIZE = 25;
/** The longest stay staff can write down by hand */
const MOST_NIGHTS = 120;
const NEXT: Record<Status, [Status, string][]> = {
  pending: [["confirmed", "Confirm"], ["declined", "Decline"], ["cancelled", "Cancel"]],
  confirmed: [["completed", "Mark as stayed"], ["missed", "Did not come"], ["cancelled", "Cancel"]],
  completed: [["confirmed", "Back to confirmed"]],
  missed: [["confirmed", "Back to confirmed"]],
  declined: [["confirmed", "Restore and confirm"]],
  cancelled: [["confirmed", "Restore and confirm"]],
};
const WORDS: Record<Status, string> = { pending: "waiting", confirmed: "confirmed", completed: "stayed", missed: "did not come", declined: "declined", cancelled: "cancelled" };
const GONE: readonly Status[] = ["declined", "cancelled"];

const Badge = ({ status, pay = "" }: { status: Status; pay?: RoomRow["pay"] }) => <span className={`badge badge-${status}`}>{pay === "due" && status === "pending" ? "waiting for payment" : WORDS[status]}</span>;

function Rows({ rows }: { rows: RoomRow[] }) {
  return (
    <div className="scroll inbox">
      <table>
        <thead>
          <tr>
            <th scope="col">Stay</th>
            <th scope="col">Name</th>
            <th scope="col">Phone</th>
            <th scope="col">Guests</th>
            <th scope="col">Room</th>
            <th scope="col">Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className={r.status === "pending" && r.pay !== "due" ? "new" : undefined}>
              <td>{`${formatStay(r.check_in, r.check_out)} (${r.nights})`}</td>
              <td>
                <a href={`/admin/room-bookings/${r.id}`}>{r.name}</a>
              </td>
              <td>{r.phone}</td>
              <td>{r.guests}</td>
              <td>{r.room_name}</td>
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
    <a href="/admin/room-bookings/day" aria-current={current === "day" ? "page" : undefined}>
      Rooms by day
    </a>
    {["upcoming", "waiting", "arriving", "inhouse", "past", "cancelled", "all"].map((v) => (
      <a key={v} href={`/admin/room-bookings?view=${v}`} aria-current={current === v ? "page" : undefined}>
        {v}
      </a>
    ))}
    <a href="/admin/room-bookings/new">Add a booking</a>
  </p>
);

async function list(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const today = clockNow(app).date;
  const views: Record<string, [string, string[], string]> = {
    upcoming: ["WHERE status IN ('pending', 'confirmed') AND check_out > ?", [today], "check_in, id"],
    waiting: ["WHERE status = 'pending' AND check_out > ?", [today], "check_in, id"],
    arriving: ["WHERE check_in = ? AND status NOT IN ('declined', 'cancelled')", [today], "id"],
    inhouse: ["WHERE check_in <= ? AND check_out > ? AND status NOT IN ('declined', 'cancelled')", [today, today], "check_out, id"],
    past: ["WHERE check_out <= ?", [today], "check_in DESC, id DESC"],
    cancelled: ["WHERE status IN ('declined', 'cancelled')", [], "check_in DESC, id DESC"],
    all: ["", [], "id DESC"],
  };
  const asked = request.query.get("view") ?? "";
  const view = Object.hasOwn(views, asked) ? asked : "upcoming";
  const [where, params, order] = views[view] as [string, string[], string];
  const page = Math.min(Math.max(Math.trunc(Number(request.query.get("page"))) || 1, 1), 100_000);
  const total = (await app.db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM room_bookings ${where}`, ...params))?.n ?? 0;
  const rows = await app.db.all<RoomRow>(`SELECT * FROM room_bookings ${where} ORDER BY ${order} LIMIT ? OFFSET ?`, ...params, PAGE_SIZE, (page - 1) * PAGE_SIZE);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  return adminPage(app, request, {
    title: "Room bookings",
    main: (
      <>
        {request.query.has("deleted") ? <Notice kind="ok">The booking was deleted.</Notice> : null}
        <Tabs current={view} />
        <p className="hint">{total} found</p>
        {rows.length ? <Rows rows={rows} /> : <p>No bookings here.</p>}
        {pages > 1 ? (
          <p className="actions">
            {page > 1 ? <a href={`/admin/room-bookings?view=${view}&page=${page - 1}`}>Previous</a> : null}
            <span>
              Page {page} of {pages}
            </span>
            {page < pages ? <a href={`/admin/room-bookings?view=${view}&page=${page + 1}`}>Next</a> : null}
          </p>
        ) : null}
      </>
    ),
  });
}

/** One day at the hotel: who arrives, who is staying, who leaves, and how many rooms of each kind are free that night. */
async function plan(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const { setup } = await loadSetup(app);
  const today = clockNow(app).date;
  const asked = request.query.get("date") ?? "";
  const date = isDate(asked) && asked > "2000" && asked < "2200" ? asked : today;
  const rows = await app.db.all<RoomRow>("SELECT * FROM room_bookings WHERE check_in <= ? AND check_out >= ? AND status NOT IN ('declined', 'cancelled') ORDER BY check_in, id LIMIT 2000", date, date);
  const arriving = rows.filter((r) => r.check_in === date);
  const staying = rows.filter((r) => r.check_in < date && r.check_out > date);
  const leaving = rows.filter((r) => r.check_out === date);
  const busy = await busyBetween(app, date, addDays(date, 1));
  const link = (day: string) => `/admin/room-bookings/day?date=${day}`;
  const language = app.website.current().locales.default;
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
        <div className="scroll inbox">
          <table>
            <thead>
              <tr>
                <th scope="col">Room type</th>
                <th scope="col">Rooms</th>
                <th scope="col">Free that night</th>
                <th scope="col">Closed</th>
              </tr>
            </thead>
            <tbody>
              {setup.rooms.map((k) => {
                const closed = closedFor(setup, k.id, date, addDays(date, 1));
                return (
                  <tr key={k.id}>
                    <td>{pick(k.name, language, language)}</td>
                    <td>{k.count}</td>
                    <td>{closed ? 0 : freeUnits(k, busy, date, addDays(date, 1)).length}</td>
                    <td>{closed ? closed.note || "closed" : ""}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <h2>Arriving ({arriving.length})</h2>
        {arriving.length ? <Rows rows={arriving} /> : <p className="hint">Nobody arrives.</p>}
        <h2>Staying ({staying.length})</h2>
        {staying.length ? <Rows rows={staying} /> : <p className="hint">Nobody is staying over from before.</p>}
        <h2>Leaving ({leaving.length})</h2>
        {leaving.length ? <Rows rows={leaving} /> : <p className="hint">Nobody leaves.</p>}
        {date >= today ? (
          <p>
            <a href={`/admin/room-bookings/new?checkin=${date}`}>Add a booking from this day</a>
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
  note: oneLine(200),
});

/** Every room of the kinds that hold the party, the chosen kind only when one is named. */
const roomsFor = (setup: Rooms, guests: number, wanted: string): Candidate[] =>
  fitting(setup, guests)
    .filter((k) => !wanted || k.id === wanted)
    .flatMap((kind) => Array.from({ length: kind.count }, (_, i) => ({ kind, unit: i + 1 })));

/** The stay as staff wrote it, from today on and not longer than the most staff can write. */
function staffStay(app: AppContext, checkIn: string, checkOut: string): { nights: number } | null {
  if (!isDate(checkIn) || !isDate(checkOut) || checkIn < clockNow(app).date || checkOut <= checkIn) return null;
  const nights = nightsBetween(checkIn, checkOut);
  return nights <= MOST_NIGHTS ? { nights } : null;
}

async function newForm(request: AppRequest, app: AppContext, options: { status?: number; error?: string } = {}): Promise<AppResponse> {
  const { setup } = await loadSetup(app);
  const input = request.method === "POST" ? request.form : request.query;
  const today = clockNow(app).date;
  const asked = input.get("checkin") ?? "";
  const checkIn = isDate(asked) && asked >= today ? asked : today;
  const session = request.session!;
  const channels = await channelsFor(app);
  const language = app.website.current().locales.default;
  return adminPage(app, request, {
    title: "Add a room booking",
    status: options.status,
    main: (
      <>
        <p>
          <a href="/admin/room-bookings">← All room bookings</a>
        </p>
        {options.error ? <Notice kind="error">{options.error}</Notice> : null}
        {setup.rooms.length ? (
          <form method="post" action="/admin/room-bookings/new" className="panel narrow">
            <Csrf token={session.csrf} />
            <label>
              Check-in
              <input type="date" name="checkin" required min={today} defaultValue={checkIn} />
            </label>
            <label>
              Check-out
              <input type="date" name="checkout" required min={addDays(today, 1)} defaultValue={input.get("checkout") ?? ""} />
            </label>
            <label>
              Guests
              <input type="number" name="guests" required min={1} max={50} defaultValue={input.get("guests") ?? "2"} />
            </label>
            <label>
              Room type
              <select name="room" defaultValue={input.get("room") ?? ""}>
                <option value="">Any room that fits (the smallest first)</option>
                {setup.rooms.map((k) => (
                  <option key={k.id} value={k.id}>
                    {pick(k.name, language, language)} (up to {k.guests})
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
          <p>No room is set up yet. Add one under Room setup.</p>
        )}
      </>
    ),
  });
}

async function create(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const { setup } = await loadSetup(app);
  const read = (name: string) => request.form.get(name) ?? "";
  const refuse = (status: number, error: string) => newForm(request, app, { status, error });
  const checkIn = read("checkin");
  const checkOut = read("checkout");
  const stay = staffStay(app, checkIn, checkOut);
  if (!stay) return refuse(400, `Choose a check-in day from today onwards and a later check-out day (at most ${MOST_NIGHTS} nights).`);
  const parsed = staffSchema.safeParse({ name: read("name"), phone: read("phone"), email: read("email"), guests: read("guests"), note: read("note") });
  if (!parsed.success) return refuse(400, "Give a name, a phone number and the guests; the email address must be correct if filled in.");
  const wanted = read("room");
  if (wanted && !kindOf(setup, wanted)) return refuse(400, "Choose a room type.");
  const rooms = roomsFor(setup, parsed.data.guests, wanted);
  if (!rooms.length) return refuse(409, "No room holds that many guests.");
  const busy = await busyBetween(app, checkIn, checkOut);
  // The smallest kind that is free first: a couple is not given the family suite.
  const free = rooms.filter((r) => freeUnits(r.kind, busy, checkIn, checkOut).includes(r.unit)).sort((a, b) => a.kind.guests - b.kind.guests);
  const kind = free[0]?.kind;
  const id = kind
    ? await takeRoom(
        app,
        {
          name: parsed.data.name,
          phone: parsed.data.phone,
          email: parsed.data.email,
          checkIn,
          checkOut,
          guests: parsed.data.guests,
          total: totalOf(kind, stay.nights),
          status: "confirmed",
          source: "staff",
          key: "",
          visitorNote: parsed.data.note,
          locale: app.website.current().locales.default,
          whatsapp: read("whatsapp") === "yes",
        },
        free.filter((r) => r.kind === kind),
        namer(app),
      )
    : 0;
  if (!id) return refuse(409, "No room is free on those nights for that many guests. Try other dates or another room type.");
  await remember(app, id, "staff", "added by staff", request.session!.user.id);
  await audit(app.db, request.session!.user.id, "rooms.added", `${id} ${checkIn} ${checkOut}`, app.now());
  await messengerOf(app.modules)?.announce(app, SOURCE, "confirmed", id);
  return redirect(`/admin/room-bookings/${id}?saved=1`);
}

async function find(app: AppContext, id: number): Promise<RoomRow> {
  const row = await app.db.get<RoomRow>("SELECT * FROM room_bookings WHERE id = ?", id);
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
function advanceText(app: AppContext, row: RoomRow): string {
  const money = formatMoney(row.pay_amount, payerOf(app.modules)?.currency(app) ?? "INR");
  const zone = app.config.env.DISPLAY_TIME_ZONE ?? "Asia/Kolkata";
  if (row.pay === "due") return `${money}, waiting. The room is held until ${formatTime(wallClock(zone, payBefore(row)).minutes)}; it is confirmed by the payment itself.`;
  if (row.pay === "paid") return `${money} paid${row.status === "cancelled" || row.status === "declined" ? ". The booking is cancelled: decide about a refund under Payments" : ""}`;
  if (row.pay === "expired") return `${money} was not paid in time; the room was released`;
  return `${money} was never paid; cancelled before paying`;
}

async function show(request: AppRequest, app: AppContext, options: { status?: number; error?: string } = {}): Promise<AppResponse> {
  const row = await find(app, request.id);
  const session = request.session!;
  const site = app.website.current();
  const { setup } = await loadSetup(app);
  const today = clockNow(app).date;
  const mayUpdate = roleMay(app.modules, session.user.role, "rooms.update");
  const events = await history(app, row.id);
  const about = [formatStay(row.check_in, row.check_out, row.locale), `${row.guests}`].join(", ");
  const opening = ui(row.locale, row.status === "confirmed" ? "bookWaConfirm" : GONE.includes(row.status) ? "bookWaCancel" : "askWaReply");
  const message = `${opening} ${about} — ${site.business.name}`;
  // A room that waits for its advance is confirmed by the payment, not by a person.
  const actions = NEXT[row.status].filter(([to]) => !(row.pay === "due" && to === "confirmed") && (to === "completed" || to === "missed" ? row.check_in <= today : GONE.includes(row.status) ? row.check_out > today : true));
  const listed = kindOf(setup, row.room_id);
  const fits = !!listed && row.unit <= listed.count && listed.guests >= row.guests && !closedFor(setup, row.room_id, row.check_in, row.check_out);
  const language = site.locales.default;
  const currency = payerOf(app.modules)?.currency(app) ?? "INR";
  return adminPage(app, request, {
    title: `Booking of ${row.name}`,
    status: options.status,
    main: (
      <>
        <p>
          <a href="/admin/room-bookings">← All room bookings</a> · <a href={`/admin/room-bookings/day?date=${row.check_in}`}>That day</a>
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
        {OPEN.includes(row.status) && !fits ? <Notice kind="warn">This room is no longer there, is too small for the party, or is closed on these nights. Call the visitor, then move or cancel the booking.</Notice> : null}
        <div className="panel">
          <dl>
            <Fact label="Status">
              <Badge status={row.status} pay={row.pay} />
            </Fact>
            {row.pay ? <Fact label="Advance payment">{advanceText(app, row)}</Fact> : null}
            <Fact label="Check-in">{formatDate(row.check_in)}</Fact>
            <Fact label="Check-out">{formatDate(row.check_out)}</Fact>
            <Fact label="Nights">{row.nights}</Fact>
            <Fact label="Guests">{row.guests}</Fact>
            <Fact label="Room">{row.room_name}</Fact>
            {row.total ? <Fact label="Price of the stay">{formatMoney(row.total, currency)}</Fact> : null}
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
          <form method="post" action={`/admin/room-bookings/${row.id}/status`} className="actions">
            <Csrf token={session.csrf} />
            {actions.map(([to, label]) => (
              <button key={to} type="submit" name="status" value={to} className={to === "confirmed" ? undefined : "quiet"}>
                {label}
              </button>
            ))}
          </form>
        ) : null}
        {mayUpdate && OPEN.includes(row.status) ? (
          <form method="post" action={`/admin/room-bookings/${row.id}/move`} className="panel narrow">
            <Csrf token={session.csrf} />
            <label>
              Check-in
              <input type="date" name="checkin" required min={today} defaultValue={row.check_in < today ? "" : row.check_in} />
            </label>
            <label>
              Check-out
              <input type="date" name="checkout" required min={addDays(today, 1)} defaultValue={row.check_out} />
            </label>
            <label>
              Guests
              <input type="number" name="guests" required min={1} max={50} defaultValue={row.guests} />
            </label>
            <label>
              Room type
              <select name="room" defaultValue={row.room_id}>
                {setup.rooms.map((k) => (
                  <option key={k.id} value={k.id}>
                    {pick(k.name, language, language)} (up to {k.guests})
                  </option>
                ))}
              </select>
            </label>
            <button type="submit" className="quiet">
              Move the booking
            </button>
          </form>
        ) : null}
        {mayUpdate ? (
          <form method="post" action={`/admin/room-bookings/${row.id}/note`} className="panel">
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
        {roleMay(app.modules, session.user.role, "rooms.delete") ? (
          <form method="post" action={`/admin/room-bookings/${row.id}/delete`} className="panel narrow">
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
  if (row.pay === "due" && wanted === "confirmed") throw new HttpError(409, "This room is held until the advance is paid. It is confirmed when the payment arrives.");
  if ((wanted === "completed" || wanted === "missed") && row.check_in > today) throw new HttpError(409, "The stay has not begun yet");
  if (GONE.includes(row.status)) {
    // The room may have been given to somebody else since.
    if (row.check_out <= today) throw new HttpError(409, "That stay is over");
    const own = roomsFor(setup, row.guests, row.room_id);
    const back = await placeBooking(app, row, { checkIn: row.check_in, checkOut: row.check_out, guests: row.guests, total: row.total, status: wanted }, own, namer(app));
    if (!back) return show(request, app, { status: 409, error: "No room of this kind is free on those nights any more. Add a new booking for other dates." });
  } else if (!(await setStatus(app, row, wanted))) throw new HttpError(409, changed);
  await remember(app, row.id, "staff", `marked ${WORDS[wanted]}`, request.session!.user.id);
  await audit(app.db, request.session!.user.id, "rooms.status", `${row.id} ${wanted}`, app.now());
  if (row.pay === "due" && GONE.includes(wanted)) {
    // The visitor is no longer asked to pay.
    await app.db.run("UPDATE room_bookings SET pay = 'void', hold_until = 0 WHERE id = ? AND pay = 'due'", row.id);
    await payerOf(app.modules)?.cancel(app, SOURCE, row.id);
  }
  // Marking a past stay as stayed or missed is the office's own record; nobody is written to.
  if (wanted === "confirmed" && row.status !== "completed" && row.status !== "missed") await messengerOf(app.modules)?.announce(app, SOURCE, "confirmed", row.id);
  if (GONE.includes(wanted)) await messengerOf(app.modules)?.announce(app, SOURCE, "cancelled", row.id);
  return redirect(`/admin/room-bookings/${row.id}?saved=1`);
}

async function move(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const row = await find(app, request.id);
  if (!OPEN.includes(row.status)) throw new HttpError(409, changed);
  const { setup } = await loadSetup(app);
  const checkIn = request.form.get("checkin") ?? "";
  const checkOut = request.form.get("checkout") ?? "";
  const guests = Math.trunc(Number(request.form.get("guests")));
  const wanted = request.form.get("room") ?? "";
  const stay = staffStay(app, checkIn, checkOut);
  if (!stay) return show(request, app, { status: 400, error: `Choose a check-in day from today onwards and a later check-out day (at most ${MOST_NIGHTS} nights).` });
  if (!(guests >= 1 && guests <= 50)) return show(request, app, { status: 400, error: "Give the number of guests." });
  const kind = kindOf(setup, wanted);
  if (!kind || kind.guests < guests) return show(request, app, { status: 400, error: "Choose a room type that holds the party." });
  // The price follows the room; a kind without a price keeps the price it was booked at.
  const total = kind.price ? totalOf(kind, stay.nights) : kind.id === row.room_id ? row.total : 0;
  if (!(await placeBooking(app, row, { checkIn, checkOut, guests, total, status: row.status }, roomsFor(setup, guests, kind.id), namer(app)))) return show(request, app, { status: 409, error: "No room of that type is free on those nights. Nothing was changed." });
  await remember(app, row.id, "staff", `moved from ${formatStay(row.check_in, row.check_out)} for ${row.guests} to ${formatStay(checkIn, checkOut)} for ${guests}`, request.session!.user.id);
  await audit(app.db, request.session!.user.id, "rooms.moved", `${row.id} ${checkIn} ${checkOut}`, app.now());
  await messengerOf(app.modules)?.announce(app, SOURCE, "moved", row.id);
  return redirect(`/admin/room-bookings/${row.id}?saved=1`);
}

const staffNote = z.string().trim().max(1000).refine(noControls);

async function note(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const row = await find(app, request.id);
  const parsed = staffNote.safeParse((request.form.get("note") ?? "").replace(/\r\n/g, "\n"));
  if (!parsed.success) return show(request, app, { status: 400, error: "The note can be up to 1000 characters of plain text." });
  await app.db.run("UPDATE room_bookings SET staff_note = ?, updated_at = ? WHERE id = ?", parsed.data, app.now(), row.id);
  // The note itself stays out of the activity log.
  await audit(app.db, request.session!.user.id, "rooms.note", String(row.id), app.now());
  return redirect(`/admin/room-bookings/${row.id}?saved=1`);
}

export const adminRoutes: Route[] = [
  { method: "GET", path: "/admin/room-bookings", access: "rooms.read", csrf: "none", description: "List of room bookings", handler: list },
  { method: "GET", path: "/admin/room-bookings/day", access: "rooms.read", csrf: "none", description: "Arrivals, guests staying, departures and free rooms of one day", handler: plan },
  { method: "GET", path: "/admin/room-bookings/new", access: "rooms.update", csrf: "none", description: "Form to add a room booking", handler: (request, app) => newForm(request, app) },
  { method: "POST", path: "/admin/room-bookings/new", access: "rooms.update", csrf: "session", description: "Add a room booking taken by staff", handler: create },
  { method: "GET", path: "/admin/room-bookings/:id", access: "rooms.read", csrf: "none", description: "One room booking and its history", handler: (request, app) => show(request, app) },
  { method: "POST", path: "/admin/room-bookings/:id/status", access: "rooms.update", csrf: "session", description: "Confirm, decline, mark stayed, cancel or restore", handler: change },
  { method: "POST", path: "/admin/room-bookings/:id/move", access: "rooms.update", csrf: "session", description: "Move to other dates, a different party size or another room type", handler: move },
  { method: "POST", path: "/admin/room-bookings/:id/note", access: "rooms.update", csrf: "session", description: "Save the private note", handler: note },
  {
    method: "POST",
    path: "/admin/room-bookings/:id/delete",
    access: "rooms.delete",
    csrf: "session",
    description: "Delete a room booking",
    async handler(request, app) {
      if (request.form.get("confirm") !== "yes") throw new HttpError(400, "Tick the box to confirm the deletion");
      await find(app, request.id);
      await app.db.run("DELETE FROM room_bookings WHERE id = ?", request.id);
      await audit(app.db, request.session!.user.id, "rooms.deleted", String(request.id), app.now());
      return redirect("/admin/room-bookings?deleted=1");
    },
  },
];
