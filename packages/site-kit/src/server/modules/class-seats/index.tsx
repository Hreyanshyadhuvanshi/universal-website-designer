/**
 * Class seats: visitors book seats in a class on a day, staff see who is coming, and the owner
 * sets the classes. Messages are sent by the notifications module and advance payments are
 * taken by the payments module, where the website has them.
 */
import { payerOf, type ServerModule } from "../../contract";
import { formatMoment } from "../../dates";
import { adminRoutes } from "./admin";
import { seatNotices } from "./notices";
import { releaseUnpaid, seatPayments } from "./paying";
import { limits, publicRoutes } from "./public";
import { setupRoutes } from "./setup";
import { clockNow, showSetup } from "./store";

export const classSeats: ServerModule = {
  id: "class-seats",
  version: "1.0.0",
  tables: ["seat_setup", "seat_bookings", "seat_events", "seat_links"],
  permissions: [
    { id: "seats.read", description: "See class bookings and who is coming", roles: ["owner", "manager", "employee"] },
    { id: "seats.update", description: "Add, confirm, move, mark attended or cancel class bookings", roles: ["owner", "manager", "employee"] },
    { id: "seats.setup", description: "Set classes, seats, prices, holidays and booking rules", roles: ["owner", "manager"] },
    { id: "seats.delete", description: "Delete class bookings permanently", roles: ["owner"] },
  ],
  envVars: [
    { name: "SEATS_LIMIT_PER_HOUR", description: "Most class bookings accepted from one network address in an hour.", default: "5", requiredInProduction: false, secret: false },
    { name: "SEATS_TOTAL_PER_HOUR", description: "Most class bookings accepted from everyone in an hour.", default: "200", requiredInProduction: false, secret: false },
    { name: "SEATS_MAX_PER_PHONE", description: "Most open class bookings one phone number may hold at a time through the website.", default: "3", requiredInProduction: false, secret: false },
    { name: "DISPLAY_TIME_ZONE", description: "Time zone of the business: class times are read in it.", default: "Asia/Kolkata", requiredInProduction: false, secret: false },
  ],
  migrations: ["0001_seats.sql"],
  migrationsDir: new URL("./migrations/", import.meta.url),
  people: { table: "seat_bookings", who: "name", path: "/admin/class-seats", day: "date" },
  adminLinks: [
    { path: "/admin/class-seats", label: "Class bookings", permission: "seats.read" },
    { path: "/admin/class-seat-setup", label: "Class times", permission: "seats.setup" },
  ],
  async maintain(app) {
    // A wrong setting stops the website at start, not in front of a visitor.
    limits(app);
    clockNow(app);
    formatMoment(app, app.now());
    await showSetup(app);
  },
  // Seats held for an advance that was not paid are given back.
  work: (app) => (payerOf(app.modules) ? releaseUnpaid(app) : Promise.resolve()),
  routes: [...publicRoutes, ...adminRoutes, ...setupRoutes],
  notices: seatNotices,
  payments: seatPayments,
};
