-- Enquiries about event dates and projects. No identity documents and no payment data.
CREATE TABLE event_enquiries (
  id INTEGER PRIMARY KEY,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('event', 'project')),
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  service_id TEXT NOT NULL DEFAULT '',
  service_name TEXT NOT NULL DEFAULT '',
  event_date TEXT NOT NULL DEFAULT '',
  end_date TEXT NOT NULL DEFAULT '',
  place TEXT NOT NULL DEFAULT '',
  guests INTEGER NOT NULL DEFAULT 0,
  details TEXT NOT NULL DEFAULT '',
  -- The days staff hold or book; empty until then.
  held_from TEXT NOT NULL DEFAULT '',
  held_to TEXT NOT NULL DEFAULT '',
  staff_note TEXT NOT NULL DEFAULT '',
  locale TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'replied', 'held', 'booked', 'completed', 'cancelled', 'closed'))
);
CREATE INDEX event_enquiries_status ON event_enquiries (status, id);
CREATE INDEX event_enquiries_days ON event_enquiries (held_from, held_to);
