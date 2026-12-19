-- Two-step sign-in with an authenticator app. The secret must be readable to check a code, so it stays in this website's own database;
-- recovery codes and the pending sign-in keep only fingerprints.
CREATE TABLE two_step (
  user_id INTEGER PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  secret TEXT NOT NULL,
  -- empty until the person has proved with a first code that the app works
  confirmed_at INTEGER,
  -- the last 30-second step that was accepted, so that one code cannot be used twice
  last_step INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE recovery_codes (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL,
  used_at INTEGER
);
CREATE INDEX recovery_codes_user ON recovery_codes (user_id);
-- Between the right password and the code
CREATE TABLE sign_in_steps (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  tries INTEGER NOT NULL DEFAULT 0
);
