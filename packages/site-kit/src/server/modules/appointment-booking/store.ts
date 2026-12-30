/**
 * Bookings and the booking setup in the database. A time is taken with a single statement
 * that writes only if the person is still free, so two people can never get the same time.
 */
import { type Booking, bookingSchema } from "../../../schema";
import type { AppContext } from "../../app";
import { addDays } from "../../dates";
import { digest } from "../../security";
import { type Busy, wallClock } from "./slots";

export const STATUSES = ["pending", "confirmed", "completed", "missed", "declined", "cancelled"] as const;
export type Status = (typeof STATUSES)[number];
/** Bookings that occupy their time. A past appointment keeps it, so history cannot be written over. */
const BUSY = "status IN ('pending', 'confirmed', 'completed', 'missed')";
export const OPEN: readonly Status[] = ["pending", "confirmed"];

export interface BookingRow {
  id: number;
  created_at: number;
  updated_at: number;
  name: string;
  phone: string;
  phone_key: string;
  email: string;
  service_id: string;
  service_name: string;
  person_id: string;
  person_name: string;
  date: string;
  start: number;
  minutes: number;
  until: number;
  status: Status;
  source: "website" | "staff";
  staff_note: string;
  locale: string;
  /** 1 when the person asked for WhatsApp messages */
  whatsapp: number;
  /** "" no advance; due: held until it is paid; paid; expired: the time was released unpaid; void: cancelled before paying */
  pay: "" | "due" | "paid" | "expired" | "void";
  /** The advance in paise, 0 when none */
  pay_amount: number;
  /** While the advance is due: when the time is released, ms since 1970 */
  hold_until: number;
}

/** The last ten digits, so that the same phone written two ways counts once. */
export const phoneKey = (phone: string) => phone.replace(/\D/g, "").slice(-10);

export const clockNow = (app: AppContext) => wallClock(app.config.env.DISPLAY_TIME_ZONE ?? "Asia/Kolkata", app.now());

const KEEP = 50;
export const fingerprint = (setup: Booking) => digest(JSON.stringify(setup));
/** The setup delivered with the website */
export const fileSetup = (app: AppContext): Booking => app.website.base.booking ?? bookingSchema.parse({});

export interface Setup {
  setup: Booking;
  /** True when the owner's saved version is used instead of the file */
  saved: boolean;
  /** True when the website file's setup changed after the owner saved theirs */
  fileChanged: boolean;
}

export async function loadSetup(app: AppContext): Promise<Setup> {
  const base = fileSetup(app);
  const row = await app.db.get<{ base: string; setup: string }>("SELECT base, setup FROM booking_setup ORDER BY id DESC LIMIT 1");
  if (!row) return { setup: base, saved: false, fileChanged: false };
  return { setup: bookingSchema.parse(JSON.parse(row.setup)), saved: true, fileChanged: row.base !== fingerprint(base) };
}

export async function saveSetup(app: AppContext, setup: Booking, userId: number): Promise<void> {
  const result = await app.db.run("INSERT INTO booking_setup (created_at, user_id, base, setup) VALUES (?, ?, ?, ?)", app.now(), userId, fingerprint(fileSetup(app)), JSON.stringify(setup));
  await app.db.run("DELETE FROM booking_setup WHERE id <= ?", result.lastId - KEEP);
  await showSetup(app);
}

export async function forgetSetup(app: AppContext): Promise<void> {
  await app.db.run("DELETE FROM booking_setup");
  await showSetup(app);
}

/** Show the website with the rules as they are now. */
export async function showSetup(app: AppContext): Promise<void> {
  app.website.setups.booking = (await loadSetup(app)).setup;
  app.website.refresh();
}

export async function busyBetween(app: AppContext, from: string, to: string, except = 0): Promise<Busy[]> {
  return app.db.all<Busy>(`SELECT person_id AS person, date, start, until FROM bookings WHERE ${BUSY} AND date >= ? AND date <= ? AND id <> ?`, from, to, except);
}

/** True when nobody else holds any of that time. Used inside the writing statements below. */
const FREE = `NOT EXISTS (SELECT 1 FROM bookings AS other WHERE other.${BUSY} AND other.person_id = ? AND other.date = ? AND other.start < ? AND other.until > ? AND other.id <> ?)`;
const freeValues = (person: string, date: string, start: number, until: number, except: number) => [person, date, until, start, except];

export interface NewBooking {
  name: string;
  phone: string;
  email: string;
  serviceId: string;
  serviceName: string;
  personId: string;
  personName: string;
  date: string;
  start: number;
  minutes: number;
  buffer: number;
  status: Status;
  source: BookingRow["source"];
  key: string;
  locale: string;
  whatsapp: boolean;
  /** An advance to be paid first: the time is held until `holdUntil` */
  advance?: { amount: number; holdUntil: number };
}

/**
 * Write a booking only if the person is free then. `limit` also refuses it when the phone
 * number already has that many open appointments from today. Returns 0 when refused.
 */
export async function takeTime(app: AppContext, booking: NewBooking, limit?: { most: number; today: string }): Promise<number> {
  const now = app.now();
  const until = booking.start + booking.minutes + booking.buffer;
  const key = phoneKey(booking.phone);
  const result = await app.db.run(
    `INSERT INTO bookings (created_at, updated_at, name, phone, phone_key, email, service_id, service_name, person_id, person_name, date, start, minutes, until, status, source, key_digest, locale, whatsapp, pay, pay_amount, hold_until)
     SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
     WHERE ${FREE}${limit ? " AND (SELECT COUNT(*) FROM bookings WHERE phone_key = ? AND status IN ('pending', 'confirmed') AND date >= ?) < ?" : ""}`,
    now,
    now,
    booking.name,
    booking.phone,
    key,
    booking.email,
    booking.serviceId,
    booking.serviceName,
    booking.personId,
    booking.personName,
    booking.date,
    booking.start,
    booking.minutes,
    until,
    booking.status,
    booking.source,
    booking.key ? digest(booking.key) : "",
    booking.locale,
    booking.whatsapp ? 1 : 0,
    booking.advance ? "due" : "",
    booking.advance?.amount ?? 0,
    booking.advance?.holdUntil ?? 0,
    ...freeValues(booking.personId, booking.date, booking.start, until, 0),
    ...(limit ? [key, limit.today, limit.most] : []),
  );
  return result.changes ? result.lastId : 0;
}

export const openForPhone = async (app: AppContext, phone: string, from: string) => (await app.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM bookings WHERE phone_key = ? AND status IN ('pending', 'confirmed') AND date >= ?", phoneKey(phone), from))?.n ?? 0;

/** Move a booking, or bring a cancelled one back, only if the new time is free. */
export async function placeBooking(app: AppContext, row: BookingRow, to: { date: string; start: number; personId: string; personName: string; status: Status }): Promise<boolean> {
  const until = to.start + (row.until - row.start);
  const result = await app.db.run(
    `UPDATE bookings SET date = ?, start = ?, until = ?, person_id = ?, person_name = ?, status = ?, updated_at = ? WHERE id = ? AND status = ? AND ${FREE}`,
    to.date,
    to.start,
    until,
    to.personId,
    to.personName,
    to.status,
    app.now(),
    row.id,
    row.status,
    ...freeValues(to.personId, to.date, to.start, until, row.id),
  );
  return result.changes > 0;
}

/** Change only the state, and only if nobody changed it meanwhile. */
export async function setStatus(app: AppContext, row: BookingRow, status: Status): Promise<boolean> {
  return (await app.db.run("UPDATE bookings SET status = ?, updated_at = ? WHERE id = ? AND status = ?", status, app.now(), row.id, row.status)).changes > 0;
}

export const remember = (app: AppContext, booking: number, who: "visitor" | "staff", what: string, userId: number | null = null) => app.db.run("INSERT INTO booking_events (booking_id, at, user_id, who, what) VALUES (?, ?, ?, ?, ?)", booking, app.now(), userId, who, what);

export const history = (app: AppContext, booking: number) => app.db.all<{ at: number; who: string; what: string; name: string | null }>("SELECT e.at, e.who, e.what, u.name FROM booking_events e LEFT JOIN users u ON u.id = e.user_id WHERE e.booking_id = ? ORDER BY e.id", booking);

/** Open bookings from today on that fall on a closed day or on a person no longer listed. */
export async function outOfPlace(app: AppContext, setup: Booking, today: string): Promise<BookingRow[]> {
  const rows = await app.db.all<BookingRow>("SELECT * FROM bookings WHERE status IN ('pending', 'confirmed') AND date >= ? AND date <= ? ORDER BY date, start", today, addDays(today, 365));
  return rows.filter((r) => !setup.people.some((p) => p.id === r.person_id) || setup.closed.some((c) => (!c.person || c.person === r.person_id) && c.from <= r.date && r.date <= c.to));
}
