-- Versions of the content edited in the admin area. Each row holds all current edits.
CREATE TABLE content_revisions (
  id INTEGER PRIMARY KEY,
  created_at INTEGER NOT NULL,
  user_id INTEGER REFERENCES users (id) ON DELETE SET NULL,
  note TEXT NOT NULL,
  overrides TEXT NOT NULL
);
