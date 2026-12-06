/** The payment account of the business, from the server's own settings (.env). Never from the database. */
import type { AppContext } from "../../app";
import type { RazorpayAccount } from "./razorpay";

const LOOPBACK = new Set(["127.0.0.1", "localhost", "::1"]);

/** null while payments are not set up; throws on a setting that cannot be right. */
export function account(app: AppContext): RazorpayAccount | null {
  const { env, secrets, publicOrigin } = app.config;
  const keyId = env.RAZORPAY_KEY_ID ?? "";
  const keySecret = secrets.RAZORPAY_KEY_SECRET ?? "";
  if (!keyId && !keySecret) return null;
  if (!keyId || !keySecret) throw new Error("Online payments need both RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET");
  const kind = /^rzp_(test|live)_[A-Za-z0-9]{6,40}$/.exec(keyId)?.[1];
  if (!kind) throw new Error("RAZORPAY_KEY_ID looks like rzp_test_… or rzp_live_…");
  if (!publicOrigin) throw new Error("Online payments need PUBLIC_ORIGIN, the address visitors use, so that visitors can return to the website after paying");
  // A real key must never run on a computer-only address by accident.
  if (kind === "live" && !publicOrigin.startsWith("https://")) throw new Error("A live payment key needs PUBLIC_ORIGIN with https://");
  let url: URL;
  try {
    url = new URL(env.RAZORPAY_API_URL ?? "");
  } catch {
    throw new Error("RAZORPAY_API_URL is not a valid address");
  }
  if (url.protocol !== "https:" && !LOOPBACK.has(url.hostname)) throw new Error("RAZORPAY_API_URL must use https://");
  const currency = env.PAYMENT_CURRENCY ?? "";
  if (!/^[A-Z]{3}$/.test(currency)) throw new Error("PAYMENT_CURRENCY is a three-letter code such as INR");
  return { url: url.origin, keyId, keySecret, webhookSecret: secrets.RAZORPAY_WEBHOOK_SECRET ?? "", live: kind === "live", currency };
}
