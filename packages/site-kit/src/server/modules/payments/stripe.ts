/**
 * Talks to Stripe with the business's own account: a Checkout Session (a page of Stripe's own
 * where the visitor pays), its state, and the check of a notice Stripe sends. The visitor's card
 * details never reach this website, and no Stripe package is used: only Stripe's documented
 * HTTP calls and the documented signature (HMAC-SHA256 of "<time>.<body>").
 * Written from Stripe's documentation and tested against a stand-in on this computer; it has
 * not been tried against Stripe itself.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { type Account, GatewayError, type Link, type LinkRequest, type LinkStatus, type Notice } from "./types";

/** Stripe accepts a session that ends between 30 minutes and 24 hours from now */
const SHORTEST = 30 * 60;
const LONGEST = 24 * 60 * 60;
/** How far a notice's time may be from ours, in seconds (Stripe's own advice) */
const TOLERANCE = 5 * 60;

interface Session {
  id?: string;
  url?: string | null;
  status?: string;
  payment_status?: string;
  amount_total?: number;
  currency?: string;
  client_reference_id?: string | null;
  error?: { message?: string; code?: string; type?: string };
}

async function call(account: Account, method: "GET" | "POST", path: string, form?: URLSearchParams, idempotencyKey?: string): Promise<Session> {
  let response: Response;
  try {
    response = await fetch(`${account.url}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${account.keySecret}`,
        ...(form ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
        ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
      },
      body: form ? form.toString() : undefined,
      redirect: "error",
      signal: AbortSignal.timeout(20_000),
    });
  } catch (error) {
    throw new GatewayError(`The payment service could not be reached: ${(error as Error).message}`);
  }
  const answer = (await response.json().catch(() => ({}))) as Session;
  if (response.ok) return answer;
  const said = (answer.error?.message ?? "").split(account.keySecret).join("…").slice(0, 200);
  throw new GatewayError(`The payment service answered ${response.status}${said ? `: ${said}` : ""}`);
}

function statusOf(session: Session): LinkStatus {
  if (session.status === "complete") return session.payment_status === "paid" || session.payment_status === "no_payment_required" ? "paid" : "created";
  if (session.status === "expired") return "expired";
  return "created";
}

const linkOf = (session: Session): Link => {
  const status = statusOf(session);
  const amount = Number(session.amount_total ?? 0);
  return { id: String(session.id ?? ""), url: String(session.url ?? ""), status, amount, amountPaid: status === "paid" ? amount : 0, currency: String(session.currency ?? "").toUpperCase(), reference: String(session.client_reference_id ?? "") };
};

export async function createLink(account: Account, ask: LinkRequest, nowSeconds: number): Promise<Link> {
  const form = new URLSearchParams({
    mode: "payment",
    client_reference_id: ask.reference,
    "metadata[reference]": ask.reference,
    success_url: ask.callbackUrl,
    cancel_url: ask.callbackUrl,
    "line_items[0][quantity]": "1",
    "line_items[0][price_data][currency]": ask.currency.toLowerCase(),
    "line_items[0][price_data][unit_amount]": String(ask.amount),
    "line_items[0][price_data][product_data][name]": ask.description.slice(0, 250),
    // Stripe sends nothing to the visitor by itself unless asked; the website tells the visitor.
    expires_at: String(Math.min(Math.max(ask.expireBy, nowSeconds + SHORTEST + 60), nowSeconds + LONGEST - 60)),
  });
  const link = linkOf(await call(account, "POST", "/v1/checkout/sessions", form, ask.reference));
  if (!link.id || !/^https?:\/\//.test(link.url)) throw new GatewayError("The payment service did not give a payment page");
  return link;
}

export const fetchLink = async (account: Account, id: string): Promise<Link> => linkOf(await call(account, "GET", `/v1/checkout/sessions/${encodeURIComponent(id)}`));

export async function cancelLink(account: Account, id: string): Promise<void> {
  await call(account, "POST", `/v1/checkout/sessions/${encodeURIComponent(id)}/expire`, new URLSearchParams());
}

/** Stripe's Stripe-Signature header: "t=<seconds>,v1=<hex>[,v1=<hex>]"; the time must be recent and one v1 must match. */
export function signatureOk(body: string, header: string, secret: string, nowSeconds: number): boolean {
  if (!secret || !header) return false;
  const parts = header.split(",").map((p) => p.trim().split("="));
  const time = Number(parts.find(([k]) => k === "t")?.[1]);
  if (!Number.isFinite(time) || Math.abs(nowSeconds - time) > TOLERANCE) return false;
  const expected = createHmac("sha256", secret).update(`${time}.${body}`).digest();
  return parts.some(([k, v]) => k === "v1" && /^[0-9a-f]{64}$/.test(v ?? "") && timingSafeEqual(expected, Buffer.from(v as string, "hex")));
}

/** What the sender would put in the signature header, for tests. */
export const sign = (body: string, secret: string, seconds: number) => `t=${seconds},v1=${createHmac("sha256", secret).update(`${seconds}.${body}`).digest("hex")}`;

/** Which payment a signed notice is about, or null when it is about none */
export function readNotice(raw: string): Notice | null {
  let event: { id?: unknown; data?: { object?: { id?: unknown; client_reference_id?: unknown } } };
  try {
    event = JSON.parse(raw);
  } catch {
    throw new GatewayError("The body is not JSON");
  }
  const object = event.data?.object;
  return { eventId: String(event.id ?? "").slice(0, 100), gatewayId: String(object?.id ?? ""), reference: String(object?.client_reference_id ?? "") };
}
