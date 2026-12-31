/**
 * What booking can tell people about. A visitor message carries only what the business
 * itself wrote (service, person, day and time), never text the visitor typed, so that the
 * public form cannot be used to send somebody else's words.
 */
import { pick, ui, type UiKey } from "../../../i18n";
import type { AppContext } from "../../app";
import { type Notice, type NoticeKind, type NoticeSource, payerOf } from "../../contract";
import { addDays } from "../../dates";
import { digest, newToken } from "../../security";
import { formatMoney } from "../../dates";
import { formatDate, formatTime } from "./format";
import { moment, wallClock } from "./slots";
import { type BookingRow, clockNow, loadSetup, OPEN } from "./store";

export const SOURCE = "appointment-booking";

const visitor = (id: string, label: string, whatsapp: boolean, name: string, en: string, hi: string, reminder?: boolean): NoticeKind => ({ id, label, audience: "visitor", reminder, defaults: { email: true, whatsapp }, template: { name, body: { en, hi } } });
const business = (id: string, label: string, name: string, en: string, hi: string): NoticeKind => ({ id, label, audience: "business", defaults: { email: true, whatsapp: false }, template: { name, body: { en, hi } } });

const KINDS: NoticeKind[] = [
  visitor("payment-due", "Advance payment is due to keep the time", false, "booking_payment_due", "Hello, your time at {{1}} is held until you pay the advance: {{2}} on {{3}} at {{4}}. Please open the link in our email to pay.", "नमस्ते, {{1}} में आपका समय एडवांस का भुगतान होने तक रोका गया है: {{2}}, {{3}}, {{4}}। भुगतान के लिए हमारे ईमेल का लिंक खोलें।"),
  visitor("received", "Booking received, not yet confirmed", false, "booking_received", "Hello, we received your booking at {{1}}: {{2}} on {{3}} at {{4}}. We will tell you when it is confirmed.", "नमस्ते, {{1}} में आपकी बुकिंग मिल गई है: {{2}}, {{3}}, {{4}}। पक्का होने पर हम बताएँगे।"),
  visitor("confirmed", "Appointment confirmed", true, "booking_confirmed", "Hello, your appointment at {{1}} is confirmed: {{2}} on {{3}} at {{4}}. If you cannot come, please tell us.", "नमस्ते, {{1}} में आपका अपॉइंटमेंट पक्का है: {{2}}, {{3}}, {{4}}। न आ सकें तो कृपया बताएँ।"),
  visitor("moved", "Appointment moved", true, "booking_moved", "Hello, your appointment at {{1}} has a new time: {{2}} on {{3}} at {{4}}. Please contact us if this does not suit you.", "नमस्ते, {{1}} में आपके अपॉइंटमेंट का समय बदला है: {{2}}, {{3}}, {{4}}। समय ठीक न हो तो हमसे संपर्क करें।"),
  visitor("cancelled", "Appointment cancelled or declined by staff", true, "booking_cancelled", "Hello, your appointment at {{1}} will not take place: {{2}} on {{3}} at {{4}}. Please contact us to choose another time.", "नमस्ते, {{1}} में आपका अपॉइंटमेंट नहीं होगा: {{2}}, {{3}}, {{4}}। दूसरा समय चुनने के लिए हमसे संपर्क करें।"),
  visitor("reminder", "Reminder before the appointment", true, "booking_reminder", "Hello, a reminder of your appointment at {{1}}: {{2}} on {{3}} at {{4}}. If you cannot come, please tell us.", "नमस्ते, {{1}} में आपके अपॉइंटमेंट की याद दिलाते हैं: {{2}}, {{3}}, {{4}}। न आ सकें तो कृपया बताएँ।", true),
  business("new", "New booking from the website", "business_new_booking", "New booking from {{1}}, phone {{2}}: {{3}}, {{4}}. Open the admin area to see it.", "नई बुकिंग: {{1}}, फ़ोन {{2}}: {{3}}, {{4}}। देखने के लिए एडमिन पन्ना खोलें।"),
  business("visitor-cancelled", "A visitor cancelled a booking", "business_booking_cancelled", "A booking was cancelled by {{1}}, phone {{2}}: {{3}}, {{4}}. The time is free again.", "एक बुकिंग रद्द हुई: {{1}}, फ़ोन {{2}}: {{3}}, {{4}}। वह समय फिर खाली है।"),
];

const WORDS: Record<string, { subject: UiKey; text: UiKey }> = {
  "payment-due": { subject: "msgPaymentDueTitle", text: "msgPaymentDue" },
  received: { subject: "bookPendingTitle", text: "msgReceived" },
  confirmed: { subject: "bookConfirmedTitle", text: "msgConfirmed" },
  moved: { subject: "msgMovedTitle", text: "msgMoved" },
  cancelled: { subject: "bookCancelledTitle", text: "msgCancelled" },
  reminder: { subject: "msgReminderTitle", text: "msgReminder" },
};

export const linkOf = (row: BookingRow) => ({ label: `${row.name}, ${formatDate(row.date)} ${formatTime(row.start)}`, path: `/admin/appointment-bookings/${row.id}` });

const find = (app: AppContext, id: number) => app.db.get<BookingRow>("SELECT * FROM bookings WHERE id = ?", id);

/** Whether a message of this kind still says something true about the booking. */
function applies(kind: string, row: BookingRow, over: boolean): boolean {
  // Cancelling a time that was only held for a payment is not news to anybody.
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
  // A reminder is pointless once the appointment has begun.
  if (kind === "reminder" && moment(row.date, row.start) <= present) return null;

  const site = app.website.current();
  const { setup } = await loadSetup(app);
  const forVisitor = known.audience === "visitor";
  const locale = forVisitor && site.locales.list.includes(row.locale) ? row.locale : site.locales.default;
  const listed = site.content.services.find((s) => s.id === row.service_id);
  const member = setup.people.find((p) => p.id === row.person_id);
  const service = listed ? pick(listed.name, locale, site.locales.default) : row.service_name;
  const person = member ? pick(member.name, locale, site.locales.default) : row.person_name;
  const date = formatDate(row.date, locale);
  const time = formatTime(row.start, locale);
  const about = linkOf(row);
  const origin = app.config.publicOrigin;
  const payer = payerOf(app.modules);

  if (!forVisitor) {
    const lines = [known.label, "", `Name: ${row.name}`, `Phone: ${row.phone}`, `Service: ${service}`, `With: ${person}`, `When: ${date}, ${time} (${row.minutes} minutes)`, `Status: ${row.status === "pending" ? "waiting for confirmation" : row.status}`];
    if (origin) lines.push("", `${origin}${about.path}`);
    return { email: "", phone: "", locale, subject: `${known.label}: ${date}, ${time}`, text: lines.join("\n"), values: [row.name, row.phone, service, `${date}, ${time}`], about };
  }

  const words = WORDS[kind] as (typeof WORDS)[string];
  const lines = [ui(locale, words.text), ...(kind === "moved" && row.status === "pending" ? [ui(locale, "msgNotYet")] : []), "", `${ui(locale, "bookService")}: ${service}`, `${ui(locale, "bookPerson")}: ${person}`, `${ui(locale, "bookWhen")}: ${date}, ${time} · ${row.minutes} ${ui(locale, "bookMinutes")}`];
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
    values: [site.business.name, service, date, time],
    about,
    // A private address of its own for each email; the database keeps only its fingerprint.
    personal:
      channel === "email" && origin && OPEN.includes(row.status)
        ? async () => {
            const key = newToken();
            await app.db.run("INSERT INTO booking_links (digest, booking_id, created_at) VALUES (?, ?, ?)", digest(key), row.id, app.now());
            return `${ui(locale, "msgSeeCancel")}\n${origin}/book/mine?key=${key}&lang=${locale}`;
          }
        : undefined,
  };
}

/** Confirmed appointments that begin within the reminder time and were booked before it. */
async function due(app: AppContext, hoursBefore: number): Promise<{ ref: number; stamp: string }[]> {
  const now = clockNow(app);
  const present = moment(now.date, now.minutes);
  const window = hoursBefore * 60;
  const rows = await app.db.all<BookingRow>("SELECT * FROM bookings WHERE status = 'confirmed' AND date >= ? AND date <= ? ORDER BY date, start LIMIT 2000", now.date, addDays(now.date, Math.ceil(hoursBefore / 24) + 1));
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

export const bookingNotices: NoticeSource = { kinds: KINDS, compose, about, due };
