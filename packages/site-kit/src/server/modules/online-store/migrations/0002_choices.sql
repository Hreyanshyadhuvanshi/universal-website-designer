-- Choices (a size, a colour) with a count of their own. A choice without a row here shares
-- the product's count in store_stock. Orders say which count their pieces came from, so that
-- they go back to the same place even if the staff changed what they count meanwhile.
CREATE TABLE store_choice_stock (
  product_id TEXT NOT NULL,
  option TEXT NOT NULL,
  qty INTEGER NOT NULL CHECK (qty >= 0),
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (product_id, option)
);

CREATE TABLE store_choice_seen (
  product_id TEXT NOT NULL,
  option TEXT NOT NULL,
  PRIMARY KEY (product_id, option)
);

-- product: the product's count (orders placed before this version always did); choice: the
-- choice's own count; empty: nothing was counted.
ALTER TABLE store_order_lines ADD COLUMN source TEXT NOT NULL DEFAULT 'product' CHECK (source IN ('product', 'choice', ''));
