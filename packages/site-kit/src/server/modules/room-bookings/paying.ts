/**
 * The advance payment of a room booking. The room is held while the visitor pays; it is kept
 * when the payment service confirms it and released when it does not. This file is the whole
 * of what room booking knows about payments: it asks, and it is told the result.
 */
import type { AppContext } from "../../app";
import { messengerOf, type PaymentSource, payerOf } from "../../contract";
import { digest, newToken } from "../../security";
import { formatStay } from "./clock";
import { linkOf, SOURCE } from "./notices";
import { fitting, nightsOk } from "./rooms";
import { type Candidate, clockNow, loadSetup, namer, OPEN, placeBooking, remember, type RoomRow } from "./store";

const MINUTE = 60_000;
/** Time after the visitor's limit during which a late confirmation is still awaited */
export const GRACE_MINUTES = 5;
const AT_ONCE = 50;

/** When the room is released and the payment link stops working, from now. */
export const holdUntil = (now: number, holdMinutes: number) => now + (holdMinutes + GRACE_MINUTES) * MINUTE;
/** What the visitor is told: the limit without the extra minutes */
export const payBefore = (row: Pick<RoomRow, "hold_until">) => row.hold_until - GRACE_MINUTES * MINUTE;

const find = (app: AppContext, id: number) => app.db.get<RoomRow>("SELECT * FROM room_bookings WHERE id = ?", id);

/** Give up a room that was held for a payment. Only while it is still waiting for it. */
export async function release(app: AppContext, row: RoomRow, why: "expired" | "void", what: string): Promise<boolean> {
  const done = await app.db.run("UPDATE room_bookings SET status = 'cancelled', pay = ?, hold_until = 0, updated_at = ? WHERE id = ? AND pay = 'due' AND status = 'pending'", why, app.now(), row.id);
  if (done.changes) await remember(app, row.id, "visitor", what);
  return done.changes > 0;
}

/** Every room of every kind that holds the party, the kind of this booking first. */
export const candidates = (rooms: ReturnType<typeof fitting>, kindId: string): Candidate[] => {
  const own = rooms.filter((k) => k.id === kindId);
  return own.flatMap((kind) => Array.from({ length: kind.count }, (_, i) => ({ kind, unit: i + 1 })));
};

export const roomPayments: PaymentSource = {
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
      // Paid just after the room was released: it is given back if one is still free.
      if (row.check_in <= clockNow(app).date || !nightsOk(setup, row.check_in, row.check_out)) return "refused";
      if (!(await placeBooking(app, row, { checkIn: row.check_in, checkOut: row.check_out, guests: row.guests, total: row.total, status }, candidates(fitting(setup, row.guests), row.room_id), namer(app)))) return "refused";
      row = { ...row, status };
    }
    const kept = await app.db.run("UPDATE room_bookings SET pay = 'paid', hold_until = 0, status = ?, updated_at = ? WHERE id = ? AND pay IN ('due', 'expired') AND status IN ('pending', 'confirmed')", status, app.now(), row.id);
    if (!kept.changes) return "refused";
    await remember(app, row.id, "visitor", "advance paid online");
    const messenger = messengerOf(app.modules);
    await messenger?.announce(app, SOURCE, status === "confirmed" ? "confirmed" : "received", row.id);
    await messenger?.announce(app, SOURCE, "new", row.id);
    return "accepted";
  },

  async lapsed(app, ref) {
    const row = await find(app, ref);
    if (row) await release(app, row, "expired", "the advance was not paid in time; the room was released");
  },

  /** A fresh private address for the visitor, made only now: the database keeps only its fingerprint. */
  async visitorPath(app, ref) {
    const row = await find(app, ref);
    if (!row) return "/rooms";
    const key = newToken();
    await app.db.run("INSERT INTO room_links (digest, booking_id, created_at) VALUES (?, ?, ?)", digest(key), row.id, app.now());
    return `/rooms/mine?key=${key}&lang=${encodeURIComponent(row.locale)}`;
  },
};

/** Every minute: rooms whose payment did not arrive are given back, after asking the payment service one last time. */
export async function releaseUnpaid(app: AppContext): Promise<void> {
  const payer = payerOf(app.modules);
  const rows = await app.db.all<RoomRow>("SELECT * FROM room_bookings WHERE pay = 'due' AND status = 'pending' AND hold_until <= ? ORDER BY hold_until LIMIT ?", app.now(), AT_ONCE);
  for (const row of rows) {
    await payer?.refresh(app, SOURCE, row.id);
    const again = await find(app, row.id);
    if (again?.pay !== "due") continue;
    await release(app, again, "expired", "the advance was not paid in time; the room was released");
    await payer?.cancel(app, SOURCE, row.id);
  }
}

/** The words for a booking, for the payment page's description. */
export const describe = (name: string, guests: number, checkIn: string, checkOut: string, locale: string) => `${name} × ${guests}, ${formatStay(checkIn, checkOut, locale)}`;
