/**
 * Room bookings: visitors book a room of a kind for a number of nights, staff see the rooms of
 * each day, and the owner sets the rooms, prices and rules. Messages are sent by the
 * notifications module and advance payments are taken by the payments module, where the
 * website has them.
 */
import { payerOf, type ServerModule } from "../../contract";
import { formatMoment } from "../../dates";
import { adminRoutes } from "./admin";
import { roomNotices } from "./notices";
import { releaseUnpaid, roomPayments } from "./paying";
import { limits, publicRoutes } from "./public";
import { setupRoutes } from "./setup";
import { clockNow, showSetup } from "./store";

export const roomBookings: ServerModule = {
  id: "room-bookings",
  version: "1.0.0",
  tables: ["room_setup", "room_bookings", "room_events", "room_links"],
  permissions: [
    { id: "rooms.read", description: "See room bookings and the rooms of a day", roles: ["owner", "manager", "employee"] },
    { id: "rooms.update", description: "Add, confirm, move, mark as stayed or cancel room bookings", roles: ["owner", "manager", "employee"] },
    { id: "rooms.setup", description: "Set rooms, prices, closed nights, the advance and booking rules", roles: ["owner", "manager"] },
    { id: "rooms.delete", description: "Delete room bookings permanently", roles: ["owner"] },
  ],
  envVars: [
    { name: "ROOMS_LIMIT_PER_HOUR", description: "Most room bookings accepted from one network address in an hour.", default: "5", requiredInProduction: false, secret: false },
    { name: "ROOMS_TOTAL_PER_HOUR", description: "Most room bookings accepted from everyone in an hour.", default: "200", requiredInProduction: false, secret: false },
    { name: "ROOMS_MAX_PER_PHONE", description: "Most open room bookings one phone number may hold at a time through the website.", default: "3", requiredInProduction: false, secret: false },
    { name: "DISPLAY_TIME_ZONE", description: "Time zone of the business: dates are read in it.", default: "Asia/Kolkata", requiredInProduction: false, secret: false },
  ],
  migrations: ["0001_rooms.sql"],
  migrationsDir: new URL("./migrations/", import.meta.url),
  people: { table: "room_bookings", who: "name", path: "/admin/room-bookings", day: "check_in" },
  adminLinks: [
    { path: "/admin/room-bookings", label: "Room bookings", permission: "rooms.read" },
    { path: "/admin/room-setup", label: "Room setup", permission: "rooms.setup" },
  ],
  async maintain(app) {
    // A wrong setting stops the website at start, not in front of a visitor.
    limits(app);
    clockNow(app);
    formatMoment(app, app.now());
    await showSetup(app);
  },
  // Rooms held for an advance that was not paid are given back.
  work: (app) => (payerOf(app.modules) ? releaseUnpaid(app) : Promise.resolve()),
  routes: [...publicRoutes, ...adminRoutes, ...setupRoutes],
  notices: roomNotices,
  payments: roomPayments,
};
