-- People the business keeps a membership for. Only staff see and change them; members have no sign-in and nothing here is shown on the website.
CREATE TABLE members (
  id INTEGER PRIMARY KEY,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  -- the plan in the business's own words (not tied to a price or a payment)
  plan TEXT NOT NULL DEFAULT '',
  starts TEXT NOT NULL,
  ends TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'ended')),
  note TEXT NOT NULL DEFAULT ''
);
CREATE INDEX members_ends ON members (status, ends);
