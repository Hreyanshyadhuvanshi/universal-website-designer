# Dashboard API (private, 127.0.0.1 only)

Non-GET requests need header `x-uwe-dashboard: 1`; Host must be localhost; a foreign Origin is refused. Errors: `{ "error": "…", "conflict": bool }`.

| Method and path | Body | Result |
|---|---|---|
| GET `/api/overview` | | metrics |
| GET `/api/registry` | | industries, templates, modules, components, fonts, modes |
| GET `/api/projects` | | project records |
| POST `/api/projects` | `{input, uploads?:[{name,data(base64)}]}` | project detail |
| GET `/api/projects/:id` | | detail |
| PUT `/api/projects/:id/input` | `{input, uploads?}` | detail |
| PUT `/api/projects/:id/site` | `{site}` | detail |
| POST `/api/projects/:id/actions/:name` | per action | detail |

Actions: `generate {overwrite?}`, `preview`, `qc`, `approve {by,note?}`, `export {draft?}`, `backup`, `restore-backup {name}`, `restore-version {name}`, `archive {archived}`, `duplicate {customerName}`, `delivery {delivered?,publishedUrl?}`.

Files: `/preview/:id/…`, `/template-previews/:id.jpg`, `/qc/:id/:file.png`, `/download/:id/:file.zip`.

Static customer websites have no API.

## Dynamic customer websites

HTML forms only (`application/x-www-form-urlencoded`), no JSON API, no scripts. Every POST needs a matching `Origin`. The full route table with access rules is generated into `MODULE_REGISTRY.md` from the module code.

| Request | Result |
|---|---|
| `GET /healthz` | `ok` |
| `POST /enquiry` (`name`, `phone`, `email?`, `message`, `locale`) | 303 to `/enquiry/sent`; 400 with the form and messages; 429 when limited |
| `POST /appointment-request` (`name`, `phone`, `email?`, `service?`, `person?`, `date`, `time`, `consent`, `locale`) | 303 to `/appointment-request/sent`; 400 with the form and messages; 429 when limited |
| `POST /food-request` (`kind` = `table` or `order`, `name`, `phone`, `email?`, `date`, `time` (required for a table), `guests` (table, 1–50), `details` (required for an order), `quantity?`, `handover?`, `consent`, `locale`) | 303 to `/food-request/sent`; 400 for wrong input or a kind the website does not offer; 429 when limited |
| `POST /admission-enquiry` (`student`, `guardian?`, `phone`, `email?`, `course?`, `batch?`, `level?`, `message?`, `consent`, `locale`) | 303 to `/admission-enquiry/sent`; 400 for wrong input or a course or batch the website does not offer; 429 when limited |
| `POST /travel-request` (`kind` = `stay`, `tour` or `ride`, `name`, `phone`, `email?`, `choice?`, `date`, `endDate` (stay: required, later, at most 60 nights; otherwise an optional return), `time` (ride), `people`, `children` and `rooms` (stay), `from` and `to` (ride: required; tour: `from` optional), `note?`, `consent`, `locale`) | 303 to `/travel-request/sent`; 400 for wrong input or a kind the website does not offer; 429 when limited |
| `POST /visit-request` (`name`, `phone`, `email?`, `property?` (id of a listed property that is not sold or rented), `date`, `time` = `any`, `morning`, `afternoon` or `evening`, `note?`, `consent`, `locale`) | 303 to `/visit-request/sent`; 400 for wrong input or a property that is not offered; 429 when limited |
| `POST /product-enquiry` (`name`, `phone`, `email?`, `product?` (id of a listed product, out of stock ones included), `option?`, `quantity?`, `message?` (up to 1000 characters; required when no product is chosen), `consent`, `locale`) | 303 to `/product-enquiry/sent`; 400 for wrong input, an unknown product or an empty enquiry; 429 when limited |
| `POST /consultation-request` (`name`, `phone`, `email?`, `organisation?`, `service?` (id of a listed service), `meeting` = empty, `office`, `phone` or `online`, `date`, `time` = `any`, `morning`, `afternoon` or `evening`, `matter?` (up to 500 characters; required when no service is chosen), `consent`, `locale`) | 303 to `/consultation-request/sent`; 400 for wrong input, an unknown service or an empty request; 429 when limited |
| `POST /service-request` (`kind` = `job` or `move`, `name`, `phone`, `email?`, `service?` (id of a listed service), `area?` (job only; one of the listed areas, or free text up to 100 characters when none is listed), `address` (up to 300 characters), `destination` (move: required), `details` (up to 1000 characters), `date`, `time` = `any`, `morning`, `afternoon` or `evening`, `consent`, `locale`) | 303 to `/service-request/sent`; 400 for wrong input, an unknown service or area, or a kind the website does not offer; 429 when limited |
| `POST /event-enquiry` (`kind` = `event` or `project`, `name`, `phone`, `email?`, `service?` (id of a listed service), `date` (event: required; project: optional), `endDate?` (event; same day to 30 days later), `place?`, `guests?` (event; 1 to 100000), `details` (up to 1000 characters; required for a project or when no service is chosen), `consent`, `locale`) | 303 to `/event-enquiry/sent`; 400 for wrong input, an unknown service, or a kind the website does not offer; 429 when limited |
| `GET /book` (`lang?`) | choice of service and person; a page saying booking is not possible when nothing can be booked |
| `GET /book/times` (`service`, `person?`, `date?`, `after?`, `lang?`) | up to 14 days with free times and the times of the chosen day; 400 for a service or person that cannot be booked |
| `POST /book` (`service`, `person?`, `date`, `time` = `HH:MM`, `name`, `phone`, `email?`, `whatsapp?` = `yes`, `consent`, `locale`) | 303 to `/book/mine?key=…`; 400 for wrong input; 409 when the time is not (or no longer) free; 429 when limited or the phone already holds the allowed number |
| `GET /book/mine` (`key`) | the one appointment of that private key; 404 otherwise |
| `POST /book/cancel` (`key`, `confirm` = `yes`) | 303 back; 400 without confirmation; 404 for an unknown key; 409 when it can no longer be cancelled online |
| `GET /seats` (`date?`, `after?`, `lang?`) | the days a class is held and the classes of the chosen day with seats left; a page saying seats cannot be booked when nothing can be |
| `POST /seats/book` (`class`, `date`, `count`, `name`, `phone`, `email?`, `whatsapp?` = `yes`, `consent`, `locale`) | 303 to `/seats/mine?key=…`; 400 for wrong input; 409 when the seats are not (or no longer) free; 429 over the limits; with an advance a 303 to the page that shows the hold and the **Pay now** link |
| `GET /seats/mine` (`key`) | the one booking of that private key; 404 otherwise |
| `POST /seats/cancel` (`key`, `confirm` = `yes`) | 303 back; 400 without confirmation; 404 for an unknown key; 409 when it can no longer be cancelled online |
| `GET /admin/class-seats` (`view`), `GET /admin/class-seats/sessions` (`date?`), `GET/POST /admin/class-seats/new`, `GET /admin/class-seats/:id` | list of bookings, the register of one day, add a booking made by phone, one booking (permissions `seats.read`, `seats.update`) |
| `POST /admin/class-seats/:id/status`, `/move`, `/note`, `/delete` | confirm, decline, cancel, complete or mark missed; move to another class or day where the seats fit; private note; delete (owner only, `seats.delete`); 409 when the booking changed meanwhile, the seats do not fit, or a booking waiting for payment is confirmed by hand |
| `GET /admin/class-seat-setup`, `POST /admin/class-seat-setup`, `POST /admin/class-seat-setup/reset` | classes, seats, prices, holidays and rules (permission `seats.setup`); 409 when the saved version is out of date; reset goes back to the delivered file |
| `GET /tables` (`guests?`, `date?`, `after?`, `lang?`) | the days a table is free for that many guests and the free times of the chosen day; a page saying tables cannot be booked when nothing can be |
| `POST /tables/book` (`date`, `time` = `HH:MM`, `guests`, `name`, `phone`, `email?`, `note?`, `whatsapp?` = `yes`, `consent`, `locale`) | 303 to `/tables/mine?key=…`; 400 for wrong input; 409 when the time is not offered or no table is free; 429 over the limits; with an advance a 303 to the page that shows the hold and the **Pay now** link |
| `GET /tables/mine` (`key`) | the one booking of that private key; 404 otherwise |
| `POST /tables/cancel` (`key`, `confirm` = `yes`) | 303 back; 400 without confirmation; 404 for an unknown key; 409 when it can no longer be cancelled online |
| `GET /admin/table-bookings` (`view`), `GET /admin/table-bookings/day` (`date?`), `GET/POST /admin/table-bookings/new`, `GET /admin/table-bookings/:id` | list of bookings, the plan of one day, add a booking made by phone, one booking (permissions `tables.read`, `tables.update`) |
| `POST /admin/table-bookings/:id/status`, `/move`, `/note`, `/delete` | confirm, decline, cancel, mark arrived or missed; move to another day, time or party size where a table is free; private note; delete (owner only, `tables.delete`); 409 when the booking changed meanwhile, no table is free, or a booking waiting for payment is confirmed by hand |
| `GET /admin/table-setup`, `POST /admin/table-setup`, `POST /admin/table-setup/reset` | tables, booking times, closed days, advance and rules (permission `tables.setup`); 409 when the saved version is out of date; reset goes back to the delivered file |
| `GET /rooms` (`checkin?`, `checkout?`, `guests?`, `lang?`) | the kinds of room that hold that many guests and are free on every night of the stay, with the price of a night and of the stay when the business entered a price; a page saying rooms cannot be booked when nothing can be |
| `POST /rooms/book` (`room`, `checkin`, `checkout`, `guests`, `name`, `phone`, `email?`, `note?`, `whatsapp?` = `yes`, `consent`, `locale`) | 303 to `/rooms/mine?key=…`; 400 for wrong input or a stay the rules do not allow; 409 when the room kind is closed, does not hold the party or no room of it is free; 429 over the limits; with an advance a 303 to the page that shows the hold and the **Pay now** link |
| `GET /rooms/mine` (`key`) | the one booking of that private key; 404 otherwise |
| `POST /rooms/cancel` (`key`, `confirm` = `yes`) | 303 back; 400 without confirmation; 404 for an unknown key; 409 when it can no longer be cancelled online (the notice days are over, or the stay has begun) |
| `GET /admin/room-bookings` (`view`), `GET /admin/room-bookings/day` (`date?`), `GET/POST /admin/room-bookings/new`, `GET /admin/room-bookings/:id` | list of bookings, arrivals, guests staying, departures and free rooms of one day, add a booking made by phone, one booking (permissions `rooms.read`, `rooms.update`) |
| `POST /admin/room-bookings/:id/status`, `/move`, `/note`, `/delete` | confirm, decline, cancel, mark stayed or did not come (from the first day on); move to other dates, another party size or another kind of room where a room is free; private note; delete (owner only, `rooms.delete`); 409 when the booking changed meanwhile, no room is free, or a booking waiting for payment is confirmed by hand |
| `GET /admin/room-setup`, `POST /admin/room-setup`, `POST /admin/room-setup/reset` | kinds of room, prices, advance, rules and closed nights (permission `rooms.setup`); 409 when the saved version is out of date; reset goes back to the delivered file |
| `GET /shop/cart` (`lang?`, `added?`) | the visitor's cart (kept by a private cookie `cart`, SameSite Strict, 30 days) with prices from the shop's setup, pieces, delivery and the total; a page saying the shop is closed when no product is for sale |
| `POST /shop/add` (`product`, `option?`, `quantity`, `lang`) | puts a product in the cart; the choice (`option`) may be written in any language of the website and is kept as the first language names it; 303 to the cart; 400 for a choice that is not offered; 404 for a product that is not sold; 409 when it is sold out or too many pieces are asked for; 429 for too many carts from one address |
| `POST /shop/coupon` (`code` or `remove` = `yes`, `lang`) | holds a discount code in the cart, or takes it off; 303 to the cart (`?coupon=unknown` for a code that does not exist or is switched off; the cart then explains `early`, `expired`, `minimum` and `used` itself); limited to 30 per address and hour |
| `POST /shop/update` (`q0`, `q1`, … `lang`) | changes the numbers in the cart (0 removes); 303 back |
| `GET /shop/checkout` (`lang?`), `POST /shop/checkout` (`name`, `phone`, `email?`, `address`, `city`, `pincode` (the postal code of the website's country; six digits for India; may be empty where the country has none), `note?`, `method` = `online`, `cod` or `pickup`, `whatsapp?` = `yes`, `consent`, `company_url` honeypot, `lang`) | places the order and takes the pieces out of stock; 303 to `/shop/order?key=…` (for online payment to the payment page); 400 for wrong input; 409 when a piece has gone meanwhile (nothing is kept); 429 for too many orders from one address, from one phone or in total; 502 when the payment service cannot be reached (the order is released and the cart restored) |
| `GET /shop/order` (`key`, `lang?`) | the one order of that private key, with its status, delivery and tracking when sent, and (for an unpaid online order) the time it is kept and a button to pay; 404 otherwise |
| `POST /shop/cancel` (`key`, `confirm` = `yes`) | cancels an order that is waiting for payment or not yet packed on cash on delivery or collection; gives the pieces back once; 400 without confirmation; 409 when it can no longer be cancelled online |
| `GET /admin/store-orders` (`view` = open, waiting, shipped, done, cancelled or all), `GET /admin/store-orders/:id` | the orders and one order with its lines, delivery, payment and history (permission `shop.read`) |
| `POST /admin/store-orders/:id/status` (`action` = pack, unpack, ship, deliver, cancel or return; `courier?`, `tracking?` with ship), `/note`, `/delete` | moves an order on (permission `shop.update`); cancel and return give the pieces back once; a delivered order keeps its pieces until it is returned; delete is owner only (`shop.delete`) and gives back pieces of an unfinished order; 409 for a move the order's status does not allow |
| `GET /admin/store-stock`, `POST /admin/store-stock` (`version`, `s.<productId>`, `c.<productId>.<choice>`) | the pieces left of each product and of each choice that has a count of its own (permission `shop.stock`); an empty box means "not counted" (a choice then shares the product's count); 409 when the counts changed after the form was opened |
| `GET /admin/store-setup`, `POST /admin/store-setup`, `POST /admin/store-setup/reset` | the price of each product and of each choice (`price.<productId>`, `cprice.<productId>.<choice>`; an empty choice costs what the product costs), discount codes (`coupon.<n>.code`, `kind` = `percent` or `amount`, `value`, `minOrder`, `maxDiscount`, `from`, `to`, `maxUses`, `oncePerPhone`, `active`, `remove`; a row without a code is ignored; at most 50), delivery charge and free-delivery amount, most pieces of one product, ways to pay (cash on delivery, collection, online), the time an unpaid order is kept, and the shop's own words on delivery time and returns (permission `shop.setup`); 409 when the saved version is out of date; reset goes back to the delivered file |
| `GET /admin/messages` | messages waiting to be sent by hand (with a `wa.me` link) and the recent list (permission `messages.send`) |
| `GET /admin/messages/settings`, `POST /admin/messages/settings` (`<module>.<kind>.email`, `<module>.<kind>.whatsapp`, `<module>.<kind>.template`, `reminderHours` 1–168, `businessEmail?`, `businessPhone?`) | choose messages, channels and WhatsApp template names (permission `messages.setup`) |
| `POST /admin/messages/settings/test` (`to`) | one test email through the configured mail server; 5 an hour per user; 409 when email is not set up |
| `POST /admin/messages/:id/done`, `/skip`, `/retry` | mark a hand-sent message sent, set it aside, or put a failed one back in line; 409 when it changed meanwhile |
| `GET /pay/return` (`t` = the private return token) | asks Razorpay about the payment, then 303 to `/book/mine?key=…` with a fresh private booking key; 404 for an unknown token; 429 over 30 an hour per address. Only on websites with the payments module |
| `POST /payments/razorpay/webhook` (raw JSON body, header `X-Razorpay-Signature`) | **signed** public route (no Origin, no form token): 200 after a valid signature (the website then asks Razorpay itself), 400 for a bad signature, 413 over 64 KB, 404 when no webhook secret is set |
| `GET /admin/payments` | payment service state, "Needs a decision" and all payments (permission `payments.read`) |
| `POST /admin/payments/:id/check`, `/refunded`, `/kept` | ask Razorpay again now; record that staff refunded the money in Razorpay; record that the money is kept (permission `payments.manage`; 409 when the payment changed meanwhile) |

Outgoing calls of the payments module (never made while no Razorpay account is set up): `POST /v1/payment_links/` (create), `GET /v1/payment_links/:id` (fetch) and `POST /v1/payment_links/:id/cancel` to `RAZORPAY_API_URL` (default `https://api.razorpay.com`), with the key id and secret as basic authentication. The fetch and cancel paths are not confirmed from Razorpay's documentation (KNOWN_ISSUES 1v). `POST /book` is unchanged for the visitor; when the service has an advance the booking is held and the visitor is taken to `/book/mine?key=…`, which shows a **Pay now** link.
| `GET /admin…` without a session | 303 to `/admin/login` |
| `POST /admin…` without a session / permission / token | 401 / 403 / 403 |

Outgoing calls (made by the server, never by a visitor's browser): SMTP to `SMTP_HOST`, and `POST {WHATSAPP_API_URL}/{WHATSAPP_API_VERSION}/{WHATSAPP_PHONE_NUMBER_ID}/messages` (Meta WhatsApp Cloud API, template messages, bearer token). Both are off until configured in `.env`.

Booking uses these HTML pages only. A JSON interface (for example for a marketplace that lists several businesses) is not built; a delivered website must never depend on one.
