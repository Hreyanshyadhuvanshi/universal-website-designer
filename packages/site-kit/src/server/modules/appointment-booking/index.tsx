/**
 * Appointment booking: visitors take one of the free times, staff run a calendar, and the
 * owner sets working times. No medical information. Messages are sent by the notifications
 * module and advance payments are taken by the payments module, where the website has them.
 */
import { payerOf, type ServerModule } from "../../contract";
import { formatMoment } from "../../dates";
import { adminRoutes } from "./admin";
import { bookingNotices } from "./notices";
import { bookingPayments, releaseUnpaid } from "./paying";
import { limits, publicRoutes } from "./public";
import { setupRoutes } from "./setup";
import { clockNow, showSetup } from "./store";

export const appointmentBooking: ServerModule = {
  id: "appointment-booking",
  version: "1.2.0",
  tables: ["booking_setup", "bookings", "booking_events", "booking_links"],
  permissions: [
    { id: "bookings.read", description: "See bookings and the calendar", roles: ["owner", "manager", "employee"] },
    { id: "bookings.update", description: "Add, confirm, move, complete or cancel bookings", roles: ["owner", "manager", "employee"] },
    { id: "bookings.setup", description: "Set service lengths, working times, holidays and booking rules", roles: ["owner", "manager"] },
    { id: "bookings.delete", description: "Delete bookings permanently", roles: ["owner"] },
  ],
  envVars: [
    { name: "BOOKING_LIMIT_PER_HOUR", description: "Most bookings accepted from one network address in an hour.", default: "5", requiredInProduction: false, secret: false },
    { name: "BOOKING_TOTAL_PER_HOUR", description: "Most bookings accepted from everyone in an hour.", default: "200", requiredInProduction: false, secret: false },
    { name: "BOOKING_MAX_PER_PHONE", description: "Most open appointments one phone number may hold at a time through the website.", default: "3", requiredInProduction: false, secret: false },
    { name: "DISPLAY_TIME_ZONE", description: "Time zone of the business: working times and booked times are read in it.", default: "Asia/Kolkata", requiredInProduction: false, secret: false },
  ],
  migrations: ["0001_booking.sql", "0002_messages.sql", "0003_payments.sql"],
  migrationsDir: new URL("./migrations/", import.meta.url),
  people: { table: "bookings", who: "name", path: "/admin/appointment-bookings", day: "date" },
  adminLinks: [
    { path: "/admin/appointment-bookings", label: "Bookings", permission: "bookings.read" },
    { path: "/admin/booking-setup", label: "Booking times", permission: "bookings.setup" },
  ],
  async maintain(app) {
    // A wrong setting stops the website at start, not in front of a visitor.
    limits(app);
    clockNow(app);
    formatMoment(app, app.now());
    await showSetup(app);
  },
  // Times held for an advance that was not paid are given back.
  work: (app) => (payerOf(app.modules) ? releaseUnpaid(app) : Promise.resolve()),
  routes: [...publicRoutes, ...adminRoutes, ...setupRoutes],
  notices: bookingNotices,
  payments: bookingPayments,
};
