-- Messages to send. Only what the message is about is kept here; the words and the address
-- are written at the moment of sending, from the record itself.

CREATE TABLE messages (
  id INTEGER PRIMARY KEY,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  source TEXT NOT NULL,
  kind TEXT NOT NULL,
  ref INTEGER NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('email', 'whatsapp')),
  -- 1: a person opens WhatsApp and sends it; 0: the server sends it
  manual INTEGER NOT NULL DEFAULT 0,
  state TEXT NOT NULL CHECK (state IN ('waiting', 'sending', 'sent', 'failed', 'skipped')),
  send_after INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  note TEXT NOT NULL DEFAULT '',
  -- Set for reminders, so that one time is reminded about only once
  once TEXT UNIQUE
);
CREATE INDEX messages_waiting ON messages (state, manual, send_after);
CREATE INDEX messages_about ON messages (source, ref);

-- The choices saved in the admin area; the newest row is live.
CREATE TABLE message_settings (
  id INTEGER PRIMARY KEY,
  created_at INTEGER NOT NULL,
  user_id INTEGER REFERENCES users (id) ON DELETE SET NULL,
  settings TEXT NOT NULL
);
