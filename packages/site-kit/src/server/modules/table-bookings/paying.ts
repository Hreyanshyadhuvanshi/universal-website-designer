/**
 * The advance payment of a table booking. The table is held while the visitor pays; it is kept
 * when the payment service confirms it and released when it does not. This file is the whole
 * of what table booking knows about payments: it asks, and it is told the result.
 */
import type { AppContext } from "../../app";
import { messengerOf, type PaymentSource, payerOf } from "../../contract";
import { digest, newToken } from "../../security";
import { formatDate, formatTime, moment } from "./clock";
import { linkOf, SOURCE } from "./notices";
import { fitting } from "./tables";
import { clockNow, loadSetup, namer, OPEN, placeBooking, remember, type TableRow } from "./store";

const MINUTE = 60_000;
/** Time after the visitor's limit during which a late confirmation is still awaited */
export const GRACE_MINUTES = 5;
const AT_ONCE = 50;

/** When the table is released and the payment link stops working, from now. */
export const holdUntil = (now: number, holdMinutes: number) => now + (holdMinutes + GRACE_MINUTES) * MINUTE;
/** What the visitor is told: the limit without the extra minutes */
export const payBefore = (row: Pick<TableRow, "hold_until">) => row.hold_until - GRACE_MINUTES * MINUTE;

const find = (app: AppContext, id: number) => app.db.get<TableRow>("SELECT * FROM table_bookings WHERE id = ?", id);

/** Give up a table that was held for a payment. Only while it is still waiting for it. */
export async function release(app: AppContext, row: TableRow, why: "expired" | "void", what: string): Promise<boolean> {
  const done = await app.db.run("UPDATE table_bookings SET status = 'cancelled', pay = ?, hold_until = 0, updated_at = ? WHERE id = ? AND pay = 'due' AND status = 'pending'", why, app.now(), row.id);
  if (done.changes) await remember(app, row.id, "visitor", what);
  return done.changes > 0;
}

export const tablePayments: PaymentSource = {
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
      // Paid just after the table was released: it is given back if one is still free.
      const now = clockNow(app);
      if (moment(row.date, row.start) <= moment(now.date, now.minutes)) return "refused";
      if (!(await placeBooking(app, row, { date: row.date, start: row.start, minutes: row.minutes, guests: row.guests, status }, fitting(setup, row.guests), namer(app)))) return "refused";
      row = { ...row, status };
    }
    const kept = await app.db.run("UPDATE table_bookings SET pay = 'paid', hold_until = 0, status = ?, updated_at = ? WHERE id = ? AND pay IN ('due', 'expired') AND status IN ('pending', 'confirmed')", status, app.now(), row.id);
    if (!kept.changes) return "refused";
    await remember(app, row.id, "visitor", "advance paid online");
    const messenger = messengerOf(app.modules);
    await messenger?.announce(app, SOURCE, status === "confirmed" ? "confirmed" : "received", row.id);
    await messenger?.announce(app, SOURCE, "new", row.id);
    return "accepted";
  },

  async lapsed(app, ref) {
    const row = await find(app, ref);
    if (row) await release(app, row, "expired", "the advance was not paid in time; the table was released");
  },

  /** A fresh private address for the visitor, made only now: the database keeps only its fingerprint. */
  async visitorPath(app, ref) {
    const row = await find(app, ref);
    if (!row) return "/tables";
    const key = newToken();
    await app.db.run("INSERT INTO table_links (digest, booking_id, created_at) VALUES (?, ?, ?)", digest(key), row.id, app.now());
    return `/tables/mine?key=${key}&lang=${encodeURIComponent(row.locale)}`;
  },
};

/** Every minute: tables whose payment did not arrive are given back, after asking the payment service one last time. */
export async function releaseUnpaid(app: AppContext): Promise<void> {
  const payer = payerOf(app.modules);
  const rows = await app.db.all<TableRow>("SELECT * FROM table_bookings WHERE pay = 'due' AND status = 'pending' AND hold_until <= ? ORDER BY hold_until LIMIT ?", app.now(), AT_ONCE);
  for (const row of rows) {
    await payer?.refresh(app, SOURCE, row.id);
    const again = await find(app, row.id);
    if (again?.pay !== "due") continue;
    await release(app, again, "expired", "the advance was not paid in time; the table was released");
    await payer?.cancel(app, SOURCE, row.id);
  }
}

/** The words for a booking, for the payment page's description. */
export const describe = (name: string, guests: number, date: string, start: number, locale: string) => `${name} × ${guests}, ${formatDate(date, locale)} ${formatTime(start, locale)}`;
