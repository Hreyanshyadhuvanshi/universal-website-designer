-- An advance paid online before a booking is kept. Only the amount and the stage are kept here;
-- the payment itself is in the payments module.
--   due:     the time is held while the visitor pays
--   paid:    the advance was received
--   expired: the time was released because it was not paid in time
--   void:    cancelled before it was paid

ALTER TABLE bookings ADD COLUMN pay TEXT NOT NULL DEFAULT '' CHECK (pay IN ('', 'due', 'paid', 'expired', 'void'));
ALTER TABLE bookings ADD COLUMN pay_amount INTEGER NOT NULL DEFAULT 0;
ALTER TABLE bookings ADD COLUMN hold_until INTEGER NOT NULL DEFAULT 0;
CREATE INDEX bookings_hold ON bookings (pay, hold_until);
