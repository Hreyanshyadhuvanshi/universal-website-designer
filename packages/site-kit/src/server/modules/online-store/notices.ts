/**
 * What the store can tell people about. A visitor message carries only what the business itself
 * wrote (product names, prices) and the order's own numbers, never text the visitor typed.
 */
import { ui, type UiKey } from "../../../i18n";
import type { AppContext } from "../../app";
import { type Notice, type NoticeKind, type NoticeSource, payerOf } from "../../contract";
import { formatMoney } from "../../dates";
import { digest, newToken } from "../../security";
import { find, linesOf, lineText, type OrderRow } from "./store";

export const SOURCE = "online-store";

const visitor = (id: string, label: string, whatsapp: boolean, name: string, en: string, hi: string): NoticeKind => ({ id, label, audience: "visitor", defaults: { email: true, whatsapp }, template: { name, body: { en, hi } } });
const business = (id: string, label: string, name: string, en: string, hi: string): NoticeKind => ({ id, label, audience: "business", defaults: { email: true, whatsapp: false }, template: { name, body: { en, hi } } });

const KINDS: NoticeKind[] = [
  visitor("payment-due", "Online payment is due to keep the order", false, "shop_payment_due", "Hello, your order {{2}} at {{1}} is kept until you pay {{3}}. Please open the link in our email to pay.", "नमस्ते, {{1}} में आपका ऑर्डर {{2}} तब तक रखा है जब तक आप {{3}} का भुगतान न करें। भुगतान के लिए हमारे email का link खोलें।"),
  visitor("received", "Order received (pay on delivery or at the shop)", true, "shop_received", "Hello, we received your order {{2}} at {{1}}, total {{3}}. Thank you.", "नमस्ते, {{1}} में आपका ऑर्डर {{2}} मिल गया है, कुल {{3}}। धन्यवाद।"),
  visitor("paid", "Online payment received", true, "shop_paid", "Hello, we received your payment of {{3}} for order {{2}} at {{1}}. We will pack it.", "नमस्ते, {{1}} में ऑर्डर {{2}} का {{3}} का भुगतान मिल गया है। हम इसे पैक करेंगे।"),
  visitor("shipped", "Order sent", true, "shop_shipped", "Hello, your order {{2}} from {{1}} has been sent. {{3}}", "नमस्ते, {{1}} से आपका ऑर्डर {{2}} भेज दिया गया है। {{3}}"),
  visitor("cancelled", "Order cancelled by staff", true, "shop_cancelled", "Hello, your order {{2}} at {{1}} was cancelled. Please contact us if you have questions.", "नमस्ते, {{1}} में आपका ऑर्डर {{2}} रद्द हो गया है। कोई सवाल हो तो हमसे संपर्क करें।"),
  business("new", "New order from the website", "business_new_order", "New order {{1}} from {{2}}, phone {{3}}: {{4}}. Open the admin area to see it.", "नया ऑर्डर {{1}}: {{2}}, फ़ोन {{3}}: {{4}}। देखने के लिए admin पन्ना खोलें।"),
  business("visitor-cancelled", "A visitor cancelled an order", "business_order_cancelled", "Order {{1}} was cancelled by {{2}}, phone {{3}}: {{4}}. The pieces are back in stock.", "ऑर्डर {{1}} रद्द हुआ: {{2}}, फ़ोन {{3}}: {{4}}। सामान वापस स्टॉक में है।"),
];

const WORDS: Record<string, { subject: UiKey; text: UiKey }> = {
  "payment-due": { subject: "shopMsgDueTitle", text: "shopMsgDue" },
  received: { subject: "shopMsgReceivedTitle", text: "shopMsgReceived" },
  paid: { subject: "shopMsgPaidTitle", text: "shopMsgPaid" },
  shipped: { subject: "shopMsgShippedTitle", text: "shopMsgShipped" },
  cancelled: { subject: "shopMsgCancelledTitle", text: "shopMsgCancelled" },
};

export const linkOf = (row: OrderRow) => ({ label: `Order ${row.id}, ${row.name}`, path: `/admin/store-orders/${row.id}` });

/** Whether a message of this kind still says something true about the order. */
function applies(kind: string, row: OrderRow): boolean {
  switch (kind) {
    case "visitor-cancelled":
      return row.status === "cancelled" && (row.pay === "" || row.pay === "paid");
    case "payment-due":
      return row.status === "awaiting" && row.pay === "due";
    case "received":
      return row.method !== "online" && row.status !== "cancelled";
    case "paid":
      return row.pay === "paid" && row.status !== "cancelled";
    case "shipped":
      return row.status === "shipped" || row.status === "delivered";
    case "cancelled":
      return row.status === "cancelled";
    default:
      return row.status !== "cancelled" && row.status !== "awaiting";
  }
}

async function compose(app: AppContext, kind: string, ref: number, channel: "email" | "whatsapp"): Promise<Notice | null> {
  const known = KINDS.find((k) => k.id === kind);
  const row = await find(app, ref);
  if (!known || !row || !applies(kind, row)) return null;
  const site = app.website.current();
  const forVisitor = known.audience === "visitor";
  const locale = forVisitor && site.locales.list.includes(row.locale) ? row.locale : site.locales.default;
  const lines = await linesOf(app, row.id);
  const about = linkOf(row);
  const origin = app.config.publicOrigin;
  const currency = payerOf(app.modules)?.currency(app) ?? "INR";
  const money = (paise: number) => formatMoney(paise, currency, locale);
  const items = lines.map((l) => `${lineText(site, l, locale)} × ${l.qty}`);
  const number = String(row.id);

  if (!forVisitor) {
    const text = [known.label, "", `Order: ${number}`, `Name: ${row.name}`, `Phone: ${row.phone}`, ...items, ...(row.discount ? [`Discount (${row.coupon}): −${money(row.discount)}`] : []), `Total: ${money(row.total)}`, `How: ${row.method === "online" ? "paid online" : row.method === "cod" ? "pay on delivery" : "collect at the shop"}`];
    if (origin) text.push("", `${origin}${about.path}`);
    return { email: "", phone: "", locale, subject: `${known.label}: ${number}`, text: text.join("\n"), values: [number, row.name, row.phone, `${items.length} items, ${money(row.total)}`], about };
  }

  const words = WORDS[kind] as (typeof WORDS)[string];
  const body = [ui(locale, words.text), "", `${ui(locale, "shopOrderNo")}: ${number}`, ...items];
  if (row.discount) body.push(`${ui(locale, "shopDiscount")} (${row.coupon}): −${money(row.discount)}`);
  body.push(`${ui(locale, "shopDelivery")}: ${row.delivery ? money(row.delivery) : ui(locale, "shopFree")}`, `${ui(locale, "shopTotal")}: ${money(row.total)}`);
  const trace = [row.courier && `${ui(locale, "shopCourier")}: ${row.courier}`, row.tracking && `${ui(locale, "shopTracking")}: ${row.tracking}`].filter(Boolean).join(" ");
  if (kind === "shipped" && trace) body.push(trace);
  body.push("");
  if (site.business.phone) body.push(`${ui(locale, "msgQuestions")} ${site.business.phone}`);
  body.push(site.business.name);
  return {
    email: row.email,
    phone: row.whatsapp ? row.phone : "",
    locale,
    subject: `${site.business.name}: ${ui(locale, words.subject)}`,
    text: body.join("\n"),
    values: [site.business.name, number, kind === "shipped" ? trace || "-" : money(row.total)],
    about,
    // A private address of its own for each email; the database keeps only its fingerprint.
    personal:
      channel === "email" && origin && row.status !== "cancelled"
        ? async () => {
            const key = newToken();
            await app.db.run("INSERT INTO store_links (digest, order_id, created_at) VALUES (?, ?, ?)", digest(key), row.id, app.now());
            return `${ui(locale, "shopMsgSee")}\n${origin}/shop/order?key=${key}&lang=${locale}`;
          }
        : undefined,
  };
}

async function about(app: AppContext, ref: number) {
  const row = await find(app, ref);
  return row ? linkOf(row) : null;
}

export const storeNotices: NoticeSource = { kinds: KINDS, compose, about };
