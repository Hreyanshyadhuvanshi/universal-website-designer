/**
 * Table bookings and the table setup in the database. A table is taken with one statement that
 * writes only if no booking holds that table at any moment of the stay, so two parties can
 * never be given the same table.
 */
import { pick } from "../../../i18n";
import { type Tables, tablesSchema } from "../../../schema";
import type { AppContext } from "../../app";
import { addDays } from "../../dates";
import { digest } from "../../security";
import { wallClock } from "./clock";
import type { Busy, Unit } from "./tables";

export const STATUSES = ["pending", "confirmed", "completed", "missed", "declined", "cancelled"] as const;
export type Status = (typeof STATUSES)[number];
/** Bookings that hold their table. A past one keeps it, so history cannot be written over. */
const BUSY = "status IN ('pending', 'confirmed', 'completed', 'missed')";
export const OPEN: readonly Status[] = ["pending", "confirmed"];

export interface TableRow {
  id: number;
  created_at: number;
  updated_at: number;
  name: string;
  phone: string;
  phone_key: string;
  email: string;
  date: string;
  start: number;
  minutes: number;
  until: number;
  guests: number;
  table_id: string;
  table_name: string;
  unit: number;
  status: Status;
  source: "website" | "staff";
  staff_note: string;
  visitor_note: string;
  locale: string;
  whatsapp: number;
  /** "" no advance; due: held until it is paid; paid; expired: released unpaid; void: cancelled before paying */
  pay: "" | "due" | "paid" | "expired" | "void";
  /** The advance for the booking, in paise; 0 when none */
  pay_amount: number;
  hold_until: number;
}

/** The last ten digits, so that the same phone written two ways counts once. */
export const phoneKey = (phone: string) => phone.replace(/\D/g, "").slice(-10);

export const clockNow = (app: AppContext) => wallClock(app.config.env.DISPLAY_TIME_ZONE ?? "Asia/Kolkata", app.now());

const KEEP = 50;
/** The same setup gives the same fingerprint however its booking times are ordered. */
export const fingerprint = (setup: Tables) => digest(JSON.stringify({ ...setup, hours: [...setup.hours].sort((a, b) => a.day - b.day || a.from.localeCompare(b.from)) }));
/** The setup delivered with the website */
export const fileSetup = (app: AppContext): Tables => app.website.base.tables ?? tablesSchema.parse({});

export interface Setup {
  setup: Tables;
  /** True when the owner's saved version is used instead of the file */
  saved: boolean;
  /** True when the website file's setup changed after the owner saved theirs */
  fileChanged: boolean;
}

export async function loadSetup(app: AppContext): Promise<Setup> {
  const base = fileSetup(app);
  const row = await app.db.get<{ base: string; setup: string }>("SELECT base, setup FROM table_setup ORDER BY id DESC LIMIT 1");
  if (!row) return { setup: base, saved: false, fileChanged: false };
  return { setup: tablesSchema.parse(JSON.parse(row.setup)), saved: true, fileChanged: row.base !== fingerprint(base) };
}

export async function saveSetup(app: AppContext, setup: Tables, userId: number): Promise<void> {
  const result = await app.db.run("INSERT INTO table_setup (created_at, user_id, base, setup) VALUES (?, ?, ?, ?)", app.now(), userId, fingerprint(fileSetup(app)), JSON.stringify(setup));
  await app.db.run("DELETE FROM table_setup WHERE id <= ?", result.lastId - KEEP);
  await showSetup(app);
}

export async function forgetSetup(app: AppContext): Promise<void> {
  await app.db.run("DELETE FROM table_setup");
  await showSetup(app);
}

/** Show the website with the rules as they are now. */
export async function showSetup(app: AppContext): Promise<void> {
  app.website.setups.tables = (await loadSetup(app)).setup;
  app.website.refresh();
}

/** The tables held on each day from `from` to `to`, by day. */
export async function busyBetween(app: AppContext, from: string, to: string, except = 0): Promise<Map<string, Busy[]>> {
  const rows = await app.db.all<Busy & { date: string }>(`SELECT date, table_id, unit, start, until FROM table_bookings WHERE ${BUSY} AND date >= ? AND date <= ? AND id <> ?`, from, to, except);
  const days = new Map<string, Busy[]>();
  for (const row of rows) days.set(row.date, [...(days.get(row.date) ?? []), row]);
  return days;
}

/** True when no other booking holds the table at any moment from `start` to `until`: `?` are the table, the number, the day, the end, the start and the booking to leave out. */
const FREE = `NOT EXISTS (SELECT 1 FROM table_bookings AS other WHERE other.${BUSY} AND other.table_id = ? AND other.unit = ? AND other.date = ? AND other.start < ? AND other."until" > ? AND other.id <> ?)`;

export interface NewBooking {
  name: string;
  phone: string;
  email: string;
  date: string;
  start: number;
  minutes: number;
  guests: number;
  status: Status;
  source: TableRow["source"];
  key: string;
  visitorNote: string;
  locale: string;
  whatsapp: boolean;
  /** An advance to be paid first: the table is held until `holdUntil` */
  advance?: { amount: number; holdUntil: number };
}

/** The name a table is shown by in a booking, as the business first wrote it. */
export type Named = (u: Unit) => string;

/** A table as the business first named it, with its number when there are several of the kind: "Window table 2". */
export const namer = (app: AppContext): Named => {
  const language = app.website.current().locales.default;
  return (u) => `${pick(u.kind.name, language, language)}${u.kind.count > 1 ? ` ${u.unit}` : ""}`;
};

/**
 * Write a booking at the first of these tables that is still free for the stay, trying them in
 * order. `limit` also refuses it when the phone number already has that many open bookings
 * from today. Returns 0 when no table could be given.
 */
export async function takeTable(app: AppContext, booking: NewBooking, tables: Unit[], named: Named, limit?: { most: number; today: string }): Promise<number> {
  const now = app.now();
  const key = phoneKey(booking.phone);
  const until = booking.start + booking.minutes;
  for (const table of tables) {
    const result = await app.db.run(
      `INSERT INTO table_bookings (created_at, updated_at, name, phone, phone_key, email, date, start, minutes, "until", guests, table_id, table_name, unit, status, source, key_digest, visitor_note, locale, whatsapp, pay, pay_amount, hold_until)
       SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
       WHERE ${FREE}${limit ? " AND (SELECT COUNT(*) FROM table_bookings WHERE phone_key = ? AND status IN ('pending', 'confirmed') AND date >= ?) < ?" : ""}`,
      now,
      now,
      booking.name,
      booking.phone,
      key,
      booking.email,
      booking.date,
      booking.start,
      booking.minutes,
      until,
      booking.guests,
      table.kind.id,
      named(table),
      table.unit,
      booking.status,
      booking.source,
      booking.key ? digest(booking.key) : "",
      booking.visitorNote,
      booking.locale,
      booking.whatsapp ? 1 : 0,
      booking.advance ? "due" : "",
      booking.advance?.amount ?? 0,
      booking.advance?.holdUntil ?? 0,
      table.kind.id,
      table.unit,
      booking.date,
      until,
      booking.start,
      0,
      ...(limit ? [key, limit.today, limit.most] : []),
    );
    if (result.changes) return result.lastId;
  }
  return 0;
}

export const openForPhone = async (app: AppContext, phone: string, from: string) => (await app.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM table_bookings WHERE phone_key = ? AND status IN ('pending', 'confirmed') AND date >= ?", phoneKey(phone), from))?.n ?? 0;

export interface Place {
  date: string;
  start: number;
  minutes: number;
  guests: number;
  status: Status;
}

/**
 * Move a booking to another day, time or party size, or bring a cancelled one back, only if
 * one of these tables is free for it. The table it has now is tried first.
 */
export async function placeBooking(app: AppContext, row: TableRow, to: Place, tables: Unit[], named: Named): Promise<boolean> {
  const first = tables.filter((t) => t.kind.id === row.table_id && t.unit === row.unit);
  const until = to.start + to.minutes;
  for (const table of [...first, ...tables.filter((t) => !first.includes(t))]) {
    const result = await app.db.run(
      `UPDATE table_bookings SET date = ?, start = ?, minutes = ?, "until" = ?, guests = ?, table_id = ?, table_name = ?, unit = ?, status = ?, updated_at = ? WHERE id = ? AND status = ? AND ${FREE}`,
      to.date,
      to.start,
      to.minutes,
      until,
      to.guests,
      table.kind.id,
      named(table),
      table.unit,
      to.status,
      app.now(),
      row.id,
      row.status,
      table.kind.id,
      table.unit,
      to.date,
      until,
      to.start,
      row.id,
    );
    if (result.changes) return true;
  }
  return false;
}

/** Change only the state, and only if nobody changed it meanwhile. */
export async function setStatus(app: AppContext, row: TableRow, status: Status): Promise<boolean> {
  return (await app.db.run("UPDATE table_bookings SET status = ?, updated_at = ? WHERE id = ? AND status = ?", status, app.now(), row.id, row.status)).changes > 0;
}

export const remember = (app: AppContext, booking: number, who: "visitor" | "staff", what: string, userId: number | null = null) => app.db.run("INSERT INTO table_events (booking_id, at, user_id, who, what) VALUES (?, ?, ?, ?, ?)", booking, app.now(), userId, who, what);

export const history = (app: AppContext, booking: number) => app.db.all<{ at: number; who: string; what: string; name: string | null }>("SELECT e.at, e.who, e.what, u.name FROM table_events e LEFT JOIN users u ON u.id = e.user_id WHERE e.booking_id = ? ORDER BY e.id", booking);

/**
 * Open bookings from today on whose table no longer exists (the kind was removed, there are
 * fewer tables of it, or it holds fewer guests than the party), or that fall on a day the
 * business has since closed.
 */
export async function outOfPlace(app: AppContext, setup: Tables, today: string, closed: (date: string) => boolean): Promise<TableRow[]> {
  const rows = await app.db.all<TableRow>("SELECT * FROM table_bookings WHERE status IN ('pending', 'confirmed') AND date >= ? AND date <= ? ORDER BY date, start", today, addDays(today, 365));
  return rows.filter((r) => {
    const kind = setup.tables.find((k) => k.id === r.table_id);
    return !kind || r.unit > kind.count || kind.seats < r.guests || closed(r.date);
  });
}
