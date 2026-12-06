/**
 * Paying for an order online. The pieces are kept while the visitor pays; the order goes ahead
 * when the payment service confirms the whole amount and the pieces are given back when it
 * does not. This file is the whole of what the store knows about payments: it asks, and it is
 * told the result.
 */
import type { AppContext } from "../../app";
import { messengerOf, type PaymentSource, payerOf } from "../../contract";
import { digest, newToken } from "../../security";
import { SOURCE } from "./notices";
import { cancelOrder, find, linesOf, type OrderRow, refreshIfChanged, remember, takeStock } from "./store";

const MINUTE = 60_000;
/** Time after the visitor's limit during which a late confirmation is still awaited */
export const GRACE_MINUTES = 5;
const AT_ONCE = 50;

/** When the pieces are released and the payment link stops working, from now. */
export const holdUntil = (now: number, holdMinutes: number) => now + (holdMinutes + GRACE_MINUTES) * MINUTE;
/** What the visitor is told: the limit without the extra minutes */
export const payBefore = (row: Pick<OrderRow, "hold_until">) => row.hold_until - GRACE_MINUTES * MINUTE;

/** Give up an order that was waiting for its payment. Only while it is still waiting. */
export async function release(app: AppContext, row: OrderRow, why: "expired" | "void", what: string): Promise<boolean> {
  if (row.pay !== "due" || row.status !== "awaiting") return false;
  const done = await cancelOrder(app, row, { pay: why });
  if (done) {
    await remember(app, row.id, "visitor", what);
    await refreshIfChanged(app);
  }
  return done;
}

export const storePayments: PaymentSource = {
  async about(app, ref) {
    const row = await find(app, ref);
    return row ? { label: `Order ${row.id}, ${row.name}`, path: `/admin/store-orders/${row.id}`, over: row.status === "cancelled" } : null;
  },

  async paid(app, ref) {
    let row = await find(app, ref);
    if (!row) return "refused";
    if (row.pay === "paid") return "accepted";
    if (row.status === "cancelled" && row.pay === "expired") {
      // Paid just after the pieces were released: the order is kept if they are still there.
      if (await takeStock(app, await linesOf(app, row.id))) return "refused";
      const back = await app.db.run("UPDATE store_orders SET status = 'awaiting', holding = 1, updated_at = ? WHERE id = ? AND status = 'cancelled' AND pay = 'expired'", app.now(), row.id);
      if (!back.changes) return "refused";
      row = { ...row, status: "awaiting", pay: "due" };
    }
    const kept = await app.db.run("UPDATE store_orders SET pay = 'paid', hold_until = 0, status = 'new', updated_at = ? WHERE id = ? AND status = 'awaiting' AND pay IN ('due', 'expired')", app.now(), row.id);
    if (!kept.changes) return "refused";
    await remember(app, row.id, "visitor", "paid online");
    await refreshIfChanged(app);
    const messenger = messengerOf(app.modules);
    await messenger?.announce(app, SOURCE, "paid", row.id);
    await messenger?.announce(app, SOURCE, "new", row.id);
    return "accepted";
  },

  async lapsed(app, ref) {
    const row = await find(app, ref);
    if (row) await release(app, row, "expired", "the payment was not made in time; the pieces were released");
  },

  /** A fresh private address for the visitor, made only now: the database keeps only its fingerprint. */
  async visitorPath(app, ref) {
    const row = await find(app, ref);
    if (!row) return "/";
    const key = newToken();
    await app.db.run("INSERT INTO store_links (digest, order_id, created_at) VALUES (?, ?, ?)", digest(key), row.id, app.now());
    return `/shop/order?key=${key}&lang=${encodeURIComponent(row.locale)}`;
  },
};

/** Every minute: orders whose payment did not arrive are given up, after asking the payment service one last time. */
export async function releaseUnpaid(app: AppContext): Promise<void> {
  const payer = payerOf(app.modules);
  const rows = await app.db.all<OrderRow>("SELECT * FROM store_orders WHERE pay = 'due' AND status = 'awaiting' AND hold_until <= ? ORDER BY hold_until LIMIT ?", app.now(), AT_ONCE);
  for (const row of rows) {
    await payer?.refresh(app, SOURCE, row.id);
    const again = await find(app, row.id);
    if (again?.pay !== "due") continue;
    await release(app, again, "expired", "the payment was not made in time; the pieces were released");
    await payer?.cancel(app, SOURCE, row.id);
  }
}
