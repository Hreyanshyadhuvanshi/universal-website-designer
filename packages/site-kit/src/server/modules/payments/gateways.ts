/** The payment service the website is set up with (Razorpay or Stripe): one set of calls for the rest of the module. */
import * as razorpay from "./razorpay";
import * as stripe from "./stripe";
import type { Account, Link, LinkRequest, Notice } from "./types";

export type Headers = Record<string, string | undefined>;

export const createLink = (account: Account, ask: LinkRequest, nowSeconds: number): Promise<Link> => (account.gateway === "stripe" ? stripe.createLink(account, ask, nowSeconds) : razorpay.createLink(account, ask));
export const fetchLink = (account: Account, id: string): Promise<Link> => (account.gateway === "stripe" ? stripe.fetchLink(account, id) : razorpay.fetchLink(account, id));
export const cancelLink = (account: Account, id: string): Promise<void> => (account.gateway === "stripe" ? stripe.cancelLink(account, id) : razorpay.cancelLink(account, id));

/** Whether a notice really comes from the service: only its signature decides */
export function noticeSigned(account: Account, raw: string, headers: Headers, nowSeconds: number): boolean {
  return account.gateway === "stripe" ? stripe.signatureOk(raw, headers["stripe-signature"] ?? "", account.webhookSecret, nowSeconds) : razorpay.signatureOk(raw, razorpay.signatureHeader(headers), account.webhookSecret);
}

/** Which payment a signed notice is about; throws GatewayError when the body cannot be read */
export const readNotice = (account: Account, raw: string, headers: Headers): Notice | null => (account.gateway === "stripe" ? stripe.readNotice(raw) : razorpay.readNotice(raw, headers));

export const GATEWAY_NAMES = { razorpay: "Razorpay", stripe: "Stripe" } as const;
