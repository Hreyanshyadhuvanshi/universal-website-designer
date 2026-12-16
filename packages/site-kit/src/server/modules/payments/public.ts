/** The two places the payment provider's side reaches this website: the visitor coming back, and its notices. */
import { PUBLIC, type Route } from "../../contract";
import { type AppRequest, type AppResponse, HttpError, redirect } from "../../http";
import { digest, hit } from "../../security";
import type { AppContext } from "../../app";
import { type PaymentRow, settle, sourceOf } from "./engine";
import { noticeSigned, readNotice } from "./gateways";
import type { GatewayId, Notice } from "./types";
import { account } from "./settings";

const HOUR = 3_600_000;

/** The visitor comes back from the provider's page. What they say is not trusted: the provider is asked. */
async function back(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const token = request.query.get("t") ?? "";
  const allowed = await hit(app.db, `pay-return:${digest(request.ip)}`, 30, HOUR, app.now());
  if (!allowed.allowed) throw new HttpError(429, "Too many tries. Please wait a little and try again.");
  const row = token.length > 20 && token.length < 100 ? await app.db.get<PaymentRow>("SELECT * FROM payments WHERE return_digest = ?", digest(token)) : undefined;
  if (!row) throw new HttpError(404, "This payment was not found. Please contact the business.");
  try {
    await settle(app, row);
  } catch (error) {
    // The page still opens; the payment is checked again in a minute.
    app.log(`${new Date().toISOString()} payments: ${(error as Error).message}`);
  }
  const source = sourceOf(app, row.source);
  if (!source) throw new HttpError(404, "This payment was not found. Please contact the business.");
  return redirect(await source.visitorPath(app, row.ref));
}

/** A notice from the provider. Only its signature decides whether it is read, and even then it only says which payment to ask about. */
const notice = (gateway: GatewayId) =>
  async function notice(request: AppRequest, app: AppContext): Promise<AppResponse> {
    const login = account(app);
    if (!login?.webhookSecret || login.gateway !== gateway) throw new HttpError(404, "Not found");
    if (!noticeSigned(login, request.raw, request.headers, Math.floor(app.now() / 1000))) throw new HttpError(400, "The signature is wrong");
    const done = (text: string): AppResponse => ({ status: 200, headers: { "Content-Type": "text/plain; charset=utf-8" }, body: `${text}\n` });
    let about: Notice | null;
    try {
      about = readNotice(login, request.raw, request.headers);
    } catch {
      throw new HttpError(400, "The body is not JSON");
    }
    const eventId = about?.eventId ?? "";
    if (eventId && (await app.db.get("SELECT 1 AS seen FROM payment_events WHERE event_id = ?", eventId))) return done("already handled");
    const row = about && (about.gatewayId || about.reference) ? await app.db.get<PaymentRow>("SELECT * FROM payments WHERE gateway_id = ? OR reference = ? ORDER BY id DESC LIMIT 1", about.gatewayId, about.reference) : undefined;
    if (row) {
      try {
        await settle(app, row);
      } catch (error) {
        // Not recorded as handled, so that the provider sends it again.
        app.log(`${new Date().toISOString()} payments: ${(error as Error).message}`);
        throw new HttpError(502, "Could not check the payment now");
      }
    }
    if (eventId) await app.db.run("INSERT OR IGNORE INTO payment_events (event_id, received_at) VALUES (?, ?)", eventId, app.now());
    return done(row ? "ok" : "unknown payment");
  };

export const publicRoutes: Route[] = [
  { method: "GET", path: "/pay/return", access: PUBLIC, csrf: "none", description: "The visitor returns from the payment page", handler: back },
  { method: "POST", path: "/payments/razorpay/webhook", access: PUBLIC, csrf: "signed", description: "Notice from Razorpay, accepted only with its signature", maxBody: 64 * 1024, handler: notice("razorpay") },
  { method: "POST", path: "/payments/stripe/webhook", access: PUBLIC, csrf: "signed", description: "Notice from Stripe, accepted only with its signature", maxBody: 64 * 1024, handler: notice("stripe") },
];
