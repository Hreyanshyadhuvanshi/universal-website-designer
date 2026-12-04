-- Appointment booking. No medical information is stored.

-- The booking setup saved in the admin area; the newest row is live. Without a row the
-- setup in content/site.json is used, which this module never rewrites.
CREATE TABLE booking_setup (
  id INTEGER PRIMARY KEY,
  created_at INTEGER NOT NULL,
  user_id INTEGER REFERENCES users (id) ON DELETE SET NULL,
  base TEXT NOT NULL,
  setup TEXT NOT NULL
);

CREATE TABLE bookings (
  id INTEGER PRIMARY KEY,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  phone_key TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  service_id TEXT NOT NULL,
  service_name TEXT NOT NULL,
  person_id TEXT NOT NULL,
  person_name TEXT NOT NULL,
  date TEXT NOT NULL,
  -- Minutes after midnight at the business: the appointment, its length, and when the person is free again
  start INTEGER NOT NULL,
  minutes INTEGER NOT NULL,
  until INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'confirmed', 'completed', 'missed', 'declined', 'cancelled')),
  source TEXT NOT NULL CHECK (source IN ('website', 'staff')),
  key_digest TEXT NOT NULL DEFAULT '',
  staff_note TEXT NOT NULL DEFAULT '',
  locale TEXT NOT NULL
);
CREATE INDEX bookings_day ON bookings (date, person_id, start);
CREATE INDEX bookings_status ON bookings (status, date);
CREATE INDEX bookings_phone ON bookings (phone_key, status);
CREATE UNIQUE INDEX bookings_key ON bookings (key_digest) WHERE key_digest <> '';

CREATE TABLE booking_events (
  id INTEGER PRIMARY KEY,
  booking_id INTEGER NOT NULL REFERENCES bookings (id) ON DELETE CASCADE,
  at INTEGER NOT NULL,
  user_id INTEGER REFERENCES users (id) ON DELETE SET NULL,
  who TEXT NOT NULL CHECK (who IN ('visitor', 'staff')),
  what TEXT NOT NULL
);
CREATE INDEX booking_events_booking ON booking_events (booking_id, id);
