/** The rules of selling: what a product costs, what delivery costs, and which ways of getting and paying are open. No database and no time. */
import type { Coupon, Store, StoreProduct } from "../../../schema";

export const METHODS = ["online", "cod", "pickup"] as const;
export type Method = (typeof METHODS)[number];

/** Money in the website's currency (at most two decimals) to the smallest unit (paise or cents) */
export const paise = (amount: number) => Math.round(amount * 100);

export const saleOf = (store: Store, id: string): StoreProduct | undefined => store.products.find((p) => p.id === id);

/** What the visitor may choose: paying online needs the server's payment account, the others only the business's say-so. */
export const waysOpen = (store: Store, payerReady: boolean): Method[] => METHODS.filter((m) => (m === "online" ? store.online && payerReady : m === "cod" ? store.cod : store.pickup));

export interface Priced {
  /** Paise for one piece */
  price: number;
  qty: number;
}

export const subtotalOf = (lines: Priced[]) => lines.reduce((sum, l) => sum + l.price * l.qty, 0);

/** Paise. Collecting costs nothing; delivery is free from a set amount when the business says so. */
export const deliveryOf = (store: Store, subtotal: number, method: Method): number => {
  if (method === "pickup") return 0;
  if (store.freeAbove > 0 && subtotal >= paise(store.freeAbove)) return 0;
  return paise(store.deliveryCharge);
};

/** One line of a cart that cannot be ordered as it stands, and why */
export type Issue = "gone" | "short" | "many";

/** Whether `qty` pieces of a sold product may be ordered when `stock` pieces are left (null: not counted) */
export const issueOf = (store: Store, sale: StoreProduct | undefined, stock: number | null, qty: number): Issue | null => {
  if (!sale) return "gone";
  if (qty > store.maxQuantity) return "many";
  if (stock !== null && qty > stock) return "short";
  return null;
};

// ---- discount codes ----

/** Why a code cannot be used on this cart: not a code of the shop (or switched off), not yet, no longer, or the goods are worth too little */
export type CouponIssue = "unknown" | "early" | "expired" | "minimum";

/** The code as the customer may type it: any case, spaces around */
export const codeOf = (typed: string) => typed.trim().toUpperCase();

export const couponOf = (store: Store, typed: string): Coupon | undefined => {
  const code = codeOf(typed);
  return code ? store.coupons.find((c) => c.code === code && c.active) : undefined;
};

/** `day` is the business's day, YYYY-MM-DD; `subtotal` is the goods in paise */
export const couponIssue = (coupon: Coupon | undefined, subtotal: number, day: string): CouponIssue | null => {
  if (!coupon) return "unknown";
  if (coupon.from && day < coupon.from) return "early";
  if (coupon.to && day > coupon.to) return "expired";
  if (subtotal < paise(coupon.minOrder)) return "minimum";
  return null;
};

/** Paise off the goods. Never more than the goods less one rupee, so that something is always paid. */
export const discountOf = (coupon: Coupon, subtotal: number): number => {
  const raw = coupon.kind === "percent" ? Math.floor((subtotal * coupon.value) / 100) : paise(coupon.value);
  const capped = coupon.kind === "percent" && coupon.maxDiscount > 0 ? Math.min(raw, paise(coupon.maxDiscount)) : raw;
  return Math.max(0, Math.min(capped, subtotal - 100));
};
