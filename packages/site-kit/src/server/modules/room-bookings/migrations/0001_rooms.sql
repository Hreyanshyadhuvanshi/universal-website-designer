-- Hotel rooms by the night. A booking holds one room for the nights from check-in up to (not
-- including) check-out; a room cannot be held by two bookings whose nights overlap. The
-- statement that writes a booking checks this, never a read before it.

-- The choices saved in the admin area; the newest row is live.
CREATE TABLE room_setup (
  id INTEGER PRIMARY KEY,
  created_at INTEGER NOT NULL,
  user_id INTEGER REFERENCES users (id) ON DELETE SET NULL,
  base TEXT NOT NULL,
  setup TEXT NOT NULL
);

CREATE TABLE room_bookings (
  id INTEGER PRIMARY KEY,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  phone_key TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  check_in TEXT NOT NULL,
  -- the day the guests leave: that night is not held
  check_out TEXT NOT NULL,
  nights INTEGER NOT NULL CHECK (nights >= 1),
  guests INTEGER NOT NULL CHECK (guests >= 1),
  -- Which room: the kind and the number of that room among the kind. The name is kept as it was when booked.
  room_id TEXT NOT NULL,
  room_name TEXT NOT NULL,
  unit INTEGER NOT NULL CHECK (unit >= 1),
  status TEXT NOT NULL CHECK (status IN ('pending', 'confirmed', 'completed', 'missed', 'declined', 'cancelled')),
  source TEXT NOT NULL CHECK (source IN ('website', 'staff')),
  key_digest TEXT NOT NULL DEFAULT '',
  staff_note TEXT NOT NULL DEFAULT '',
  -- what the visitor wrote, shown to staff only
  visitor_note TEXT NOT NULL DEFAULT '',
  locale TEXT NOT NULL,
  whatsapp INTEGER NOT NULL DEFAULT 0,
  -- the price of the whole stay in paise when the business entered a price, else 0
  total INTEGER NOT NULL DEFAULT 0,
  -- '' no advance; due: room held until it is paid; paid; expired: released unpaid; void: cancelled before paying
  pay TEXT NOT NULL DEFAULT '' CHECK (pay IN ('', 'due', 'paid', 'expired', 'void')),
  pay_amount INTEGER NOT NULL DEFAULT 0,
  hold_until INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX room_bookings_room ON room_bookings (room_id, unit, check_in, check_out, status);
CREATE INDEX room_bookings_in ON room_bookings (check_in);
CREATE INDEX room_bookings_out ON room_bookings (check_out);
CREATE INDEX room_bookings_phone ON room_bookings (phone_key, status);
CREATE UNIQUE INDEX room_bookings_key ON room_bookings (key_digest) WHERE key_digest <> '';
CREATE INDEX room_bookings_hold ON room_bookings (pay, hold_until);

-- A private address sent by email, for each message (only its fingerprint is kept)
CREATE TABLE room_links (
  digest TEXT PRIMARY KEY,
  booking_id INTEGER NOT NULL REFERENCES room_bookings (id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL
);

CREATE TABLE room_events (
  id INTEGER PRIMARY KEY,
  booking_id INTEGER NOT NULL REFERENCES room_bookings (id) ON DELETE CASCADE,
  at INTEGER NOT NULL,
  user_id INTEGER REFERENCES users (id) ON DELETE SET NULL,
  who TEXT NOT NULL CHECK (who IN ('visitor', 'staff')),
  what TEXT NOT NULL
);
CREATE INDEX room_events_booking ON room_events (booking_id);
