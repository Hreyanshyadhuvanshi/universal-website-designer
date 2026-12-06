-- Restaurant tables. A booking holds one table for a stay; a table cannot be held by two
-- bookings that overlap. The statement that writes a booking checks this, never a read before it.

-- The choices saved in the admin area; the newest row is live.
CREATE TABLE table_setup (
  id INTEGER PRIMARY KEY,
  created_at INTEGER NOT NULL,
  user_id INTEGER REFERENCES users (id) ON DELETE SET NULL,
  base TEXT NOT NULL,
  setup TEXT NOT NULL
);

CREATE TABLE table_bookings (
  id INTEGER PRIMARY KEY,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  phone_key TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  date TEXT NOT NULL,
  start INTEGER NOT NULL,
  minutes INTEGER NOT NULL,
  -- when the party leaves: start plus the stay
  until INTEGER NOT NULL,
  guests INTEGER NOT NULL CHECK (guests >= 1),
  -- Which table: the kind and the number of that table among the kind. The name is kept as it was when booked.
  table_id TEXT NOT NULL,
  table_name TEXT NOT NULL,
  unit INTEGER NOT NULL CHECK (unit >= 1),
  status TEXT NOT NULL CHECK (status IN ('pending', 'confirmed', 'completed', 'missed', 'declined', 'cancelled')),
  source TEXT NOT NULL CHECK (source IN ('website', 'staff')),
  key_digest TEXT NOT NULL DEFAULT '',
  staff_note TEXT NOT NULL DEFAULT '',
  -- what the visitor wrote, shown to staff only
  visitor_note TEXT NOT NULL DEFAULT '',
  locale TEXT NOT NULL,
  whatsapp INTEGER NOT NULL DEFAULT 0,
  -- '' no advance; due: table held until it is paid; paid; expired: released unpaid; void: cancelled before paying
  pay TEXT NOT NULL DEFAULT '' CHECK (pay IN ('', 'due', 'paid', 'expired', 'void')),
  pay_amount INTEGER NOT NULL DEFAULT 0,
  hold_until INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX table_bookings_table ON table_bookings (table_id, unit, date, status);
CREATE INDEX table_bookings_day ON table_bookings (date, start);
CREATE INDEX table_bookings_phone ON table_bookings (phone_key, status);
CREATE UNIQUE INDEX table_bookings_key ON table_bookings (key_digest) WHERE key_digest <> '';
CREATE INDEX table_bookings_hold ON table_bookings (pay, hold_until);

-- A private address sent by email, for each message (only its fingerprint is kept)
CREATE TABLE table_links (
  digest TEXT PRIMARY KEY,
  booking_id INTEGER NOT NULL REFERENCES table_bookings (id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL
);

CREATE TABLE table_events (
  id INTEGER PRIMARY KEY,
  booking_id INTEGER NOT NULL REFERENCES table_bookings (id) ON DELETE CASCADE,
  at INTEGER NOT NULL,
  user_id INTEGER REFERENCES users (id) ON DELETE SET NULL,
  who TEXT NOT NULL CHECK (who IN ('visitor', 'staff')),
  what TEXT NOT NULL
);
CREATE INDEX table_events_booking ON table_events (booking_id);
