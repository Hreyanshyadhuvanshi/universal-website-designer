-- Booking, trip and ride requests sent through the website. No identity documents and no payment data.
CREATE TABLE travel_requests (
  id INTEGER PRIMARY KEY,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('stay', 'tour', 'ride')),
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  choice TEXT NOT NULL DEFAULT '',
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL DEFAULT '',
  start_time TEXT NOT NULL DEFAULT '',
  people INTEGER NOT NULL,
  children INTEGER NOT NULL DEFAULT 0,
  rooms INTEGER NOT NULL DEFAULT 0,
  from_place TEXT NOT NULL DEFAULT '',
  to_place TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  confirmed_date TEXT NOT NULL DEFAULT '',
  confirmed_end TEXT NOT NULL DEFAULT '',
  confirmed_time TEXT NOT NULL DEFAULT '',
  locale TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'confirmed', 'declined', 'completed', 'cancelled'))
);
CREATE INDEX travel_requests_status ON travel_requests (status, id);
CREATE INDEX travel_requests_confirmed ON travel_requests (confirmed_date, confirmed_end);
