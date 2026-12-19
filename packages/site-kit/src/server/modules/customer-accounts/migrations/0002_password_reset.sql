-- Password reset by email. Only a fingerprint of the link's secret is kept, and a link works once.
CREATE TABLE password_resets (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  -- set when the email is really sent
  token_hash TEXT,
  used_at INTEGER
);
CREATE INDEX password_resets_token ON password_resets (token_hash);
