-- Seats in classes. A class is held on a day; a booking takes some of its seats. The seats
-- of a session are counted by the statement that writes a booking, never beforehand.

-- The choices saved in the admin area; the newest row is live.
CREATE TABLE seat_setup (
  id INTEGER PRIMARY KEY,
  created_at INTEGER NOT NULL,
  user_id INTEGER REFERENCES users (id) ON DELETE SET NULL,
  base TEXT NOT NULL,
  setup TEXT NOT NULL
);

CREATE TABLE seat_bookings (
  id INTEGER PRIMARY KEY,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  phone_key TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  -- Which class on which day. The name and time are kept as they were when booked.
  class_id TEXT NOT NULL,
  class_name TEXT NOT NULL,
  date TEXT NOT NULL,
  start INTEGER NOT NULL,
  minutes INTEGER NOT NULL,
  seats INTEGER NOT NULL CHECK (seats >= 1),
  status TEXT NOT NULL CHECK (status IN ('pending', 'confirmed', 'completed', 'missed', 'declined', 'cancelled')),
  source TEXT NOT NULL CHECK (source IN ('website', 'staff')),
  key_digest TEXT NOT NULL DEFAULT '',
  staff_note TEXT NOT NULL DEFAULT '',
  locale TEXT NOT NULL,
  whatsapp INTEGER NOT NULL DEFAULT 0,
  -- '' no advance; due: seats held until it is paid; paid; expired: released unpaid; void: cancelled before paying
  pay TEXT NOT NULL DEFAULT '' CHECK (pay IN ('', 'due', 'paid', 'expired', 'void')),
  pay_amount INTEGER NOT NULL DEFAULT 0,
  hold_until INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX seat_bookings_session ON seat_bookings (class_id, date, status);
CREATE INDEX seat_bookings_day ON seat_bookings (date, start);
CREATE INDEX seat_bookings_phone ON seat_bookings (phone_key, status);
CREATE UNIQUE INDEX seat_bookings_key ON seat_bookings (key_digest) WHERE key_digest <> '';
CREATE INDEX seat_bookings_hold ON seat_bookings (pay, hold_until);

-- A private address sent by email, for each message (only its fingerprint is kept)
CREATE TABLE seat_links (
  digest TEXT PRIMARY KEY,
  booking_id INTEGER NOT NULL REFERENCES seat_bookings (id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL
);

CREATE TABLE seat_events (
  id INTEGER PRIMARY KEY,
  booking_id INTEGER NOT NULL REFERENCES seat_bookings (id) ON DELETE CASCADE,
  at INTEGER NOT NULL,
  user_id INTEGER REFERENCES users (id) ON DELETE SET NULL,
  who TEXT NOT NULL CHECK (who IN ('visitor', 'staff')),
  what TEXT NOT NULL
);
CREATE INDEX seat_events_booking ON seat_events (booking_id);
