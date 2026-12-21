-- What visitors wrote about the business. A review is shown on the website only after staff approved it; staff never edit the words.
CREATE TABLE reviews (
  id INTEGER PRIMARY KEY,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  name TEXT NOT NULL,
  -- not asked for; the column lets the "new request" message of the notifications module read this table like the others
  phone TEXT NOT NULL DEFAULT '',
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  body TEXT NOT NULL,
  locale TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'hidden'))
);
CREATE INDEX reviews_status ON reviews (status, id);
