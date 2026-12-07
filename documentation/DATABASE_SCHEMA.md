# Database schema (dynamic websites)

Static and catalogue websites have no database, and agency records stay as files per client. A dynamic website has **one database of its own**: SQLite, one file (default `data/site.db` inside the delivered `website-source`). The engine never holds a customer's database.

The SQL files are the source of truth: `packages/site-kit/src/server/migrations/` (core) and `packages/site-kit/src/server/modules/<module>/migrations/`. Copies are placed in the delivery package under `database/migrations/`.

Conventions: times are integers (milliseconds since 1970, UTC); foreign keys are enforced; journal mode WAL; only parameterised queries.

## Migration rules

- Applied once each, core first, then the modules in the order of `site.server.modules` (dependencies first), each file in one transaction.
- The checksum (line endings normalised) is stored. Editing an applied file stops the server with an error: add a new numbered file instead.
- `npm run migrate` applies them. The server does not start while migrations are pending.
- There are no down-migrations. To roll back, restore a backup together with the earlier source.

## core

### schema_migrations
| Column | Type | Notes |
|---|---|---|
| id | TEXT, primary key | `<module>/<file>` |
| checksum | TEXT | SHA-256 of the SQL |
| applied_at | INTEGER | |

### rate_limits
| Column | Type | Notes |
|---|---|---|
| bucket | TEXT, primary key | purpose plus a SHA-256 digest of the address or email; no plain visitor address |
| window_start | INTEGER | start of the current window |
| hits | INTEGER | attempts in the window |

Rows older than 24 hours are removed when the server starts.

## customer-accounts

### users
| Column | Type | Notes |
|---|---|---|
| id | INTEGER, primary key | |
| email | TEXT, unique, case-insensitive | sign-in name |
| name | TEXT | |
| role | TEXT | `owner`, `manager` or `employee` |
| password_hash | TEXT | `scrypt$N$r$p$salt$key`; never the password |
| active | INTEGER 0/1 | disabling also ends the sessions |
| created_at, updated_at | INTEGER | |

### sessions
| Column | Type | Notes |
|---|---|---|
| token_hash | TEXT, primary key | SHA-256 of the cookie value; the value itself is not stored |
| user_id | INTEGER → users, cascade | indexed |
| csrf_token | TEXT | compared with the hidden form field |
| created_at, last_seen_at, expires_at | INTEGER | idle and absolute expiry |

### audit_log
| Column | Type | Notes |
|---|---|---|
| id | INTEGER, primary key | |
| at | INTEGER | indexed |
| user_id | INTEGER → users, set null | empty for unknown accounts |
| action | TEXT | for example `sign-in`, `sign-in.refused`, `enquiry.deleted`, `content.saved` |
| detail | TEXT | record number or section name; no message text or passwords |

Not shown in the admin area yet and never trimmed.

## enquiry-management

### enquiries
| Column | Type | Notes |
|---|---|---|
| id | INTEGER, primary key | |
| created_at, updated_at | INTEGER | |
| name, phone | TEXT | required |
| email | TEXT | optional, default empty |
| message | TEXT | up to 2000 characters |
| locale | TEXT | language of the form |
| status | TEXT | `new`, `read` or `closed`; indexed with id |

Personal data. Kept until the owner deletes it; there is no automatic retention period.

## appointment-requests

### appointment_requests
| Column | Type | Notes |
|---|---|---|
| id | INTEGER, primary key | |
| created_at, updated_at | INTEGER | |
| name, phone | TEXT | required |
| email | TEXT | optional, default empty |
| service, person | TEXT | optional; name as offered on the website when sent |
| preferred_date | TEXT | `yyyy-mm-dd`, the business's calendar day |
| preferred_time | TEXT | `any`, `morning`, `afternoon` or `evening` |
| confirmed_date, confirmed_time | TEXT | set by staff; empty until confirmed |
| locale | TEXT | language of the form |
| status | TEXT | `new`, `confirmed`, `declined`, `completed` or `cancelled` |

Personal data, no medical information. Kept until the owner deletes it.

## food-requests

### food_requests
| Column | Type | Notes |
|---|---|---|
| id | INTEGER, primary key | |
| created_at, updated_at | INTEGER | |
| kind | TEXT | `table` or `order` |
| name, phone | TEXT | required |
| email | TEXT | optional |
| requested_date | TEXT | `yyyy-mm-dd`, the business's calendar day |
| requested_time | TEXT | `hh:mm`; always set for a table, optional for an order |
| guests | INTEGER | tables, 1 to 50; 0 for orders |
| quantity | TEXT | orders, optional |
| details | TEXT | the order (up to 1000 characters) or a note for a table (up to 500) |
| handover | TEXT | orders: empty, `pickup` or `delivery` |
| confirmed_date, confirmed_time | TEXT | set by staff; empty until confirmed |
| locale | TEXT | language of the form |
| status | TEXT | `new`, `confirmed`, `declined`, `completed` or `cancelled` |

Personal data. No delivery address and no payment data. Kept until the owner deletes it.

## admission-enquiries

### admission_enquiries
| Column | Type | Notes |
|---|---|---|
| id | INTEGER, primary key | |
| created_at, updated_at | INTEGER | |
| student, phone | TEXT | required |
| guardian, email | TEXT | optional, default empty |
| course, batch | TEXT | optional; as offered on the website when sent |
| level | TEXT | present class or qualification, optional |
| message | TEXT | visitor's question, up to 500 characters |
| follow_up | TEXT | `yyyy-mm-dd` set by staff, or empty |
| note | TEXT | staff only, up to 1000 characters, never shown to visitors |
| locale | TEXT | language of the form |
| status | TEXT | `new`, `contacted`, `visit`, `admitted` or `closed` |

Personal data that may concern children. No date of birth, marks, documents or identity numbers. Kept until the owner deletes it.

## travel-requests

### travel_requests
| Column | Type | Notes |
|---|---|---|
| id | INTEGER, primary key | |
| created_at, updated_at | INTEGER | |
| kind | TEXT | `stay`, `tour` or `ride` |
| name, phone | TEXT | required |
| email | TEXT | optional |
| choice | TEXT | room, package or car as offered on the website when sent, optional |
| start_date | TEXT | `yyyy-mm-dd`; check-in, travel or pick-up date |
| end_date | TEXT | check-out (stays) or optional return date |
| start_time | TEXT | `hh:mm`, rides only |
| people | INTEGER | adults, travellers or passengers |
| children, rooms | INTEGER | stays only |
| from_place, to_place | TEXT | pick-up and drop (rides); `from_place` optional for trips |
| note | TEXT | visitor's text, up to 500 characters (trips 1000) |
| confirmed_date, confirmed_end, confirmed_time | TEXT | set by staff; empty until confirmed |
| locale | TEXT | language of the form |
| status | TEXT | `new`, `confirmed`, `declined`, `completed` or `cancelled` |

Personal data, including pick-up and drop places. No identity documents and no payment data. Kept until the owner deletes it.

## site-visits

### site_visits
| Column | Type | Notes |
|---|---|---|
| id | INTEGER, primary key | |
| created_at, updated_at | INTEGER | |
| name, phone | TEXT | required |
| email | TEXT | optional |
| property_id, property_name | TEXT | the listing as offered when the request was sent, or empty; the name stays if the listing is later changed or removed |
| preferred_date | TEXT | `yyyy-mm-dd` |
| preferred_time | TEXT | `any`, `morning`, `afternoon` or `evening` |
| note | TEXT | visitor's text, up to 500 characters |
| confirmed_date, confirmed_time | TEXT | set by staff; empty until confirmed |
| staff_note | TEXT | staff only, up to 2000 characters, never shown to visitors or written to the activity log |
| locale | TEXT | language of the form |
| status | TEXT | `new`, `confirmed`, `declined`, `completed` or `cancelled` |

Personal data. No identity documents, income details or payment data are asked for. Kept until the owner deletes it.

## product-enquiries

### product_enquiries
| Column | Type | Notes |
|---|---|---|
| id | INTEGER, primary key | |
| created_at, updated_at | INTEGER | |
| name, phone | TEXT | required |
| email | TEXT | optional |
| product_id, product_name | TEXT | the product as listed when the enquiry was sent, or empty; the name stays if the product is later changed or removed |
| wanted_option, quantity | TEXT | size or colour and quantity as the visitor typed them, optional |
| message | TEXT | visitor's text, up to 1000 characters; may be a shopping list |
| staff_note | TEXT | staff only, up to 2000 characters, never shown to visitors or written to the activity log |
| locale | TEXT | language of the form |
| status | TEXT | `new`, `replied`, `waiting` (for stock), `completed` or `closed` |

Personal data. No delivery address and no payment data are asked for. Kept until the owner deletes it.

## consultation-requests

### consultation_requests
| Column | Type | Notes |
|---|---|---|
| id | INTEGER, primary key | |
| created_at, updated_at | INTEGER | |
| name, phone | TEXT | required |
| email, organisation | TEXT | optional |
| service_id, service_name | TEXT | the service as listed when the request was sent, or empty; the name stays if the service is later changed or removed |
| meeting | TEXT | empty (no preference), `office`, `phone` or `online` |
| preferred_date | TEXT | `yyyy-mm-dd` |
| preferred_time | TEXT | `any`, `morning`, `afternoon` or `evening` |
| matter | TEXT | visitor's words, up to 500 characters |
| confirmed_date, confirmed_time | TEXT | set by staff; empty until confirmed |
| staff_note | TEXT | staff only, up to 2000 characters, never shown to visitors or written to the activity log |
| locale | TEXT | language of the form |
| status | TEXT | `new`, `confirmed`, `declined`, `completed` or `cancelled` |

Personal data that may concern private legal or money matters. No files, identity numbers or payment data are asked for. Kept until the owner deletes it.

## service-requests

### service_requests
| Column | Type | Notes |
|---|---|---|
| id | INTEGER, primary key | |
| created_at, updated_at | INTEGER | |
| kind | TEXT | `job` (work at an address) or `move` (pick-up and delivery) |
| name, phone | TEXT | required |
| email | TEXT | optional |
| service_id, service_name | TEXT | the service as listed when the request was sent, or empty; the name stays if the service is later changed or removed |
| area | TEXT | job only: the chosen or typed area, or empty |
| address | TEXT | where the work is, or the pick-up address; up to 300 characters |
| destination | TEXT | delivery address of a `move`, otherwise empty |
| details | TEXT | visitor's words, up to 1000 characters |
| preferred_date | TEXT | `yyyy-mm-dd` |
| preferred_time | TEXT | `any`, `morning`, `afternoon` or `evening` |
| scheduled_date, scheduled_time | TEXT | set by staff; empty until a day is fixed, cleared when reopened or declined |
| assigned_to | TEXT | who will go, free text, staff only |
| staff_note | TEXT | staff only, up to 2000 characters, never shown to visitors or written to the activity log |
| locale | TEXT | language of the form |
| status | TEXT | `new`, `scheduled`, `working`, `waiting`, `done`, `cancelled` or `declined` |

Personal data including home addresses. No files, identity numbers or payment data are asked for. Kept until the owner deletes it.

## event-enquiries

### event_enquiries
| Column | Type | Notes |
|---|---|---|
| id | INTEGER, primary key | |
| created_at, updated_at | INTEGER | |
| kind | TEXT | `event` (a date) or `project` |
| name, phone | TEXT | required |
| email | TEXT | optional |
| service_id, service_name | TEXT | the service as listed when the enquiry was sent, or empty; the name stays if the service is later changed or removed |
| event_date | TEXT | `yyyy-mm-dd` asked about; may be empty for a project |
| end_date | TEXT | last day of a longer event, otherwise empty |
| place | TEXT | event only, optional |
| guests | INTEGER | event only; 0 when not said |
| details | TEXT | visitor's words, up to 1000 characters |
| held_from, held_to | TEXT | days staff held or booked; empty otherwise, cleared when released, closed or reopened |
| staff_note | TEXT | staff only, up to 2000 characters, never shown to visitors or written to the activity log |
| locale | TEXT | language of the form |
| status | TEXT | `new`, `replied`, `held`, `booked`, `completed`, `cancelled` or `closed` |

Personal data. No files, identity numbers or payment data are asked for. Kept until the owner deletes it.

## appointment-booking

### booking_setup
| Column | Type | Notes |
|---|---|---|
| id | INTEGER, primary key | newest row is live; without a row the `booking` part of `content/site.json` is used |
| created_at | INTEGER | |
| user_id | INTEGER → users, set null | |
| base | TEXT | fingerprint of the file's booking settings when saved |
| setup | TEXT (JSON) | same shape as `booking` in the website schema. The last 50 rows are kept |

### bookings
| Column | Type | Notes |
|---|---|---|
| id | INTEGER, primary key | |
| created_at, updated_at | INTEGER | |
| name, phone | TEXT | required |
| phone_key | TEXT | last ten digits, for the per-phone limit |
| email | TEXT | optional |
| service_id, service_name, person_id, person_name | TEXT | as listed when booked; names stay if the entry is later changed or removed |
| date, start, minutes, until | TEXT, INTEGER | day, minutes after midnight, length, and when the person is free again (length plus gap) |
| status | TEXT | `pending`, `confirmed`, `completed`, `missed`, `declined` or `cancelled`; the first four occupy the time |
| source | TEXT | `website` or `staff` |
| key_digest | TEXT | SHA-256 of the visitor's private key; empty for staff bookings |
| staff_note | TEXT | staff only, up to 1000 characters |
| locale | TEXT | language of the visitor |
| whatsapp | INTEGER 0/1 | the visitor agreed to WhatsApp updates (migration 0002) |
| pay | TEXT | payment state (migration 0003): empty (no advance), `due` (time held, waiting for payment), `paid`, `expired` (released unpaid) or `void` (cancelled before paying). A separate column because SQLite cannot change the `status` check. While `pay` is `due` the booking stays `pending` and cannot be confirmed by hand |
| pay_amount | INTEGER | the advance in paise; 0 when none |
| hold_until | INTEGER | when the hold is released (milliseconds): the deadline shown to the visitor plus 5 minutes of grace |

### booking_links
digest (SHA-256 of a private key sent by email, primary key), booking_id (→ bookings, deleted with it), created_at. A new row for each email; any of them opens the booking's private page. The key itself is never stored.

### booking_events
History of each booking: booking_id (deleted with it), at, user_id, who (`visitor` or `staff`), what.

A booking is inserted or moved by one statement that writes only if no occupying booking of that person overlaps. No medical or payment data is stored. Kept until the owner deletes it.

## payments

### payments
| Column | Type | Notes |
|---|---|---|
| id | INTEGER, primary key | |
| created_at, updated_at | INTEGER | |
| source, ref | TEXT, INTEGER | which module and record the money is for (booking id); the module is asked what it is about, so nothing about the visitor is copied here |
| reference | TEXT, unique | random, at most 32 characters, sent to Razorpay as `reference_id` |
| amount, currency | INTEGER, TEXT | in paise (more than 0); `INR` unless `PAYMENT_CURRENCY` says otherwise |
| gateway, gateway_id, url | TEXT | `razorpay`, the id of Razorpay's payment link, and its payment page address |
| state | TEXT | `created`, `paid`, `lapsed` (not paid in time), `attention` (needs a person: money arrived for a time that is gone) or `refunded` |
| applied | INTEGER 0/1 | the booking has been told |
| decided | INTEGER 0/1 | a person decided about the money of a booking that is over |
| return_digest | TEXT | SHA-256 of the private token in the return address; the token itself is not stored |
| expires_at, paid_at | INTEGER | when the link stops working; when it was paid (0 until then) |
| note | TEXT | reason (never a key) |

### payment_events
One row per webhook notice (event_id, primary key; received_at) so that a repeated notice is handled once. Rows older than 30 days are deleted. The notice itself is not kept.

No card, bank or UPI data and no key is stored anywhere. Kept until the owner deletes it; payment rows are not deleted with a booking.

## class-seats

### seat_setup
id, created_at, user_id, base (fingerprint of the delivered file's setup when saved), setup (JSON, same shape as `seats` in the website schema). The last 50 rows are kept; the newest is used.

### seat_bookings
| Column | Type | Notes |
|---|---|---|
| id | INTEGER, primary key | |
| created_at, updated_at | INTEGER | |
| name, phone, email | TEXT | name and phone required |
| phone_key | TEXT | last ten digits, for the per-phone limit |
| class_id, class_name | TEXT | as listed when booked |
| date, start, minutes | TEXT, INTEGER | day, minutes after midnight, length |
| seats | INTEGER, at least 1 | how many seats this booking holds |
| status | TEXT | `pending`, `confirmed`, `completed`, `missed`, `declined` or `cancelled`; the first four hold their seats |
| source | TEXT | `website` or `staff` |
| key_digest | TEXT | SHA-256 of the visitor's private key; unique when set; empty for staff bookings |
| staff_note | TEXT | staff only |
| locale, whatsapp | TEXT, INTEGER | language and WhatsApp consent |
| pay, pay_amount, hold_until | TEXT, INTEGER, INTEGER | as in `bookings`: payment state, the advance for all the seats in paise, and when an unpaid hold is released |

### seat_links, seat_events
seat_links: digest of a private key sent by email, booking_id (deleted with it). seat_events: history (booking_id, at, user_id, who, what).

Seats are taken by one statement that writes only if the seats already held for that class and day plus the seats wanted do not pass the class's seats. No health or payment data is stored. Kept until the owner deletes it.


## table-bookings

### table_setup
id, created_at, user_id, base (fingerprint of the delivered file's setup when saved), setup (JSON, same shape as `tables` in the website schema). The last 50 rows are kept; the newest is used.

### table_bookings
| Column | Type | Notes |
|---|---|---|
| id | INTEGER, primary key | |
| created_at, updated_at | INTEGER | |
| name, phone, email | TEXT | name and phone required |
| phone_key | TEXT | last ten digits, for the per-phone limit |
| date, start, minutes, until | TEXT, INTEGER | day, minutes after midnight, the stay, when the party leaves |
| guests | INTEGER, at least 1 | |
| table_id, table_name, unit | TEXT, TEXT, INTEGER | the kind of table (as listed when booked), its name then, and which of that kind |
| status | TEXT | `pending`, `confirmed`, `completed`, `missed`, `declined` or `cancelled`; the first four hold their table |
| source | TEXT | `website` or `staff` |
| key_digest | TEXT | SHA-256 of the visitor's private key; unique when set; empty for staff bookings |
| staff_note, visitor_note | TEXT | both for staff only |
| locale, whatsapp | TEXT, INTEGER | language and WhatsApp consent |
| pay, pay_amount, hold_until | TEXT, INTEGER, INTEGER | as in `bookings`: payment state, the advance for the booking in paise, and when an unpaid hold is released |

### table_links, table_events
table_links: digest of a private key sent by email, booking_id (deleted with it). table_events: history (booking_id, at, user_id, who, what).

A table is taken by one statement that inserts only if no open booking of the same table and unit overlaps the stay. No health or payment data is stored. Kept until the owner deletes it.

## online-store

### store_setup
id, created_at, user_id, base (fingerprint of the delivered file's setup when saved), setup (JSON, same shape as `store` in the website schema). The newest row is live.

### store_stock, store_seen
store_stock: product_id (primary key), qty (never below 0), updated_at. A product without a row is not counted (always for sale). store_seen: products whose first count was already taken from the delivered file, so a count the staff stopped is never started again by a restart.

### store_choice_stock, store_choice_seen
store_choice_stock: product_id, option (the choice as the first language names it), qty (never below 0), updated_at; primary key (product_id, option). A choice with a row here has a count of its own; a choice without one shares the product's count in `store_stock`. store_choice_seen: choices whose first count was already taken from the delivered file.

### store_carts, store_cart_lines
store_carts: id, created_at, updated_at, digest (SHA-256 of the private cookie, unique), coupon (the discount code the cart holds, or empty). store_cart_lines: cart_id, product_id, option (the visitor's choice or empty), qty at least 1; primary key (cart_id, product_id, option); removed with the cart. Carts untouched for 30 days are deleted. No prices are stored in a cart.

### store_orders
| Column | Type | Notes |
|---|---|---|
| id | INTEGER, primary key | |
| created_at, updated_at | INTEGER | |
| name, phone, email, address, city, pincode | TEXT | name, phone and address required for delivery |
| phone_key | TEXT | last ten digits, for the per-phone limit |
| visitor_note, staff_note | TEXT | for staff only |
| method | TEXT | `online`, `cod` or `pickup` |
| status | TEXT | `awaiting` (kept until the online payment arrives), `new`, `packed`, `shipped`, `delivered` (also collected) or `cancelled` |
| pay | TEXT | empty (nothing paid online), `due`, `paid`, `expired` (released unpaid) or `void` (cancelled before paying) |
| hold_until | INTEGER | when an unpaid online order is released |
| subtotal, delivery, total | INTEGER | all in paise; total = subtotal − discount + delivery |
| coupon, discount | TEXT, INTEGER | the discount code used (empty for none) and the paise it took off the goods |
| courier, tracking | TEXT | filled when the order is sent; both optional |
| key_digest | TEXT | SHA-256 of the visitor's private key; unique when set |
| locale, whatsapp | TEXT, INTEGER | language and WhatsApp consent |
| holding | INTEGER | 1 while the order's pieces are out of stock; set to 0 by exactly one statement, so pieces are given back once |

### store_coupon_use, store_coupon_phone
store_coupon_use: code (primary key), used (orders using it, never below 0). store_coupon_phone: code, phone_key (last ten digits); primary key (code, phone_key), which is what allows one order for each phone number. A use is counted by one statement that succeeds only while `used` is below the code's limit; it is given back, with the phone, by the statement that gives the pieces back (`holding` 1 to 0), so it returns exactly once. Both are kept under the name of the code. Added by migration `0003_coupons.sql`.

### store_order_lines, store_links, store_events
store_order_lines: order_id, product_id, name, code, option (the choice as the first language names it), qty, price of one piece in paise as ordered, source (`product`, `choice` or empty: which count the pieces were taken from, so that they go back to the same one; `product` for orders placed before choices had counts). store_links: digest of a private key sent by email, order_id. store_events: history (order_id, at, user_id, who, what).

Pieces are taken by `UPDATE store_stock SET qty = qty - ? WHERE product_id = ? AND qty >= ?` for each product (or the same on `store_choice_stock` for a choice with its own count), and given back if any count falls short, so a piece cannot be sold twice even by simultaneous orders. Prices are read from the shop's setup when the order is placed, never from the visitor. No card or bank detail is stored; online payments go through the `payments` module's payment link.

## room-bookings

### room_setup
id, created_at, user_id, base (fingerprint of the delivered file's setup when saved), setup (JSON, same shape as `rooms` in the website schema). The last 50 rows are kept; the newest is used.

### room_bookings
| Column | Type | Notes |
|---|---|---|
| id | INTEGER, primary key | |
| created_at, updated_at | INTEGER | |
| name, phone, email | TEXT | name and phone required |
| phone_key | TEXT | last ten digits, for the per-phone limit |
| check_in, check_out, nights | TEXT, TEXT, INTEGER | the first night and the day the guests leave (that night is not held); nights at least 1 |
| guests | INTEGER, at least 1 | |
| room_id, room_name, unit | TEXT, TEXT, INTEGER | the kind of room (as listed when booked), its name then, and which of that kind |
| status | TEXT | `pending`, `confirmed`, `completed`, `missed`, `declined` or `cancelled`; the first four hold their room |
| source | TEXT | `website` or `staff` |
| key_digest | TEXT | SHA-256 of the visitor's private key; unique when set; empty for staff bookings |
| staff_note, visitor_note | TEXT | both for staff only |
| locale, whatsapp | TEXT, INTEGER | language and WhatsApp consent |
| total | INTEGER | the price of the whole stay in paise, 0 when the business gave no price |
| pay, pay_amount, hold_until | TEXT, INTEGER, INTEGER | as in `bookings`: payment state, the advance for the booking in paise, and when an unpaid hold is released |

### room_links, room_events
room_links: digest of a private key sent by email, booking_id (deleted with it). room_events: history (booking_id, at, user_id, who, what).

A room is taken by one statement that inserts only if no open booking of the same room and unit has a night in common with the stay (`check_in < new check_out AND check_out > new check_in`), so stays can follow each other on the same day. No health or payment data is stored. Kept until the owner deletes it.

## notifications

### messages
| Column | Type | Notes |
|---|---|---|
| id | INTEGER, primary key | |
| created_at, updated_at | INTEGER | |
| source, kind, ref | TEXT, TEXT, INTEGER | which module, which message, and which record (for example a booking). Neither words nor addresses are stored: both are written from the record when the message is sent |
| channel | TEXT | `email` or `whatsapp` |
| manual | INTEGER 0/1 | 1: a person sends it by hand from the Messages screen |
| state | TEXT | `waiting`, `sending`, `sent`, `failed` or `skipped` |
| send_after | INTEGER | next try |
| attempts | INTEGER | tries so far; waits of 1, 5, 30 and 120 minutes, then `failed` |
| note | TEXT | reason, for example the server's refusal (never a password or token) |
| once | TEXT, unique | for reminders: one per time and channel |

Rows that are not waiting are deleted after 90 days. A message in `sending` at start is set to `failed`.

### message_settings
id, created_at, user_id (→ users, set null), settings (JSON: channels per message, WhatsApp template names, reminder hours, the business's own email and number). The last 20 rows are kept. Passwords and tokens are never stored here; they come from the server's `.env`.

The per-address daily limit uses `rate_limits` (a SHA-256 digest of the address, no plain address).

## content-editing

### content_revisions
| Column | Type | Notes |
|---|---|---|
| id | INTEGER, primary key | newest row is the live version |
| created_at | INTEGER | |
| user_id | INTEGER → users, set null | |
| note | TEXT | what changed |
| overrides | TEXT (JSON) | per edited section: fingerprint of the file's version and the replacement items |

`content/site.json` is never rewritten. The live site is the file plus the newest row. The last 200 rows are kept.

## Not in the database

Images, fonts, page structure and theme stay in the project files.

## PostgreSQL

Not built. The server talks to the small asynchronous `Database` interface in `server/db.ts`; a PostgreSQL adapter and PostgreSQL versions of these migrations are needed, plus a server to test them (needs the owner's approval).

## Adding tables

A new module lists its tables and migration files in its `ServerModule` declaration; `tests/dynamic.test.ts` checks that every listed table is created by those files.
