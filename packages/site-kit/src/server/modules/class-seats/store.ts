/**
 * Class bookings and the seat setup in the database. Seats are taken with a single statement
 * that writes only if enough are left, so a class can never be sold beyond its seats.
 */
import { type Seats, seatsSchema } from "../../../schema";
import type { AppContext } from "../../app";
import { addDays } from "../../dates";
import { digest } from "../../security";
import { wallClock } from "./clock";

export const STATUSES = ["pending", "confirmed", "completed", "missed", "declined", "cancelled"] as const;
export type Status = (typeof STATUSES)[number];
/** Bookings that hold their seats. A past class keeps them, so history cannot be written over. */
const BUSY = "status IN ('pending', 'confirmed', 'completed', 'missed')";
export const OPEN: readonly Status[] = ["pending", "confirmed"];

export interface SeatRow {
  id: number;
  created_at: number;
  updated_at: number;
  name: string;
  phone: string;
  phone_key: string;
  email: string;
  class_id: string;
  class_name: string;
  date: string;
  start: number;
  minutes: number;
  seats: number;
  status: Status;
  source: "website" | "staff";
  staff_note: string;
  locale: string;
  whatsapp: number;
  /** "" no advance; due: held until it is paid; paid; expired: released unpaid; void: cancelled before paying */
  pay: "" | "due" | "paid" | "expired" | "void";
  /** The advance for all the seats, in paise; 0 when none */
  pay_amount: number;
  hold_until: number;
}

/** The last ten digits, so that the same phone written two ways counts once. */
export const phoneKey = (phone: string) => phone.replace(/\D/g, "").slice(-10);

export const clockNow = (app: AppContext) => wallClock(app.config.env.DISPLAY_TIME_ZONE ?? "Asia/Kolkata", app.now());

const KEEP = 50;
export const fingerprint = (setup: Seats) => digest(JSON.stringify(setup));
/** The setup delivered with the website */
export const fileSetup = (app: AppContext): Seats => app.website.base.seats ?? seatsSchema.parse({});

export interface Setup {
  setup: Seats;
  /** True when the owner's saved version is used instead of the file */
  saved: boolean;
  /** True when the website file's setup changed after the owner saved theirs */
  fileChanged: boolean;
}

export async function loadSetup(app: AppContext): Promise<Setup> {
  const base = fileSetup(app);
  const row = await app.db.get<{ base: string; setup: string }>("SELECT base, setup FROM seat_setup ORDER BY id DESC LIMIT 1");
  if (!row) return { setup: base, saved: false, fileChanged: false };
  return { setup: seatsSchema.parse(JSON.parse(row.setup)), saved: true, fileChanged: row.base !== fingerprint(base) };
}

export async function saveSetup(app: AppContext, setup: Seats, userId: number): Promise<void> {
  const result = await app.db.run("INSERT INTO seat_setup (created_at, user_id, base, setup) VALUES (?, ?, ?, ?)", app.now(), userId, fingerprint(fileSetup(app)), JSON.stringify(setup));
  await app.db.run("DELETE FROM seat_setup WHERE id <= ?", result.lastId - KEEP);
  await showSetup(app);
}

export async function forgetSetup(app: AppContext): Promise<void> {
  await app.db.run("DELETE FROM seat_setup");
  await showSetup(app);
}

/** Show the website with the rules as they are now. */
export async function showSetup(app: AppContext): Promise<void> {
  app.website.setups.seats = (await loadSetup(app)).setup;
  app.website.refresh();
}

/** Seats already held in each class on each day, from `from` to `to`. */
export async function heldBetween(app: AppContext, from: string, to: string): Promise<Map<string, number>> {
  const rows = await app.db.all<{ class_id: string; date: string; n: number }>(`SELECT class_id, date, SUM(seats) AS n FROM seat_bookings WHERE ${BUSY} AND date >= ? AND date <= ? GROUP BY class_id, date`, from, to);
  return new Map(rows.map((r) => [`${r.class_id}|${r.date}`, r.n]));
}

export const heldKey = (classId: string, date: string) => `${classId}|${date}`;

/** True when `wanted` more seats fit. Used inside the writing statements below: `?` are the class, the day, the excepted booking, the seats wanted and the seats there are. */
const ROOM = `(SELECT COALESCE(SUM(other.seats), 0) FROM seat_bookings AS other WHERE other.${BUSY} AND other.class_id = ? AND other.date = ? AND other.id <> ?) + ? <= ?`;

export interface NewBooking {
  name: string;
  phone: string;
  email: string;
  classId: string;
  className: string;
  date: string;
  start: number;
  minutes: number;
  seats: number;
  /** How many seats the class has now */
  capacity: number;
  status: Status;
  source: SeatRow["source"];
  key: string;
  locale: string;
  whatsapp: boolean;
  /** An advance to be paid first: the seats are held until `holdUntil` */
  advance?: { amount: number; holdUntil: number };
}

/**
 * Write a booking only if enough seats are left. `limit` also refuses it when the phone
 * number already has that many open bookings from today. Returns 0 when refused.
 */
export async function takeSeats(app: AppContext, booking: NewBooking, limit?: { most: number; today: string }): Promise<number> {
  const now = app.now();
  const key = phoneKey(booking.phone);
  const result = await app.db.run(
    `INSERT INTO seat_bookings (created_at, updated_at, name, phone, phone_key, email, class_id, class_name, date, start, minutes, seats, status, source, key_digest, locale, whatsapp, pay, pay_amount, hold_until)
     SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
     WHERE ${ROOM}${limit ? " AND (SELECT COUNT(*) FROM seat_bookings WHERE phone_key = ? AND status IN ('pending', 'confirmed') AND date >= ?) < ?" : ""}`,
    now,
    now,
    booking.name,
    booking.phone,
    key,
    booking.email,
    booking.classId,
    booking.className,
    booking.date,
    booking.start,
    booking.minutes,
    booking.seats,
    booking.status,
    booking.source,
    booking.key ? digest(booking.key) : "",
    booking.locale,
    booking.whatsapp ? 1 : 0,
    booking.advance ? "due" : "",
    booking.advance?.amount ?? 0,
    booking.advance?.holdUntil ?? 0,
    booking.classId,
    booking.date,
    0,
    booking.seats,
    booking.capacity,
    ...(limit ? [key, limit.today, limit.most] : []),
  );
  return result.changes ? result.lastId : 0;
}

export const openForPhone = async (app: AppContext, phone: string, from: string) => (await app.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM seat_bookings WHERE phone_key = ? AND status IN ('pending', 'confirmed') AND date >= ?", phoneKey(phone), from))?.n ?? 0;

export interface Place {
  classId: string;
  className: string;
  date: string;
  start: number;
  minutes: number;
  capacity: number;
  status: Status;
}

/** Move a booking to another class or day, or bring a cancelled one back, only if its seats fit there. */
export async function placeBooking(app: AppContext, row: SeatRow, to: Place): Promise<boolean> {
  const result = await app.db.run(
    `UPDATE seat_bookings SET class_id = ?, class_name = ?, date = ?, start = ?, minutes = ?, status = ?, updated_at = ? WHERE id = ? AND status = ? AND ${ROOM.replace("+ ? <= ?", "+ seat_bookings.seats <= ?")}`,
    to.classId,
    to.className,
    to.date,
    to.start,
    to.minutes,
    to.status,
    app.now(),
    row.id,
    row.status,
    to.classId,
    to.date,
    row.id,
    to.capacity,
  );
  return result.changes > 0;
}

/** Change only the state, and only if nobody changed it meanwhile. */
export async function setStatus(app: AppContext, row: SeatRow, status: Status): Promise<boolean> {
  return (await app.db.run("UPDATE seat_bookings SET status = ?, updated_at = ? WHERE id = ? AND status = ?", status, app.now(), row.id, row.status)).changes > 0;
}

export const remember = (app: AppContext, booking: number, who: "visitor" | "staff", what: string, userId: number | null = null) => app.db.run("INSERT INTO seat_events (booking_id, at, user_id, who, what) VALUES (?, ?, ?, ?, ?)", booking, app.now(), userId, who, what);

export const history = (app: AppContext, booking: number) => app.db.all<{ at: number; who: string; what: string; name: string | null }>("SELECT e.at, e.who, e.what, u.name FROM seat_events e LEFT JOIN users u ON u.id = e.user_id WHERE e.booking_id = ? ORDER BY e.id", booking);

/**
 * Open bookings from today on that fall on a day when the class is no longer held, in a
 * class no longer listed, or beyond the seats the class now has.
 */
export async function outOfPlace(app: AppContext, setup: Seats, today: string, held: (classId: string, date: string) => boolean): Promise<SeatRow[]> {
  const rows = await app.db.all<SeatRow>("SELECT * FROM seat_bookings WHERE status IN ('pending', 'confirmed') AND date >= ? AND date <= ? ORDER BY date, start", today, addDays(today, 365));
  const totals = new Map<string, number>();
  for (const r of rows) totals.set(`${r.class_id}|${r.date}`, (totals.get(`${r.class_id}|${r.date}`) ?? 0) + r.seats);
  return rows.filter((r) => {
    const entry = setup.classes.find((c) => c.id === r.class_id);
    return !entry || !held(r.class_id, r.date) || (totals.get(`${r.class_id}|${r.date}`) ?? 0) > entry.seats;
  });
}
