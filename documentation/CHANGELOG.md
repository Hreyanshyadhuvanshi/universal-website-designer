# Changelog

## Unreleased — 2026-12-06: Booking stage 4c, hotel rooms

- New module `room-bookings` ("Room bookings", "Room setup") for a hotel (stay pack): a visitor chooses **check-in and check-out dates and the number of guests**, sees the kinds of room that hold the party and are free on every night (with the price of a night and of the stay when the business entered a price), picks one and gets a private link to see or cancel the booking. A room is **taken by the statement that writes the booking**, so it can never be held by two stays on the same night (ten parties asking for two rooms at once leave exactly two); stays can follow each other on the same day. Rooms are listed as kinds with the guests they hold, how many there are and the price of a night; one booking holds one room.
- Rules set by the business: confirm at once or by staff, the notice before the first night, how far ahead, the fewest and most nights, until how many days before check-in a visitor may cancel online, check-in and check-out times and a cancellation policy in its own words, closed nights for all rooms or for one kind of room. Limits per address, in total and per phone number slow down made-up bookings.
- The website changes from a stay request form to booking only when the owner enters rooms: the stay section then shows a **Book a room** button leading to `/rooms`. Requests for tours and rides stay. Static websites and websites without rooms keep the request form.
- Advance payment through the `payments` module: a fixed amount for the booking **or** a percentage of the price of the whole stay (never both; a percentage needs the price of a night) for each kind of room; the room is held while paying and given back unpaid; a payment that arrives late is kept if the room is still free, else a person decides. Messages and reminders (relative to the first night) through `notifications`. Bookings taken by staff take no advance.
- Staff screens: **Room bookings** (waiting, upcoming, arriving, in house, past, cancelled), **Rooms by day** (arrivals, guests staying, departures and the rooms free that night for each kind), add a booking (the smallest kind that fits, or a chosen kind), confirm, decline, cancel, move to other dates, another party size or another kind of room where a room is free, mark stayed or did not come, private note. **Room setup** (owner and manager) edits rooms, prices, closed nights, the advance and rules; saved in the database over the file with a conflict check. Bookings kept when a room is removed or nights closed are listed; nothing is cancelled by itself.
- Engine: wizard box "10. Room bookings", input `rooms`, generator adds the module when a stay website gets rooms, pack flag `rooms`, schema `rooms`, reserved page slug `rooms`; quality check, server smoke test, handover documents and a new demo (CLIENT-0017) cover it; the planned `hotel-reservations` entry is removed.
- Real Razorpay, email and WhatsApp for rooms are **NOT TESTED** (fake servers only). Hindi wording needs a proof-read. See KNOWN_ISSUES 1y.

## Unreleased — 2026-12-06: Booking stage 4b, restaurant tables
- New module `table-bookings` ("Table bookings", "Table setup") for a restaurant (dining pack): a visitor says **how many guests**, chooses a day and a time and gets the **smallest free table that holds the party**, kept for a stay (the business sets it, default 90 minutes), and a private link to see or cancel the booking. A table is **taken by the statement that writes the booking**, so it can never be held by two parties at once (ten parties asking for the four tables at once leave exactly four booked; six asking for the one long table leave one). Tables are listed as kinds with seats and a count; no tables are joined and no layout is drawn.
- Booking times are set for each weekday (the first time and the latest time a party may arrive, up to two ranges a day, offered every 5 to 120 minutes); whole-restaurant closed days; confirm at once or by staff; shortest notice, days ahead (up to 90), the most guests in an online booking (bigger parties are asked to call), until when a visitor may cancel online, a cancellation policy in its own words. Limits per address, in total and per phone number slow down made-up bookings.
- The website changes from a table request form to booking only when the owner enters tables: the table section then shows a **Book a table** button leading to `/tables`. The order request stays. Static websites and websites without tables keep the request form.
- Advance payment through the `payments` module: a fixed amount for the booking **or** an amount for each guest (never both), asked only from a number of guests on; the table is held while paying and given back unpaid; a payment that arrives late is kept if the table is still free, else a person decides. Messages through `notifications`. Bookings taken by staff take no advance.
- Staff screens: **Table bookings** (waiting, upcoming, today, past, cancelled), **Plan of a day** (who comes when, which table, guests expected), add a booking (any table that fits, or a chosen kind), confirm, decline, cancel, move to another day, time or party size where a table is free, mark arrived or did not come, private note. **Table setup** (owner and manager) edits tables, booking times, closed days, the advance and rules; saved in the database over the file with a conflict check. Bookings kept when a table is removed or a day closed are listed; nothing is cancelled by itself.
- Engine: wizard box "9. Table bookings", input `tables`, generator adds the module when a dining website with a table request gets tables, pack flag `tables`, schema `tables`, reserved page slug `tables`; quality check, server smoke test, handover documents and a new demo (CLIENT-0016) cover it.
- Real Razorpay, email and WhatsApp for tables are **NOT TESTED** (fake servers only). Hindi wording needs a proof-read. See KNOWN_ISSUES 1x.

## Unreleased — 2026-12-06: Booking stage 4a, class seats
- New module `class-seats` ("Class bookings", "Class times") for a gym (fitness pack) that lists a class timetable: a visitor chooses a day, a class and **how many seats** (1 to the limit the business sets, default 4) and gets a private link to see or cancel the booking. Seats are **counted by the statement that writes the booking**, so a class can never be sold beyond its seats (eight visitors asking for the last three seats at once leave exactly three booked). Classes are rules, not stored sessions: weekly days, or one single day, with a start time, length and seats; holidays can close one class or all.
- The website changes from a plain timetable to booking only when the owner enters classes: the timetable section then shows a **Book a seat** button leading to `/seats`. Without a class, or on a static website, nothing changes.
- Rules the business sets: confirm at once or by staff, shortest notice, days ahead (up to 90), until when a visitor may cancel online, most seats in one booking, a cancellation policy in its own words. Limits per address, in total and per phone number (open bookings) slow down made-up bookings.
- Advance payment per **seat**, through the same `payments` module (a fixed rupee amount or a percentage of the price the business enters; two seats pay twice; seats are held while paying and given back unpaid; a payment that arrives after the seats were given away is kept if they are still free, else a person decides). Messages through the `notifications` module (received, confirmed, moved, cancelled, reminder; business: new booking, visitor cancelled). Bookings taken by staff by phone take no advance.
- Staff screens: **Class bookings** (waiting, upcoming, today, past, cancelled), **Classes by day** (the register: who is coming, "N of M seats taken"), add a booking, confirm, decline, cancel, move to another class or day only where the seats fit, mark completed or did not come, private note. **Class times** (owner and manager) edits classes, seats, prices, holidays and rules; saved in the database over the file, with a conflict check against the delivered `site.json`. Bookings kept on a day when a class stops, or beyond reduced seats, are listed for staff; nothing is cancelled by itself.
- Engine: wizard box "8. Class seats" (a line per class: name | days or one date | start | minutes | seats | trainer | price | advance), input `seats`, generator adds the module when a fitness website with a class timetable gets classes, pack flag `seats`, schema `seats` and `SEAT_MODES`. The server test files of messages and payments moved to `appointment-booking/booking-messages.test.ts` and `booking-payments.test.ts` (they need the booking module; a website with seats but no booking could not compile them). Fake Razorpay moved to `payments/fake-razorpay.ts` and is shared.
- Quality check and export verification: the visitor flow (timetable button, wrong form, booking, private link) and the staff flow (confirm, note, register, add screen, setup save) in a real browser; the server smoke test books a seat and checks it before and after a restart; the admin guide, limitations and handover checklist explain class seats.
- Real Razorpay, email and WhatsApp for class seats are **NOT TESTED** (fake servers only). Hindi wording needs a proof-read. See KNOWN_ISSUES 1w.


## Unreleased — 2026-12-06: Appointment booking, stage 3 (online advance payment)
- New module `payments` ("Payments"): a visitor who books a service that has an advance is sent to **Razorpay's own payment page** (a payment link of the customer's own Razorpay account) and the time is **held while paying** (default 20 minutes, the business can choose 15 to 60, plus 5 minutes of grace). The booking is confirmed only when the **server itself asks Razorpay** and is told the link was paid; the browser's word is never taken. A hold that is not paid is released automatically and the time is free again. No card or bank detail ever touches the website (the pages keep `script-src 'none'`).
- The advance is decided by the business per service: a fixed amount in rupees **or** a percentage of a price the business enters (never both; a percentage needs a price; a fixed advance cannot be more than the price). Booking times setup got the fields (price, advance in rupees, advance in percent per service; hold minutes). A service without an advance books free, as before. A website without the payments module, or without a Razorpay account set up, books free as before.
- Razorpay account only in the server's `.env`: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` (secret), `RAZORPAY_WEBHOOK_SECRET` (secret, optional), `PAYMENT_CURRENCY`, `RAZORPAY_API_URL`. A live key (`rzp_live_`) is refused unless `PUBLIC_ORIGIN` is https. Payments need `PUBLIC_ORIGIN` (the return address).
- Webhook is optional: `POST /payments/razorpay/webhook` (signature `X-Razorpay-Signature` checked over the raw body with HMAC-SHA256 and the webhook secret; the message is only a trigger and Razorpay is asked again). Without it every open payment is checked each minute.
- Visitor: the booking page shows "Your time is held, waiting for your payment" with a **Pay now** link (a link, not a redirect, because the page policy `form-action 'self'` would block a redirect from a form), the deadline, and the booking's private link as before; they can cancel before paying (the link is cancelled too). After paying Razorpay returns to `/pay/return`, which asks Razorpay and opens the booking.
- Staff: a **Payments** screen (payment service state, "Needs a decision" list, all payments, a **Check now** button for open payments) and a payment line on each booking. A booking waiting for payment cannot be confirmed by hand. Money for a booking that was cancelled, or a payment that arrived after the time was released and taken by somebody else, is listed under "Needs a decision"; the website does **not** refund: staff refund in the Razorpay dashboard and press **I have refunded it in Razorpay** or **Keep it, nothing more to do** here.
- New messages: "payment due" email with the pay link, and an "advance paid" line in received and confirmed messages (email and WhatsApp as the business chose).
- New module contract pieces: CSRF mode `signed` (a public POST from another service, raw body, the handler verifies the signature; only public routes may use it), `AppRequest.raw` and `headers`, `Payer` and `PaymentSource` (booking never imports payments, like messages). Booking module 1.2.0 (migration 0003: `bookings.pay`, `pay_amount`, `hold_until`). New module `payments` 1.0.0 (migration 0001: `payments`, `payment_events`).
- Quality check and export verification: the payments screen is opened ("Not set up" without keys), the webhook answers 404 when no account is set; the website's handover documents (admin guide, `.env` notes, hosting notes and checklist) explain advance payments.
- Real Razorpay (test or live) was **never tried**: tests use a fake Razorpay server. Paths for fetching and cancelling a payment link, the webhook payload fields and partial refunds were not confirmed from Razorpay's pages (see KNOWN_ISSUES 1v).

## Unreleased — 2026-12-06: Appointment booking, stage 2 (messages)
- New module `notifications` ("Messages"): tells visitors and the business what happened to a booking, by **email**, by **WhatsApp**, or both; the owner chooses per message in the admin area (**Messages** and **Message settings**). Messages: booking received, confirmed, moved, cancelled or declined, reminder before the appointment (hours chosen by the business, 1 to 168), and for the business a new booking and a visitor's cancellation.
- Email goes through the business's own mail account (SMTP: `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURITY`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM` in the server's `.env`). A small SMTP client was written for `site-kit` (STARTTLS or TLS with certificate checks, no new package). A test email can be sent from the admin area.
- WhatsApp two ways. By hand (free, default): a card with the ready text, an **Open WhatsApp** button and **I have sent it**. Automatic: Meta's official WhatsApp Business Platform with the business's own account, token and approved templates (`WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_TOKEN`); Meta charges the business for delivered messages. The template names and the wording to submit are shown in the admin area.
- A visitor gets an email only after giving an address and WhatsApp only after ticking the box on the booking form (the optional email field is now used, and a new **WhatsApp updates** box). Visitor messages contain only what the business wrote (service, person, day, time), never visitor-typed text, and carry a private link of their own to view or cancel (only its fingerprint is stored; only when `PUBLIC_ORIGIN` is set).
- Messages are written to a queue first: a failure never loses a booking; failed sends are tried again after 1, 5, 30 and 120 minutes and then shown with **Try again**. A message that no longer applies (booking changed) is not sent; a newer message replaces an older waiting one. At most 10 messages a day to one address (`MESSAGES_PER_ADDRESS_PER_DAY`). Reminders are sent once per time, not for last-minute bookings.
- New hooks in the module contract: `notices` (a module says what can be announced), `messenger` and `work` (a task every minute). Booking uses them without depending on the messages module; a website without it works as before. Booking module 1.1.0 (migration 0002: `bookings.whatsapp`, `booking_links`).
- The quality check, export verification (fake mail and WhatsApp settings blank), customer documents (a Messages guide and handover items) and 13 new shipped module tests with fake mail and WhatsApp servers cover the module.
- **NOT TESTED:** a real mail provider, a real WhatsApp (Meta) account and its template approval, delivery receipts, public HTTPS hosting. No package added, nothing bought.

## Unreleased — 2026-12-04: Appointment booking, stage 1
- New module `appointment-booking`: visitors choose a service (and, if they wish, a person), a day and one of the free times, give name and phone, and get a private link to view or cancel. A time is written to the database only if the person is still free, so it cannot be given twice.
- Staff: list (upcoming, waiting, today, past, cancelled), week and day calendar, confirm, decline, cancel, move, mark completed or missed, restore, add a booking taken by phone, history, private note, owner-only deletion, prepared WhatsApp message.
- Owner and manager: a **Booking times** screen for service lengths and gaps, people with weekly hours and breaks, holidays and leave, notice, days ahead, cancelling limit and the business's own cancellation policy. Appointments that fall on a new holiday are listed, not cancelled.
- Staff approval by default (the time is held at once); instant confirmation can be switched on. Limits per network, in total and per phone number.
- New section `booking` (`clinic`, `standard`). On dynamic clinic, salon and fitness websites with working times entered, it takes the place of the appointment request form and the buttons say "Book appointment". Without working times, and on static websites, nothing changes.
- New input `booking` and a **7. Online booking** box in the dashboard form (clinic, salon and fitness, dynamic websites).
- Fixed: for salon-type businesses the dashboard form did not show the **Services** box (introduced with the property packs).
- Fixed before release: on a phone the working-times screen was too wide and the holiday list cut its text; the quality report of a booking website said booking was not part of it.
- The quality check (booking flow), export verification, customer documents and the demo script (fictional salon) cover the new module. No new package, no paid service.

## Unreleased — 2026-12-04: Creative & Events packs
- Pack `events` (photographer, videographer, event planner): a date enquiry page, selected work on the home page and a work page. Pack `portfolio` (artist, personal portfolio): the same work pages with a project enquiry. The designs' contact buttons lead to the enquiry page.
- New content `works` (title, category, date or year, place, summary, description, cover picture, up to 12 further pictures, video link): wizard box, JSON and CSV import, and admin content editing of the words and the link. A video stays where it is published; only its address is kept.
- New sections `works` (`list` narrowed by category without any script, `featured`; every piece gets its own page at `work/<id>/`) and `eventenquiry` (`event`, `project`): a stored form on dynamic websites, WhatsApp and call buttons elsewhere. No files, identity or payment details.
- New module `event-enquiries`: admin list with upcoming held and booked work; hold or book the days; other work held or booked then; release, complete, cancel, close and reopen; private staff note; owner-only deletion; a prepared WhatsApp message that staff send themselves. Visitors see no availability.
- The quality check (enquiry flow), export verification, customer documents and the demo script (fictional photo studio) cover the new module.

## Unreleased — 2026-12-04: Trades & Repair and Logistics packs
- Pack `trades` (electrician, plumber, cleaning service, repair service): a service request page with the address and area of the job, and the areas served on the home page. Pack `logistics` (logistics company): a pick-up request with the pick-up and delivery addresses. The designs' contact and visit buttons lead there.
- New content `areas` (name, note), entered only as the business names them: wizard box, JSON input and admin content editing.
- New sections `servicerequest` (`job`, `move`) and `serviceareas` (hidden when no area is listed): a stored form on dynamic websites, WhatsApp and call buttons elsewhere. No files, identity or payment details; the form tells people to call emergency services when someone is in danger.
- New module `service-requests`: admin list with today's and upcoming work, filtered by status and area; fix a day, time and (optionally) who goes; work started, waiting, done, cancelled, declined and reopen; other work fixed that day; private staff note; owner-only deletion; a prepared WhatsApp confirmation (without the address, the worker's name or the note) that staff send themselves. The status is for staff only.
- The quality check (service request flow), export verification, customer documents and the demo script (fictional electrician) cover the new module.

## Unreleased — 2026-12-04: Professional pack
- Pack `professional` for the ten professional trades (lawyer, chartered accountant, financial consultant, insurance agent, architect, engineer, interior designer, business consultant, freelancer, marketing agency): a consultation request page with the documents to keep ready. The design's "Contact us" buttons lead there.
- Services may list the documents a client should keep ready, one per line: wizard (one more column), CSV import (`documents`) and admin content editing where the website has the consultation page. Shown on the consultation page and on each service's own page. Nothing is assumed: a service without a list shows none.
- New section `consultation` (`request`, `checklist`): a stored form on dynamic websites, WhatsApp and call buttons elsewhere. It asks people not to write passwords, bank details or identity numbers and takes no files.
- New module `consultation-requests`: admin list filtered by status and service with upcoming consultations, confirm with date and time, other consultations confirmed that day, the documents listed for the service, decline, mark done, cancel, reopen, private staff note, owner-only deletion, and a prepared WhatsApp confirmation (naming the documents) that staff send themselves. No payment.
- The quality check (consultation flow), export verification, customer documents and the demo script (fictional firm of accountants) cover the new module.

## Unreleased — 2026-12-03: Retail pack
- Pack `retail` for the nine shop types (clothing, saree, jewellery, grocery, electronics, furniture, gift, hardware, bookstore): a product list on the home page and its own page, a page for each product and a product enquiry page. Designs without a product list get a products page, with the products shown right after the opening.
- Products may now say availability (available, made to order, out of stock), sizes or colours, item code, description and details (one point per line): in the wizard (four more columns), CSV import and admin content editing. Short product lines typed before still mean the same. The admin area now edits up to 300 products (before: 100).
- New section `catalogue` (`list`, `featured`, `request`). The list can be narrowed by category and availability without any script. The older `products` section is unchanged and still used by other businesses.
- New module `product-enquiries`: admin list filtered by status and product, replied, waiting for stock, completed, closed and reopen, private staff note, owner-only deletion, a prepared WhatsApp reply that staff finish and send themselves. Nothing is ordered, reserved or paid.
- The list filter, entry pages and facts box are now shared by the catalogue and property sections. New pack settings `keepProps` (a replacing section keeps the design's title and buttons) and `orAfter` (where to go when the design lacks the expected section).
- Fixed: original pictures of properties were missing from the `assets` folder of an export, and the page count in customer documents left out the pages made for each entry. A property or product with nothing but facts no longer leaves an empty column on its page.
- The quality check ("Lists can be narrowed" and the product enquiry flow), export verification, customer documents and the demo script (fictional saree shop) cover the new module.

## Unreleased — 2026-12-03: Property and Project packs
- Packs `property` (real estate agency, builder or developer) and `projects` (construction company): a property or project list on the home page and its own page, a page for each entry and a site visit request page. New pack setting `extraPages` adds the list page to a design that has none.
- New content `properties` (name, sale or rent, kind, status, location, price, area, layout, summary, description, features, registration number, one picture) in the wizard, CSV import (usual words such as "flat", "villa" or "under construction" are understood) and admin content editing. Sold and rented entries are marked and cannot be asked for.
- New section `properties` (`list`, `featured`, `visit`). The list can be narrowed by sale or rent, kind and place without any script; browsers without `:has()` show the whole list without the filter. Sections can now add a page for each of their items (`details`), and the language switcher stays on that page.
- New module `site-visits`: admin list filtered by status and property with upcoming visits, confirm with date and time, other visits confirmed that day, decline, complete, cancel, reopen, private staff note, owner-only deletion, prepared WhatsApp confirmation that staff send themselves.
- The static module `property-listings` is built. The quality check now tries the list filter and the site visit flow; export verification, customer documents and the demo script (fictional property agency) cover the new module. Fixed during testing: the visit form's error page could not be filled in again by the quality check.

## Unreleased — 2026-12-03: Hotel and Travel packs
- Packs `stay` (hotel, resort, guest house), `tours` (travel agency) and `taxi` (taxi and car rental): a booking, trip or ride request page, and the design's list renamed to "Rooms", "Tour packages" or "Cars and services" (new pack setting `retitle`).
- Services may say how many they are for (`capacity`) and what is included (`features`, one point per line); shown on the list and detail pages, editable in the wizard (two more columns), CSV import and admin content editing.
- New section `travelrequest` (`stay`, `tour`, `ride`): a stored form on dynamic websites, WhatsApp and call buttons elsewhere. It always says that nothing is confirmed and nothing is paid. No identity documents are asked for.
- New module `travel-requests`: admin list filtered by status and kind with upcoming requests, confirm with dates (and pick-up time for rides), decline, complete, cancel, reopen, owner-only deletion, other confirmed requests for the same days, prepared WhatsApp confirmation that staff send themselves.
- Quality check, export verification, customer documents and the demo script (fictional hotel) cover the new module.

## Unreleased — 2026-12-03: Education pack
- Pack `education` (school, college, coaching institute, tutor, training centre): batches on the home and Courses pages and an admission enquiry page. The design's "Ask about admission" button leads there. Courses are the existing services (name, summary, fee, duration).
- New content `batches` (name, course, start, days, time, teacher), in the wizard and the admin content editing. Empty batch lists are not shown.
- New sections `batches` (`cards`) and `admission`: a stored form on dynamic websites, WhatsApp and call buttons elsewhere. It always says that no seat is reserved and nothing is paid. No date of birth, marks, documents or identity numbers are asked for.
- New module `admission-enquiries`: admin list by status and "follow-up due", status (new, contacted, visit planned, admitted, closed), follow-up date and private staff note that two windows cannot overwrite silently, prepared WhatsApp reply that staff send themselves, owner-only deletion.
- Quality check, export verification, customer documents and the demo script (fictional coaching institute) cover the new module.
- Fixed: with only one or two people, the team cards stretched across the page.

## Unreleased — 2026-12-03: Food packs
- Pack `dining` (restaurant, cafe): a table request page that also takes party or large orders.
- Pack `food-orders` (bakery, sweet shop, catering, cloud kitchen): an order request page. The design's "Order now" and "Request a cake" buttons lead there (`replacesButtons`).
- New section `foodrequest` (`table`, `order`): a stored form on dynamic websites, WhatsApp and call buttons elsewhere. It always says that nothing is confirmed and nothing is paid.
- New module `food-requests`: admin list filtered by status and kind, confirm with date and time, decline, complete, cancel, reopen, owner-only deletion, what else is confirmed that day with the guest count, prepared WhatsApp confirmation that staff send themselves. No payment and no delivery address.
- Menu items may carry a veg, non-veg or egg mark (typed by the business; nothing is assumed). Wizard menu lines take it as a fourth column.
- The menu can be edited in the admin area (up to 300 items). The proxy template accepts forms up to 3 MB.
- Appointment and food request forms share one layout (`requestCss`, `DirectContact`) and the server date helpers (`server/dates.ts`).
- Quality check, export verification, customer documents and the demo script (fictional restaurant) cover the new module.

## Unreleased — 2026-12-03: Salon and Fitness packs
- Pack `salon` (salon, spa, beauty parlour): the Services page becomes a price list with duration and the business's own headings; packages; appointment page.
- Pack `fitness` (gym, yoga centre): weekly class timetable, membership plans on the home and Services pages, appointment page.
- New content: `plans`, `classes`, and a price list heading on services. Wizard boxes, CSV column `category`, admin content editing. Empty plans and timetables are not shown and can be filled in later by the owner.
- New sections `ratelist` (`table`, `cards`), `plans` (`cards`), `timetable` (`week`).
- Packs can put sections into pages a template already has (`inserts`).
- The appointment form offers plans together with services.
- Demo script adds a fictional gym. Customer documents no longer assume a clinic when appointments are used.

## Unreleased — 2026-12-03: three more clinic designs
- Templates `clinic-harbour` (deep teal, numbered specialities, areas of care as rows), `clinic-meadow` (cream and green, framed photo) and `clinic-coral` (coral panel, floating menu bar, for dental and skin practices). Original layouts and neutral English and Hindi text; offered to all nine clinic-pack industries. `clinic-calm` stays the default.
- New layouts: hero `statement`, `framed`, `bloom`; about `approach`, `aside`, `floating`; services `index`, `showcase`; highlights `numbered`, `badges`, `quad`; team `portrait`; headers `blend`, `pill`.
- Themes may name an italic accent font (`fonts.accent`: Lora, Playfair Display or Fraunces) for the closing words of headings; its italic files are copied into the website. Devanagari text is coloured, not slanted.
- Original preview illustrations (`scripts/clinic-art.ts`); real websites need the clinic's own photographs.
- Fixed: the module tests shipped with a website expected English text, so a dynamic website whose main language is Hindi failed its quality check.

## Unreleased — 2026-12-03: clinic pack (first profession pack)
- Profession packs (`packs/`): an industry can name a pack that adds its page, header button and server modules to any template. Used by doctor, dentist, clinic, hospital, diagnostic lab, physiotherapist, veterinary, nutritionist and wellness centre.
- New section `appointment` (layouts `clinic`, `standard`): a stored request form on dynamic websites, WhatsApp and call buttons elsewhere. The `clinic` layout says the form is not for emergencies.
- New module `appointment-requests`: preferred date and part of the day, optional service and person, consent box, no free text; admin list with upcoming view, confirm with date and time, decline, complete, cancel, reopen, owner-only deletion, warning for two appointments at one moment, prepared WhatsApp confirmation that staff send themselves.
- Team entries have optional qualifications, registration number and available times (website, wizard, admin content editing).
- Quality check, export verification and customer documents cover appointments. Demo script adds a fictional clinic.
- Fixed: a setting used by two modules is listed once in `.env.example`.

## Unreleased — 2026-12-03: Phase 3 foundation (dynamic websites)
- Website type `dynamic`: a small own Node server (`packages/site-kit/src/server`) with a SQLite database and checksummed SQL migrations. Static and catalogue websites are unchanged.
- Module contract in code: tables, migrations, routes with access and CSRF rules, permissions, environment variables, admin links.
- Modules `customer-accounts` (sign-in, roles, sessions, limits, password change, account commands), `enquiry-management` (form with email field and trap field, English and Hindi messages, admin list, status, owner-only deletion) and `content-editing` (business details, hours, social links, services, products, team, questions, highlights, quotes; history and restore).
- Dynamic export: selected modules only, server documents, clean-folder verification with migrations, module tests and a server smoke test.
- Quality check of dynamic websites: module security tests plus a real browser run of visitor and owner.
- Dashboard wizard: website type selector. Command line: `preview` starts a dynamic website with a temporary database and account.
- Demo script now delivers a fictional static and a fictional dynamic website (both drafts).
- All 16 templates are available for dynamic websites.

## Unreleased — 2026-12-03: bakery designs
- Four bakery templates: `bakery-celebration`, `bakery-hearth`, `bakery-pop`, `bakery-cocoa`, offered first for the Bakery industry. Layout ideas taken from Dribbble references chosen by the owner; code, text and drawings are original.
- New layouts: hero `feature`, `overlap`, `poster`; products `cards`, `arch`, `pop`, `tiles`; hero `spotlight`; about `story`; highlights `process`, `orbit`; steps `cards`; call to action `panel`; gallery `feature`; header and footer `solid`.
- Uploaded pictures with a transparent background are detected (`assets.*.cutout`); the poster layout floats them, ordinary photos are shown in a circle.
- Fixed: solid buttons were invisible on `tone: primary` sections.
- Hand-written SVG bakery drawings for previews (`scripts/bakery-art.ts`).

## 0.1.0 — 2026-12-03
- Website schema, 14 section components, themes, server renderer, SEO, English/Hindi.
- Project manager, wizard input, CSV/JSON import, image pipeline, local fonts, edit protection, history, backups, approval.
- 71 industry configurations, 12 templates, 31 module manifests (5 available).
- Quality engine with browser and accessibility checks.
- Independent export with clean-folder verification and delivery ZIP.
- Private agency dashboard and command line.
- Tests, demo and template check scripts.
