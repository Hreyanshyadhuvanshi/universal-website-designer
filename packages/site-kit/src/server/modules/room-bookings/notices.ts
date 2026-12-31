/**
 * What room booking can tell people about. A visitor message carries only what the business
 * itself wrote (room, nights and dates), never text the visitor typed, so that the public form
 * cannot be used to send somebody else's words.
 */
import { pick, ui, type UiKey } from "../../../i18n";
import type { AppContext } from "../../app";
import { type Notice, type NoticeKind, type NoticeSource, payerOf } from "../../contract";
import { addDays, formatMoney } from "../../dates";
import { digest, newToken } from "../../security";
import { formatDate, formatStay, moment, wallClock } from "./clock";
import { kindOf } from "./rooms";
import { clockNow, loadSetup, OPEN, type RoomRow } from "./store";

export const SOURCE = "room-bookings";

const visitor = (id: string, label: string, whatsapp: boolean, name: string, en: string, hi: string, reminder?: boolean): NoticeKind => ({ id, label, audience: "visitor", reminder, defaults: { email: true, whatsapp }, template: { name, body: { en, hi } } });
const business = (id: string, label: string, name: string, en: string, hi: string): NoticeKind => ({ id, label, audience: "business", defaults: { email: true, whatsapp: false }, template: { name, body: { en, hi } } });

const KINDS: NoticeKind[] = [
  visitor("payment-due", "Advance payment is due to keep the room", false, "room_payment_due", "Hello, your room at {{1}} is held until you pay the advance: {{2}} guests, {{3}}, {{4}} nights. Please open the link in our email to pay.", "नमस्ते, {{1}} में आपका कमरा एडवांस का भुगतान होने तक रोका गया है: {{2}} लोग, {{3}}, {{4}} रात। भुगतान के लिए हमारे ईमेल का लिंक खोलें।"),
  visitor("received", "Room booked, not yet confirmed", false, "room_received", "Hello, we received your room booking at {{1}}: {{2}} guests, {{3}}, {{4}} nights. We will tell you when it is confirmed.", "नमस्ते, {{1}} में आपके कमरे की बुकिंग मिल गई है: {{2}} लोग, {{3}}, {{4}} रात। पक्की होने पर हम बताएँगे।"),
  visitor("confirmed", "Room confirmed", true, "room_confirmed", "Hello, your room at {{1}} is confirmed: {{2}} guests, {{3}}, {{4}} nights. We look forward to welcoming you.", "नमस्ते, {{1}} में आपका कमरा पक्का है: {{2}} लोग, {{3}}, {{4}} रात। हमें आपके आने का इंतज़ार रहेगा।"),
  visitor("moved", "Booking moved to other dates or another room", true, "room_moved", "Hello, your room booking at {{1}} has changed: {{2}} guests, {{3}}, {{4}} nights. Please contact us if this does not suit you.", "नमस्ते, {{1}} में आपके कमरे की बुकिंग बदली है: {{2}} लोग, {{3}}, {{4}} रात। ठीक न हो तो हमसे संपर्क करें।"),
  visitor("cancelled", "Booking cancelled or declined by staff", true, "room_cancelled", "Hello, your room booking at {{1}} will not take place: {{2}} guests, {{3}}, {{4}} nights. Please contact us to choose other dates.", "नमस्ते, {{1}} में आपके कमरे की बुकिंग नहीं होगी: {{2}} लोग, {{3}}, {{4}} रात। दूसरी तारीख़ें चुनने के लिए हमसे संपर्क करें।"),
  visitor("reminder", "Reminder before the stay", true, "room_reminder", "Hello, a reminder of your stay at {{1}}: {{2}} guests, {{3}}, {{4}} nights. If you cannot come, please tell us.", "नमस्ते, {{1}} में आपके ठहरने की याद दिलाते हैं: {{2}} लोग, {{3}}, {{4}} रात। न आ सकें तो कृपया बताएँ।", true),
  business("new", "New room booking from the website", "business_new_room", "New room booking from {{1}}, phone {{2}}: {{3}}, {{4}}. Open the admin area to see it.", "नई कमरे की बुकिंग: {{1}}, फ़ोन {{2}}: {{3}}, {{4}}। देखने के लिए एडमिन पन्ना खोलें।"),
  business("visitor-cancelled", "A visitor cancelled a room booking", "business_room_cancelled", "A room booking was cancelled by {{1}}, phone {{2}}: {{3}}, {{4}}. The room is free again.", "एक कमरे की बुकिंग रद्द हुई: {{1}}, फ़ोन {{2}}: {{3}}, {{4}}। वह कमरा फिर खाली है।"),
];

const WORDS: Record<string, { subject: UiKey; text: UiKey }> = {
  "payment-due": { subject: "msgPaymentDueTitle", text: "msgPaymentDue" },
  received: { subject: "roomsPendingTitle", text: "roomsMsgReceived" },
  confirmed: { subject: "roomsConfirmedTitle", text: "roomsMsgConfirmed" },
  moved: { subject: "roomsMsgMovedTitle", text: "roomsMsgMoved" },
  cancelled: { subject: "roomsCancelledTitle", text: "roomsMsgCancelled" },
  reminder: { subject: "roomsMsgReminderTitle", text: "roomsMsgReminder" },
};

export const linkOf = (row: RoomRow) => ({ label: `${row.name} × ${row.guests}, ${formatStay(row.check_in, row.check_out)}`, path: `/admin/room-bookings/${row.id}` });

const find = (app: AppContext, id: number) => app.db.get<RoomRow>("SELECT * FROM room_bookings WHERE id = ?", id);

/** Whether a message of this kind still says something true about the booking. */
function applies(kind: string, row: RoomRow, over: boolean): boolean {
  // Cancelling a room that was only held for a payment is not news to anybody.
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
  // The stay is over when the guests have left: check-out day, midnight.
  if (!applies(kind, row, moment(row.check_out, 0) <= present)) return null;
  // A reminder is pointless once the stay has begun.
  if (kind === "reminder" && moment(row.check_in, 0) <= present) return null;

  const site = app.website.current();
  const { setup } = await loadSetup(app);
  const forVisitor = known.audience === "visitor";
  const locale = forVisitor && site.locales.list.includes(row.locale) ? row.locale : site.locales.default;
  const listed = kindOf(setup, row.room_id);
  const roomName = listed ? `${pick(listed.name, locale, site.locales.default)}${listed.count > 1 ? ` ${row.unit}` : ""}` : row.room_name;
  const stay = formatStay(row.check_in, row.check_out, locale);
  const about = linkOf(row);
  const origin = app.config.publicOrigin;
  const payer = payerOf(app.modules);
  const guests = `${row.guests}`;
  const nights = `${row.nights}`;
  const checkIn = pick(setup.checkInTime, locale, site.locales.default);
  const checkOut = pick(setup.checkOutTime, locale, site.locales.default);

  if (!forVisitor) {
    const lines = [known.label, "", `Name: ${row.name}`, `Phone: ${row.phone}`, `Room: ${roomName}`, `Guests: ${guests}`, `Stay: ${stay} (${nights} nights)`, `Status: ${row.status === "pending" ? "waiting for confirmation" : row.status}`];
    if (origin) lines.push("", `${origin}${about.path}`);
    return { email: "", phone: "", locale, subject: `${known.label}: ${stay}`, text: lines.join("\n"), values: [row.name, row.phone, `${guests} guests, ${roomName}`, stay], about };
  }

  const words = WORDS[kind] as (typeof WORDS)[string];
  const lines = [ui(locale, words.text), ...(kind === "moved" && row.status === "pending" ? [ui(locale, "msgNotYet")] : []), "", `${ui(locale, "roomsRoom")}: ${roomName}`, `${ui(locale, "roomsGuests")}: ${guests}`, `${ui(locale, "travelCheckIn")}: ${formatDate(row.check_in, locale)}${checkIn ? ` (${ui(locale, "roomsCheckInAt")}: ${checkIn})` : ""}`, `${ui(locale, "travelCheckOut")}: ${formatDate(row.check_out, locale)}${checkOut ? ` (${ui(locale, "roomsCheckOutAt")}: ${checkOut})` : ""}`, `${ui(locale, "roomsNights")}: ${nights}`];
  const money = formatMoney(row.pay_amount, payer?.currency(app) ?? "INR", locale);
  if (row.total) lines.push(`${ui(locale, "roomsTotal")}: ${formatMoney(row.total, payer?.currency(app) ?? "INR", locale)}`);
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
    values: [site.business.name, guests, stay, nights],
    about,
    // A private address of its own for each email; the database keeps only its fingerprint.
    personal:
      channel === "email" && origin && OPEN.includes(row.status)
        ? async () => {
            const key = newToken();
            await app.db.run("INSERT INTO room_links (digest, booking_id, created_at) VALUES (?, ?, ?)", digest(key), row.id, app.now());
            return `${ui(locale, "roomsMsgSeeCancel")}\n${origin}/rooms/mine?key=${key}&lang=${locale}`;
          }
        : undefined,
  };
}

/** Confirmed stays that begin within the reminder time and were booked before it. A stay begins at midnight of check-in. */
async function due(app: AppContext, hoursBefore: number): Promise<{ ref: number; stamp: string }[]> {
  const now = clockNow(app);
  const present = moment(now.date, now.minutes);
  const window = hoursBefore * 60;
  const rows = await app.db.all<RoomRow>("SELECT * FROM room_bookings WHERE status = 'confirmed' AND check_in >= ? AND check_in <= ? ORDER BY check_in LIMIT 2000", now.date, addDays(now.date, Math.ceil(hoursBefore / 24) + 1));
  const zone = app.config.env.DISPLAY_TIME_ZONE ?? "Asia/Kolkata";
  return rows
    .filter((r) => {
      const starts = moment(r.check_in, 0);
      const booked = wallClock(zone, r.created_at);
      // Somebody who books at short notice has just been told; no reminder on top.
      return starts > present && starts - present <= window && moment(booked.date, booked.minutes) < starts - window;
    })
    .map((r) => ({ ref: r.id, stamp: `${r.check_in}` }));
}

async function about(app: AppContext, ref: number) {
  const row = await find(app, ref);
  return row ? linkOf(row) : null;
}

export const roomNotices: NoticeSource = { kinds: KINDS, compose, about, due };
