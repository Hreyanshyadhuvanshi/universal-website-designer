-- Discount codes. The codes themselves are part of the store setup; here are only the uses.
-- A use is counted by a statement that succeeds only while the code has uses left, and given
-- back (with the phone number's use) exactly when the order's hold on its pieces is cleared.
CREATE TABLE store_coupon_use (
  code TEXT PRIMARY KEY,
  used INTEGER NOT NULL DEFAULT 0 CHECK (used >= 0)
);

-- A code that is for one order for each phone number
CREATE TABLE store_coupon_phone (
  code TEXT NOT NULL,
  phone_key TEXT NOT NULL,
  PRIMARY KEY (code, phone_key)
);

ALTER TABLE store_carts ADD COLUMN coupon TEXT NOT NULL DEFAULT '';
-- The code used and the discount taken off the goods, in paise. total = subtotal - discount + delivery.
ALTER TABLE store_orders ADD COLUMN coupon TEXT NOT NULL DEFAULT '';
ALTER TABLE store_orders ADD COLUMN discount INTEGER NOT NULL DEFAULT 0;
