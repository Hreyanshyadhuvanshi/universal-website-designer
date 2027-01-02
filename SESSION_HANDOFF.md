# Session handoff — 2026-12-06 (the online store)

**2026-12-23, agency website.** Next exact task: put the owner's name, contacts and optional prices in `agency/config.json`, rebuild, run `qc`, and show the owner. Do not approve or deploy.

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

## Latest (2026-12-28): clinic and hotel designs

- Done: both designs rebuilt, quality report sorted by who must act, export file list fixed.
- Results: tests 175/175, lint 3 old warnings, design check 24/24, 20 fresh demo exports 0 failed, regression 20 PASS 0 FAIL 1 BLOCKED (agency module list).
- Committed locally, not pushed. Next exact task: the owner reviews before/after pictures in `exports/design-2026-12-28/` and says whether to commit; then supplies photographs and the phone number.

## Latest (2026-12-28): agency readiness pass

- Done: "Pause motion" on the agency home page, WhatsApp placeholder, hero button overlap fixed, screen-width review, enquiry limit checks, six designs scored (none reached 85).
- Results: type check PASS, lint 3 old warnings, tests 174/174, design check 24 templates 555 checks, agency draft export verified. Quality control: only the phone placeholder fails.
- Committed locally, not pushed, not deployed. Next exact task: the owner gives the phone number.

## Latest (2026-12-28): agency site with temporary city

- Config: city Panipat, state Haryana (temporary). CLIENT-0023 regenerated after a backup. QC 27 PASS, 1 FAIL (phone), 1 WARNING (domain). Report and screenshots: `exports/agency-review-2026-12-28/` (not in Git).
- Committed locally, not pushed; not approved, not deployed. Next exact task: the owner reviews the screenshots and gives the phone number.

## Latest (2026-12-28): optional business details

- Done: email optional when there is a phone; revisions and support period configurable; reports copied to `OneDrive\UWE-Backups\reports-2026-12-28` (checksums matched; cloud upload not verified).
- Committed locally (`cc134f9`), not pushed; `npm run check` 174/174. The real agency project was not regenerated. Next exact task: the owner supplies phone, city or address and domain.

## Latest (2026-12-25): readiness audit and delivery fix

- Done: readiness audit (`documentation/FIRST_CUSTOMER_READINESS_REPORT.md`, local only, never push); delivery marking and old-ZIP download now respect a later change.
- Results after the fix: type check PASS, lint 3 old warnings, delivery, safety and dashboard tests 16/16. Full `npm run check` after the fix: 173/173. Regression not re-run.
- Committed locally, not pushed. Next exact task: the owner supplies the agency contact details.

## Earlier (2026-12-24): four safety fixes, waiting for owner review

- Done: audit findings F-01, F-03, F-04, F-07 fixed (see the audit documents); 10 tests in `tests/safety.test.ts` (all fail on the old code).
- Results: `npm run check` 173/173; 20 demo draft exports, 0 failed; regression 20 PASS, 0 FAIL, 1 BLOCKED (agency module list); customer content files unchanged.
- Committed locally on the owner's yes, not pushed. Next exact task: the owner says whether to push, then supplies the agency phone number.

## Latest (2026-12-24): night checks

- Done: clearer enquiry form errors, same page heading on pack pages, lead and quotation tests in `npm run check`, `backup-all` (23 backups in the owner's cloud folder, copies verified; cloud upload not verified).
- Results: `npm run check` 163/163; design check 24/24; 20 demo draft exports PASS; regression 20 PASS, 0 FAIL, 1 BLOCKED (agency site: its hand-picked module list differs from the profession's declared list).
- Commits from `6d9c43b` onward are local only. Push needs the owner's yes.
- Next: owner supplies the agency phone number and decides the free revision count; then plan items 5 and 6 in `documentation/AGENCY_OPERATIONS_GAP_REPORT.md`.

## Latest (2026-12-23): agency readiness

- The commit after `f83a773` holds the agency website, the readiness reports and operations items 1, 3, 4 (quotations and invoicing on the agency site, repeat-enquiry list, lead to quotation). Committed locally, not pushed.
- Agency name "Webora Studio" is temporary; change it in `agency/config.json`. Phone missing, so quality control still fails on purpose.
- Content editor added to the agency site . `npm run check` 160/160 and agency draft export verified after it. Quality control fails only on the missing phone number.
- Next: demo regression: 20 of 20 demos pass, the agency site fails on known points (`documentation/KNOWN_ISSUES.md`), then owner review and backup copy (plan item 2). See `documentation/AGENCY_OPERATIONS_GAP_REPORT.md`.

## Where things stand
Phases 0–1 done, Phase 2 working, Phase 3 foundation done. **Appointment booking, stage 1** is built (module `appointment-booking`, section `booking`, pack setting `booking` in clinic, salon and fitness; `documentation/DECISION_LOG.md` has the decisions). A pack website changes from requests to booking only when it is dynamic and working times are entered. **Stage 2** adds the module `notifications` ("Messages"): email through the business's own SMTP account, WhatsApp by hand (card with a `wa.me` link) or automatic through Meta's official Cloud API with the customer's own account, reminders, a queue with retries, per-address limit. Real mail and WhatsApp sending were never tried: tests use fake local servers. **Stage 3** adds the module `payments` ("Payments"): a service can ask for an advance (fixed rupees or a percentage of a price the business enters); the visitor pays on Razorpay's own page (a payment link of the customer's own account), the time is held while paying (default 20 minutes), and the booking is confirmed only when the server itself asks Razorpay and is told it was paid; an unpaid hold is released. No refunds by the website (staff refund in Razorpay and record it under **Payments**). Real Razorpay (even test mode) was never tried: tests use a fake Razorpay server. Not built: rooms, tables and class seats (stage 4), group or recurring bookings, calendar sync, phone or email verification, visitor rescheduling, SMS; waiting bookings do not expire. The profession packs that were proposed are all built, verified and committed: **clinic**, **salon**, **fitness**, **food**, **education**, **hotel and travel**, **property**, **retail**, **professional**, **trades and logistics** and **creative and events** (`packs/events.json`, `packs/portfolio.json`, sections `works` and `eventenquiry`, content `works`, module `event-enquiries`). Manufacturers, wholesalers, general, startup, company, NGO and religious websites were judged to need no pack of their own; pharmacy is in none. The owner has accepted the three newer clinic designs; the packs after the clinic one are not yet reviewed. Details: `PROJECT_STATUS.md`. The owner's own dashboard on port 4300 was left running; it must be restarted to load this version.

**Stage 4a (class seats)** adds the module `class-seats` (routes `/seats…`, admin `/admin/class-seats…` and `/admin/class-seat-setup`; tables `seat_setup`, `seat_bookings`, `seat_links`, `seat_events`; pack flag `seats`, fitness only; input `seats`; wizard box 8). Seats are counted by the writing statement; the advance is per seat through the same `payments` hooks; messages through `notifications`. Not built: restaurant tables (4b, next), hotel rooms (4c), waiting list, class passes, repeating bookings. Real Razorpay, mail and WhatsApp for class seats were never tried.

**Stage 4b (restaurant tables)** adds the module `table-bookings` (routes `/tables…`, admin `/admin/table-bookings…` and `/admin/table-setup`; tables `table_setup`, `table_bookings`, `table_links`, `table_events`; pack flag `tables`, dining only; input `tables`; wizard box 9). A party gets the smallest free table that holds it (`tables.ts` `fitting`), kept for `stayMinutes`; the table is taken by the writing statement. The `foodrequest` table section shows a **Book a table** button instead of the request form when the site has the module and tables; the food-requests module stays for order requests. Not built: hotel rooms (4c, next), waiting list, table layout or joining tables, repeating bookings. Real Razorpay, mail and WhatsApp for tables were never tried.

**Stage 4c (hotel rooms)** adds the module `room-bookings` (routes `/rooms…`, admin `/admin/room-bookings…` and `/admin/room-setup`; tables `room_setup`, `room_bookings`, `room_links`, `room_events`; pack flag `rooms`, stay pack only; input `rooms`; wizard box 10). A visitor chooses check-in, check-out and guests, then a kind of room that holds the party and is free on every night; one booking holds one room (a unit number of its kind). A stay is the nights from check-in up to, not including, check-out; the room is taken by the writing statement. The `travelrequest` stay section shows a **Book a room** button (and no "this is a request" note) instead of the request form when the site has the module and rooms; requests for tours and rides stay. Advance: fixed or a percentage of the price of the whole stay, through the same `payments` hooks; messages through `notifications`. Stage 4 is now complete. Not built: waiting list, channel manager / OTA or calendar sync, seasonal prices, several rooms in one booking, repeating bookings. Real Razorpay, mail and WhatsApp for rooms were never tried.

**International (2026-12-07)**: `packages/site-kit/src/regions.ts` (money, postal codes; must stay in `CORE_FILES` of `export-engine/src/runtime.ts`), `business.currency` and `business.country`, `moneyAmount` (two decimals) and `paise()` rounding in the store, `onlineOpen()` (payment only in the site's currency), open `languages`, `ui()` falls back to English per text, `LOCALE_NAMES` is a Proxy over the browser's language data. FIRST THING NEXT SESSION: check the result of the full tests and demo that were running at commit (see PROJECT_STATUS). **Wizard boxes (2026-12-07)**: `parseStore`/`formatStore` in `apps/agency-dashboard/web/form.ts` now carry `products`, `choices` and `coupons` text; the wizard must always spread `storeText` when one box changes. **Online store, stage 3 (discount codes)**: traps. A coupon use is counted with `takeCoupon` right after `takeStock` inside `placeOrder` and given back by `releaseStock` (the same `holding` 1 to 0 statement), never by a second path, so cancel and expiry return it exactly once; `retakeStock` calls `keepCoupon` (no limit: the customer already paid). The discount is worked out only by `pricing()` in `public.tsx` (cart, checkout, order) and `discountOf` in `shop.ts`; free delivery is judged on goods minus discount. Uses are kept by the code's name. The setup editor reads rows `coupon.<n>.*`; a row without a code is ignored, so an empty row never saves.

**Online store** adds the module `online-store` (routes `/shop/cart`, `/shop/add`, `/shop/update`, `/shop/checkout`, `/shop/order`, `/shop/cancel`; admin `/admin/store-orders…`, `/admin/store-stock`, `/admin/store-setup`; tables `store_setup`, `store_stock`, `store_seen`, `store_carts`, `store_cart_lines`, `store_orders`, `store_order_lines`, `store_links`, `store_events`; pack flag `store`, retail only; input `store`; wizard box 11). Prices come only from the owner's store setup (whole rupees); stock is optional per product. The product page of the `catalogue` section shows an **Add to cart** form when the site has the module; a sold-out product shows "Out of stock". Files: `shop.ts` (pure rules), `store.ts` (data, stock, view overlay), `paying.ts` (payment hooks), `notices.ts`, `public.tsx`, `admin.tsx`, `setup.tsx`, `store.test.ts`. Not built: GST invoices, coupons, courier booking, customer accounts, staff-entered phone orders.

**Online store stage 2 (choices)**: `storeChoiceSchema` in `schema.ts` (`choices[]` of a store product: option, price, stock); tables `store_choice_stock` and `store_choice_seen` and `store_order_lines.source` (migration `0002_choices.sql`). `catalogue.tsx` `choiceList` / `canonicalChoice` / `choiceLabel` make a choice one thing in every language (value = the first language's word at the same place in the list); `store.ts` has `Stock` (`products` and `choices` maps), `leftOf`, `takeStock` (returns the source of each line), `putBack`, `retakeStock` (late payment), `lineText` and `choicesOf`. Admin stock boxes are `s.<id>` and `c.<id>.<choice>`; setup boxes `price.<id>` and `cprice.<id>.<choice>`. Real Razorpay, mail and WhatsApp for orders were never tried.

## Try the demos
`npm run uwe -- preview CLIENT-0018` is the saree shop that sells online (open a product from the collection and press **Add to cart**; staff: Orders, Stock, Store setup); `npm run uwe -- preview CLIENT-0017` is the hotel with room bookings (open the Stay page and press **Book a room**); `npm run uwe -- preview CLIENT-0016` is the restaurant with table bookings (open the Reservation page and press **Book a table**); `npm run uwe -- preview CLIENT-0015` is the gym with class seats (open the Services page and press **Book a seat**); `npm run uwe -- preview CLIENT-0014` prints a local address and a temporary sign-in. A preview never sends real email or WhatsApp; WhatsApp messages appear under **Messages** in the admin area, ready to open by hand (photographer: CLIENT-0013, clinic: CLIENT-0004, gym: CLIENT-0005, restaurant: CLIENT-0006, coaching: CLIENT-0007, hotel: CLIENT-0008, property: CLIENT-0009, shop: CLIENT-0010, accountants: CLIENT-0011, electrician: CLIENT-0012).

## Environment notes
- Node is at `C:\Program Files\nodejs`. Use `npm.cmd` in PowerShell.
- npm cache is `.npm-cache` in the project (`.npmrc`, not in Git).
- The owner approved the npm packages in `package.json`; no package was added for Phase 3. Ask before large downloads or new system software (Docker, PostgreSQL) and before deployment.

## Design work method (agreed with the owner)
Shortlist Dribbble references for one industry → owner picks → build original layouts → previews → owner feedback. Reference only; never copy pictures, names, text or code. Clinic picks: Awe Design Studio shot 27797984 (Harbour), Muha Omar Faruk shot 26463966 (Meadow), Solvex Studio shot 27677034 (Coral). Bakery picks: Anthony Animates (Celebration), Jebin Akter JOVELLE (Hearth), Joy Saha (Pop), Laiba Farooq shot 27767667 (Cocoa).

## Backend hardening, bucket 1 (2026-12-19)
Done: new-request emails (`request-notice.ts`), staff accounts and activity log (`customer-accounts/staff.tsx`), password reset by email (`reset.tsx`), two-step sign-in (`two-step.tsx`, `totp.ts`; tables `two_step`, `recovery_codes`, `sign_in_steps`), privacy page (section `legal`, page id `privacy` added by the generator for any website with a server), old-request clean-up (`retention.ts`, `ServerModule.requests`, env `KEEP_REQUESTS_MONTHS`). Later buckets the owner has not asked for yet: real-service tests (Razorpay, Stripe, mail, WhatsApp, HTTPS), client self-editing (images, page texts), the planned modules.

## Custom forms (2026-12-19)
Module `custom-forms` (`server/modules/custom-forms/`: `index.tsx`, `answers.ts`, migration `0001_custom_forms.sql`), section `customform`, schema `customFormSchema` (site `customForms`, input `customForms`), generator adds a page per form (before the contact page) and the module. The old planned entry in `modules/planned.json` was removed. Demo: `Sample Bijli Services` (electrician).

## Next exact task
-14. Gym design `gym-ironclad` built and reviewed (81/100, below the gate: no real photographs). Next: owner looks at it; see `documentation/GYM_DESIGN_IRONCLAD.md`.
-13. 2026-12-23: cart fault in the double-submit guard fixed (the faulty version is on public GitHub until pushed), transaction helper, "ask the customer for" list, header wrap fix; 160/160, template check, 20/20 regression. Next: owner approves the push, then picks what to do from `documentation/DESIGN_REVIEW_2026-12-23.md`.
-12. Transaction helper done (R1). Open: designs (owner picks).
-11. Audit P1 done: restore command, double-submit guard, isolation tests, path fix. 160/160, demos re-exported. Open: transaction helper (needs approval), designs (owner picks).
-10. Phase 0 audit written (four documents in `documentation/`, no code changed). It waits for the owner to choose the order; P1 items are restore test, isolation tests, duplicate-submit guard; the transaction helper and any new design need approval.
-9. Demos CLIENT-0005, 0007, 0011 now use membership, seats and quotations; all 20 re-exported, regression 20/20 PASS. Next: owner picks (CRM, or merge the quotation and invoice line forms).
-8. Quotations module is in (input `quotations: true`, brings invoicing; owner and manager only). Not built: sending by email, a customer link to accept online. Demos not changed.
-7. Membership module is in (input `membership: true`; staff only; renew, ends soon, expired, search). Not built: member sign-in, payments, automatic reminders. Demos not changed.
-6. Batch seats are in (`seats` on a batch; admission-enquiries 1.1.0 refuses to admit beyond them). Seen in a browser; demos not re-exported. Seats left are not shown to visitors (static pages).
-5. Reviews module is in (input `reviews: true`). Reviews were looked at on desktop and its staff words are in the Spanish and French tables; phone size was checked; ask the owner whether a demo should switch it on. GitHub: public repo Hreyanshyadhuvanshi/universal-website-designer holds branch `public-main` (same commits with the GitHub noreply email); local `main` was not rewritten, so later pushes need the same email rewrite or the owner turning off GitHub's email-privacy block.
-4. Services can be narrowed by heading (6+ services, 2+ headings). Map embed and typed search were NOT built (they need outside requests or scripts: owner decision). Next offered: reviews module (real reviews only, staff approve).
-3. Quick contact bar and gallery photo viewer are in site-kit (2026-12-21). The 20 demo ZIPs were re-exported with it and the regression passed 20 of 20. Next small UX items offered to the owner and not built: Google map block, search and filter on lists. Reviews module comes after.
-2. `npm run regression` checks the 20 demo packages (about 7 minutes, reports in `documentation/regression/`). Run it after any change to site-kit, the generator or the export. The expected modules of each demo are written by hand in the script.
-1. Page words are now editable by the owner (`content-editing/texts.ts`). Owner decision 2026-12-20: clients never build or restructure their website, the agency does. So NO custom-form builder, page builder or layout editing for clients. Clients only keep their words, lists and (maybe later) pictures up to date; picture upload is optional and needs `sharp` in exports (ask the owner first).
0. Owner looks at bucket 1 (preview a dynamic website: Staff, Activity log, Two-step sign-in, `/privacy/`) and picks the next bucket.
1. Owner tries the booking demo (CLIENT-0014: visitor chooses a time, staff calendar, working times, Messages screen) and says what it still needs.
2. Owner tries the online shop demo (CLIENT-0018, with colours that have their own price and count, and the sample code WELCOME10) and the class seats, table and room demos (CLIENT-0015, CLIENT-0016, CLIENT-0017). When the owner agrees: **the next step of the store** (GST invoices and quotations, courier booking, courier booking) or any other choice of the owner. Real email, WhatsApp and Razorpay need real accounts to be tried: the customer's own mail account; a Meta account with approved templates; a Razorpay account (test keys first, in the server `.env` only, with `PUBLIC_ORIGIN`). Nothing is bought or connected without the owner's approval; never run a live payment. A documented booking API for a future marketplace is planned; no website may depend on it.
2a. Owner tries the international demo (CLIENT-0019: a US gift shop in dollars with cents, a ZIP code and English + Spanish) and chooses: a native Spanish speaker to proof-read `i18n-es.ts` and `phrases.ts` (Spanish and French exist now; CLIENT-0020 is a French-first shop in France), other languages (same two files per language: `i18n-<code>.ts` plus `PHRASES.<code>`; add the file to `CORE_FILES` in `export-engine/src/runtime.ts` and to `UI` in `i18n.ts`), a gateway for other currencies (Stripe or similar: owner's approval, paid account), cents in the booking modules, tax invoices by country. Staff screens and messages to the business now exist in Spanish and French too (`notifications/owner.ts`). See KNOWN_ISSUES 1za.
3. On request: designs for any profession (Dribbble shortlist method).
4. With the owner: restart the dashboard, proof-read the Hindi wording.
5. Before any real dynamic customer: trial deployment with HTTPS (owner's approval needed).

## The agency's own website (2026-12-19)
`CLIENT-0022` (customer data, not in Git): marketing-agency, `paper-studio` (the owner chose the Paper direction on 2026-12-19; hero `editorial`, services `index`), dynamic (consultation requests and invoicing), English + Hindi. On 2026-12-19 the owner said to write anything now and edit later, so the name ("Sample Agency"), example phone and email, four generic services, points and answers are SAMPLE TEXT (no claims, prices, clients or reviews) and the automated delivery check now says YES: the sample text must be replaced with the agency's real details before anything is delivered or published. Edit in the dashboard or `clients/CLIENT-0022/input.json` and `generate --overwrite`. Generated and quality-checked (0 FAIL; WARNING: no website address; NOT TESTED: Lighthouse, public server). The `professional` pack's compliance note (lawyer and accountant rules) still shows for this industry. No portfolio page yet (the gallery page is left out until pictures are supplied). Re-run: `npm run uwe -- preview CLIENT-0022 --port 4323`.

## Invoicing (2026-12-16)
From-order: `POST /admin/invoices/from-order/:id` in invoicing reads `store_orders` and `store_order_lines` (the only place one module reads another's tables; guarded by `app.modules`). Tax-inclusive prices: `invoices.inclusive`, `calc.ts` `lineAmount/lineTax/lineNet(…, inclusive)`; discount = negative unit.
`modules/invoicing` (calc.ts whole-number arithmetic, document.tsx the printout, index.tsx screens and actions, one migration). Switched on by the project input `invoicing`. The printout is the only part with customer-facing words: they come from `ui(locale, "inv…")` in all four languages and sit inside `class="words"` so `translateStaff` leaves them alone. Next steps if asked: sending by email through the notifications module, credit notes, tax-inclusive prices.

## Packs for every profession (2026-12-16)
All 71 professions now have a pack (`packs/*.json`, `pack` in `industries/*.json`). The four newest (`business`, `organisation`, `pharmacy`, `supply`) reuse the consultation, event-enquiry and product-enquiry modules, so they need no backend work. A profession that needs its own flow later gets its own pack file; a design for it is a template only.

## Stripe (2026-12-15)
`payments/` has two services behind one set of calls (`gateways.ts`): `razorpay.ts` and `stripe.ts`, shared types in `types.ts`. To add another service: a file like `stripe.ts` (create, fetch, cancel, signature, read notice), a branch in `gateways.ts` and `settings.ts`, its env variables in `index.tsx`, a webhook route in `public.ts`, a stand-in like `fake-stripe.ts` and a test like `booking-stripe.test.ts`. Real Stripe needs the business's own Stripe account (test keys are free): first a test booking with `sk_test_…`, then a real small payment. Online-store orders, class seats, tables and rooms use the same payer calls as booking but were tested with Razorpay only.

## Plugin trial (2026-12-15)
The `ui-ux-pro-max` plugin was tried once, for the Voyage travel template: useful for palette and page order, not for fonts (engine has 8 fixed fonts) or gradient styles. Owner compared Voyage with a plain version made without the plugin and chose Voyage (2026-12-15): keep using the plugin for palette and page order, and compare two versions when it is worth it. See DECISION_LOG. Demo: CLIENT-0021 (`npm.cmd run uwe -- preview CLIENT-0021`).

## Staff-screen translation (2026-12-15)
`packages/site-kit/src/server/staff.ts` translates the finished admin page text by text from `staff-es.ts` / `staff-fr.ts` (English text is the key, `{}` = changing part, `{1}` in the translation). To add a phrase: add it to both tables (same keys; a test checks parity and `{n}` parts). To add a language: `staff-<code>.ts`, register it in `PACKS` in `staff.ts` and in `SERVER_FILES` (export-engine `runtime.ts`), and add day and month names to `DATE_WORDS`. To find missing phrases: set `UWE_STAFF_PROBE=<file>` and `STAFF_LANGUAGE=es`, run the module tests of a website (`SITE_ROOT=clients/CLIENT-00xx/site node --import tsx --test <module>.test.ts`): each untranslated text is appended to the file. The harness runs admin pages in English unless `STAFF_LANGUAGE` is set; tests that read admin pages in other languages must say so.

## Traps
- Choices: the order line's `source` says which count its pieces came from; `releaseStock` and a cancel put them back there (never read the current counts to decide). A choice with a count of its own never touches the product's count. The cart, order lines, prices and counts hold the first language's word; show it with `choiceLabel` / `lineText`. A saved stock or setup change calls `refreshView` (not only `refreshIfChanged`) because a choice that gets or loses a count changes what the page shows. The test overlay in `store.test.ts` (`withChoices`) is unshifted before the store overlay on purpose. `scripts/demo.ts` now updates an existing demo project from the demo data through `importFiles` + `updateInput`; before, `git checkout` of that file lost edits once, so keep it committed.
- Online store: stock is taken in `store.ts` `takeStock` (one `UPDATE … WHERE qty >= ?` per product, `putBack` if any product falls short) and given back only through `releaseStock`, which clears the `holding` flag with one statement so the pieces return exactly once (cancel, expired unpaid, returned, deleted unfinished). A delivered order keeps `holding = 1`; only "Returned" gives the pieces back. Never change `qty` anywhere else.
- Prices are never read from the browser: `public.tsx` `resolve` reads them from the setup (`loadSetup`: the database row, else the delivered file). The page price text and "Out of stock" come from `website.overlays` (`store.ts` `overlay`), refreshed by `refreshView` after a setup or stock save and by `refreshIfChanged` when the sold-out set changes; content editing republishes through `publish`, so overlays persist. A route that changes prices or stock must call one of them.
- `online-store` must not import another module (modules are copied whole into exports); it uses `payerOf` and `messengerOf` from the contract and the shared site-kit parts. `/shop` is reserved in `SERVER_PATHS`. A website gets the module only when the pack has `store: true`, there is a `catalogue` list page and the owner entered prices (`generator.ts` `sellsStore`). The quality check uses the first store product; its product page also has the product enquiry link, and `.shopbox form[action$="/shop/add"]` is its Add to cart selector (the cart button is a GET form, not a link, because the link check follows only files of the website).
- Zod 4: `storeBase` plus `storeSchema.superRefine`, as for seats. The payment amount for an online order is the whole total (setup and prices are whole rupees; payments are paise).
- Room bookings: `FREE` in `room-bookings/store.ts` is the `NOT EXISTS` guard inside the writing statement (params: room, unit, check-out, check-in, excepted booking id; overlap is `other.check_in < out AND other.check_out > in`, so back-to-back stays are allowed). `takeRoom` tries each unit of the kind; `placeBooking` tries the booking's current room first. `closedFor` treats a closed period's `to` as the last closed night, inclusive. `room-bookings` must not import another module (own `clock.ts`); route prefix `/rooms` is reserved in `SERVER_PATHS`. A website gets the module only when the pack has `rooms: true`, the page set has a `travelrequest` stay section and the owner entered rooms (`generator.ts` `sellsRooms`). The quality check skips the stay request form when the module is present; `travel.test.ts` expects the button then.
- Table bookings: `FREE` in `table-bookings/store.ts` is the `NOT EXISTS` guard inside the writing statement (params: table, unit, date, until, start, excepted booking id); `takeTable` tries each candidate table in turn, best fit first, and `placeBooking` keeps a booking's current table when it still fits. Never read free tables and insert afterwards. `fingerprint` sorts the booking times so a setup saved unchanged is not saved again.
- `table-bookings` must not import another module (own `clock.ts`); public route prefix `/tables` is reserved in `SERVER_PATHS`. A website gets the module only when the pack has `tables: true`, the page set has a `foodrequest` table section and the owner entered tables (`generator.ts` `sellsTables`). The quality check skips the table request form when the module is present; the food-requests test expects the button then.
- Class seats: `ROOM` in `class-seats/store.ts` counts the seats already held and adds the wanted ones inside the writing statement; for a move or a revival it is `+ seat_bookings.seats <= ?` (the `.replace` in `placeBooking`) and the parameter order is class, day, excepted id, capacity. Never count first and insert afterwards.
- `class-seats` must not import `appointment-booking` (modules are copied whole into exports); it has its own `clock.ts`. The public routes are `/seats…` (and the reserved page slugs `pay` and `seats` in `SERVER_PATHS`); admin routes `/admin/class-seats…` and `/admin/class-seat-setup`.
- A website gets the module only when the pack has `seats: true`, the page set has a `timetable` section and the owner entered classes (`generator.ts` `sellsSeats`). The timetable section shows the button only when the site has the module and seat classes.
- Zod 4: `.omit` on a refined object is unsafe; seat classes are a `…Base` object plus a rules function (`seatClassBase` / `seatClassRules`).
- The server tests of messages and payments live in `appointment-booking/booking-messages.test.ts` and `booking-payments.test.ts`: they need booking, and a website with seats but no booking could not compile them in its export. `payments/fake-razorpay.ts` is shared.
- Percentages in seat input are whole numbers 0 to 100 (`advancePercent: 50`), not fractions.
- Payments: the browser is never trusted. A booking is paid only when `payments/engine.ts` `settle` has asked Razorpay (fetch the link) and the amount and reference match; the return address and the webhook only trigger it. The webhook is the only route with CSRF mode `signed` (raw body, signature over the raw body, only public routes may be signed); `tests/dynamic.test.ts` guards that list.
- The `pay` column on bookings, not a new status: SQLite cannot change the check on `status`, and an applied migration is never edited. A booking stays `pending` while `pay='due'`; staff cannot confirm it; a hold is released at `hold_until` (deadline shown plus 5 minutes grace). A late payment revives the booking through `placeBooking` if the time is still free, else the payment goes to `attention`.
- The visitor reaches Razorpay by a **Pay now** link on `/book/mine`, not a redirect from the form: the policy `form-action 'self'` would block it. The return address is `/pay/return?t=<token>` (only a digest is stored); it mints a fresh private booking key.
- `payments` is registered before `appointmentBooking` in `server/modules/index.ts`; booking reaches it only through `payerOf(modules)` and exposes `bookingPayments` (`PaymentSource`); never import one from the other. With no account set up booking is free as before.
- The setup form keeps saved values when `holdMinutes`, price or advance fields are absent from the form (old forms and websites without payments).
- Razorpay paths for fetch, cancel, the webhook fields and partial refunds are NOT confirmed from its documentation (KNOWN_ISSUES 1v): check them with a test account before the first real customer. A live key needs an https `PUBLIC_ORIGIN`.
- Messages: a module announces through `messengerOf(app.modules)?.announce(...)` and declares `notices` (kinds, `compose`, `about`, `due`); never import the notifications module from booking. A visitor message may contain only text the business wrote. `compose` must return null when the message no longer says something true. Passwords and tokens are `secret: true` env vars (in `config.secrets`, never in `config.env`).
- No `nodemailer`: `site-kit` may import only itself, `react`, `react-dom`, `zod`; the SMTP client is `modules/notifications/smtp.ts`.
- Tests of messages use the fake mail and WhatsApp servers in `appointment-booking/booking-messages.test.ts` (and `booking-payments.test.ts` for payments; they live in the booking folder because a website that sells only class seats has no booking module to import); never point a test at a real server.
- Two modules must not use the same route: the travel module owns `/admin/bookings`, so appointment booking uses `/admin/appointment-bookings`. A duplicate stops the website at start.
- A booking is taken by one conditional `INSERT` (`store.ts` `takeTime`): never check for a free time first and insert afterwards.
- A pack can replace a content list (salon: price list instead of services). The dashboard form must still show a box for lists that show the same thing (`listReplaced` in `web/form.ts`).
- Two identical picture files become one picture (`processImage` keys by content): test pictures must differ.
- A module's own error page must use the same section class as the form in the section (here `properties-visit visitbox`): the styles and the quality check find the form by it.
- A section that needs a page per item returns it from `details`; use `slugOf(ctx)` for links that must stay on the same page. The export takes the page count and the original pictures from each such section: check `export-engine/src/index.ts` when adding a new content list with pictures.
- Stopping a background task on Windows may leave `npm run check` and its tests running: look at the node processes and end that tree.
- An export copies only the sections a website uses: core `site-kit` files (render, parts, schema and so on) must never import a single section. Shared pieces belong in `parts.tsx`.
- Writing TypeScript from a Python script inside a Bash heredoc can turn `\n` into a real line break; use the edit tool.
- A pack page is hidden from the menu (the header button leads there), except with the `minimal` header.
- Public server routes must not equal a page slug: the appointment page is `/appointment/`, the form posts to `/appointment-request`.
- Automated QC does not judge looks; always view screenshots.
- `packages/site-kit` is copied into exports: no engine imports there. New core files must be added to `CORE_FILES`, new server core files to `SERVER_FILES`, in `packages/export-engine/src/runtime.ts`. Module folders are copied whole.
- Never edit an applied migration; add a new file.
- On Windows a killed child process has `exitCode === null`; check `signalCode` too before waiting for `close` (this once made the export verification wait for ever).
- React 19 reorders form attributes in server output; match tags, not attribute order.
- Changing runtime dependency versions needs a new lockfile (created by the next export, needs the registry; commit it).
- Module tests run on every generated website: never expect English text, use `ui(language, key)` with the site's main language.
- Preview screenshots need `buildPreview` first; `generate` alone leaves the preview folder empty.
- Pages are served with `style-src 'self'`: no inline `style` attributes in components.
- `packages/site-kit` package exports map `./*` to `.ts` files only: engine packages cannot import a `.tsx` section by name (use `sections/index`).
- A form in the admin area with a `<select>` must be read back by the tests too (`formOf` in `content.test.ts`).
- Sign-in sessions end after 60 minutes idle (12 hours at most): a module test that moves the clock by days must sign in again.
- Full-page screenshots leave lazy pictures further down blank; set `loading="eager"` and wait for them before judging a gap.

## 2026-12-29 (second part)

Three more designs restyled (`dining`, `boutique`, `chambers` in `flagship-css.ts`); before and after pictures in `exports/design-2026-12-29/` (not in Git). Not pushed. Next: owner looks at the designs; a first real customer matters more than further styling.
