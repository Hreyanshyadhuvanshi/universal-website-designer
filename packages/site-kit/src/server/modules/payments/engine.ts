/**
 * What happens to a payment: it is asked for, and then settled once the provider says it was
 * paid. The provider is always asked directly: a visitor's browser, a notice or a stored
 * value is never taken as proof of payment.
 */
import type { AppContext } from "../../app";
import type { Payer, PaymentAsk, PaymentSource } from "../../contract";
import { digest, newToken } from "../../security";
import { cancelLink, createLink, fetchLink, GATEWAY_NAMES } from "./gateways";
import { account } from "./settings";
import { GatewayError, type Link } from "./types";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** How long after the link ended the provider is still asked before giving up */
const AFTER = HOUR;
const AT_ONCE = 50;

export interface PaymentRow {
  id: number;
  created_at: number;
  updated_at: number;
  source: string;
  ref: number;
  gateway: string;
  reference: string;
  gateway_id: string;
  url: string;
  amount: number;
  currency: string;
  state: "created" | "paid" | "lapsed" | "attention" | "refunded";
  expires_at: number;
  paid_at: number;
  applied: number;
  decided: number;
  return_digest: string;
  note: string;
}

export const sourceOf = (app: AppContext, source: string): PaymentSource | undefined => app.modules.find((m) => m.id === source)?.payments;

const find = (app: AppContext, source: string, ref: number) => app.db.get<PaymentRow>("SELECT * FROM payments WHERE source = ? AND ref = ? ORDER BY id DESC LIMIT 1", source, ref);

const note = (app: AppContext, id: number, text: string) => app.db.run("UPDATE payments SET note = ?, updated_at = ? WHERE id = ?", text.slice(0, 300), app.now(), id);

async function request(app: AppContext, source: string, ref: number, ask: PaymentAsk): Promise<void> {
  const login = account(app);
  if (!login) throw new GatewayError("Online payments are not set up");
  if (!sourceOf(app, source)) throw new GatewayError(`${source} cannot take payments`);
  const reference = newToken().slice(0, 32);
  const back = newToken();
  const link = await createLink(login, {
    amount: ask.amount,
    currency: login.currency,
    reference,
    description: ask.description,
    name: ask.customer.name,
    phone: ask.customer.phone,
    callbackUrl: `${app.config.publicOrigin}/pay/return?t=${back}`,
    expireBy: Math.ceil(ask.expiresAt / 1000),
  }, Math.floor(app.now() / 1000));
  const now = app.now();
  await app.db.run(
    "INSERT INTO payments (created_at, updated_at, source, ref, gateway, reference, gateway_id, url, amount, currency, state, expires_at, return_digest) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'created', ?, ?)",
    now,
    now,
    source,
    ref,
    login.gateway,
    reference,
    link.id,
    link.url,
    ask.amount,
    login.currency,
    ask.expiresAt,
    digest(back),
  );
}

/** Compare what the provider says with what was asked; a difference is a person's decision. */
function mismatch(row: PaymentRow, link: Link): string {
  if (link.reference && link.reference !== row.reference) return "the payment service names another reference";
  if (link.currency && link.currency !== row.currency) return "the payment was in another currency";
  if (link.amount && link.amount !== row.amount) return "the amount asked for differs from the amount at the payment service";
  return "";
}

/** Ask the provider and update what is known. Throws when the provider cannot be asked. */
export async function settle(app: AppContext, row: PaymentRow): Promise<void> {
  if (row.state !== "created" && row.state !== "lapsed") return;
  const login = account(app);
  if (!login) throw new GatewayError("Online payments are not set up");
  if (row.gateway !== login.gateway) {
    // The business changed payment service while this payment was open: only a person can tell what became of it.
    const was = GATEWAY_NAMES[row.gateway as keyof typeof GATEWAY_NAMES] ?? row.gateway;
    await app.db.run("UPDATE payments SET state = 'attention', note = ?, updated_at = ? WHERE id = ? AND state IN ('created', 'lapsed')", `Check by hand: asked for through ${was}, but the website now uses ${GATEWAY_NAMES[login.gateway]}`, app.now(), row.id);
    return;
  }
  const link = await fetchLink(login, row.gateway_id);
  const problem = mismatch(row, link);
  if (problem) {
    await app.db.run("UPDATE payments SET state = 'attention', note = ?, updated_at = ? WHERE id = ? AND state IN ('created', 'lapsed')", `Check by hand: ${problem}`, app.now(), row.id);
    return;
  }
  if (link.status === "paid" && link.amountPaid >= row.amount) {
    const taken = await app.db.run("UPDATE payments SET state = 'paid', paid_at = ?, note = '', updated_at = ? WHERE id = ? AND state IN ('created', 'lapsed')", app.now(), app.now(), row.id);
    if (taken.changes) await apply(app, { ...row, state: "paid" });
  } else if (link.status === "expired" || link.status === "cancelled") {
    const ended = await app.db.run("UPDATE payments SET state = 'lapsed', updated_at = ? WHERE id = ? AND state = 'created'", app.now(), row.id);
    if (ended.changes) await sourceOf(app, row.source)?.lapsed(app, row.ref);
  } else if (link.amountPaid > 0) {
    await note(app, row.id, "Partly paid at the payment service; check there");
  }
}

/** Tell the module that asked. Safe to repeat: it is done again until it has been told. */
async function apply(app: AppContext, row: PaymentRow): Promise<void> {
  const answer = (await sourceOf(app, row.source)?.paid(app, row.ref)) ?? "refused";
  if (answer === "refused") await app.db.run("UPDATE payments SET state = 'attention', applied = 1, note = ?, updated_at = ? WHERE id = ? AND state = 'paid'", "Paid, but what it was for could not be given any more (the time was released). Give another time or refund it.", app.now(), row.id);
  else await app.db.run("UPDATE payments SET applied = 1 WHERE id = ?", row.id);
}

async function refresh(app: AppContext, source: string, ref: number): Promise<void> {
  try {
    const row = await find(app, source, ref);
    if (row) await settle(app, row);
  } catch (error) {
    app.log(`${new Date().toISOString()} payments: ${(error as Error).message}`);
  }
}

async function cancel(app: AppContext, source: string, ref: number): Promise<void> {
  try {
    const row = await find(app, source, ref);
    const login = account(app);
    if (!row || !login || row.state !== "created" || row.gateway !== login.gateway) return;
    await cancelLink(login, row.gateway_id);
    await app.db.run("UPDATE payments SET state = 'lapsed', updated_at = ? WHERE id = ? AND state = 'created'", app.now(), row.id);
  } catch (error) {
    app.log(`${new Date().toISOString()} payments: ${(error as Error).message}`);
  }
}

export const payer: Payer = {
  ready: (app) => account(app) !== null,
  currency: (app) => account(app)?.currency ?? "INR",
  request,
  async status(app, source, ref) {
    const row = await find(app, source, ref);
    return row ? { state: row.state, url: row.url, amount: row.amount, currency: row.currency } : null;
  },
  refresh,
  cancel,
};

/** Every minute: ask about open payments, finish what was not passed on, forget old notices. */
export async function work(app: AppContext): Promise<void> {
  const login = account(app);
  if (!login) return;
  const now = app.now();
  const open = await app.db.all<PaymentRow>("SELECT * FROM payments WHERE state = 'created' ORDER BY id LIMIT ?", AT_ONCE);
  for (const row of open) {
    try {
      await settle(app, row);
      let after = await app.db.get<PaymentRow>("SELECT * FROM payments WHERE id = ?", row.id);
      // Stripe keeps a payment page for at least 30 minutes, longer than a time may be held: stop it at our own time, so that nobody pays for what was given back.
      if (after?.state === "created" && login.gateway === "stripe" && after.expires_at < now) {
        await cancelLink(login, after.gateway_id).catch(() => undefined);
        await settle(app, after);
        after = await app.db.get<PaymentRow>("SELECT * FROM payments WHERE id = ?", row.id);
      }
      // The link ended long ago and the provider has not said it was paid: it was not.
      if (after?.state === "created" && after.expires_at + AFTER < now) {
        const ended = await app.db.run("UPDATE payments SET state = 'lapsed', updated_at = ? WHERE id = ? AND state = 'created'", now, row.id);
        if (ended.changes) await sourceOf(app, row.source)?.lapsed(app, row.ref);
      }
    } catch (error) {
      app.log(`${new Date().toISOString()} payments: ${(error as Error).message}`);
    }
  }
  const unapplied = await app.db.all<PaymentRow>("SELECT * FROM payments WHERE state = 'paid' AND applied = 0 ORDER BY id LIMIT ?", AT_ONCE);
  for (const row of unapplied) await apply(app, row).catch((error: Error) => app.log(`${new Date().toISOString()} payments: ${error.message}`));
  await app.db.run("DELETE FROM payment_events WHERE received_at < ?", now - 30 * DAY);
}
