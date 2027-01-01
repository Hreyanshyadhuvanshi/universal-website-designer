/**
 * Online store: visitors put products in a cart and order them; staff pack and send the orders,
 * and the owner sets prices, delivery and the pieces in stock. Messages are sent by the
 * notifications module and online payment is taken by the payments module, where the website has them.
 */
import { payerOf, type ServerModule } from "../../contract";
import { adminRoutes } from "./admin";
import { storeNotices } from "./notices";
import { releaseUnpaid, storePayments } from "./paying";
import { limits, publicRoutes } from "./public";
import { setupRoutes } from "./setup";
import { loadSetup, overlay, refreshView, seedStock } from "./store";

const DAY = 24 * 3_600_000;

export const onlineStore: ServerModule = {
  id: "online-store",
  version: "1.0.0",
  tables: ["store_setup", "store_stock", "store_seen", "store_choice_stock", "store_choice_seen", "store_coupon_use", "store_coupon_phone", "store_carts", "store_cart_lines", "store_orders", "store_order_lines", "store_links", "store_events"],
  permissions: [
    { id: "shop.read", description: "See orders", roles: ["owner", "manager", "employee"] },
    { id: "shop.update", description: "Pack, send, deliver or cancel orders", roles: ["owner", "manager", "employee"] },
    { id: "shop.stock", description: "Set the pieces in stock", roles: ["owner", "manager", "employee"] },
    { id: "shop.setup", description: "Set prices, delivery and ways to pay", roles: ["owner", "manager"] },
    { id: "shop.delete", description: "Delete orders permanently", roles: ["owner"] },
  ],
  envVars: [
    { name: "SHOP_ORDERS_PER_HOUR", description: "Most orders accepted from one network address in an hour.", default: "5", requiredInProduction: false, secret: false },
    { name: "SHOP_TOTAL_PER_HOUR", description: "Most orders accepted from everyone in an hour.", default: "200", requiredInProduction: false, secret: false },
    { name: "SHOP_MAX_OPEN_PER_PHONE", description: "Most open orders one phone number may hold at a time through the website.", default: "5", requiredInProduction: false, secret: false },
    { name: "SHOP_CARTS_PER_HOUR", description: "Most new carts started from one network address in an hour.", default: "20", requiredInProduction: false, secret: false },
    { name: "DISPLAY_TIME_ZONE", description: "Time zone of the business: times are read in it.", default: "Asia/Kolkata", requiredInProduction: false, secret: false },
  ],
  migrations: ["0001_store.sql", "0002_choices.sql", "0003_coupons.sql"],
  migrationsDir: new URL("./migrations/", import.meta.url),
  people: { table: "store_orders", who: "name", path: "/admin/store-orders", number: "'#' || id", shortNumber: "id" },
  adminLinks: [
    { path: "/admin/store-orders", label: "Orders", permission: "shop.read" },
    { path: "/admin/store-stock", label: "Stock", permission: "shop.stock" },
    { path: "/admin/store-setup", label: "Store setup", permission: "shop.setup" },
  ],
  async maintain(app) {
    // A wrong setting stops the website at start, not in front of a visitor.
    limits(app);
    const { setup } = await loadSetup(app);
    await seedStock(app, setup);
    // Prices and sold-out marks of the store are part of every page that is shown.
    app.website.overlays.push((site) => overlay(app, site));
    await refreshView(app);
  },
  async work(app) {
    // Orders held for an online payment that did not arrive are given up; old empty carts are forgotten.
    if (payerOf(app.modules)) await releaseUnpaid(app);
    await app.db.run("DELETE FROM store_carts WHERE updated_at < ?", app.now() - 30 * DAY);
  },
  routes: [...publicRoutes, ...adminRoutes, ...setupRoutes],
  notices: storeNotices,
  payments: storePayments,
};
