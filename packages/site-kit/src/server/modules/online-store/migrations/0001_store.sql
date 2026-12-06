-- Selling products online. Carts are kept by a private cookie; an order keeps the names and
-- prices as they were when it was placed. Pieces in stock are counted by one statement that
-- takes them only when enough are left, so a piece can never be sold twice.

-- The choices saved in the admin area; the newest row is live.
CREATE TABLE store_setup (
  id INTEGER PRIMARY KEY,
  created_at INTEGER NOT NULL,
  user_id INTEGER REFERENCES users (id) ON DELETE SET NULL,
  base TEXT NOT NULL,
  setup TEXT NOT NULL
);

-- Pieces left of a product the business counts. A product without a row is not counted.
CREATE TABLE store_stock (
  product_id TEXT PRIMARY KEY,
  qty INTEGER NOT NULL CHECK (qty >= 0),
  updated_at INTEGER NOT NULL
);

-- Products whose first count was already taken from the delivered file, so that a count the staff
-- stopped is never started again by a restart.
CREATE TABLE store_seen (
  product_id TEXT PRIMARY KEY
);

CREATE TABLE store_carts (
  id INTEGER PRIMARY KEY,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  -- fingerprint of the private cookie
  digest TEXT NOT NULL UNIQUE
);

CREATE TABLE store_cart_lines (
  cart_id INTEGER NOT NULL REFERENCES store_carts (id) ON DELETE CASCADE,
  product_id TEXT NOT NULL,
  -- the visitor's choice (size, colour), or empty
  option TEXT NOT NULL DEFAULT '',
  qty INTEGER NOT NULL CHECK (qty >= 1),
  PRIMARY KEY (cart_id, product_id, option)
);

CREATE TABLE store_orders (
  id INTEGER PRIMARY KEY,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  phone_key TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  pincode TEXT NOT NULL DEFAULT '',
  -- what the visitor wrote, shown to staff only
  visitor_note TEXT NOT NULL DEFAULT '',
  staff_note TEXT NOT NULL DEFAULT '',
  -- online: the whole amount is paid through the payment service; cod: paid when it arrives; pickup: collected and paid at the shop
  method TEXT NOT NULL CHECK (method IN ('online', 'cod', 'pickup')),
  -- awaiting: kept until the online payment arrives; new: to be packed; packed; shipped; delivered (also: collected); cancelled
  status TEXT NOT NULL CHECK (status IN ('awaiting', 'new', 'packed', 'shipped', 'delivered', 'cancelled')),
  -- "" when nothing is paid online; due: waiting; paid; expired: released unpaid; void: cancelled before paying
  pay TEXT NOT NULL DEFAULT '' CHECK (pay IN ('', 'due', 'paid', 'expired', 'void')),
  hold_until INTEGER NOT NULL DEFAULT 0,
  -- all in paise
  subtotal INTEGER NOT NULL,
  delivery INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL,
  courier TEXT NOT NULL DEFAULT '',
  tracking TEXT NOT NULL DEFAULT '',
  key_digest TEXT NOT NULL DEFAULT '',
  locale TEXT NOT NULL,
  whatsapp INTEGER NOT NULL DEFAULT 0,
  -- 1 while the pieces are taken out of stock
  holding INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX store_orders_status ON store_orders (status, id);
CREATE INDEX store_orders_phone ON store_orders (phone_key, status);
CREATE UNIQUE INDEX store_orders_key ON store_orders (key_digest) WHERE key_digest <> '';

CREATE TABLE store_order_lines (
  id INTEGER PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES store_orders (id) ON DELETE CASCADE,
  product_id TEXT NOT NULL,
  name TEXT NOT NULL,
  code TEXT NOT NULL DEFAULT '',
  option TEXT NOT NULL DEFAULT '',
  qty INTEGER NOT NULL CHECK (qty >= 1),
  -- price of one piece in paise when ordered
  price INTEGER NOT NULL
);
CREATE INDEX store_order_lines_order ON store_order_lines (order_id);

-- Private addresses sent by email, each with its own fingerprint.
CREATE TABLE store_links (
  digest TEXT PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES store_orders (id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL
);

CREATE TABLE store_events (
  id INTEGER PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES store_orders (id) ON DELETE CASCADE,
  at INTEGER NOT NULL,
  user_id INTEGER REFERENCES users (id) ON DELETE SET NULL,
  who TEXT NOT NULL,
  what TEXT NOT NULL
);
CREATE INDEX store_events_order ON store_events (order_id, id);
