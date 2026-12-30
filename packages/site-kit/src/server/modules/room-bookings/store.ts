/**
 * Room bookings and the room setup in the database. A room is taken with one statement that
 * writes only if no booking holds that room on any night of the stay, so two parties can never
 * be given the same room for the same night.
 */
import { pick } from "../../../i18n";
import { type Rooms, roomsSchema } from "../../../schema";
import type { AppContext } from "../../app";
import { addDays } from "../../dates";
import { digest } from "../../security";
import { nightsBetween, wallClock } from "./clock";
import type { Busy, RoomKind } from "./rooms";

export const STATUSES = ["pending", "confirmed", "completed", "missed", "declined", "cancelled"] as const;
export type Status = (typeof STATUSES)[number];
/** Bookings that hold their room. A past one keeps it, so history cannot be written over. */
const BUSY = "status IN ('pending', 'confirmed', 'completed', 'missed')";
export const OPEN: readonly Status[] = ["pending", "confirmed"];

export interface RoomRow {
  id: number;
  created_at: number;
  updated_at: number;
  name: string;
  phone: string;
  phone_key: string;
  email: string;
  check_in: string;
  check_out: string;
  nights: number;
  guests: number;
  room_id: string;
  room_name: string;
  unit: number;
  status: Status;
  source: "website" | "staff";
  staff_note: string;
  visitor_note: string;
  locale: string;
  whatsapp: number;
  /** The price of the whole stay in paise; 0 when the business gave no price */
  total: number;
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
/** The same setup gives the same fingerprint however its closed periods are ordered. */
export const fingerprint = (setup: Rooms) => digest(JSON.stringify({ ...setup, closed: [...setup.closed].sort((a, b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to) || a.room.localeCompare(b.room)) }));
/** The setup delivered with the website */
export const fileSetup = (app: AppContext): Rooms => app.website.base.rooms ?? roomsSchema.parse({});

export interface Setup {
  setup: Rooms;
  /** True when the owner's saved version is used instead of the file */
  saved: boolean;
  /** True when the website file's setup changed after the owner saved theirs */
  fileChanged: boolean;
}

export async function loadSetup(app: AppContext): Promise<Setup> {
  const base = fileSetup(app);
  const row = await app.db.get<{ base: string; setup: string }>("SELECT base, setup FROM room_setup ORDER BY id DESC LIMIT 1");
  if (!row) return { setup: base, saved: false, fileChanged: false };
  return { setup: roomsSchema.parse(JSON.parse(row.setup)), saved: true, fileChanged: row.base !== fingerprint(base) };
}

export async function saveSetup(app: AppContext, setup: Rooms, userId: number): Promise<void> {
  const result = await app.db.run("INSERT INTO room_setup (created_at, user_id, base, setup) VALUES (?, ?, ?, ?)", app.now(), userId, fingerprint(fileSetup(app)), JSON.stringify(setup));
  await app.db.run("DELETE FROM room_setup WHERE id <= ?", result.lastId - KEEP);
  await showSetup(app);
}

export async function forgetSetup(app: AppContext): Promise<void> {
  await app.db.run("DELETE FROM room_setup");
  await showSetup(app);
}

/** Show the website with the rules as they are now. */
export async function showSetup(app: AppContext): Promise<void> {
  app.website.setups.rooms = (await loadSetup(app)).setup;
  app.website.refresh();
}

/** The rooms held on any night from `from` up to (not including) `to`. */
export const busyBetween = (app: AppContext, from: string, to: string, except = 0) =>
  app.db.all<Busy>(`SELECT room_id, unit, check_in, check_out FROM room_bookings WHERE ${BUSY} AND check_in < ? AND check_out > ? AND id <> ?`, to, from, except);

/** True when no other booking holds the room on a night of the stay: `?` are the room, the number, the check-out, the check-in and the booking to leave out. */
const FREE = `NOT EXISTS (SELECT 1 FROM room_bookings AS other WHERE other.${BUSY} AND other.room_id = ? AND other.unit = ? AND other.check_in < ? AND other.check_out > ? AND other.id <> ?)`;

export interface NewBooking {
  name: string;
  phone: string;
  email: string;
  checkIn: string;
  checkOut: string;
  guests: number;
  /** The price of the whole stay in paise; 0 when none */
  total: number;
  status: Status;
  source: RoomRow["source"];
  key: string;
  visitorNote: string;
  locale: string;
  whatsapp: boolean;
  /** An advance to be paid first: the room is held until `holdUntil` */
  advance?: { amount: number; holdUntil: number };
}

/** A room as the business first named it, with its number when there are several of the kind: "Deluxe room 2". */
export const namer =
  (app: AppContext) =>
  (kind: RoomKind, unit: number): string => {
    const language = app.website.current().locales.default;
    return `${pick(kind.name, language, language)}${kind.count > 1 ? ` ${unit}` : ""}`;
  };
export type Named = ReturnType<typeof namer>;

/** One room of a kind, as a candidate for a stay. */
export interface Candidate {
  kind: RoomKind;
  unit: number;
}

/**
 * Write a booking at the first of these rooms that is still free for the stay, trying them in
 * order. `limit` also refuses it when the phone number already has that many open stays that
 * have not ended. Returns 0 when no room could be given.
 */
export async function takeRoom(app: AppContext, booking: NewBooking, rooms: Candidate[], named: Named, limit?: { most: number; today: string }): Promise<number> {
  const now = app.now();
  const key = phoneKey(booking.phone);
  const nights = nightsBetween(booking.checkIn, booking.checkOut);
  for (const room of rooms) {
    const result = await app.db.run(
      `INSERT INTO room_bookings (created_at, updated_at, name, phone, phone_key, email, check_in, check_out, nights, guests, room_id, room_name, unit, status, source, key_digest, visitor_note, locale, whatsapp, total, pay, pay_amount, hold_until)
       SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
       WHERE ${FREE}${limit ? " AND (SELECT COUNT(*) FROM room_bookings WHERE phone_key = ? AND status IN ('pending', 'confirmed') AND check_out > ?) < ?" : ""}`,
      now,
      now,
      booking.name,
      booking.phone,
      key,
      booking.email,
      booking.checkIn,
      booking.checkOut,
      nights,
      booking.guests,
      room.kind.id,
      named(room.kind, room.unit),
      room.unit,
      booking.status,
      booking.source,
      booking.key ? digest(booking.key) : "",
      booking.visitorNote,
      booking.locale,
      booking.whatsapp ? 1 : 0,
      booking.total,
      booking.advance ? "due" : "",
      booking.advance?.amount ?? 0,
      booking.advance?.holdUntil ?? 0,
      room.kind.id,
      room.unit,
      booking.checkOut,
      booking.checkIn,
      0,
      ...(limit ? [key, limit.today, limit.most] : []),
    );
    if (result.changes) return result.lastId;
  }
  return 0;
}

export const openForPhone = async (app: AppContext, phone: string, from: string) => (await app.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM room_bookings WHERE phone_key = ? AND status IN ('pending', 'confirmed') AND check_out > ?", phoneKey(phone), from))?.n ?? 0;

export interface Place {
  checkIn: string;
  checkOut: string;
  guests: number;
  total: number;
  status: Status;
}

/**
 * Move a booking to other nights, a different party size or another kind of room, or bring a
 * cancelled one back, only if one of these rooms is free for it. The room it has now is tried first.
 */
export async function placeBooking(app: AppContext, row: RoomRow, to: Place, rooms: Candidate[], named: Named): Promise<boolean> {
  const first = rooms.filter((r) => r.kind.id === row.room_id && r.unit === row.unit);
  const nights = nightsBetween(to.checkIn, to.checkOut);
  for (const room of [...first, ...rooms.filter((r) => !first.includes(r))]) {
    const result = await app.db.run(
      `UPDATE room_bookings SET check_in = ?, check_out = ?, nights = ?, guests = ?, total = ?, room_id = ?, room_name = ?, unit = ?, status = ?, updated_at = ? WHERE id = ? AND status = ? AND ${FREE}`,
      to.checkIn,
      to.checkOut,
      nights,
      to.guests,
      to.total,
      room.kind.id,
      named(room.kind, room.unit),
      room.unit,
      to.status,
      app.now(),
      row.id,
      row.status,
      room.kind.id,
      room.unit,
      to.checkOut,
      to.checkIn,
      row.id,
    );
    if (result.changes) return true;
  }
  return false;
}

/** Change only the state, and only if nobody changed it meanwhile. */
export async function setStatus(app: AppContext, row: RoomRow, status: Status): Promise<boolean> {
  return (await app.db.run("UPDATE room_bookings SET status = ?, updated_at = ? WHERE id = ? AND status = ?", status, app.now(), row.id, row.status)).changes > 0;
}

export const remember = (app: AppContext, booking: number, who: "visitor" | "staff", what: string, userId: number | null = null) => app.db.run("INSERT INTO room_events (booking_id, at, user_id, who, what) VALUES (?, ?, ?, ?, ?)", booking, app.now(), userId, who, what);

export const history = (app: AppContext, booking: number) => app.db.all<{ at: number; who: string; what: string; name: string | null }>("SELECT e.at, e.who, e.what, u.name FROM room_events e LEFT JOIN users u ON u.id = e.user_id WHERE e.booking_id = ? ORDER BY e.id", booking);

/**
 * Open stays that have not ended whose room no longer exists (the kind was removed, there are
 * fewer rooms of it, or it holds fewer guests than the party), or that fall in a period the
 * business has since closed.
 */
export async function outOfPlace(app: AppContext, setup: Rooms, today: string, closed: (row: RoomRow) => boolean): Promise<RoomRow[]> {
  const rows = await app.db.all<RoomRow>("SELECT * FROM room_bookings WHERE status IN ('pending', 'confirmed') AND check_out > ? AND check_in <= ? ORDER BY check_in", today, addDays(today, 730));
  return rows.filter((r) => {
    const kind = setup.rooms.find((k) => k.id === r.room_id);
    return !kind || r.unit > kind.count || kind.guests < r.guests || closed(r);
  });
}
