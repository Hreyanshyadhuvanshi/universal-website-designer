/**
 * The advance payment of a booking. The time is held while the visitor pays; it is kept when
 * the payment is confirmed by the payment service, and released when it is not. This file is
 * the whole of what booking knows about payments: it asks, and it is told the result.
 */
import { messengerOf, type PaymentSource, payerOf } from "../../contract";
import type { AppContext } from "../../app";
import { digest, newToken } from "../../security";
import { formatDate, formatTime } from "./format";
import { linkOf, SOURCE } from "./notices";
import { moment } from "./slots";
import { type BookingRow, clockNow, loadSetup, OPEN, placeBooking, remember } from "./store";
import type { Offer } from "./slots";

const MINUTE = 60_000;
/** Time after the visitor's limit during which a late confirmation is still awaited */
export const GRACE_MINUTES = 5;
const AT_ONCE = 50;

/** The advance for a bookable service in paise; 0 when it has none or is too small to be asked for (under 1 rupee). */
export function advanceOf(offer: Offer): number {
  const amount = offer.advanceFixed > 0 ? offer.advanceFixed * 100 : offer.advancePercent > 0 ? Math.round(offer.price * offer.advancePercent) : 0;
  return amount >= 100 ? amount : 0;
}

/** When the time is released and the payment link stops working, from now. */
export const holdUntil = (now: number, holdMinutes: number) => now + (holdMinutes + GRACE_MINUTES) * MINUTE;
/** What the visitor is told: the limit without the extra minutes */
export const payBefore = (row: Pick<BookingRow, "hold_until">) => row.hold_until - GRACE_MINUTES * MINUTE;

const find = (app: AppContext, id: number) => app.db.get<BookingRow>("SELECT * FROM bookings WHERE id = ?", id);

/** Give up a time that was held for a payment. Only while it is still waiting for it. */
export async function release(app: AppContext, row: BookingRow, why: "expired" | "void", what: string): Promise<boolean> {
  const done = await app.db.run("UPDATE bookings SET status = 'cancelled', pay = ?, hold_until = 0, updated_at = ? WHERE id = ? AND pay = 'due' AND status = 'pending'", why, app.now(), row.id);
  if (done.changes) await remember(app, row.id, "visitor", what);
  return done.changes > 0;
}

export const bookingPayments: PaymentSource = {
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
      // Paid just after the time was released: it is given back if nobody has taken it meanwhile.
      const now = clockNow(app);
      if (moment(row.date, row.start) <= moment(now.date, now.minutes)) return "refused";
      if (!(await placeBooking(app, row, { date: row.date, start: row.start, personId: row.person_id, personName: row.person_name, status }))) return "refused";
      row = { ...row, status };
    }
    const kept = await app.db.run("UPDATE bookings SET pay = 'paid', hold_until = 0, status = ?, updated_at = ? WHERE id = ? AND pay IN ('due', 'expired') AND status IN ('pending', 'confirmed')", status, app.now(), row.id);
    if (!kept.changes) return "refused";
    await remember(app, row.id, "visitor", "advance paid online");
    const messenger = messengerOf(app.modules);
    await messenger?.announce(app, SOURCE, status === "confirmed" ? "confirmed" : "received", row.id);
    await messenger?.announce(app, SOURCE, "new", row.id);
    return "accepted";
  },

  async lapsed(app, ref) {
    const row = await find(app, ref);
    if (row) await release(app, row, "expired", "the advance was not paid in time; the time was released");
  },

  /** A fresh private address for the visitor, made only now: the database keeps only its fingerprint. */
  async visitorPath(app, ref) {
    const row = await find(app, ref);
    if (!row) return "/book";
    const key = newToken();
    await app.db.run("INSERT INTO booking_links (digest, booking_id, created_at) VALUES (?, ?, ?)", digest(key), row.id, app.now());
    return `/book/mine?key=${key}&lang=${encodeURIComponent(row.locale)}`;
  },
};

/** Every minute: times whose payment did not arrive are given back, after asking the payment service one last time. */
export async function releaseUnpaid(app: AppContext): Promise<void> {
  const payer = payerOf(app.modules);
  const rows = await app.db.all<BookingRow>("SELECT * FROM bookings WHERE pay = 'due' AND status = 'pending' AND hold_until <= ? ORDER BY hold_until LIMIT ?", app.now(), AT_ONCE);
  for (const row of rows) {
    await payer?.refresh(app, SOURCE, row.id);
    const again = await find(app, row.id);
    if (again?.pay !== "due") continue;
    await release(app, again, "expired", "the advance was not paid in time; the time was released");
    await payer?.cancel(app, SOURCE, row.id);
  }
}

/** The words for a time, for the payment page's description. */
export const describe = (service: string, date: string, start: number, locale: string) => `${service}, ${formatDate(date, locale)} ${formatTime(start, locale)}`;
