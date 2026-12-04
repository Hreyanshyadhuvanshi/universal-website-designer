-- Service and pick-up requests sent through the website. No identity documents and no payment data.
CREATE TABLE service_requests (
  id INTEGER PRIMARY KEY,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('job', 'move')),
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  service_id TEXT NOT NULL DEFAULT '',
  service_name TEXT NOT NULL DEFAULT '',
  area TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL,
  destination TEXT NOT NULL DEFAULT '',
  details TEXT NOT NULL,
  preferred_date TEXT NOT NULL,
  preferred_time TEXT NOT NULL CHECK (preferred_time IN ('any', 'morning', 'afternoon', 'evening')),
  scheduled_date TEXT NOT NULL DEFAULT '',
  scheduled_time TEXT NOT NULL DEFAULT '',
  assigned_to TEXT NOT NULL DEFAULT '',
  staff_note TEXT NOT NULL DEFAULT '',
  locale TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'scheduled', 'working', 'waiting', 'done', 'cancelled', 'declined'))
);
CREATE INDEX service_requests_status ON service_requests (status, id);
CREATE INDEX service_requests_day ON service_requests (scheduled_date, scheduled_time);
CREATE INDEX service_requests_area ON service_requests (area, id);
