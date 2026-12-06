/**
 * The advance payment of a class booking. The seats are held while the visitor pays; they
 * are kept when the payment service confirms it and released when it does not. This file is
 * the whole of what class booking knows about payments: it asks, and it is told the result.
 */
import type { AppContext } from "../../app";
import { messengerOf, type PaymentSource, payerOf } from "../../contract";
import { digest, newToken } from "../../security";
import { formatDate, formatTime, moment } from "./clock";
import { linkOf, SOURCE } from "./notices";
import { classOf, perSeat } from "./sessions";
import { clockNow, loadSetup, OPEN, placeBooking, remember, type SeatRow } from "./store";

const MINUTE = 60_000;
/** Time after the visitor's limit during which a late confirmation is still awaited */
export const GRACE_MINUTES = 5;
const AT_ONCE = 50;

/** The advance for all the seats, in paise; 0 when the class asks for none. */
export const advanceFor = (entry: Parameters<typeof perSeat>[0], seats: number) => perSeat(entry) * seats;

/** When the seats are released and the payment link stops working, from now. */
export const holdUntil = (now: number, holdMinutes: number) => now + (holdMinutes + GRACE_MINUTES) * MINUTE;
/** What the visitor is told: the limit without the extra minutes */
export const payBefore = (row: Pick<SeatRow, "hold_until">) => row.hold_until - GRACE_MINUTES * MINUTE;

const find = (app: AppContext, id: number) => app.db.get<SeatRow>("SELECT * FROM seat_bookings WHERE id = ?", id);

/** Give up seats that were held for a payment. Only while they are still waiting for it. */
export async function release(app: AppContext, row: SeatRow, why: "expired" | "void", what: string): Promise<boolean> {
  const done = await app.db.run("UPDATE seat_bookings SET status = 'cancelled', pay = ?, hold_until = 0, updated_at = ? WHERE id = ? AND pay = 'due' AND status = 'pending'", why, app.now(), row.id);
  if (done.changes) await remember(app, row.id, "visitor", what);
  return done.changes > 0;
}

export const seatPayments: PaymentSource = {
  async about(app, ref) {
    const row = await find(app, ref);
    return row ? { ...linkOf(row), over: !OPEN.includes(row.status) } : null;
  },

  async paid(app, ref) {
    let row = await find(app, ref);
    if (!row) return "refused";
    if (row.pay === "paid") return "accepted";
    const { setup } = await loadSetup(app);
    const status = setup.mode === "instant" ? "confirmed" : "pending";
    if (row.status === "cancelled" && row.pay === "expired") {
      // Paid just after the seats were released: they are given back if still there.
      const now = clockNow(app);
      const entry = classOf(setup, row.class_id);
      if (!entry || moment(row.date, row.start) <= moment(now.date, now.minutes)) return "refused";
      if (!(await placeBooking(app, row, { classId: row.class_id, className: row.class_name, date: row.date, start: row.start, minutes: row.minutes, capacity: entry.seats, status }))) return "refused";
      row = { ...row, status };
    }
    const kept = await app.db.run("UPDATE seat_bookings SET pay = 'paid', hold_until = 0, status = ?, updated_at = ? WHERE id = ? AND pay IN ('due', 'expired') AND status IN ('pending', 'confirmed')", status, app.now(), row.id);
    if (!kept.changes) return "refused";
    await remember(app, row.id, "visitor", "advance paid online");
    const messenger = messengerOf(app.modules);
    await messenger?.announce(app, SOURCE, status === "confirmed" ? "confirmed" : "received", row.id);
    await messenger?.announce(app, SOURCE, "new", row.id);
    return "accepted";
  },

  async lapsed(app, ref) {
    const row = await find(app, ref);
    if (row) await release(app, row, "expired", "the advance was not paid in time; the seats were released");
  },

  /** A fresh private address for the visitor, made only now: the database keeps only its fingerprint. */
  async visitorPath(app, ref) {
    const row = await find(app, ref);
    if (!row) return "/seats";
    const key = newToken();
    await app.db.run("INSERT INTO seat_links (digest, booking_id, created_at) VALUES (?, ?, ?)", digest(key), row.id, app.now());
    return `/seats/mine?key=${key}&lang=${encodeURIComponent(row.locale)}`;
  },
};

/** Every minute: seats whose payment did not arrive are given back, after asking the payment service one last time. */
export async function releaseUnpaid(app: AppContext): Promise<void> {
  const payer = payerOf(app.modules);
  const rows = await app.db.all<SeatRow>("SELECT * FROM seat_bookings WHERE pay = 'due' AND status = 'pending' AND hold_until <= ? ORDER BY hold_until LIMIT ?", app.now(), AT_ONCE);
  for (const row of rows) {
    await payer?.refresh(app, SOURCE, row.id);
    const again = await find(app, row.id);
    if (again?.pay !== "due") continue;
    await release(app, again, "expired", "the advance was not paid in time; the seats were released");
    await payer?.cancel(app, SOURCE, row.id);
  }
}

/** The words for a booking, for the payment page's description. */
export const describe = (name: string, seats: number, date: string, start: number, locale: string) => `${name} × ${seats}, ${formatDate(date, locale)} ${formatTime(start, locale)}`;
