# Project status — verified 2026-12-07 (version 0.1.0 plus bakery designs, Phase 3 foundation, clinic pack, three more clinic designs, salon, fitness, food, education, hotel, travel, property, project, retail, professional, trades, logistics, events and portfolio packs, appointment booking stage 1, appointment booking stage 2: email and WhatsApp messages, appointment booking stage 3: online advance payment, booking stage 4a: class seats, booking stage 4b: restaurant tables, booking stage 4c: hotel rooms, the online store, and the online store stage 2: choices with their own price and count)

**2026-12-25:** old delivery packages can no longer be marked delivered and download as `OUTDATED-…` (`npm run check` 173/173; regression not re-run; local commit only). Nothing has been tried on a real server.

## Latest (2027-01-02, morning): a new server in one command

- Added: `packages/export-engine/src/setup.sh`, shipped as `deploy/setup.sh`; `DEPLOYMENT.md` in the package begins with it.
- Tried in Ubuntu 24.04 (WSL) without nginx, certbot and Node.js, as a person at a terminal, with 1 GB of memory: PASS. Also: seven wrong starts refused, a busy port, a mistyped password, started again after stopping halfway, a domain that does not lead there yet. `certbot` was a stand-in. Programs took about 4 minutes, the rest about 1 to 1.5.
- PASS: type check and the full run on the final code (195 of 195 tests, 20 of 20 demo exports, draft export of CLIENT-0023 verified). Lint: 3 old warnings. The agency website still has one FAIL (no phone number) and one WARNING (no domain).
- NOT TESTED: a rented server, a real domain, a real certificate, ARM, Debian, a server with `ufw` on.
- Committed and pushed on the owner's yes. Next exact task: the backup password, the agency phone number and the choice of hosting; then a trial with `deploy/setup.sh`.

## Earlier (2027-01-01, 5 pm): find a customer by email or number

- Added to `/admin/find`: email addresses, and the numbers of orders, invoices and quotations; new fields `email`, `number`, `shortNumber` in `people` of the module contract; four phrases in three languages.
- Measured with 50,000 rows per main list on the store, salon and hotel demos: 11 to 242 ms, a search by phone is the slowest as before. Looked at on 1280 and 375 px in four languages.
- PASS: type check and the full run on the final code (195 of 195 tests, 20 of 20 demo exports, draft export of CLIENT-0023 verified). Lint: 3 old warnings. The agency website still has one FAIL (no phone number) and one WARNING (no domain).
- NOT TESTED: a person using the search at a counter; proof-reading of the new Hindi, Spanish and French words.
- Committed and pushed on the owner's yes. Next exact task: the backup password, the agency phone number and the choice of hosting.

## Earlier (2027-01-01, 4 pm): live websites in the dashboard

- Added: dashboard page `#live` (`apps/agency-dashboard/web/Live.tsx`, `/api/live`, `liveWebsites` in `packages/engine/src/live.ts`). `fetchBackup(s)` are asynchronous now.
- Tried with five fictional websites: valid certificate, certificate that ends soon, answer 503, no https, no address; two real copies over SSH from the test Ubuntu in 3 to 4 s, one server that refuses. PASS. Looked at on 1280 and 375 px.
- PASS: type check and the full run on the final code (195 of 195 tests, 20 of 20 demo exports, draft export of CLIENT-0023 verified). Lint: 3 old warnings. The agency website still has one FAIL (no phone number) and one WARNING (no domain).
- NOT TESTED: a real live website, a rented server.
- Committed and pushed on the owner's yes. Next exact task: the backup password, the agency phone number and the choice of hosting.

## Earlier (2027-01-01, 3 pm): find a customer, and years of data

- Added: `/admin/find` (`modules/customer-accounts/find.tsx`), in the menu and on the admin start page, in four languages; `people` in the module contract.
- Measured with five years of made-up data on 12 demo websites: all admin pages under 50 ms, a visitor's booking 4 to 28 ms, a database backup 2 to 4 s. PASS on this PC. The salon again in Ubuntu with a quarter of one processor and 512 MB: pages usually under 0.1 s (slowest 0.6 s, the first after the start), the search by phone 0.2 to 0.3 s, during which other visitors wait. NOT TESTED on a rented server.
- PASS: type check and the full run on the final code (194 of 194 tests, 20 of 20 demo exports, draft export of CLIENT-0023 verified). Lint: 3 old warnings. The agency website still has one FAIL (no phone number) and one WARNING (no domain).
- NOT TESTED: a person using the search at a counter; proof-reading of the new Hindi, Spanish and French words.
- Committed and pushed on the owner's yes. Next exact task: the backup password, the agency phone number and the choice of hosting.

## Earlier (2027-01-01, 1 pm): a lost PC, and a look at the live websites

- Added: `recover --from` (all projects back on a new PC), locked copies in `backup-all`, `check-live` (`packages/engine/src/live.ts`).
- Tried with the commands themselves. PASS: 10 fictional projects locked, brought back in an empty folder and equal to the originals, one of them passed the quality check; a wrong password leaves nothing behind; a second run touches nothing. `check-live` told eight local test addresses apart (well, certificate ending, expired, untrusted, moved, silent, database down, no such name).
- PASS: type check and the full run on the final code (194 of 194 tests, 20 of 20 demo exports, draft export of CLIENT-0023 verified). Lint: 3 old warnings. The agency website still has one FAIL (no phone number) and one WARNING (no domain).
- NOT TESTED: a real second PC, a real live website. Not done: a daily schedule and messages when a website goes down.
- Committed and pushed on the owner's yes. Next exact task: the owner chooses the backup password; the agency phone number and the choice of hosting.

## Earlier (2027-01-01, afternoon): the copies of live databases are locked

- Added: `packages/engine/src/lock.ts` (Node's own crypto, no new dependency), commands `backup-password` and `open-backup`; `fetch-backups` checks a copy in memory and writes only the locked file.
- Tried with the Ubuntu test server. PASS: no open database on the disk; a wrong password and a changed file are refused and write nothing; with the right password the website was restored with all 24 database rows.
- PASS: type check, the test of the lock, and the try-out above. Lint: 3 old warnings. The full run ended after the commit: 192 of 192 tests, 20 of 20 demo exports, draft export of CLIENT-0023 verified.
- NOT TESTED: a rented server, a large database. The owner has not chosen the real password yet; that is needed before the first live website.
- Committed and pushed on the owner's yes. Next exact task: the agency phone number and the choice of hosting.

## Earlier (2027-01-01, noon): database backups outside the server

- Added: commands `server` and `fetch-backups` (`packages/engine/src/server-backups.ts`), `deploy/send-backup.sh` in every package with a server, steps in `BACKUP_GUIDE.md` and `DEPLOYMENT_GUIDE.md`.
- Tried on Ubuntu in WSL over SSH. PASS: the copy is whole; the key cannot run another command, open files or sign in as root; a dead server gives FAIL, an old backup WARNING; after the test website was deleted from the server, a new one from the package and the copy had all 29 database rows, with the steps of the document.
- PASS: type check and the full run (192 of 192 tests, 20 of 20 demo exports, draft export of CLIENT-0023 verified). Lint: 3 old warnings. The agency website still has one FAIL (no phone number) and one WARNING (no domain).
- NOT TESTED: a rented server, a large database. Not done: a daily schedule on this PC, encryption of the copies (needs the owner's decision).
- Committed and pushed on the owner's yes. Next exact task: lock these copies with a password (the owner said yes); then the agency phone number and the choice of hosting.

## Latest (2027-01-01): a page for the seconds of an update

- Done: `deploy/nginx.conf` of every website with a server shows a short page while the server does not answer. Tried on Ubuntu in WSL with nginx, with two, four and one unknown language: status 503, normal pages again after the start; looked at on phone and desktop width.
- PASS: type check and the full run on the final code (191 of 191 tests, 20 of 20 demo exports, draft export of CLIENT-0023 verified). Lint: 3 old warnings. The agency website still has one FAIL (no phone number) and one WARNING (no domain).
- NOT TESTED: proof-read of the Hindi, Spanish and French words; a rented server.
- Committed and pushed on the owner's yes. Next exact task: backups outside the server; then the agency phone number and the choice of hosting.

## Latest (2026-12-31, evening): updating a running website

- Added `packages/export-engine/src/update.sh`, shipped as `deploy/update.sh`, and the steps in `DEPLOYMENT.md`.
- Tried on Ubuntu in WSL: packages made by the engine of 2026-12-06 (store) and 2026-12-07 (salon), filled with an order, a booking, owner's texts, settings and stock, then updated to today's engine. PASS: every database row unchanged (28 and 39 rows), private links, sign-in, texts, settings and stock work; back to the old version with a newer order and forward again; six kinds of broken updates (crash at start, build, database change on the copy, database change on the real data, stopped halfway, broken home page) end with the version before running. Fixed on the way: the script's own way back did not run after some failures.
- PASS: type check and the full run on the final code (191 of 191 tests, 20 of 20 demo exports, draft export of CLIENT-0023 verified). Lint: 3 old warnings. The agency website still has one FAIL (no phone number) and one WARNING (no domain).
- NOT TESTED: a rented server, updates with a large database, Docker, a power failure in the middle of the change.
- Committed and pushed on the owner's yes. Next exact task: the agency phone number and the choice of hosting.

## Latest (2026-12-31, afternoon): websites on Linux with HTTPS

- Tried on Ubuntu 24.04 with Node.js 24.24.0 and nginx (WSL on this PC, files in `D:\WSL`, outside the project): PASS for the shipped tests of three packages (agency 106 with 8 skipped, salon 148, store 173), the steps of `DEPLOYMENT.md` followed word for word (in place of the editor, the password prompt and `certbot`: a script and a test certificate), a booking, sign-in and confirmation in Chrome over HTTPS, a crash, a restart of Linux, the backup service, a restore, and a second user who cannot read the data.
- Added to every package with a server: `deploy/website.service`, `website-backup.service`, `website-backup.timer`. Fixed: 200 bookings at once took 24 s on a slow disk, now 3 s; nothing accepted was lost in 24 more kills on Windows and one on Linux.
- PASS: type check and the full run on the final code (191 of 191 tests, 20 of 20 demo exports, draft export of CLIENT-0023 verified). Lint: 3 old warnings. The agency website still has one FAIL (no phone number) and one WARNING (no domain).
- NOT TESTED: a rented server, a real domain and certificate, the timer over a real night, Docker, a real power failure.
- To remove the Linux test: `wsl --unregister UWE-Ubuntu`, then delete `D:\WSL`.
- Committed and pushed (`0b1fec8`, public `b244298`).

## Latest (2026-12-31, day): many bookings at once, killed server, backups

- Checked with the real commands (`migrate`, `serve`, `backup`, `restore`) on five demos (salon, tables, classes, rooms, store): 200 visitors at the same moment, the server killed 40 times during bookings, a backup taken during bookings and restored. PASS: nothing given twice, nothing accepted was lost, every backup whole.
- Fixed: accepted forms reach the disk before the answer; `restore` refuses while the website runs; a log line when `TRUST_PROXY` is missing.
- PASS: type check and the full run on the final code (191 of 191 tests, 20 of 20 demo exports, draft export of CLIENT-0023 verified). Lint: 3 old warnings. The agency website still has one FAIL (no phone number) and one WARNING (no domain).
- NOT TESTED: a real power failure, Linux, a real server, sending real messages.
- Committed and pushed (`679bdce`, public `fd025ca`).

## Latest (2026-12-31): shared links, plain words for staff, error pages

- Done (see CHANGELOG): pictures for shared links, activity log in words, about 150 more admin sentences in Hindi, Spanish and French, refusals shown as a page of the website, Hindi pages without a jump, corrected Hindi wording, questions in Hindi for a new customer, outdated documents corrected. CLIENT-0023 rebuilt after a backup.
- Later in the night: tablet layouts, long menus in other languages, 58 headings in Spanish and French, and a memory fault of the server under load (KNOWN_ISSUES 1a).
- PASS: type check, the full run on the final code (191 of 191 tests, 20 of 20 demo exports, draft export of CLIENT-0023 verified). Lint: 3 old warnings. The inner pages of 20 designs and the Hindi pages of 17 demos were looked at on desktop and phone, the 20 designs on a tablet width as well, and four demos in Spanish and French. A booking on the salon demo was made with the keyboard only.
- The agency website has one FAIL (no phone number) and one WARNING (no domain).
- NOT TESTED: how WhatsApp or Facebook show the link picture, real phones, other browsers, screen reader, Lighthouse, public hosting, real email, WhatsApp and payments, legal review, a proof-read of the Hindi, Spanish and French wording by a person.
- Committed and pushed (`0e35978`, public `d5e1f41`).

## Latest (2026-12-30): cancellation and refund page

- Done: page "Cancellation and refunds" for websites with bookings or a store (four languages), written from the real rules; saved booking rules reach the public pages at once; smaller headings on the legal pages.
- PASS: type check, 158 tests of the four booking modules and the store, 3 new or changed generator tests; the page opened on seven demos in every language on desktop and phone (28 views, no serious accessibility finding), and the pictures were looked at. Lint: 3 old warnings.
- Full run: 182 of 185 tests passed the first time, 20 of 20 demo exports. The three that failed were corrected and pass now: the fictional gym and shop take money and had no cancellation rules (the new page blocks that on purpose; sample rules were added to the tests), and two French sentences lacked the no-break space before a colon. The agency website still has one FAIL (no phone number) and one WARNING (no domain).
- NOT TESTED: legal review, proof-read of the Hindi, Spanish and French wording, real phones.
- Next exact task: the agency phone number and the demo pictures from the owner; the owner's own cancellation words for each customer.

## Latest (2026-12-30): admin area in Hindi

- Done: `staff-hi.ts` (about 1,320 phrases), Hindi button in the admin area, field names that were missing in Spanish and French, language buttons in their own language, a test that finds missing names.
- PASS: type check, 54 engine tests, 23 sign-in and server tests on the agency site, 575 admin pages of 12 demos opened in Hindi (no broken page, none too wide at 390 px). Lint: 3 old warnings.
- PASS: the full run, 184 of 184 tests and 20 of 20 demo exports. The agency website has one FAIL (no phone number) and one WARNING (no domain).
- NOT TESTED: a Hindi proof-read by a person, screen reader, real phones. Activity log codes and some error messages stay in English.
- Next exact task: read the result of the full run; then the agency phone number and the demo pictures from the owner.

## Latest (2026-12-30): websites open faster and do not jump

- Done: websites with a server send text compressed and do not send unchanged files again; a waiting font of the same width stops the page from jumping; gzip in the nginx example. CLIENT-0023 rebuilt.
- PASS: type check, the new tests (shown red first for the server, then green), the 23 sign-in and server tests on the agency site, 158 demo pages opened at 1280 and 390 px. Lint: 3 old warnings. Measured on the agency site with a slowed-down Chrome: second page 201 KB to 4 KB.
- PASS (finished after the commit): 182 of 182 tests, 20 of 20 demo exports, draft export of CLIENT-0023. Its quality check has one FAIL (no phone number) and one WARNING (no domain).
- Then the customer documents of websites with a server were corrected (see CHANGELOG); the document test, the engine, safety, delivery and dashboard tests and three demo packages were run again, not the full set.
- NOT TESTED: real phones, public hosting, other browsers, Lighthouse. Hindi pages can still move a little while the font loads.
- Next exact task: the agency phone number and the demo pictures from the owner.

## Latest (2026-12-30): agency website shows 21 demos

- Done: garage, bakery, tax and accounts office, and engineering works demos; no demo says "Coming soon" now. The empty strip under the large picture on phones is fixed in the professional, photography and portfolio designs. `scripts/demo.ts` can run in two halves. CLIENT-0023 rebuilt after a backup.
- PASS: type check, tests 181/181 (run in lanes), 20 fresh demo exports with 0 FAIL, template check of the three changed designs, 158 demo pages opened at 1280 and 390 px, agency draft export verified. Lint: 3 old warnings. Agency quality check: only the phone placeholder fails; warning for the missing domain.
- NOT TESTED: public hosting, real devices, other browsers, screen reader, Lighthouse, Hindi proof-reading.
- Next exact task: the agency phone number and the demo pictures from the owner.

## Latest (2026-12-30): agency website shows 17 demos

- Done: Chair House, Mirror Club and Runway Store added; readable sample content in every demo; `scripts/agency-site.ts` refuses leftover preview words. CLIENT-0023 rebuilt after a backup.
- PASS: type check; 126 demo pages opened at 1280 and 390 px (no error, broken picture or sideways scroll); all 17 demo pictures viewed; agency draft export verified. Agency quality check: only the phone placeholder fails; warning for the missing domain.
- The full test suite was not repeated: only `scripts/agency-*.ts` changed, and no test reads them. It last passed (181/181) earlier the same day on the same packages.
- NOT TESTED: public hosting, real devices, other browsers, screen reader, Lighthouse, Hindi proof-reading.
- Next exact task: the agency phone number and the salon pictures from the owner.

## Latest (2026-12-30): agency website, sample sites and enquiry emails

- Done: the sample websites on the agency site are marked `noindex`; the agency site has the messages module, so a new enquiry can be told by email. CLIENT-0023 rebuilt after a backup.
- PASS: type check, tests 181/181 (run in lanes), 20 fresh demo exports with 0 FAIL, agency draft export verified, enquiry email against a stand-in mail server. Lint: 3 old warnings. Agency quality check: only the phone placeholder fails; warning for the missing domain.
- NOT TESTED: real email, public hosting, real devices, other browsers, screen reader, Lighthouse, Hindi proof-reading.
- Next exact task: the agency phone number and the salon pictures from the owner.

## Latest (2026-12-30): quality report wording

- Done: the report lists only what a website really lacks (booking and payments), and request emails as NOT TESTED until deployment. One safety test made steady on a busy computer.
- PASS: type check, tests 180/180, 20 fresh demo exports with 0 FAIL. In the full run `tests/safety.test.ts` failed once (connection closed while the test paused); cause reproduced, fixed, and that file rerun 10/10. Lint: 3 old warnings.
- NOT TESTED: real devices, other browsers, screen reader, Lighthouse, Hindi proof-reading, public hosting, real email and payments.
- Committed locally, not pushed. Next exact task: the salon pictures and the agency phone number.

## Latest (2026-12-29): hotel and restaurant booking wording

- Done: websites that book tables or rooms online say "Book a table" / "Book a room" (header, opening, page heading, four languages); the restaurant's "This is a request" note is gone there. CLIENT-0016 and CLIENT-0017 regenerated.
- PASS: type check, tests 179/179 (run in lanes), 20 fresh demo exports with 0 FAIL, both demos looked at on five widths in English and Hindi. Lint: 3 old warnings.
- NOT TESTED: real devices, other browsers, screen reader, Lighthouse, Hindi proof-reading, public hosting.
- Committed locally, not pushed. Next exact task: the salon pictures and the agency phone number.

## Latest (2026-12-29): shop floor and barbershop designs

- Done: `boutique-runway`, `barber-chair` (booking) and `barber-story` (scroll story), with drawn stand-in art. Fictional demos: CLIENT-0024 and CLIENT-0025. Fixed: lost picture descriptions.
- PASS: type check, tests 179/179 (run in lanes), template check 27/27, 20 fresh demo exports, draft exports of the runway store and of CLIENT-0025, a real booking in both demos (English at 1280, Hindi at 390), keyboard walk. Lint: 3 old warnings.
- NOT TESTED: real devices, other browsers, screen reader, Lighthouse, Hindi proof-reading.
- Committed locally, not pushed. Next exact task: the owner reviews the demos and makes the pictures from `documentation/SALON_PHOTO_PROMPTS.md`.

## Latest (2026-12-29): restaurant, saree and professional designs

- Each has its own look. Scores by eye with sample art: restaurant 82, saree 81, professional 80; none approved.
- PASS: `npm run check` 175/175, 20 fresh demo exports, template check 24/24, keyboard walk on the three. After the last style fixes only type check, engine tests (46/46) and the template check of the two changed designs were rerun.
- NOT TESTED: screen reader, real devices, Lighthouse, Hindi proof-reading.

## Latest (2026-12-28): clinic and hotel designs

- Done: both designs rebuilt, quality report sorted by who must act, export file list fixed.
- Results: tests 175/175, lint 3 old warnings, design check 24/24, 20 fresh demo exports 0 failed, regression 20 PASS 0 FAIL 1 BLOCKED (agency module list).
- Not committed. Next exact task: the owner reviews before/after pictures in `exports/design-2026-12-28/` and says whether to commit; then supplies photographs and the phone number.

## Latest (2026-12-28): agency readiness pass

- Done: "Pause motion" on the agency home page, WhatsApp placeholder, hero button overlap fixed, screen-width review, enquiry limit checks, six designs scored (none reached 85).
- Results: type check PASS, lint 3 old warnings, tests 174/174, design check 24 templates 555 checks, agency draft export verified. Quality control: only the phone placeholder fails.
- Not committed, not pushed, not deployed. Next exact task: the owner reviews the changes and says whether to commit; then gives the phone number.

## Latest (2026-12-24)

Safety fixes (committed locally, not pushed): `npm run check` 173/173, 20 demo draft exports, 0 failed, regression 20 PASS / 0 FAIL / 1 BLOCKED. Before them:

`npm run check` 163/163, design check 24/24, regression 20 PASS / 0 FAIL / 1 BLOCKED (agency module list). Real phone, Lighthouse, real payment or mail accounts and public hosting: NOT TESTED.

**2026-12-23, agency website:** built as project from `scripts/agency-site.ts` (guide: `documentation/AGENCY_WEBSITE.md`). Waiting for the owner's details and review; not approved, not deployed.

**Milestones reached:**
1. Static workflow: create project → industry → template → details → generate → preview → quality check → human approval → independent export → clean-folder verification → ZIP.
2. Phase 3 foundation: the same workflow for **dynamic websites** with database and migrations, secure owner sign-in, public enquiry form, admin list of enquiries and basic content editing.

3. First profession pack, **clinic**: appointment page for nine healthcare industries, doctor details, and on dynamic websites appointment requests that staff confirm.

4. Further profession packs: **salon**, **fitness**, and **food** (`dining` for restaurants and cafes, `food-orders` for bakeries, sweet shops, caterers and cloud kitchens) with table and order requests, food marks and menu editing; and **education** (schools, colleges, coaching institutes, tutors, training centres) with batches and admission enquiries; and **hotel and travel** (`stay` for hotels, resorts and guest houses, `tours` for travel agencies, `taxi` for taxi and car rental) with rooms, packages or cars and booking, trip or ride requests; and **property** (`property` for real estate agencies and builders, `projects` for construction companies) with a list that can be narrowed, a page for each entry and site visit requests; and **retail** (nine kinds of shop) with a product catalogue that can be narrowed, a page for each product and product enquiries; and **professional** (ten professional trades) with consultation requests and the documents to keep ready for each service; and **trades and transport** (`trades` for electricians, plumbers, cleaning and repair services, `logistics` for logistics companies) with service or pick-up requests that carry the address, the areas served and the status of each job for staff; and **creative and events** (`events` for photographers, videographers and event planners, `portfolio` for artists and personal portfolios) with a page for each piece of work and date or project enquiries.

5. **Appointment booking, stage 1** (module `appointment-booking`): on dynamic clinic, salon and fitness websites with working times entered, a visitor chooses a service, a day and a free time and gets a private link to see or cancel it; staff confirm, move, complete or cancel, add telephone bookings and see a day and week calendar; the owner sets working times, breaks, leave, holidays, service lengths and rules. One time can be given to only one booking. No payment.

6. **Appointment booking, stage 2** (new module `notifications`, "Messages"): booking messages (received, confirmed, moved, cancelled, reminder; and for the business a new booking and a visitor's cancellation) by **email** (the business's own SMTP account, set in the server's `.env`), by **WhatsApp by hand** (free list with ready text and an Open WhatsApp button) or by **automatic WhatsApp** (Meta's official service with the business's own account and approved templates). The owner chooses per message; the visitor must give an email or tick WhatsApp. A queue with retries means a mail or WhatsApp problem never loses a booking. Real sending is NOT TESTED (see below).

7. **Appointment booking, stage 3** (new module `payments`, "Payments"): a service can ask for an advance (fixed rupees, or a percentage of a price the business enters). The visitor pays on Razorpay's own page (a payment link of the customer's own Razorpay account; no card or bank detail touches the website), the time is held while paying (default 20 minutes, 15 to 60 chosen by the business), the booking is confirmed only when the server itself asks Razorpay and is told it was paid, and an unpaid hold is released. Staff get a **Payments** screen with a "Needs a decision" list; refunds are made by hand in Razorpay and recorded there. New messages: payment due and advance paid. Real Razorpay is NOT TESTED (see below).

8. **Booking stage 4a: class seats** (new module `class-seats`): a gym with a class timetable and classes entered by the owner shows a **Book a seat** button; a visitor chooses a day, a class and how many seats and gets a private link. Seats are counted by the statement that writes the booking, so a class is never sold beyond its seats. Advance per seat through the `payments` module, messages through `notifications`; staff get a day register ("N of M seats taken"), phone bookings, move and cancel, and the owner edits classes, seats, prices and holidays. Only the fitness pack for now. Real Razorpay, email and WhatsApp are NOT TESTED (see below).

9. **Booking stage 4b: restaurant tables** (new module `table-bookings`): a restaurant with the table request and tables entered by the owner shows a **Book a table** button; a visitor says how many guests, chooses a day and a time, and gets the smallest free table that holds the party, kept for a stay (default 90 minutes), with a private link. A table is taken by the statement that writes the booking, so it can never be held by two parties at once. Advance for the booking or for each guest (from a number of guests on) through the `payments` module, messages through `notifications`; staff get a plan of each day, phone bookings, move and cancel, and the owner edits tables, booking times, closed days and rules. Only the dining pack. Real Razorpay, email and WhatsApp are NOT TESTED (see below).
10. **Booking stage 4c: hotel rooms** (new module `room-bookings`): a hotel with the stay request and rooms entered by the owner shows a **Book a room** button; a visitor chooses check-in, check-out and guests, sees the kinds of room that hold the party and are free on every night (with the price when the owner entered one), and gets a private link. A room is kept for the nights and taken by the statement that writes the booking, so it can never be held by two stays on the same night (stays may follow each other on the same day). Advance as a fixed amount or a percentage of the whole stay through `payments`, messages through `notifications`; staff get rooms by day (arrivals, guests staying, departures, free rooms), phone bookings, move and cancel, and the owner edits rooms, prices, closed nights and rules. Stay pack only. Real Razorpay, email and WhatsApp are NOT TESTED (see below).
11. **Online store** (new module `online-store`): a shop in the retail pack with prices entered by the owner for products of its catalogue gets an **Add to cart** form on each product page. The visitor sees a cart, gives name, phone, address and pin code, chooses to pay online (the whole amount on Razorpay's own page through `payments`), on delivery or at the shop, and gets a private order page with status and tracking. Prices and delivery are read only from the shop's setup; pieces in stock are taken by one statement that succeeds only when enough are left and are given back exactly once; a sold-out product says so. Messages through `notifications`. Staff get **Orders** (pack, send with courier and tracking number, delivered, cancel, return, note), **Stock** and **Store setup** (prices, delivery charge, free delivery from an amount, ways to pay, the shop's words on delivery and returns). Retail pack only. Not built: GST invoices, coupons, courier booking, customer accounts. Real Razorpay, email and WhatsApp are NOT TESTED (see below).
12. **Online store, stage 2: choices with their own price and count**: a size or a colour (the product's choices) can cost its own price and have its own count in the shop. A choice with a count is taken from it; the others share the product's count. The product page shows "from" the lowest price when choices differ, each choice with its price, and a choice with no pieces left cannot be chosen. A choice is one choice in every language of the website (kept as the first language names it), so "Red" and "लाल" share one price and one count. Staff set prices under Store setup and counts under Stock; `input.json` takes `choices`. The dashboard wizard takes them since 2026-12-07 (box 11). Real Razorpay, email and WhatsApp are NOT TESTED (see below).
13. **Online store, stage 3: discount codes**: the owner can give codes under Store setup (a percent, 1 to 90, or whole rupees off the goods, with a smallest order, a limit on what a percent takes off, first and last day, a number of orders allowed in all, and one order for each phone number). The visitor types a code in the cart; the cart, checkout, order page, staff order page and messages show the discount, and free delivery is judged on the goods after the discount. The customer always pays at least one rupee. A use is counted by one statement that succeeds only while uses are left (six buyers for the last use leave one order) and is given back, with the phone number, when the order is cancelled or expires unpaid, so it returns exactly once; a late online payment counts it again. A code can be tried only 30 times an hour from one address. `input.json` takes `coupons`; the demo CLIENT-0018 has the sample code WELCOME10 (10 percent off orders of 500 rupees or more, at most 200 rupees). In the dashboard wizard (box 11) choices and codes are typed as lines of text. Real Razorpay, email and WhatsApp are NOT TESTED (see below).
14. **International websites** (2026-12-07): each website has its own currency and country (wizard boxes, `input.json` `currency` and `country`); money is written for that country; the online store takes prices, delivery and discounts with cents; checkout asks for the postal code of the country; online payment is offered only in the payment account's currency (Razorpay is still the only gateway); the language list is open (any two-letter code; the website's own buttons and messages exist in English and Hindi only and show English for other languages; right-to-left languages get the page direction, layout not checked). New demo CLIENT-0019 (gift shop in the United States, English and Spanish). See KNOWN_ISSUES 1za.

## 2026-12-23: agency readiness

Agency website and first back-office steps built locally, not deployed. Status and blockers: `documentation/AGENCY_OPERATIONS_READINESS.md`, `documentation/REMAINING_RELEASE_BLOCKERS.md`.

## Verified on this PC (Windows 11, Node 26.14.0)
| What | Result |
|---|---|
| After online store stage 3 (discount codes): type check, lint, `npm run check` tests (117 in 4 files, run one at a time, 919 s; run after the last change) | PASS |
| Discount codes: shipped module tests on a generated shop website (rules of codes, days, smallest order, limits, never the whole bill; cart apply/remove/unknown; the order keeps code and discount; free delivery judged after the discount; **six buyers for the last use leave one order**; one order per phone number; cancel and expiry give the use back once; online payment asks for the discounted total and a late payment keeps the code; staff order page; the owner's screen saves, refuses wrong numbers and removes codes) | PASS |
| All 19 templates (run before the last change, which touched only the staff screens) and the demo (17 exports, CLIENT-0018 with WELCOME10, quality check in a real browser) | PASS: 0 FAIL, 0 WARNING |
| Browser walk of CLIENT-0018 (preview): Hindi cart at phone width (wrong code shows the message; WELCOME10 shows −₹60 and the delivery line), checkout totals (₹590 on delivery, ₹540 collecting), order page with the discount; staff Store setup coupon cards at desktop and phone width (no sideways scrolling) | PASS |
| Real Razorpay, email and WhatsApp for orders; Hindi proof-reading | **NOT TESTED** |
| International changes: type check, lint, new engine tests (money and postal codes, any language, texts in the chosen order) and new store tests on a dollar/US website (cents, ZIP code, discount with cents, setup screen) | PASS (store and engine tests run alone) |
| International changes: full `npx vitest run` (4 files, 120 tests) and the demo (18 exports including CLIENT-0019, a US shop in dollars with Spanish) | PASS — no FAIL; CLIENT-0019 kept 2 WARNINGs then (Spanish not written yet); Spanish added afterwards, see the next row |
| Spanish: buttons and messages (`i18n-es.ts`), template and pack phrases (`phrases.ts`); full `npx vitest run` (4 files, 122 tests) and the demo (18 exports); CLIENT-0019 now has no WARNING and was read in Spanish in the browser (home, products, cart) | PASS — wording written by Claude, NOT proof-read by a native speaker (NOT TESTED); staff screens and owner messages have no Spanish (NOT APPLICABLE until built) |
| French: buttons and messages (`i18n-fr.ts`), template and pack phrases (`PHRASES.fr`); new demo CLIENT-0020 (shop in France, French first); full `npx vitest run` (4 files, 125 tests) and the demo (19 exports, no FAIL, no WARNING); French pages read in the browser (home, products, cart) | PASS — wording written by Claude, NOT proof-read by a native speaker (NOT TESTED); staff screens and owner messages have no French (NOT APPLICABLE until built; staff screens were added next, see the following row) |
| Staff (admin) screens in Spanish and French: phrase tables `staff-es.ts` and `staff-fr.ts` (833 phrases), `translateStaff`, language switcher and `/admin/language` route, `STAFF_LANGUAGE` setting; tests for translation, phrase parity and the route; module tests with a coverage probe on the 20 demo websites | PASS: full `npx vitest run` 127 tests (4 files); module tests on the demo websites (all passed with Spanish probe on CLIENT-0001 to 0020); demo 19 exports, and after a fix to the automatic checks (they now ask for English admin pages) CLIENT-0020 browser flow and server smoke test PASS. WARNING: wording written by Claude, not proof-read by a native speaker (NOT TESTED); the language switcher's look in a real browser is NOT TESTED; owner messages (email, WhatsApp) stay English/Hindi (NOT APPLICABLE) |
| Demos with newer modules (membership on CLIENT-0005, 30 seats on CLIENT-0007, quotations on CLIENT-0011) | PASS: 20 draft ZIPs exported again and verified; regression 20 PASS, 0 FAIL, 0 BLOCKED. NOT TESTED: the new screens of these three demos in a browser |
| Quotations module (staff write, issue, print; accepted one becomes a draft invoice) | PASS: full run 157 of 157, including the module tests and a generated website through quality check, clean-folder tests and delivery. Seen in a browser (Spanish, print page, phone-size form). NOT TESTED: French screens in a browser, wording by a native speaker, any real sending (none exists), demos do not use it |
| Membership module (staff list of members, ends soon or expired, renew, pause, search; staff only) | PASS: full run 155 of 155, including the module tests and a generated website through quality check, clean-folder tests and delivery. Seen in a browser (Spanish, phone-size edit form). NOT TESTED: French screens in a browser, Spanish and French wording by a native speaker, any real reminder sending (none exists), demos do not use it |
| Batch seats (a batch with a limit cannot be admitted beyond it; staff see seats taken) | PASS: full run 153 of 153, including the shipped module test with 2 seats (third admission refused, a closed student frees a seat). Seen in a browser (batch card, refusal, Spanish list, phone-size admin list). NOT TESTED: the public batch card on a phone, Spanish and French wording by a native speaker; the 20 demos were not re-exported and have no seat limits |
| Reviews module (visitors write, staff approve, only approved shown) | PASS: full run 153 of 153, including module tests and a generated website with reviews through quality check, clean-folder tests and server smoke test. Seen in a browser on desktop (write, approve, Hindi page, Spanish admin). Phone size (390 px): no sideways scroll, taps 44 px or more. NOT TESTED: Spanish and French wording by a native speaker; demos do not use it |
| Service list narrowed by the business's own headings (6+ services, 2+ headings) | PASS: full run 151 of 151, `template-check` all templates, seen in a browser on desktop (6 → 2 → 6). NOT TESTED on a phone; demos not re-exported (none has 6+ services under 2 headings) |
| Quick contact bar on phones (Call, WhatsApp, Map) and photo viewer in galleries | PASS: full run 150 of 150, `template-check` 21 of 21, seen in a browser on a phone and on desktop (photographer demo). Regression check 19 covers the bar and the viewer (20 PASS); Map button seen on a phone only on a changed copy of a demo. All 20 demo ZIPs re-exported with it: regression 20 PASS |
| Owner edits the words on the pages (Admin → Content → Words on the pages) | PASS: engine and module tests (149 of 149 in the full run); seen on CLIENT-0022 in a browser (Spanish admin, English page changed, Hindi unchanged). NOT TESTED: 375 px phone, very long pages |
| Regression of the 20 demo websites (`npm run regression`, 18 checks plus 6 profession flows, own result per website, from the delivered ZIPs) | PASS: 20 of 20 on 2026-12-20, 0 FAIL, 0 BLOCKED; negative control seen to FAIL. NOT TESTED: real payments, email, WhatsApp, HTTPS, screen readers, load; the profession flows are clicked in a browser on desktop, on a 390 px phone and in the second language, and also run over HTTP |
| Paper design `paper-studio` for agencies | PASS: template check 23 pass, 0 warning, 0 fail; engine test; desktop and mobile seen on CLIENT-0022. NOT TESTED: with real pictures and real text, Hindi proof-read |
| Custom-forms module (questions of the business's own, a page for each form, checked answers, staff list, CSV, notice, clean-up) | PASS: 5 answer-checking tests, 8 module tests, 3 engine tests. real browser pass on the electrician demo (desktop, phone, Hindi, errors, admin, CSV): PASS. NOT TESTED: dashboard wizard (not built), proof-reading of es/fr |
| Backend hardening, bucket 1: staff accounts, activity log, password reset by email, two-step sign-in (TOTP), privacy page, clean-up of old requests, new-request emails | PASS: module tests of the generated default dynamic website (staff 7, reset 7, retention 4, totp 3, two-step 9, new-requests 3) and the engine test for the privacy page. NOT TESTED: real mail and WhatsApp, a real authenticator app, a real browser pass, HTTPS server |
| Invoicing module (draft, issue with a running number, lock, print or PDF, paid or cancelled, settings with the owner's own tax number) | PASS: 16 module tests + 1 engine test (on a generated website with the module), full vitest 143 tests, demo 20 exports all YES with no FAIL/WARNING (the accounting-office demo ships and runs the invoicing tests), forms, list and printout looked at in a real browser on a local preview, desktop and mobile. Invoices from online-store orders, tax-inside prices and discount lines: PASS (6 module tests + engine test on a store website with invoicing; full vitest 144 tests; demo 20 exports YES, the saree-store demo runs them), NOT TESTED in a real browser (only the module tests). NOT TESTED: an automatic browser flow in the quality check; real print to PDF; what an accountant needs to see on an invoice in any country; invoices from shop orders (not built) |
| Packs for the nine professions that had none (business, organisation, pharmacy, supply): page, button and server module for each; quality check (corporate, NGO, pharmacy, manufacturer) in a real browser and shipped server tests | PASS: full vitest 142 tests (13 new; one old expectation changed because a general business now also gets the meeting-request module), demo 20 exports all YES, no FAIL/WARNING; NOT TESTED: looked at by eye, real customer wording |
| Stripe as a second payment service (`PAYMENT_GATEWAY=stripe`, Checkout page, signed notices, no new dependency) | PASS: full `npx vitest run` 129 tests (4 files; one list of allowed signed routes needed the new Stripe address and was updated); 11 Stripe booking tests + settings test against a stand-in of Stripe, and the 19 Razorpay payment tests, all pass; demo 20 exports, all YES, no FAIL/WARNING. NOT TESTED: real Stripe (needs the business's own account; test keys are free), online-store orders, class seats, tables and rooms paid through Stripe (same payer calls, tested with Razorpay only), refunds |
| New travel design Voyage (`voyage-trails`), first trial of the ui-ux-pro-max plugin | PASS: `template-check` 23 pass, 0 warning; desktop and mobile previews looked at; engine tests (38) and the new dynamic test pass. Owner chose Voyage over a plain version (2026-12-15); demo CLIENT-0021 (travel agency, Voyage): full demo run 20 exports, all YES, no FAIL/WARNING; home, packages and trip form read in the browser. NOT TESTED: real photos (previews use abstract art) |
| Messages to the business and WhatsApp template wording in Spanish and French (`notifications/owner.ts`, 920 phrases in all); test for the business notice in French, template wording and phrase parity | PASS: full `npx vitest run` 128 tests (4 files); demo 19 exports, all "Automated delivery readiness: YES", no FAIL, no WARNING; module tests on CLIENT-0014, 0018, 0019, 0020 all passed. NOT TESTED: real email and WhatsApp sending, native proof-reading of the wording |
| Another payment gateway, translations of the website's buttons and messages, right-to-left layout, tax invoices by country, cents in the booking modules | **NOT TESTED** / not built |
| After the wizard boxes: type check, lint, `npm run check` tests (118 in 4 files, run one at a time, 948 s) and the demo (17 exports; CLIENT-0018 back to its own input) | PASS |
| Wizard boxes for choices and discount codes: parsing, round trip, refusals (engine tests); in the real dashboard, project CLIENT-0018 opened with its choices and code in the boxes, a second code added and saved, and `input.json` kept the choices and held both codes | PASS |
| After online store stage 2 (choices): type check, lint, `npm run check` tests (117 in 4 files, run one at a time, 931 s; run after the last change) | PASS |
| Online store choices: shipped module tests on a generated shop website (a choice means one thing in two languages; a choice with its own price and count; **six buyers for the last piece of one colour leave exactly one order**; a cancelled order gives pieces back to the count they came from, once, even if the staff stopped counting meanwhile; product page "from" price, price per choice, a sold-out choice that cannot be chosen, every choice sold out; stock screen and setup screen with a box for each choice) | PASS (fake servers only) |
| All 19 templates after stage 2 | PASS: 0 FAIL, 0 WARNING (`boutique-saree`, `estate-prime` and `lens-portfolio` 23 checks, the others 22) |
| `npm run demo`: seventeen fictional draft exports verified; CLIENT-0018 now has a red saree at a higher price with its own count, a sold-out green and a blue that shares the saree's count. The demo now brings a project it made earlier up to date (before, an old demo project kept its old input) | PASS, delivery readiness YES (still needs human approval) |
| Browser walk of CLIENT-0018 (preview): Hindi product page at phone width with the choices and prices ("₹500 से", red ₹600, green sold out and not choosable), cart with the red one at ₹600, staff Stock screen with a box for each choice | PASS (looked at by eye; the staff Store setup screen with choice prices was checked by tests only) |
| Real Razorpay, email and WhatsApp for orders; Hindi proof-reading | **NOT TESTED** |
| After the online store: type check, lint, `npm run check` tests (117 in 4 files, run one at a time, 980 s; run after the last change) | PASS |
| All 19 templates after the online store (the catalogue section got the Add to cart form and styles) | PASS: 0 FAIL, 0 WARNING (`boutique-saree`, `estate-prime` and `lens-portfolio` 23 checks, the others 22) |
| `npm run demo`: seventeen fictional draft exports verified; CLIENT-0018 (saree shop that sells online) is new; its smoke test puts a product in the cart, places a cash on delivery order and opens the private page and the staff list, before and after a restart (run before three small changes: the page titles, the Hindi product name on the order page and the quality report's cart line, which the full tests then covered) | PASS, delivery readiness YES (still needs human approval) |
| Online store: shipped module tests on a generated shop website (rules, adding and refusing products, cart, checkout checks and limits, **simultaneous orders for the last pieces never sell more than are in stock**, cancel and return give pieces back once, sold-out display, staff orders, stock and setup with conflict checks, permissions, online payment with a fake Razorpay: held pieces, paid, forged browser claims, unpaid release, late payment, unreachable payment service) | PASS (fake servers only; the first run had 3 FAIL, all in my own test or QC selector wording: a missing product in a helper, a wrong expectation about the courier field, and a quality check selector that matched two buttons; all fixed and the run repeated) |
| Online store in the engine: wizard box text, generation (module only for a retail website with prices for catalogue products; ignored on static websites and other packs), refusals of nonsense prices; quality check with the visitor and staff flows in a real browser; draft export verified | PASS |
| Browser walk of CLIENT-0018 (preview): product page with Add to cart, cart, checkout, private order page, staff orders list and one order; Hindi pages at phone width (375 px, no sideways scroll) | PASS (looked at by eye; the staff Stock and Store setup screens were checked by the quality check only). Two small faults found and fixed: the page title repeated the shop name, and the order page showed the product name in English on a Hindi order |
| **Real Razorpay (even test mode), real email and real WhatsApp for orders; refunds; Hindi proof-reading of the new wording; the dashboard wizard box 11 in a browser; a store with hundreds of products and real traffic** | **NOT TESTED** (fake servers only; the wizard box is covered by an automated test of its text) |
| After booking stage 4c (hotel rooms): type check, lint, `npm run check` tests (112 in 4 files, run one at a time, 926 s; run after the last wording change) | PASS |
| All 19 templates after booking stage 4c (the stay request section changed; the stay template checked once more after the last wording change) | PASS: 0 FAIL, 0 WARNING (`boutique-saree`, `estate-prime` and `lens-portfolio` 23 checks, the others 22) |
| `npm run demo`: sixteen fictional draft exports verified; CLIENT-0017 (hotel with room bookings) is new; its smoke test books a room and checks it, before and after a restart (run before the last wording change; the quality check of the same flow was re-run in the full tests) | PASS, delivery readiness YES (still needs human approval) |
| Room bookings: shipped module tests on a generated hotel website (rules, closed nights, kinds and counts, back-to-back and overlapping stays, **ten parties asking for the two rooms of a kind at once leave exactly two**, notice, approval mode, cancel rule, phone limit, staff register, add, move and restore, permissions, owner setup with conflict check, advance as an amount or a percentage with a fake Razorpay) | PASS (fake servers only) |
| Room bookings in the engine: wizard box text, generation (module only for a stay website with a stay request and rooms; ignored on static websites and other packs), refusals; quality check with the visitor and staff flows in a real browser; draft export verified | PASS |
| Browser walk of CLIENT-0017 (preview, before the last wording change): Book a room button, dates and guests, room cards, booking, private page, Hindi page at phone width (375 px, no sideways scroll), staff list, rooms by day, Room setup | PASS (desktop and phone checked by eye; the staff pages on a phone were checked by the quality check only) |
| Real Razorpay (even test mode), real email and real WhatsApp for rooms | NOT TESTED |
| After booking stage 4b (restaurant tables): type check, lint, `npm run check` tests (106, run one at a time, 792 s; the table bookings tests were run once more after a last wording change) | PASS |
| All 19 templates after booking stage 4b (the table request section changed) | PASS: 0 FAIL, 0 WARNING (`boutique-saree`, `estate-prime` and `lens-portfolio` 23 checks, the others 22) |
| `npm run demo`: fifteen fictional draft exports verified; CLIENT-0016 (restaurant with table bookings) is new; its smoke test books a table and checks it, before and after a restart | PASS, delivery readiness YES (still needs human approval) |
| Table bookings: shipped module tests on a generated restaurant website (times by weekday and step, closed days, smallest free table, back-to-back and overlapping stays, **ten parties asking for the four tables at once leave exactly four; six for the one long table leave one**, notice, approval mode, cancel rule, phone limit, staff plan, add, move and restore, permissions, owner setup with conflict check and unchanged-save check, out-of-place notice, advance per booking and per guest with a fake Razorpay: held table, paid, forged browser claims, unpaid release, late payment, cancel before paying, unreachable payment service) | PASS (first run had 4 FAIL: a food-requests test still expected the table form, a move expectation of mine, an expired test session, and an unchanged setup that was saved again because booking times were ordered differently; all fixed and the run repeated) |
| Table bookings in the engine: wizard box text, generation (module only for a dining website with a table request and tables; ignored on static websites and other packs), refusals; quality check with the visitor and staff flows in a real browser; draft export verified | PASS |
| Browser walk of CLIENT-0016 (preview): Book a table button, free times, booking, private page, Hindi page at phone width (375 px, no sideways scroll), staff plan of the day, Table setup | PASS (desktop and phone checked by eye; the staff pages on a phone were checked by the quality check only) |
| After booking stage 4a (class seats): type check, lint, `npm run check` tests (100, run one at a time at low priority, 722 s) | PASS |
| All 19 templates after booking stage 4a (the timetable section changed) | PASS: 0 FAIL, 0 WARNING (`boutique-saree`, `estate-prime` and `lens-portfolio` 23 checks, the others 22) |
| `npm run demo`: fourteen fictional draft exports verified; CLIENT-0015 (gym with class seats) is new; its smoke test books a seat and checks it, before and after a restart | PASS, delivery readiness YES (still needs human approval) |
| Class seats: 25 shipped module tests on a generated gym website (weekly and one-day classes, holidays, **eight visitors asking for the last three seats at once leave exactly three booked**, limits, approval mode, cancel rule, phone limit, staff register, add, move and restore, permissions, owner setup with conflict check, advance per seat with a fake Razorpay: held seats, paid, forged browser claims, unpaid release, late payment, cancel before paying, unreachable payment service) | PASS |
| Class seats in the engine: wizard box text, generation (module only for a fitness website with a timetable and classes; ignored on a static website), refusals; quality check with the visitor and staff flows in a real browser; draft export verified (5 tests); booking and payments tests still pass after their test files moved (6 tests) | PASS |
| Class seats in a real browser, temporary data: Book a seat button on the timetable, day list and class cards, form refused by the browser without a class and with too many seats, booking of two seats, private link page, staff list, day register ("2 of 12 seats taken"), booking page, add screen and Class times setup; desktop, and 375 px in Hindi (screenshots viewed) | looked at; nothing wider than the screen; no fault found. The header button of a gym still says "Request appointment" (the appointment request module remains) |
| **Real Razorpay, email and WhatsApp for class seats; the "Needs a decision" and payment-due screens for seats in a browser; a clinic or salon with seats (only the fitness pack offers them); Hindi proof-reading of the new wording; dashboard wizard box 8 in a browser** | **NOT TESTED** (fake servers only; the wizard box is covered by an automated test of its text) |
| After booking stage 3 (advance payment): type check, lint | PASS |
| Tests (94, run one at a time at low priority): first full run 92 PASS, 2 FAIL (a test file held a fake live key that the export's secret scan took for a real one: fixed; and one `npm audit` that had no internet answer). The six "passes the quality check and works alone" tests, including both, were then run again | PASS (6 of 6). The whole suite was not run a second time after the fix |
| All 19 templates after booking stage 3 | PASS: 0 FAIL, 0 WARNING |
| `npm run demo`: thirteen fictional draft exports verified; CLIENT-0014 (salon with booking) now also has the Payments module; its first run failed on the secret scan above, the second passed. Smoke test checks the payments screen says "Not set up" and the webhook answers 404 without an account | PASS |
| Salon with booking, messages and payments (CLIENT-0014), fictional, dynamic: quality check including the Payments screen in a real browser (desktop and phone; screenshot viewed) | 27 PASS, 0 FAIL, 0 WARNING, 4 NOT TESTED, 3 NOT APPLICABLE; draft export verified (`npm ci`, type check, build, migrations, tests, server smoke test, audit 0 vulnerabilities) |
| Payments: 19 shipped module tests with a fake Razorpay server (no advance books free, held time and link, paid return, forged browser claims, webhook signature, repeat and size, polling without a webhook, crash recovery, release of an unpaid hold, late payment, cancel before paying, staff cannot confirm a held booking, amount mismatch, no secret in errors, percent amount, permissions, setup, no-account website, unsafe settings); 90 module tests together on a generated salon website | PASS |
| Advance payment in a real browser against a fake Razorpay page (temporary data): ₹300 advance (20% of ₹1500), held-time page with Pay now, return, "Advance paid", Payments and booking screens; Hindi visitor page and Payments and setup screens at 375 px (screenshots viewed) | looked at; nothing wider than the screen. Faults found and fixed: wrong Hindi wording, unstyled "paid" badge, cramped setup form. The "Needs a decision" screen with data and the payment-due email were not looked at in a browser (tests cover them) |
| **Real Razorpay (test or live), Razorpay's real fetch and cancel paths, webhook fields and partial refunds, a real payment and refund, Razorpay's fees in practice, public HTTPS hosting, Hindi proof-reading of the new wording** | **NOT TESTED** (no account created, nothing bought or connected) |
| After booking stage 2 (messages): type check, lint, `npm run check` tests (92, run one at a time at low priority) | PASS |
| All 19 templates after booking stage 2 | PASS: 0 FAIL, 0 WARNING |
| `npm run demo`: thirteen fictional draft exports verified, CLIENT-0014 (salon with booking) now also has the Messages module; its smoke test includes a WhatsApp message waiting for the booking, before and after a restart | PASS |
| Salon with booking and messages (CLIENT-0014), fictional, dynamic: quality check including the Messages and Message settings screens in a real browser (desktop and phone) | 27 PASS, 0 FAIL, 0 WARNING, 4 NOT TESTED, 3 NOT APPLICABLE; draft export verified (`npm ci`, type check, build, migrations, tests, server smoke test, audit 0 vulnerabilities) |
| Messages: 13 shipped module tests with a fake mail server and a fake WhatsApp server (by-hand list, consent, replacing older messages, email content and private link, retries and failure, per-address limit, reminders once, settings and test email, permissions, automatic WhatsApp template and values, token never kept, unsafe settings refused, header injection); run together with booking's tests on a generated salon website and on a Hindi-first clinic website | PASS (32 passed, 0 failed on each) |
| Own SMTP client against a local test server with a temporary certificate (implicit TLS, STARTTLS, data injected after STARTTLS refused, untrusted certificate refused) | PASS (temporary certificate deleted afterwards) |
| Messages screens in a real browser with a fake mail server: Hindi phone booking form, owner confirms, Messages and Message settings (desktop and 375 px), test email, private link from an email opens | looked at (screenshots viewed); nothing wider than the screen; two faults found and fixed (booking link missing from old log lines, Hindi wording of the business WhatsApp templates) |
| **Real email through a real mail provider; real WhatsApp through a real Meta account, template approval, delivery receipts, Meta's price; public HTTPS hosting; Hindi proof-reading of the new wording** | **NOT TESTED** (no real account was used; nothing was bought) |
| After appointment booking stage 1: type check, lint, 92 tests (run one at a time at low priority) | PASS |
| All 19 templates after appointment booking | PASS: 0 FAIL, 0 WARNING |
| `npm run demo`: thirteen fictional draft exports verified, CLIENT-0014 is the salon with booking (smoke test includes a booking, before and after a restart) | PASS |
| After two last corrections (a booking line in the quality report, holiday fields on a phone): type check, lint, the six tests named "passes the quality check and works alone", then CLIENT-0014 generated, checked (27 PASS, 0 FAIL, 0 WARNING, 4 NOT TESTED, 3 NOT APPLICABLE) and draft-exported again; the phone screenshot viewed. The full test run was not repeated | PASS |
| Booking: double booking (second attempt refused; eight attempts at once give exactly one booking), free times, notice, breaks, holidays, buffers, limits, private link, cancel rule, staff and owner screens: 19 shipped module tests on a generated website | PASS |
| Booking: salon and gym websites generated with working times pass their shipped server tests; salon quality check including the visitor and staff flows; draft export verified (automated tests, temporary data) | PASS |
| Booking in a real browser, temporary data: desktop English and 375 px Hindi visitor, staff screens on desktop and phone (screenshots viewed) | looked at; no HTTP errors, nothing wider than the screen. The quality check had earlier found the working-times screen 16 px too wide on a phone; fixed |
| Dashboard booking boxes (temporary build and data): hidden for a static website, typed lines saved and shown again, generation gives the booking module | PASS |
| Booking on a clinic website: full quality check, export and browser walk | NOT TESTED (shipped module tests ran on a salon and a gym) |
| Booking in a time zone with daylight saving time; Hindi proof-reading of booking pages | NOT TESTED |
| After the events and portfolio packs: `npm run check` (type check, lint, 84 tests) | PASS |
| All 19 templates after the events and portfolio packs | PASS: 0 FAIL, 0 WARNING (`boutique-saree`, `estate-prime` and `lens-portfolio` 23 checks including the list filter, the others 22) |
| `npm run demo`: twelve fictional draft exports verified, CLIENT-0013 is the photographer (smoke test includes a date enquiry, before and after a restart) | PASS |
| Photographer (`lens-portfolio`), fictional, dynamic, English + Hindi: quality check | 28 PASS, 0 FAIL, 0 WARNING, 4 NOT TESTED, 3 NOT APPLICABLE; draft export verified |
| Real browser, temporary data: work list narrowed (4 pieces, 2 weddings); link from a piece to the enquiry; Hindi phone enquiry with a last day before the first refused and then sent; staff hold the days and keep a note; a second enquiry for that day is shown the first; owner adds a piece of work with a video link and it gets its own page | PASS |
| Work pages, enquiry page and admin screens: desktop, 375 px phone, Hindi, static artist on `business-modern` (screenshots viewed) | looked at; no fault found. The only failed response was the deliberately wrong enquiry |
| Project enquiry (`portfolio` pack) on a dynamic website in a real browser | NOT TESTED (shipped server tests on a personal portfolio website; static artist pages only) |
| Videographer, event planner, artist and personal portfolio websites: full quality check and export | NOT TESTED (shipped server tests on videographer and personal portfolio websites, automated page tests on artist and event planner) |
| Dashboard "Work or projects" box in a browser | NOT TESTED (box text and CSV covered by an automated test) |
| After the trades and logistics packs: `npm run check` (type check, lint, 77 tests) | PASS |
| All 19 templates after the trades and logistics packs | PASS: 0 FAIL, 0 WARNING (`boutique-saree` and `estate-prime` 23 checks, the others 22) |
| `npm run demo`: eleven fictional draft exports verified, CLIENT-0012 is the electrician (smoke test includes a service request, before and after a restart) | PASS |
| Electrician (`fix-pro`), fictional, dynamic, English + Hindi: quality check | 27 PASS, 0 FAIL, 0 WARNING, 4 NOT TESTED, 3 NOT APPLICABLE; draft export verified |
| Real browser, temporary data: Hindi phone request with a past date refused and then sent; staff fix a day and a person and mark the work started; owner adds an area, it appears on the website, a visitor chooses it and the office list filtered by it shows the request | PASS |
| Request pages and admin screens: desktop, 375 px phone, Hindi, static logistics (`business-modern`) (screenshots viewed) | looked at; two same-coloured bands next to each other on the home page fixed. One 404 message appeared once on the sign-in page and did not repeat; `/favicon.ico` is the only address found missing |
| Logistics, plumber, cleaning and repair websites: full quality check and export | NOT TESTED (shipped server tests on a logistics website, static logistics and plumber pages only) |
| Dashboard "Areas served" box in a browser | NOT TESTED (box text covered by an automated test) |
| After the professional pack: `npm run check` (type check, lint, 70 tests) | PASS |
| All 19 templates after the professional pack | PASS: 0 FAIL, 0 WARNING (`boutique-saree` and `estate-prime` 23 checks, the others 22) |
| `npm run demo`: ten fictional draft exports verified, CLIENT-0011 is the firm of accountants (smoke test includes a consultation request, before and after a restart) | PASS |
| Accountants (`counsel-classic`), fictional, dynamic, English + Hindi: quality check | 27 PASS, 0 FAIL, 0 WARNING, 4 NOT TESTED, 3 NOT APPLICABLE; draft export verified |
| Real browser, temporary data: document list link, request from a service page, empty request refused, staff confirm, WhatsApp text names the documents; owner adds a document list and it appears; Hindi phone error and send | PASS |
| Consultation page, service page and admin screens: desktop, 375 px phone, Hindi, static `business-modern` (screenshots viewed) | looked at; no fault found |
| The other professions: full quality check and export | NOT TESTED (module tests on chartered accountant and marketing agency websites, static lawyer pages and screenshots only) |
| Dashboard "Services" box with the new documents column in a browser | NOT TESTED (box text and CSV covered by an automated test) |
| After the retail pack: `npm run check` (type check, lint, 64 tests) | PASS |
| All 19 templates after the retail pack | PASS: 0 FAIL, 0 WARNING (`boutique-saree` and `estate-prime` 23 checks including the list filter, the others 22) |
| `npm run demo`: nine fictional draft exports verified, CLIENT-0010 is the saree shop (smoke test includes a product enquiry, before and after a restart) | PASS |
| Saree shop (`boutique-saree`), fictional, dynamic, English + Hindi: quality check | 28 PASS, 0 FAIL, 0 WARNING, 4 NOT TESTED, 3 NOT APPLICABLE; draft export verified |
| Real browser, temporary data: list filter (also by keyboard), enquiry from a product page, Hindi phone enquiry and its error message; owner saves a product change and adds a product, which gets its own page | PASS |
| Product pages, filter and admin screens: desktop, 375 px phone, Hindi, static `business-modern` (screenshots viewed) | looked at; an empty column on a bare product page and products placed too low on a general design fixed |
| Grocery shop with 150 products: shipped server tests, including saving the unchanged product form in the admin area | PASS |
| The other shop types: full quality check and export | NOT TESTED (module tests on saree and grocery websites, static hardware shop pages and screenshots only) |
| Dashboard "Products" box with the new columns in a browser | NOT TESTED (box text and CSV covered by an automated test) |
| After the property and project packs: `npm run check` (type check, lint, 57 tests) | PASS |
| All 19 templates after the property and project packs | PASS: 0 FAIL, 0 WARNING (`estate-prime` 23 checks including the list filter, the others 22) |
| `npm run demo`: eight fictional draft exports verified, CLIENT-0009 is the property agency (smoke test includes a site visit request, before and after a restart) | PASS |
| Property agency (`estate-prime`), fictional, dynamic, English + Hindi: quality check | 28 PASS, 0 FAIL, 0 WARNING, 4 NOT TESTED, 3 NOT APPLICABLE; draft export verified |
| Real browser, temporary data: list filter (also by keyboard and at 375 px), Hindi visit request from a property page, past date refused, staff confirm; owner adds a property and marks one sold | PASS |
| Property pages, filter and admin screens: desktop, phone, Hindi, static `industry-forge` (screenshots viewed) | looked at; a too tall picture and a "For sale · Sold" label fixed |
| Builder: shipped server tests on a generated website; construction company: built static pages (automated tests) | PASS |
| Builder and construction company websites: full quality check and export | NOT TESTED |
| Dashboard "Properties" box in a browser | NOT TESTED (box text and CSV covered by an automated test) |
| After the hotel and travel packs: `npm run check` (type check, lint, 50 tests) | PASS |
| `npm run demo`: seven fictional draft exports verified, CLIENT-0008 is the hotel (smoke test includes booking requests, before and after a restart) | PASS on the second run. The first run failed for the restaurant (a core file imported a section that the export leaves out); fixed and guarded by a test |
| Templates after the hotel and travel packs: all 19, then `stay-resort` and `business-modern` again after the fix above | 22 PASS, 0 FAIL each |
| Hotel (`stay-resort`), fictional, dynamic, English + Hindi: quality check | 27 PASS, 0 FAIL, 0 WARNING, 4 NOT TESTED, 3 NOT APPLICABLE; draft export verified |
| Real browser, temporary data: hotel, travel agency (`stay-resort`) and taxi (`business-modern`); visitor sends a request in Hindi, staff confirm it; same-day check-out is refused | PASS |
| Booking pages and admin screens: desktop, phone, Hindi (screenshots viewed) | looked at; "1 passengers" wording and a leftover "Services" label fixed |
| Travel agency and taxi websites: full quality check and export | NOT TESTED (module tests passed on generated resort, travel agency and taxi websites; static taxi checked by automated test) |
| New "how many it is for" and "what is included" columns: wizard box text and CSV | PASS (automated test); the dashboard screen itself NOT TESTED in a browser |
| After the education pack: `npm run check` (type check, lint, 42 tests) | PASS |
| All 19 templates after the education pack | 22 PASS, 0 FAIL each |
| `npm run demo`: six fictional draft exports verified, CLIENT-0007 is the coaching institute (smoke test includes an admission enquiry, before and after a restart); CLIENT-0007 checked and exported again after the team card fix | PASS |
| Coaching institute (`academy-bright`), fictional, dynamic, English + Hindi: quality check | 27 PASS, 0 FAIL, 0 WARNING, 4 NOT TESTED |
| Real browser, temporary database: parent sends an admission enquiry in Hindi, staff save a follow-up date and note, it appears under follow-up due | PASS |
| Batches, admission page and admin screens: desktop, phone, Hindi (screenshots viewed) | looked at; a single teacher's card stretched across the page, fixed |
| Dashboard "Batches" box (temporary build and data): shown for a coaching institute, not for a general business; typed lines are saved, English and Hindi | PASS |
| Admission enquiry and batches on `business-modern` (static) | checked by automated test of the built pages only; NOT looked at |
| After the food packs: `npm run check` (type check, lint, 39 tests) | PASS |
| All 19 templates after the food packs | 22 PASS, 0 FAIL each |
| `npm run demo`: five fictional draft exports verified, CLIENT-0006 is the restaurant (smoke test includes table and order requests, before and after a restart) | PASS |
| Restaurant (`table-restaurant`) and bakery (`bakery-cocoa`), fictional, dynamic, English + Hindi: quality check | 26 PASS, 0 FAIL, 1 WARNING (sample text has no Hindi), 4 NOT TESTED each |
| Real browser, temporary database: visitor sends a table or order request, staff confirm it; owner adds a dish with a veg mark and it appears under its heading | PASS |
| Food request pages, menu marks, admin screens: desktop, phone, Hindi (screenshots viewed) | looked at; food mark alignment, a leftover "Order now" button and repeated opening hours fixed |
| After the salon and fitness packs: `npm run check` (35 tests), all 19 templates (22 PASS, 0 FAIL each), `npm run demo` (four fictional draft exports verified, CLIENT-0005 is the gym) | PASS |
| Salon and gym, fictional, dynamic, English + Hindi: quality check | 26 PASS, 0 FAIL, 1 WARNING (sample text has no Hindi), 4 NOT TESTED each |
| Salon and gym: owner adds a plan in the admin area, it appears on the website, a visitor asks for it, the request is listed | PASS (real browser, temporary database) |
| Salon price list, packages, gym timetable: desktop, 375 px phone, Hindi, admin screens (screenshots viewed) | looked at |
| `npm run check` (type check, lint, all tests) | PASS |
| `npm run demo`: fictional static website (CLIENT-0001) | quality check delivery-ready; draft export verified in a clean folder |
| `npm run demo`: fictional dynamic website (CLIENT-0003, English + Hindi) | quality check delivery-ready; draft export verified: `npm ci`, type check, build, migrate, tests, server smoke test (enquiry, sign-in, admin, edit, restart, backup), audit (0 vulnerabilities) |
| `npm run demo`: fictional clinic (CLIENT-0004, dynamic, English + Hindi) | quality check delivery-ready; draft export verified, smoke test includes an appointment request |
| Clinic pages and appointment admin, desktop and mobile (screenshots and browser) | looked at; form alignment and a crowded menu fixed |
| Approved delivery export, static and dynamic | PASS in automated tests with temporary data only |
| Dynamic export with only some modules | PASS |
| 19 templates, full static QC each | 22 PASS, 0 WARNING, 0 FAIL each |
| New clinic designs `clinic-harbour`, `clinic-meadow`, `clinic-coral`: desktop, 375 px phone, Hindi, inner pages, no pictures, ordinary photo, long service names (screenshots viewed) | looked at; card, chip, phone strip and About page faults found and fixed; accepted by the owner on 2026-12-03 |
| Dynamic quality check, `clinic-harbour`, `clinic-meadow`, `clinic-coral`, Hindi only | 26 PASS, 0 FAIL, 4 NOT TESTED each; draft export of the `clinic-coral` one verified |
| Admin pages, enquiry form (desktop and mobile, screenshots viewed), Hindi contact form | looked at; two spacing/mobile faults found and fixed |
| Dashboard website type selector (separate temporary build and data) | saves `dynamic`; no page errors |
| Dynamic quality check for the other templates (except demo and clinic designs above) | NOT TESTED (static QC only) |
| Ubuntu 24.04 in WSL: Node 24, nginx, HTTPS with a test certificate, service, backup, restore (2026-12-31) | PASS |
| Rented public server, real domain and certificate, Docker, macOS, security audit | NOT TESTED |
| Lighthouse | NOT TESTED |
| Audit fixes, transaction helper, missing-information list, header fix (2026-12-23) | PASS: 160 tests, template check, 20/20 regression |

Measured on the demo: quality check about 11 s static, 31 s dynamic; export with verification about 9 s static, 25 s dynamic.

## Status by level
- **Tested:** static and catalogue generation, 30 sections, 19 templates, 71 industries, English/Hindi, export and verification, backups, edit protection, dashboard core, CLI; dynamic modules `customer-accounts`, `enquiry-management`, `appointment-requests`, `appointment-booking`, `class-seats`, `table-bookings`, `room-bookings`, `notifications` and `payments` (fake servers only), `food-requests`, `admission-enquiries`, `travel-requests`, `site-visits`, `product-enquiries`, `consultation-requests`, `service-requests`, `event-enquiries`, `content-editing`; clinic, salon, fitness, food, education, hotel, travel, property, project, retail, professional, trades, logistics, events and portfolio packs.
- **Built, not tested live:** Netlify/Vercel/Docker configurations, enquiry form with an external service, "mark delivered/published", dynamic deployment.
- **Not built:** PostgreSQL, password reset, staff account screens, image editing, blog, visual editor, refunds by the website, invoices or GST receipts, codes for one product, courier booking, variants with their own stock and price, a second payment gateway, SMS, email or phone verification of visitors, email for enquiry forms (the messages module can carry it), group and recurring bookings, calendar sync, e-commerce, AI generator, deployment centre, quotations/invoices, upgrades.
- **Not production-ready yet:** dynamic websites need a trial deployment with HTTPS; Hindi proof-reading; real photographs; first real customer trial.

## Waiting on the owner
- Restart the dashboard (the one started earlier runs the old program).
- Try the clinic demo and say what the form and admin area still need.
- Proof-read the Hindi clinic wording.
- Try the salon and gym demo and say what they still need.
- Try the restaurant demo (table and order requests, menu editing) and say what it still needs; proof-read its Hindi wording.
- Try the coaching demo (admission enquiry, follow-up, batches) and say what it still needs; proof-read its Hindi wording.
- Try the booking demo (visitor chooses a time, staff calendar, working times, holidays) and say what it still needs; proof-read its Hindi wording.
- Decide: designs for any profession, what comes after the online store (GST invoices, courier booking, or designs), and whether to try a real deployment (hosting may cost money).
- Messages: to try real email, give a customer's own mail account details (they go only into the server's `.env`); for automatic WhatsApp, the customer needs their own Meta business account, number, payment method and approved templates (Meta charges per delivered message). Nothing has been bought or connected.
- Payments: to try advance payment, the customer (or the owner, for a trial) creates their own Razorpay account and gives **test keys** (`rzp_test_…`, no real money); they go only into the server's `.env`, with `PUBLIC_ORIGIN`. Live keys need the customer's verified (KYC) account, an https address and the owner's approval. Razorpay charges the business a fee per payment (2% plus 18% GST on the fee on its pricing page in May 2026). Nothing has been created, bought or connected.
- Try the gym demo with class seats (CLIENT-0015: Book a seat button on the timetable, choose a class and seats, the staff register, Class times) and say what it still needs; proof-read its Hindi wording.
- Try the restaurant demo with table bookings (CLIENT-0016: Book a table button on the reservation page, choose guests, day and time, the staff plan of a day, Table setup) and say what it still needs; proof-read its Hindi wording.
- Try the online shop demo (CLIENT-0018: open the silk saree, choose a colour, Add to cart, cart, checkout on cash on delivery; staff Orders, Stock with a count for each colour, and Store setup with a price for each colour) and say what the online store still needs; proof-read its Hindi wording. The prices and stock in it are made up.
- Try the hotel demo with room bookings (CLIENT-0017: Book a room button on the stay page, choose dates and guests, the rooms by day register, Room setup) and say what it still needs; proof-read its Hindi wording.
- Try the photographer demo (work list, date enquiry, hold or book the days, editing the work) and say what the events and portfolio packs still need; proof-read their Hindi wording.
- Try the accountants demo (consultation request, confirm, document lists) and say what the professional pack still needs; proof-read its Hindi wording.
- Try the electrician demo (service request, fix a day, job status, areas) and say what the trades and logistics packs still need; proof-read their Hindi wording.
- Try the shop demo (list filter, product page, enquiry, product editing) and say what the retail pack still needs; proof-read its Hindi wording.
- Try the hotel demo (booking request, confirm, room editing) and say what the hotel, travel agency and taxi packs still need; proof-read their Hindi wording.
- Try the property demo (list filter, property page, site visit request, property editing) and say what the property and project packs still need; proof-read their Hindi wording.
- No real customer export has been approved; demo exports are DRAFTS on purpose.

See `documentation/KNOWN_ISSUES.md`. Local demo data: CLIENT-0001 (static demo), CLIENT-0002 (archived dashboard test), CLIENT-0003 (dynamic demo), CLIENT-0004 (clinic demo), CLIENT-0005 (gym demo), CLIENT-0006 (restaurant demo), CLIENT-0007 (coaching demo), CLIENT-0008 (hotel demo), CLIENT-0009 (property demo), CLIENT-0010 (saree shop demo), CLIENT-0011 (accountants demo), CLIENT-0012 (electrician demo), CLIENT-0013 (photographer demo), CLIENT-0014 (salon with booking demo), CLIENT-0015 (gym with class seats demo), CLIENT-0016 (restaurant with table bookings demo), CLIENT-0017 (hotel with room bookings demo), CLIENT-0018 (saree shop that sells online).
