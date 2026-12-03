-- Appointment requests sent through the website. No medical information is stored.
CREATE TABLE appointment_requests (
  id INTEGER PRIMARY KEY,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  service TEXT NOT NULL DEFAULT '',
  person TEXT NOT NULL DEFAULT '',
  preferred_date TEXT NOT NULL,
  preferred_time TEXT NOT NULL CHECK (preferred_time IN ('any', 'morning', 'afternoon', 'evening')),
  confirmed_date TEXT NOT NULL DEFAULT '',
  confirmed_time TEXT NOT NULL DEFAULT '',
  locale TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'confirmed', 'declined', 'completed', 'cancelled'))
);
CREATE INDEX appointment_requests_status ON appointment_requests (status, id);
CREATE INDEX appointment_requests_confirmed ON appointment_requests (confirmed_date, confirmed_time);
