/** Staff screen: what was asked for, what was paid, and money that needs a person's decision. */
import type { AppContext } from "../../app";
import { roleMay, type Route } from "../../contract";
import { formatMoment, formatMoney } from "../../dates";
import { audit } from "../../accounts";
import { type AppRequest, type AppResponse, HttpError, redirect } from "../../http";
import { adminPage, Csrf, Notice } from "../../views";
import { type PaymentRow, settle, sourceOf } from "./engine";
import { GATEWAY_NAMES } from "./gateways";
import { account } from "./settings";

const SHOWN = 100;
const STATES: Record<PaymentRow["state"], string> = { created: "waiting for payment", paid: "paid", lapsed: "not paid", attention: "needs a decision", refunded: "refunded" };

async function about(app: AppContext, row: PaymentRow) {
  return (await sourceOf(app, row.source)?.about(app, row.ref)) ?? null;
}

function Setup({ app }: { app: AppContext }) {
  const login = account(app);
  const origin = app.config.publicOrigin;
  const name = GATEWAY_NAMES[login?.gateway ?? "razorpay"];
  return (
    <div className="panel">
      <dl>
        <div>
          <dt>Payment service</dt>
          <dd>{login ? `${name}, ${login.live ? "live: real money" : "test mode: no real money"}` : "Not set up: bookings are free. Fill RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET (or PAYMENT_GATEWAY=stripe and STRIPE_SECRET_KEY) in the server's .env file, then restart."}</dd>
        </div>
        {login ? (
          <div>
            <dt>Notices from {name}</dt>
            <dd>
              {login.webhookSecret ? `On. In ${name}, the webhook address is ${origin}/payments/${login.gateway}/webhook` : `Off (optional). Without it each payment is checked with ${name} every minute.`}
            </dd>
          </div>
        ) : null}
      </dl>
    </div>
  );
}

async function list(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const session = request.session!;
  const may = roleMay(app.modules, session.user.role, "payments.manage");
  const rows = await app.db.all<PaymentRow>("SELECT * FROM payments ORDER BY id DESC LIMIT ?", SHOWN);
  const cards = await Promise.all(rows.map(async (row) => ({ row, link: await about(app, row) })));
  const needs = cards.filter(({ row, link }) => row.state === "attention" || (row.state === "paid" && !row.decided && link?.over));
  const money = (row: PaymentRow) => formatMoney(row.amount, row.currency);
  return adminPage(app, request, {
    title: "Payments",
    main: (
      <>
        {request.query.has("saved") ? <Notice kind="ok">Saved.</Notice> : null}
        <Setup app={app} />
        <h2>Needs a decision ({needs.length})</h2>
        {needs.length ? null : <p className="hint">Nothing is waiting.</p>}
        {needs.map(({ row, link }) => (
          <section className="panel message" key={row.id}>
            <h3>
              {money(row)} · {link ? <a href={link.path}>{link.label}</a> : "—"}
            </h3>
            <p className="words">{row.state === "attention" ? row.note : `The booking has been cancelled or released after the advance was paid. Refund it in your ${GATEWAY_NAMES[row.gateway as keyof typeof GATEWAY_NAMES] ?? "payment service"} dashboard if the cancellation policy says so, then say so here.`}</p>
            {may ? (
              <div className="actions">
                <form method="post" action={`/admin/payments/${row.id}/refunded`}>
                  <Csrf token={session.csrf} />
                  <button type="submit">{`I have refunded it in ${GATEWAY_NAMES[row.gateway as keyof typeof GATEWAY_NAMES] ?? "the payment service"}`}</button>
                </form>
                <form method="post" action={`/admin/payments/${row.id}/kept`}>
                  <Csrf token={session.csrf} />
                  <button type="submit" className="quiet">
                    Keep it, nothing more to do
                  </button>
                </form>
              </div>
            ) : (
              <p className="hint">The owner or a manager decides.</p>
            )}
          </section>
        ))}
        <h2>All payments</h2>
        {cards.length ? (
          <div className="scroll inbox">
            <table>
              <thead>
                <tr>
                  <th scope="col">When</th>
                  <th scope="col">For</th>
                  <th scope="col">Amount</th>
                  <th scope="col">State</th>
                </tr>
              </thead>
              <tbody>
                {cards.map(({ row, link }) => (
                  <tr key={row.id}>
                    <td>{formatMoment(app, row.created_at)}</td>
                    <td>{link ? <a href={link.path}>{link.label}</a> : "—"}</td>
                    <td>{money(row)}</td>
                    <td>
                      <span className={`badge badge-payment-${row.state}`}>{STATES[row.state]}</span>
                      {row.note ? <span className="hint"> {row.note}</span> : null}
                      {may && row.state === "created" ? (
                        <form method="post" action={`/admin/payments/${row.id}/check`}>
                          <Csrf token={session.csrf} />
                          <button type="submit" className="quiet">
                            Check now
                          </button>
                        </form>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="hint">No payments yet.</p>
        )}
      </>
    ),
  });
}

async function check(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const row = await app.db.get<PaymentRow>("SELECT * FROM payments WHERE id = ?", request.id);
  if (!row) throw new HttpError(404, "Not found");
  try {
    await settle(app, row);
  } catch (error) {
    throw new HttpError(502, (error as Error).message);
  }
  return redirect("/admin/payments?saved=1");
}

/** A person records what they decided about money that is no longer for anything. */
function decide(what: "refunded" | "kept") {
  return async (request: AppRequest, app: AppContext): Promise<AppResponse> => {
    const result =
      what === "refunded"
        ? await app.db.run("UPDATE payments SET state = 'refunded', decided = 1, note = 'recorded as refunded by staff', updated_at = ? WHERE id = ? AND state IN ('paid', 'attention')", app.now(), request.id)
        : await app.db.run("UPDATE payments SET state = 'paid', decided = 1, note = 'kept; decided by staff', updated_at = ? WHERE id = ? AND state IN ('paid', 'attention')", app.now(), request.id);
    if (!result.changes) throw new HttpError(409, "This payment has changed in the meantime. Open Payments again.");
    await audit(app.db, request.session!.user.id, `payment.${what}`, String(request.id), app.now());
    return redirect("/admin/payments?saved=1");
  };
}

export const adminRoutes: Route[] = [
  { method: "GET", path: "/admin/payments", access: "payments.read", csrf: "none", description: "Payments asked for and received", handler: list },
  { method: "POST", path: "/admin/payments/:id/check", access: "payments.manage", csrf: "session", description: "Ask the payment service about one payment now", handler: check },
  { method: "POST", path: "/admin/payments/:id/refunded", access: "payments.manage", csrf: "session", description: "Record that a payment was refunded", handler: decide("refunded") },
  { method: "POST", path: "/admin/payments/:id/kept", access: "payments.manage", csrf: "session", description: "Record that money is kept, nothing more to do", handler: decide("kept") },
];
