-- Consultation requests sent through the website. No documents, identity numbers or payment data.
CREATE TABLE consultation_requests (
  id INTEGER PRIMARY KEY,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  organisation TEXT NOT NULL DEFAULT '',
  service_id TEXT NOT NULL DEFAULT '',
  service_name TEXT NOT NULL DEFAULT '',
  meeting TEXT NOT NULL DEFAULT '' CHECK (meeting IN ('', 'office', 'phone', 'online')),
  preferred_date TEXT NOT NULL,
  preferred_time TEXT NOT NULL CHECK (preferred_time IN ('any', 'morning', 'afternoon', 'evening')),
  matter TEXT NOT NULL DEFAULT '',
  confirmed_date TEXT NOT NULL DEFAULT '',
  confirmed_time TEXT NOT NULL DEFAULT '',
  staff_note TEXT NOT NULL DEFAULT '',
  locale TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'confirmed', 'declined', 'completed', 'cancelled'))
);
CREATE INDEX consultation_requests_status ON consultation_requests (status, id);
CREATE INDEX consultation_requests_confirmed ON consultation_requests (confirmed_date, confirmed_time);
CREATE INDEX consultation_requests_service ON consultation_requests (service_id, id);
