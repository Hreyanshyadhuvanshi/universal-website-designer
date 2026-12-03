-- Table requests and order requests sent through the website. No payment and no delivery address is stored.
CREATE TABLE food_requests (
  id INTEGER PRIMARY KEY,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('table', 'order')),
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  requested_date TEXT NOT NULL,
  requested_time TEXT NOT NULL DEFAULT '',
  guests INTEGER NOT NULL DEFAULT 0,
  quantity TEXT NOT NULL DEFAULT '',
  details TEXT NOT NULL DEFAULT '',
  handover TEXT NOT NULL DEFAULT '' CHECK (handover IN ('', 'pickup', 'delivery')),
  confirmed_date TEXT NOT NULL DEFAULT '',
  confirmed_time TEXT NOT NULL DEFAULT '',
  locale TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'confirmed', 'declined', 'completed', 'cancelled'))
);
CREATE INDEX food_requests_status ON food_requests (status, id);
CREATE INDEX food_requests_confirmed ON food_requests (confirmed_date, confirmed_time);
