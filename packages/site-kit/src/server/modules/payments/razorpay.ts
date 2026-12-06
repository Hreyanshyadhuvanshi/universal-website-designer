/**
 * Talks to Razorpay with the business's own account: a payment link (a page of Razorpay's
 * own where the visitor pays), its state, and the check of a notice Razorpay sends.
 * The visitor's card or UPI details never reach this website.
 * The create call and the notice signature follow Razorpay's published documentation; the
 * address to read or cancel one link follows its usual pattern and has not been confirmed.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { digitsForWhatsApp } from "../../../context";

export interface RazorpayAccount {
  url: string;
  keyId: string;
  keySecret: string;
  webhookSecret: string;
  live: boolean;
  currency: string;
}

export class GatewayError extends Error {}

export interface LinkRequest {
  amount: number;
  currency: string;
  reference: string;
  description: string;
  name: string;
  phone: string;
  callbackUrl: string;
  /** Seconds since 1970 */
  expireBy: number;
}

export type LinkStatus = "created" | "partially_paid" | "paid" | "expired" | "cancelled";
export interface Link {
  id: string;
  url: string;
  status: LinkStatus;
  amount: number;
  amountPaid: number;
  currency: string;
  reference: string;
}

interface Answer {
  id?: string;
  short_url?: string;
  status?: string;
  amount?: number;
  amount_paid?: number;
  currency?: string;
  reference_id?: string;
  error?: { description?: string; message?: string; code?: string };
}

async function call(account: RazorpayAccount, method: "GET" | "POST", path: string, body?: unknown): Promise<Answer> {
  let response: Response;
  try {
    response = await fetch(`${account.url}${path}`, {
      method,
      headers: { Authorization: `Basic ${Buffer.from(`${account.keyId}:${account.keySecret}`).toString("base64")}`, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      redirect: "error",
      signal: AbortSignal.timeout(20_000),
    });
  } catch (error) {
    throw new GatewayError(`The payment service could not be reached: ${(error as Error).message}`);
  }
  const answer = (await response.json().catch(() => ({}))) as Answer;
  if (response.ok) return answer;
  const said = (answer.error?.description ?? answer.error?.message ?? "").split(account.keySecret).join("…").slice(0, 200);
  throw new GatewayError(`The payment service answered ${response.status}${said ? `: ${said}` : ""}`);
}

const linkOf = (answer: Answer): Link => ({
  id: String(answer.id ?? ""),
  url: String(answer.short_url ?? ""),
  status: (["created", "partially_paid", "paid", "expired", "cancelled"].includes(answer.status ?? "") ? answer.status : "created") as LinkStatus,
  amount: Number(answer.amount ?? 0),
  amountPaid: Number(answer.amount_paid ?? 0),
  currency: String(answer.currency ?? ""),
  reference: String(answer.reference_id ?? ""),
});

export async function createLink(account: RazorpayAccount, ask: LinkRequest): Promise<Link> {
  const link = linkOf(
    await call(account, "POST", "/v1/payment_links/", {
      amount: ask.amount,
      currency: ask.currency,
      accept_partial: false,
      reference_id: ask.reference,
      description: ask.description.slice(0, 2000),
      customer: { name: ask.name, contact: `+${digitsForWhatsApp(ask.phone)}` },
      // The website tells the visitor itself; Razorpay sends nothing.
      notify: { sms: false, email: false },
      reminder_enable: false,
      callback_url: ask.callbackUrl,
      callback_method: "get",
      expire_by: ask.expireBy,
    }),
  );
  if (!link.id || !/^https?:\/\//.test(link.url)) throw new GatewayError("The payment service did not give a payment page");
  return link;
}

export const fetchLink = async (account: RazorpayAccount, id: string): Promise<Link> => linkOf(await call(account, "GET", `/v1/payment_links/${encodeURIComponent(id)}`));

export async function cancelLink(account: RazorpayAccount, id: string): Promise<void> {
  await call(account, "POST", `/v1/payment_links/${encodeURIComponent(id)}/cancel`);
}

/** HMAC-SHA256 of the body exactly as received, keyed with the webhook secret, as hex. */
export function signatureOk(body: string, signature: string, secret: string): boolean {
  if (!secret || !/^[0-9a-f]{64}$/.test(signature)) return false;
  const expected = createHmac("sha256", secret).update(body).digest();
  return timingSafeEqual(expected, Buffer.from(signature, "hex"));
}

/** What the sender would put in the signature header, for tests. */
export const sign = (body: string, secret: string) => createHmac("sha256", secret).update(body).digest("hex");
