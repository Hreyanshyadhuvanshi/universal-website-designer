-- Site visit requests sent through the website. No identity documents and no payment data.
CREATE TABLE site_visits (
  id INTEGER PRIMARY KEY,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  property_id TEXT NOT NULL DEFAULT '',
  property_name TEXT NOT NULL DEFAULT '',
  preferred_date TEXT NOT NULL,
  preferred_time TEXT NOT NULL CHECK (preferred_time IN ('any', 'morning', 'afternoon', 'evening')),
  note TEXT NOT NULL DEFAULT '',
  confirmed_date TEXT NOT NULL DEFAULT '',
  confirmed_time TEXT NOT NULL DEFAULT '',
  staff_note TEXT NOT NULL DEFAULT '',
  locale TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'confirmed', 'declined', 'completed', 'cancelled'))
);
CREATE INDEX site_visits_status ON site_visits (status, id);
CREATE INDEX site_visits_confirmed ON site_visits (confirmed_date, confirmed_time);
CREATE INDEX site_visits_property ON site_visits (property_id, id);
