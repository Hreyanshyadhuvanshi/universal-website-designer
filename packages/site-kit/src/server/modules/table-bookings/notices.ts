/**
 * What table booking can tell people about. A visitor message carries only what the business
 * itself wrote (table, day and time), never text the visitor typed, so that the public form
 * cannot be used to send somebody else's words.
 */
import { pick, ui, type UiKey } from "../../../i18n";
import type { AppContext } from "../../app";
import { type Notice, type NoticeKind, type NoticeSource, payerOf } from "../../contract";
import { addDays, formatMoney } from "../../dates";
import { digest, newToken } from "../../security";
import { formatDate, formatTime, moment, wallClock } from "./clock";
import { clockNow, loadSetup, OPEN, type TableRow } from "./store";
import { kindOf } from "./tables";

export const SOURCE = "table-bookings";

const visitor = (id: string, label: string, whatsapp: boolean, name: string, en: string, hi: string, reminder?: boolean): NoticeKind => ({ id, label, audience: "visitor", reminder, defaults: { email: true, whatsapp }, template: { name, body: { en, hi } } });
const business = (id: string, label: string, name: string, en: string, hi: string): NoticeKind => ({ id, label, audience: "business", defaults: { email: true, whatsapp: false }, template: { name, body: { en, hi } } });

const KINDS: NoticeKind[] = [
  visitor("payment-due", "Advance payment is due to keep the table", false, "table_payment_due", "Hello, your table at {{1}} is held until you pay the advance: {{2}} guests on {{3}} at {{4}}. Please open the link in our email to pay.", "नमस्ते, {{1}} में आपकी टेबल एडवांस का भुगतान होने तक रोकी गई है: {{2}} लोग, {{3}}, {{4}}। भुगतान के लिए हमारे ईमेल का लिंक खोलें।"),
  visitor("received", "Table booked, not yet confirmed", false, "table_received", "Hello, we received your table booking at {{1}}: {{2}} guests on {{3}} at {{4}}. We will tell you when it is confirmed.", "नमस्ते, {{1}} में आपकी टेबल की बुकिंग मिल गई है: {{2}} लोग, {{3}}, {{4}}। पक्की होने पर हम बताएँगे।"),
  visitor("confirmed", "Table confirmed", true, "table_confirmed", "Hello, your table at {{1}} is confirmed: {{2}} guests on {{3}} at {{4}}. If you cannot come, please tell us.", "नमस्ते, {{1}} में आपकी टेबल पक्की है: {{2}} लोग, {{3}}, {{4}}। न आ सकें तो कृपया बताएँ।"),
  visitor("moved", "Booking moved to another day or time", true, "table_moved", "Hello, your table booking at {{1}} has a new day or time: {{2}} guests on {{3}} at {{4}}. Please contact us if this does not suit you.", "नमस्ते, {{1}} में आपकी टेबल की बुकिंग का दिन या समय बदला है: {{2}} लोग, {{3}}, {{4}}। ठीक न हो तो हमसे संपर्क करें।"),
  visitor("cancelled", "Booking cancelled or declined by staff", true, "table_cancelled", "Hello, your table booking at {{1}} will not take place: {{2}} guests on {{3}} at {{4}}. Please contact us to choose another time.", "नमस्ते, {{1}} में आपकी टेबल की बुकिंग नहीं होगी: {{2}} लोग, {{3}}, {{4}}। दूसरा समय चुनने के लिए हमसे संपर्क करें।"),
  visitor("reminder", "Reminder before the booking", true, "table_reminder", "Hello, a reminder of your table at {{1}}: {{2}} guests on {{3}} at {{4}}. If you cannot come, please tell us.", "नमस्ते, {{1}} में आपकी टेबल की याद दिलाते हैं: {{2}} लोग, {{3}}, {{4}}। न आ सकें तो कृपया बताएँ।", true),
  business("new", "New table booking from the website", "business_new_table", "New table booking from {{1}}, phone {{2}}: {{3}}, {{4}}. Open the admin area to see it.", "नई टेबल बुकिंग: {{1}}, फ़ोन {{2}}: {{3}}, {{4}}। देखने के लिए एडमिन पन्ना खोलें।"),
  business("visitor-cancelled", "A visitor cancelled a table booking", "business_table_cancelled", "A table booking was cancelled by {{1}}, phone {{2}}: {{3}}, {{4}}. The table is free again.", "एक टेबल बुकिंग रद्द हुई: {{1}}, फ़ोन {{2}}: {{3}}, {{4}}। वह टेबल फिर खाली है।"),
];

const WORDS: Record<string, { subject: UiKey; text: UiKey }> = {
  "payment-due": { subject: "msgPaymentDueTitle", text: "msgPaymentDue" },
  received: { subject: "tablesPendingTitle", text: "tablesMsgReceived" },
  confirmed: { subject: "tablesConfirmedTitle", text: "tablesMsgConfirmed" },
  moved: { subject: "tablesMsgMovedTitle", text: "tablesMsgMoved" },
  cancelled: { subject: "tablesCancelledTitle", text: "tablesMsgCancelled" },
  reminder: { subject: "tablesMsgReminderTitle", text: "tablesMsgReminder" },
};

export const linkOf = (row: TableRow) => ({ label: `${row.name} × ${row.guests}, ${formatDate(row.date)} ${formatTime(row.start)}`, path: `/admin/table-bookings/${row.id}` });

const find = (app: AppContext, id: number) => app.db.get<TableRow>("SELECT * FROM table_bookings WHERE id = ?", id);

/** Whether a message of this kind still says something true about the booking. */
function applies(kind: string, row: TableRow, over: boolean): boolean {
  // Cancelling a table that was only held for a payment is not news to anybody.
  if (kind === "visitor-cancelled") return row.status === "cancelled" && (row.pay === "" || row.pay === "paid");
  if (over) return false;
  if (kind === "payment-due") return row.status === "pending" && row.pay === "due";
  if (row.pay === "due" && kind !== "cancelled") return false;
  if (kind === "received") return row.status === "pending";
  if (kind === "confirmed" || kind === "reminder") return row.status === "confirmed";
  if (kind === "cancelled") return row.status === "cancelled" || row.status === "declined";
  return OPEN.includes(row.status);
}

async function compose(app: AppContext, kind: string, ref: number, channel: "email" | "whatsapp"): Promise<Notice | null> {
  const known = KINDS.find((k) => k.id === kind);
  const row = await find(app, ref);
  if (!known || !row) return null;
  const now = clockNow(app);
  const present = moment(now.date, now.minutes);
  if (!applies(kind, row, moment(row.date, row.start + row.minutes) <= present)) return null;
  // A reminder is pointless once the booking has begun.
  if (kind === "reminder" && moment(row.date, row.start) <= present) return null;

  const site = app.website.current();
  const { setup } = await loadSetup(app);
  const forVisitor = known.audience === "visitor";
  const locale = forVisitor && site.locales.list.includes(row.locale) ? row.locale : site.locales.default;
  const listed = kindOf(setup, row.table_id);
  const tableName = listed ? `${pick(listed.name, locale, site.locales.default)}${listed.count > 1 ? ` ${row.unit}` : ""}` : row.table_name;
  const date = formatDate(row.date, locale);
  const time = formatTime(row.start, locale);
  const about = linkOf(row);
  const origin = app.config.publicOrigin;
  const payer = payerOf(app.modules);
  const guests = `${row.guests}`;

  if (!forVisitor) {
    const lines = [known.label, "", `Name: ${row.name}`, `Phone: ${row.phone}`, `Table: ${tableName}`, `Guests: ${guests}`, `When: ${date}, ${time} (${row.minutes} minutes)`, `Status: ${row.status === "pending" ? "waiting for confirmation" : row.status}`];
    if (origin) lines.push("", `${origin}${about.path}`);
    return { email: "", phone: "", locale, subject: `${known.label}: ${date}, ${time}`, text: lines.join("\n"), values: [row.name, row.phone, `${guests} guests, ${tableName}`, `${date}, ${time}`], about };
  }

  const words = WORDS[kind] as (typeof WORDS)[string];
  const lines = [ui(locale, words.text), ...(kind === "moved" && row.status === "pending" ? [ui(locale, "msgNotYet")] : []), "", `${ui(locale, "tablesTable")}: ${tableName}`, `${ui(locale, "tablesGuests")}: ${guests}`, `${ui(locale, "bookWhen")}: ${date}, ${time} · ${row.minutes} ${ui(locale, "bookMinutes")}`];
  const money = formatMoney(row.pay_amount, payer?.currency(app) ?? "INR", locale);
  if (row.pay === "paid" && row.pay_amount) lines.push(`${ui(locale, "bookPayPaid")}: ${money}`);
  if (kind === "payment-due") lines.push(`${ui(locale, "bookAdvance")}: ${money}`);
  lines.push("");
  if (site.business.phone) lines.push(`${ui(locale, "msgQuestions")} ${site.business.phone}`);
  lines.push(site.business.name);
  return {
    email: row.email,
    phone: row.whatsapp ? row.phone : "",
    locale,
    subject: `${site.business.name}: ${ui(locale, words.subject)}`,
    text: lines.join("\n"),
    values: [site.business.name, guests, date, time],
    about,
    // A private address of its own for each email; the database keeps only its fingerprint.
    personal:
      channel === "email" && origin && OPEN.includes(row.status)
        ? async () => {
            const key = newToken();
            await app.db.run("INSERT INTO table_links (digest, booking_id, created_at) VALUES (?, ?, ?)", digest(key), row.id, app.now());
            return `${ui(locale, "tablesMsgSeeCancel")}\n${origin}/tables/mine?key=${key}&lang=${locale}`;
          }
        : undefined,
  };
}

/** Confirmed bookings that begin within the reminder time and were booked before it. */
async function due(app: AppContext, hoursBefore: number): Promise<{ ref: number; stamp: string }[]> {
  const now = clockNow(app);
  const present = moment(now.date, now.minutes);
  const window = hoursBefore * 60;
  const rows = await app.db.all<TableRow>("SELECT * FROM table_bookings WHERE status = 'confirmed' AND date >= ? AND date <= ? ORDER BY date, start LIMIT 2000", now.date, addDays(now.date, Math.ceil(hoursBefore / 24) + 1));
  const zone = app.config.env.DISPLAY_TIME_ZONE ?? "Asia/Kolkata";
  return rows
    .filter((r) => {
      const starts = moment(r.date, r.start);
      const booked = wallClock(zone, r.created_at);
      // Somebody who books at short notice has just been told; no reminder on top.
      return starts > present && starts - present <= window && moment(booked.date, booked.minutes) < starts - window;
    })
    .map((r) => ({ ref: r.id, stamp: `${r.date}:${r.start}` }));
}

async function about(app: AppContext, ref: number) {
  const row = await find(app, ref);
  return row ? linkOf(row) : null;
}

export const tableNotices: NoticeSource = { kinds: KINDS, compose, about, due };
