-- Agreement to WhatsApp messages, and the private addresses sent by email.

ALTER TABLE bookings ADD COLUMN whatsapp INTEGER NOT NULL DEFAULT 0;

-- Each email carries its own private address; only fingerprints are kept.
CREATE TABLE booking_links (
  digest TEXT PRIMARY KEY,
  booking_id INTEGER NOT NULL REFERENCES bookings (id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL
);
CREATE INDEX booking_links_booking ON booking_links (booking_id);
