/** The rules of selling: what a product costs, what delivery costs, and which ways of getting and paying are open. No database and no time. */
import type { Store, StoreProduct } from "../../../schema";

export const METHODS = ["online", "cod", "pickup"] as const;
export type Method = (typeof METHODS)[number];

/** Whole rupees to paise */
export const paise = (rupees: number) => rupees * 100;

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
