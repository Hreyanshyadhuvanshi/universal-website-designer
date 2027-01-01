/**
 * Table bookings: visitors book a table for a number of guests at a time, staff see the day's
 * plan, and the owner sets the tables and times. Messages are sent by the notifications module
 * and advance payments are taken by the payments module, where the website has them.
 */
import { payerOf, type ServerModule } from "../../contract";
import { formatMoment } from "../../dates";
import { adminRoutes } from "./admin";
import { tableNotices } from "./notices";
import { releaseUnpaid, tablePayments } from "./paying";
import { limits, publicRoutes } from "./public";
import { setupRoutes } from "./setup";
import { clockNow, showSetup } from "./store";

export const tableBookings: ServerModule = {
  id: "table-bookings",
  version: "1.0.0",
  tables: ["table_setup", "table_bookings", "table_events", "table_links"],
  permissions: [
    { id: "tables.read", description: "See table bookings and the plan of a day", roles: ["owner", "manager", "employee"] },
    { id: "tables.update", description: "Add, confirm, move, mark arrived or cancel table bookings", roles: ["owner", "manager", "employee"] },
    { id: "tables.setup", description: "Set tables, opening times, closed days, the advance and booking rules", roles: ["owner", "manager"] },
    { id: "tables.delete", description: "Delete table bookings permanently", roles: ["owner"] },
  ],
  envVars: [
    { name: "TABLES_LIMIT_PER_HOUR", description: "Most table bookings accepted from one network address in an hour.", default: "5", requiredInProduction: false, secret: false },
    { name: "TABLES_TOTAL_PER_HOUR", description: "Most table bookings accepted from everyone in an hour.", default: "200", requiredInProduction: false, secret: false },
    { name: "TABLES_MAX_PER_PHONE", description: "Most open table bookings one phone number may hold at a time through the website.", default: "3", requiredInProduction: false, secret: false },
    { name: "DISPLAY_TIME_ZONE", description: "Time zone of the business: booking times are read in it.", default: "Asia/Kolkata", requiredInProduction: false, secret: false },
  ],
  migrations: ["0001_tables.sql"],
  migrationsDir: new URL("./migrations/", import.meta.url),
  people: { table: "table_bookings", who: "name", path: "/admin/table-bookings", day: "date" },
  adminLinks: [
    { path: "/admin/table-bookings", label: "Table bookings", permission: "tables.read" },
    { path: "/admin/table-setup", label: "Table setup", permission: "tables.setup" },
  ],
  async maintain(app) {
    // A wrong setting stops the website at start, not in front of a visitor.
    limits(app);
    clockNow(app);
    formatMoment(app, app.now());
    await showSetup(app);
  },
  // Tables held for an advance that was not paid are given back.
  work: (app) => (payerOf(app.modules) ? releaseUnpaid(app) : Promise.resolve()),
  routes: [...publicRoutes, ...adminRoutes, ...setupRoutes],
  notices: tableNotices,
  payments: tablePayments,
};
