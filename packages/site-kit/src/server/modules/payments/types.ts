/** What every payment service has in common, so that the rest of the payments module does not care which one is used. */

export type GatewayId = "razorpay" | "stripe";

/** The business's own account at a payment service, from the server's settings */
export interface Account {
  gateway: GatewayId;
  /** Address of the service's API */
  url: string;
  /** Razorpay's key id; empty for Stripe, whose one secret key is `keySecret` */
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

/** A notice from the service, once its signature was checked: only which payment to ask about */
export interface Notice {
  eventId: string;
  gatewayId: string;
  reference: string;
}
