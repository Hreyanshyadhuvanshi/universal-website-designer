-- Payments asked for through the business's own payment account. Only the provider's
-- identifiers and the amount are kept: never a card, bank or UPI detail.

CREATE TABLE payments (
  id INTEGER PRIMARY KEY,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  -- What it is for: the module (for example appointment-booking) and the record in it
  source TEXT NOT NULL,
  ref INTEGER NOT NULL,
  gateway TEXT NOT NULL,
  -- A random reference of ours, sent to the provider and compared when it answers
  reference TEXT NOT NULL UNIQUE,
  gateway_id TEXT NOT NULL DEFAULT '',
  -- The provider's own payment page
  url TEXT NOT NULL DEFAULT '',
  -- Smallest unit of the currency (paise)
  amount INTEGER NOT NULL CHECK (amount > 0),
  currency TEXT NOT NULL,
  -- created: waiting. paid: received. lapsed: ended unpaid. attention: money received but
  -- the thing it was for could not be given. refunded: a person recorded the refund.
  state TEXT NOT NULL CHECK (state IN ('created', 'paid', 'lapsed', 'attention', 'refunded')),
  expires_at INTEGER NOT NULL,
  paid_at INTEGER NOT NULL DEFAULT 0,
  -- 1 once the module that asked has been told about the payment
  applied INTEGER NOT NULL DEFAULT 0,
  -- 1 once a person decided what to do with money for something that is over
  decided INTEGER NOT NULL DEFAULT 0,
  -- Fingerprint of the private token in the address the visitor returns to
  return_digest TEXT NOT NULL UNIQUE,
  note TEXT NOT NULL DEFAULT ''
);
CREATE INDEX payments_about ON payments (source, ref);
CREATE INDEX payments_open ON payments (state, expires_at);
CREATE INDEX payments_gateway ON payments (gateway_id);

-- Notices from the provider that were already dealt with.
CREATE TABLE payment_events (
  event_id TEXT PRIMARY KEY,
  received_at INTEGER NOT NULL
);
