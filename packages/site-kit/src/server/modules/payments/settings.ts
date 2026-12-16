/** The payment account of the business, from the server's own settings (.env). Never from the database. */
import type { AppContext } from "../../app";
import type { Account } from "./types";

const LOOPBACK = new Set(["127.0.0.1", "localhost", "::1"]);

function apiUrl(name: string, value: string | undefined): string {
  let url: URL;
  try {
    url = new URL(value ?? "");
  } catch {
    throw new Error(`${name} is not a valid address`);
  }
  if (url.protocol !== "https:" && !LOOPBACK.has(url.hostname)) throw new Error(`${name} must use https://`);
  return url.origin;
}

/** null while payments are not set up; throws on a setting that cannot be right. */
export function account(app: AppContext): Account | null {
  const { env, secrets, publicOrigin } = app.config;
  const gateway = env.PAYMENT_GATEWAY || "razorpay";
  if (gateway !== "razorpay" && gateway !== "stripe") throw new Error("PAYMENT_GATEWAY is razorpay or stripe");
  const currency = env.PAYMENT_CURRENCY ?? "";
  const need = (live: boolean) => {
    if (!publicOrigin) throw new Error("Online payments need PUBLIC_ORIGIN, the address visitors use, so that visitors can return to the website after paying");
    // A real key must never run on a computer-only address by accident.
    if (live && !publicOrigin.startsWith("https://")) throw new Error("A live payment key needs PUBLIC_ORIGIN with https://");
    if (!/^[A-Z]{3}$/.test(currency)) throw new Error("PAYMENT_CURRENCY is a three-letter code such as INR");
  };

  if (gateway === "stripe") {
    const keySecret = secrets.STRIPE_SECRET_KEY ?? "";
    if (!keySecret) return null;
    const kind = /^(?:sk|rk)_(test|live)_[A-Za-z0-9]{8,200}$/.exec(keySecret)?.[1];
    if (!kind) throw new Error("STRIPE_SECRET_KEY looks like sk_test_… or sk_live_… (or a restricted key rk_…)");
    need(kind === "live");
    return { gateway, url: apiUrl("STRIPE_API_URL", env.STRIPE_API_URL), keyId: "", keySecret, webhookSecret: secrets.STRIPE_WEBHOOK_SECRET ?? "", live: kind === "live", currency };
  }

  const keyId = env.RAZORPAY_KEY_ID ?? "";
  const keySecret = secrets.RAZORPAY_KEY_SECRET ?? "";
  if (!keyId && !keySecret) return null;
  if (!keyId || !keySecret) throw new Error("Online payments need both RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET");
  const kind = /^rzp_(test|live)_[A-Za-z0-9]{6,40}$/.exec(keyId)?.[1];
  if (!kind) throw new Error("RAZORPAY_KEY_ID looks like rzp_test_… or rzp_live_…");
  need(kind === "live");
  return { gateway, url: apiUrl("RAZORPAY_API_URL", env.RAZORPAY_API_URL), keyId, keySecret, webhookSecret: secrets.RAZORPAY_WEBHOOK_SECRET ?? "", live: kind === "live", currency };
}
