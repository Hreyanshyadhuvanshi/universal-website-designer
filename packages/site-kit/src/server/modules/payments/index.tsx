/**
 * Payments: asks for an advance through the business's own payment account (Razorpay or Stripe) and
 * learns, from the provider itself, whether it was paid. The visitor pays on the provider's
 * page, so no card or bank detail ever reaches this website. Other modules ask for a payment
 * and are told the result; this one has no idea what is being bought.
 */
import type { ServerModule } from "../../contract";
import { adminRoutes } from "./admin";
import { payer, work } from "./engine";
import { publicRoutes } from "./public";
import { account } from "./settings";

export const payments: ServerModule = {
  id: "payments",
  version: "1.0.0",
  tables: ["payments", "payment_events"],
  permissions: [
    { id: "payments.read", description: "See payments and money that needs a decision", roles: ["owner", "manager", "employee"] },
    { id: "payments.manage", description: "Check a payment with the payment service and record refunds and decisions", roles: ["owner", "manager"] },
  ],
  envVars: [
    { name: "PAYMENT_GATEWAY", description: "Which payment service the business's own account is with: razorpay (the default) or stripe.", default: "razorpay", requiredInProduction: false, secret: false },
    { name: "STRIPE_SECRET_KEY", description: "The business's own Stripe secret key (sk_test_… for trying, sk_live_… for real money), used when PAYMENT_GATEWAY is stripe. Empty means no online payment is asked for.", default: "", requiredInProduction: false, secret: true },
    { name: "STRIPE_WEBHOOK_SECRET", description: "Optional: the signing secret (whsec_…) of the webhook set up in Stripe for https://<your address>/payments/stripe/webhook, for the events checkout.session.completed, checkout.session.async_payment_succeeded and checkout.session.expired. Without it payments are checked every minute instead.", default: "", requiredInProduction: false, secret: true },
    { name: "STRIPE_API_URL", description: "Address of Stripe's API.", default: "https://api.stripe.com", requiredInProduction: false, secret: false },
    { name: "RAZORPAY_KEY_ID", description: "The business's own Razorpay key id (rzp_test_… for trying, rzp_live_… for real money). Empty means no online payment is asked for.", default: "", requiredInProduction: false, secret: false },
    { name: "RAZORPAY_KEY_SECRET", description: "The matching key secret from the business's own Razorpay account.", default: "", requiredInProduction: false, secret: true },
    { name: "RAZORPAY_WEBHOOK_SECRET", description: "Optional: the secret of the webhook set up in Razorpay for https://<your address>/payments/razorpay/webhook. Without it payments are checked every minute instead.", default: "", requiredInProduction: false, secret: true },
    { name: "RAZORPAY_API_URL", description: "Address of Razorpay's API.", default: "https://api.razorpay.com", requiredInProduction: false, secret: false },
    { name: "PAYMENT_CURRENCY", description: "Three-letter currency code the business's payment account takes (the website's own currency).", default: "INR", requiredInProduction: false, secret: false },
  ],
  migrations: ["0001_payments.sql"],
  migrationsDir: new URL("./migrations/", import.meta.url),
  adminLinks: [{ path: "/admin/payments", label: "Payments", permission: "payments.read" }],
  async maintain(app) {
    // A wrong setting stops the website at start, not in front of a visitor.
    account(app);
  },
  work,
  payer,
  routes: [...publicRoutes, ...adminRoutes],
};
