# Changelog

## 2027-01-02 — a new server in one command

- Every package of a website with a server holds `website-source/deploy/setup.sh`. On a new Ubuntu server it installs the programs, puts the website in its place, makes the settings, the owner account and the nightly backup, and asks for the HTTPS certificate. It may be started again when it stopped halfway, and refuses a server that already has the website. Until now this was about 20 commands and two files to change by hand.

## 2027-01-01 — find a customer by email or number

- **Find a customer** also looks at email addresses, and finds an order, an invoice or a quotation by its number (`12`, `#12`, `INV-0012`). The results show the email address and the number.
- For modules: `people` may name the column of the email address and the SQL of the number (`email`, `number`, `shortNumber`).

## 2027-01-01 — live websites in the dashboard

- The dashboard has a page **Live websites**: does each website answer, how long is its certificate valid, how old is the newest database copy on this computer, with the buttons **Check now** and **Fetch backups now**. Until now this needed commands.
- Fetching backups no longer stops the rest of the program while a server sends its database.
- `check-live` no longer calls a website down when only its project file on this PC needs to be generated again.
- On a narrow screen the pages of the dashboard no longer run out of the window to the right.

## 2027-01-01 — find a customer

- The admin area has **Find a customer**: a part of the name or at least 4 digits of the phone number shows the person's bookings, orders, enquiries, memberships and invoices on one page. A role finds only what it may open. Until now bookings, orders and enquiries could not be searched.
- For modules: `people: { table, who, path, day?, phone? }` in the server module; modules that use `requestParts` have it already.
- Measured with five years of made-up data (50,000 records in each main list, 100,000 messages and log entries) on 12 demo websites: no admin page took longer than 42 ms on this PC, the search at most 0.2 s.

## 2027-01-01 — a lost PC, and a look at the live websites

- `npm run uwe -- recover --from <folder>` brings all projects back on a new PC from the copies of `backup-all`. Until now `restore` worked only where the project was still there.
- `backup-all` locks its copies with the backup password, and warns while none was chosen.
- `npm run uwe -- check-live` says which published websites do not answer, or whose certificate ends soon.

## 2027-01-01 — locked copies of live databases

- The copies made by `fetch-backups` are encrypted before they are written to this PC. `npm run uwe -- backup-password` chooses the password, `npm run uwe -- open-backup <id> --to <file.db>` opens a copy. Fetching needs no password, and refuses to work before one was chosen.

## 2027-01-01 — database backups outside the server

- `npm run uwe -- fetch-backups` copies the newest database backup of every live website to this PC over SSH, checks that it is whole, warns when it is older than 36 hours, and keeps 14 daily and 6 monthly copies. `npm run uwe -- server <id> --address ...` remembers where a website runs.
- Packages hold `deploy/send-backup.sh`: the key for it can receive the newest backup and do nothing else on the server. `BACKUP_GUIDE.md` has the steps, also for a server that is lost.

## 2027-01-01 — a page for the seconds of an update

- While the website server does not answer (update, crash, restart), visitors see "We will be right back" in the languages of the website instead of the bare error of nginx. The page is written in `deploy/nginx.conf` and tells search engines to come back later (503).

## 2026-12-31 — updating a website that is already running

- Every package of a website with a server holds `website-source/deploy/update.sh`. It builds the new version beside the running one, tries the database changes on a copy, changes over in a few seconds, and puts the version before back by itself when the new one does not start or its home page fails. The same command goes back to the version before and keeps the orders and bookings that came in since.
- `DEPLOYMENT.md` has the steps. Its old sentence ("replace the source") did not say that the data is inside the folder that is replaced.

## 2026-12-31 — websites on Linux, with HTTPS, a service and a nightly backup

- Every package of a website with a server now holds three more files in `website-source/deploy`: `website.service` (starts with the server and again after a crash, own user, may write only its data and backups), `website-backup.service` and `website-backup.timer` (a backup every night, older than 30 days deleted). `DEPLOYMENT.md` has the steps for an Ubuntu server, word for word as they were tried.
- Writing accepted forms to the disk no longer holds up the other visitors, and visitors who come together share one write. On the slow disk of the Linux test 200 bookings at the same moment took 24 seconds before and 3 seconds now.
- `nginx.conf` also answers IPv6 and names the domain, so `certbot` can add the certificate.

## 2026-12-31 — many bookings at once, a killed server, and backups under load

- An accepted form (booking, order, enquiry, admin change) is written to the disk before the visitor is thanked. Before, the last seconds could be lost when the power of the server failed. Costs about 1.3 ms for each accepted form on this PC.
- `restore` refuses while the website is still running. On Linux nothing stopped it before, and the running website would have gone on writing into the replaced file.
- The server says once in its log when requests arrive through a proxy and `TRUST_PROXY` is not set, because all visitors then share one limit (5 bookings an hour).

## 2026-12-31 — links with a picture, plain words for staff, and pages instead of bare messages

- A link to a website sent in a message now has a picture of the right size (1200 x 630): a cut of the page's own picture, or a card with the business name and colours. The files are part of the delivery package.
- The activity log says what happened in words, in all four admin languages, instead of codes such as `account.created`.
- About 150 more sentences of the admin area (mistakes in forms, refusals, payment states) exist in Hindi, Spanish and French. A test now fails when a new refusal has no wording.
- When something is refused or not found, a person now sees a page in the website's design and language with the way back. Before, the browser showed one bare English line. Programs still get the bare words.
- Hindi pages no longer jump while the Hindi font loads (measured on Windows).
- Hindi wording: one spelling and one word for the same thing on every page, sentences that suit men and women alike, no English words in between, and no spaced letters in small headings.
- A busy website with a server no longer grows by gigabytes: formatters for dates and money are made once (`formats.ts`). The page with free appointment times rose to 3.4 GB of memory under a load test; now it stays near 0.3 GB and answers about three times as many requests.
- The top menu no longer breaks into two lines beside the name when its words are long (Spanish, French, three languages or more): it gets a line of its own.
- 58 more headings of the newer designs in Spanish and French, with a test that finds a missing one.
- Tablets: four contact cards stand two and two, and the tall picture beside a list of services or tours is wide instead of filling the screen.
- The links at the foot of a page start at the edge again when they fall on a new line on a phone.
- Setup screens of the booking modules show the website's own currency instead of the rupee sign.
- Contact cards no longer break opening hours in two on narrow cards. A team without photos is shown as a list instead of large boxes with letters, and the letters leave out titles such as "Dr".
- The new-project form asks about cancellation and refund rules, and `CLIENT_ONBOARDING_REQUIREMENTS.md` has questions in Hindi that can be sent to a customer.
- Outdated statements in `KNOWN_ISSUES.md` and `REMAINING_RELEASE_BLOCKERS.md` are corrected.

## 2026-12-30 — cancellation and refund page

- A website that takes appointments, class seats, tables, rooms or orders now has a page "Cancellation and refunds", linked at the foot of every page, in English, Hindi, Spanish and French. It tells the rules the website really works by (how long before one can cancel, who confirms) and the business's own words. No rule is invented: where money is taken and the business has written no rules, the page shows a placeholder that blocks delivery.
- Booking rules changed in the admin area now reach the public pages at once. Before, only the store did this; appointments, classes, tables and rooms kept showing what was delivered.
- The headings of the privacy page were as large as a section title in several designs, and the links at the foot stood against each other; both are corrected.

## 2026-12-30 — admin area in Hindi

- The admin area of websites with a server now exists in Hindi too (`staff-hi.ts`). Staff switch with the button at the top; on a website whose main language is Hindi the admin area, the messages to the business and the WhatsApp wordings start in Hindi. The wording was written by an AI and needs a Hindi proof-read.
- Names of form fields in the content editor (such as "Short summary" and "Trainer") and the words of the project enquiries screen were missing in Spanish and French as well; they are added in all three languages, and a test now compares every field, module link and message name with the tables.
- The language buttons show each language in its own name. Before, they were translated too, so a person who could not read the current language could not find the way back.

## 2026-12-30 — customer documents say what the website does

- The documents in the delivery package of a website with a server still said that there is no password reset by email, no two-step sign-in, no message to the business about new requests, no legal page, no deletion of old requests, an English-only admin area and (also with payments) no online payment. All of these exist now; the sentences are corrected and a test compares them with the modules of the website.

## 2026-12-30 — websites open faster and do not jump

- Websites with a server send pages, styles and drawings compressed (gzip), and tell the browser when a file has not changed. Before, every page change downloaded all fonts, styles and pictures again. On the agency site the second page went from 201 KB to 4 KB, the style file from 71 KB to 14 KB. Fonts and pictures named after their content are kept for 30 days.
- While a font is loading, the phone's own font is shown at the same width, so lines do not break anew and the page does not jump. On the demo page the jump (CLS) on a slow phone went from 0.266 to 0.001.
- The nginx example for static websites switches gzip on.

## 2026-12-30 — agency website: 21 demos, and a mobile fix

- Four demos added: a garage (replacing "Coming soon"), a bakery, a tax and accounts office, and an engineering works.
- On phones, the large picture of the professional, photography and portfolio designs no longer has an empty strip under it.
- `scripts/demo.ts` can be run in halves at the same time (`DEMO_PART=1/2` and `2/2`, each with its own `UWE_DATA_DIR`).

## 2026-12-30 — agency website: 17 demos with readable content

- Three designs added to the demo page, the palette gallery and the enquiry form: Chair House, Mirror Club (barbershops) and Runway Store (clothing).
- Every demo now has readable sample services, people, prices and points instead of the template preview words ("First sample item", "₹000"). The build stops if such words are left in a demo.
- The colour pictures of a demo are taken side by side; the build takes about 100 seconds instead of about 220.

## 2026-12-30 — agency website: sample sites and enquiry emails

- The sample websites under `/demo/` ask search engines to leave them out (`noIndex` in the site build), so made-up businesses do not appear as real ones. The agency's own pages stay open to search.
- The agency website now has the `notifications` module, so a new enquiry can be told by email once a mail account is set up. Before, the guide promised this but the module was missing.

## 2026-12-30 — quality report wording

- The quality report no longer says that booking and payments are "not part of this website" when class seats, tables or rooms are booked online.
- Emails about new requests are listed as NOT TESTED, needed at deployment, instead of "not built".
- The damaged-backup safety test no longer fails on a busy computer (the test paused itself while the backup command ran).

## 2026-12-29 — hotel and restaurant booking wording

- A restaurant or hotel website that books online now says "Book a table" or "Book a room" in the header button, the opening button and the page heading (English, Hindi, Spanish, French). Websites that only take requests keep the request wording.
- The restaurant's table section no longer says "This is a request" beside the online booking button.
- Pack setting `onlineRetitle`: the wording that takes over once tables or rooms can be booked. Existing projects change when generated again.

## 2026-12-29 — shop floor and barbershop designs

- New design `boutique-runway` (clothing and saree shops) and five ways to show products in `catalogue`: `ring`, `walk` (with "Pause motion"), `queue`, `look`, `rail`. No scripts; on an online store the look and the rail sell directly.
- New design `barber-chair` (salons): price board, booking in three steps, barbers, own finish (`backdrop: barber`). Free times are booked online on a dynamic website.
- New design `barber-story` (salons): a before-and-after told while scrolling (`steps` variant `story`). The first four gallery pictures are the scenes.
- A salon's "Book a chair" button leads to the appointment page.
- Fixed: a gallery picture that was also the opening or introduction picture lost its description, so its link had no name for a screen reader.
- `documentation/SALON_PHOTO_PROMPTS.md`: sizes and prompts for the demo pictures.

## 2026-12-29 — restaurant, saree and professional designs

- `table-restaurant` 1.1.0: own finish (`backdrop: dining`): menu as a printed card on a dark table, overlapping opening, visit section, framed gallery.
- `boutique-saree` 1.1.0: own finish (`backdrop: boutique`): woven border, arched opening and product pictures.
- `counsel-classic` 1.1.0: own finish (`backdrop: chambers`): dark letterhead opening, numbered practice areas, consultation steps, team pictures.

## 2026-12-29 — keyboard and Hindi check

- On phones, a link reached by keyboard no longer hides behind the Call/WhatsApp bar (all designs).
- Small headings in Hindi are no longer letter-spaced; the hotel design's Hindi menu is larger; two Hindi phrases reworded.

## 2026-12-28 — clinic and hotel designs, quality report

- `clinic-calm` 1.1.0: own finish (`backdrop: care`): arched pictures, department strip, visit steps, team, appointment panel.
- `stay-resort` 1.1.0: own finish (`backdrop: retreat`): full-screen opening, enquiry panel, layered room rows, amenities section.
- The quality report sorts open points: customer, agency, technical, optional, deployment, for a person. No result or blocker changed.
- Fixed before release: the new style file was not copied into delivery packages; the full tests caught it.

## 2026-12-28 — agency site accessibility and layout

- The moving strip and floating pictures on the agency home page can be paused with a "Pause motion" checkbox; with reduced motion the strip is a still, wrapped list.
- With no phone and no WhatsApp number, the contact page shows both gaps as placeholders (no fake link).
- The editorial hero (`counsel-classic`) no longer puts its buttons under the floating WhatsApp button.

## 2026-12-28 — optional business details

- A missing email address no longer blocks delivery when there is a phone number.
- `agency/config.json` has `freeRevisions` and `supportPeriod`; nothing is promised while they are empty. `agency-site.ts` lists the empty fields.

## 2026-12-25 — old delivery packages

- After an approved website changes, it cannot be marked delivered or published until it is approved and exported again. The older package still downloads, named `OUTDATED-…`, and the Delivery tab marks it.

## 2026-12-24 — four safety fixes

- A website update no longer hides customer edits; only a section that no longer fits is skipped.
- Approval and quality results are tied to the exact files and engine code; any change needs a new check and approval. Existing projects need both once.
- Damaged or cut backups are refused before anything is overwritten. Database backups now have a `.sha256` file beside them.

## 2026-12-24 — night checks

- The enquiry form says what is wrong with each field instead of "Please check this.".
- Pages added by a profession pack use the same page heading as the design's other inner pages.
- `npm run check` now runs the shipped lead and quotation tests in a generated website.

## 2026-12-23 — agency operations

- Agency site includes quotations and invoicing; temporary name "Webora Studio" (`agency/config.json`).
- A lead shows other enquiries with the same email or phone, and can start a quotation with the customer filled in.
- Exports include the sample websites in `public/demo`; phone layouts of the gym design and demo cards tightened.
- Operations audit, workflow, onboarding, revision policy, delivery checklist and readiness reports.

## Unreleased — 2026-12-23: the agency's own website

- Template `agency-studio`, industry `web-agency`, module `project-enquiries` (five-step enquiry without scripts, demo search, admin pipeline), demo showcase in the works section, `works[].url`, hero `collage`, section tone `ink`, terms page, template `wedding-invite`.
- A folder under a dynamic site's `public/` with its own `index.html` is now served (used for the demos).
- `npx tsx scripts/agency-site.ts` builds the demos and the site. See `AGENCY_WEBSITE.md`.

## Unreleased — 2026-12-23: gym design

- New design `gym-ironclad` for gyms and yoga centres, first in their list: dark, condensed capital headings, deep orange; home page with programmes, class timetable, membership plans and team. Preview drawings are original (`scripts/gym-art.ts`) and labelled as samples. Not yet approved by the owner; see `GYM_DESIGN_IRONCLAD.md`.
- New section variants used by it: hero `charge`, timetable `board`, plans `tiers`, team `lineup`.
- All designs: FAQ questions are now at least 44 px tall to tap.

## Unreleased — 2026-12-23: header on wide screens

- The menu and the header button no longer break onto a second line: tighter menu spacing, and between 960 and 1279 px the menu takes its own row. See `DESIGN_REVIEW_2026-12-23.md`.

## Unreleased — 2026-12-23: what to ask the customer for

- The quality report, and the Quality tab of the dashboard, list the missing information in plain words with the pages that show the gap.

## Unreleased — 2026-12-23: transaction helper (audit R1)

- Fixed a fault in the double-submit guard of 2026-12-22: in an online shop a second "Add to cart" within 15 seconds was dropped, and a new visitor from the same network could be given the previous visitor's cart cookie. Cart forms are now outside the guard and a reply that sets a cookie is never repeated. Found by the regression of the shop demos.
- `db.transaction(work)`: the writes are kept together or not at all, and other requests wait while it is open. Do not call another service inside it.
- Used for: shop order (stock, discount code, order, lines), giving stock back and taking it again, invoice with lines (also from a shop order), quotation with lines, invoice from a quotation.
- Not used where a single statement already does the job (bookings, numbering). Payment confirmation stays resumable through its `applied` flag.

## Unreleased — 2026-12-22: audit P1 fixes

- `restore --from <file>` (`npm run restore`) for dynamic websites: refuses a file that is not a healthy backup, keeps the replaced database in `backups/`; tested by restoring a backup.
- A public form sent twice unchanged within `DUPLICATE_SECONDS` (default 15) from the same visitor is stored once. The automated browser check and the test harness switch this off; the guard has its own test.
- Project restore and ZIP unpacking refuse paths that only share a name prefix with the folder (for example `CLIENT-00011` for `CLIENT-0001`), and a refused project restore removes nothing.
- New tests: two customers' files never mix, dashboard accepts only plain project ids.
- Full run: 160 of 160 pass; 20 demo ZIPs re-exported and verified.

## Unreleased — 2026-12-22: Phase 0 production audit (documents only)

- Read-only audit of reliability, the 24 modules, security, designs and delivery. New documents: `PRODUCTION_EXCELLENCE_BASELINE.md` (architecture map, findings R1 to R10, measured delivery times, prioritised plan, release status READY FOR INTERNAL TESTING), `MODULE_RELIABILITY_MATRIX.md`, `SECURITY_AUDIT.md`, `PROFESSION_DESIGN_MATRIX.md`. No code, test, migration, template or demo was changed. No critical defect found by reading; restore never tested, no transaction helper, no engine-level isolation tests, no design scores, real payments and Lighthouse NOT TESTED.

## Unreleased — 2026-12-22: demos use the newer modules

- Three demos now switch on modules built after they were made: CLIENT-0005 (gym) has `membership`, CLIENT-0007 (coaching institute) has 30 seats on its sample morning batch, CLIENT-0011 (accountants) has `quotations` next to its invoicing. All 20 delivered draft ZIPs were exported again and verified; the regression of the 20 websites ran again: 20 PASS, 0 FAIL, 0 BLOCKED.
- Shipped admissions test: the seats test clears the one-hour limit of a visitor between admissions, because a batch with many seats needs many enquiries (it failed on the 30-seat demo before).

## Unreleased — 2026-12-22: quotations module

- New server module `quotations` (project input `quotations: true`, dynamic websites; it brings the `invoicing` module): staff (owner and manager) write a quotation for a customer with lines, a quotation date, a last day it is valid (suggested `QUOTATION_VALID_DAYS`, default 30) and a language, with the invoices' whole-number money rules and the seller details from the invoice settings. Issuing gives it the next number (`QUOTATION_PREFIX`, default `QUO-`, four digits, never given twice) and locks it with a copy of the seller details; it is then only accepted or declined; an issued one past its last day reads as expired. Printing uses the invoice page with its own title, number and "Valid until" and no way to pay (new words `quoWord`, `quoNumber`, `quoValid`, `quoPreparedFor` in English, Hindi, Spanish, French).
- From an accepted quotation a draft invoice with the same customer, lines and price rule can be made once (pressing again leads to the same invoice); staff check and issue it themselves.
- `invoicing` now exports `keep`, `sellerOf`, `settingsOf` and `Settings`, and its `Document` takes `quotation`. Nothing else in invoicing changed.
- Tests: new module tests (arithmetic is the invoices'; draft, refusal, numbering, lock, empty draft, delete, accept/decline/expired, one invoice from one quotation, print page, access, escaping, search); a generated website with quotations passes the quality check and the clean-folder tests after delivery. Seen in a browser (local preview, Spanish): write, issue, print page, accept, make the invoice (same total), the form at 390 px phone size.
- Spanish and French staff words added (AI wording, not proof-read).
- Not built: sending the quotation by email, a customer link to accept it online, versions or copies of a quotation, quotations from catalogue products, expiry reminders.

## Unreleased — 2026-12-22: membership module

- New server module `membership` (project input `membership: true`, dynamic websites): staff keep a list of members (name, phone, optional email, a plan in the business's own words with the website's plans offered as suggestions, start and end date, status active / paused / ended, private note). Staff only: members have no sign-in, nothing is shown on the website, no payment is taken, no plan is tied to a price and nothing is sent by itself.
- The list shows who ends within 7 days ("Ends soon") and who has run out ("Expired"), searches by name or phone (wildcards in the search are plain characters), and pages. A membership is renewed for 1, 3, 6 or 12 months (from the end date, or from today if it already ran out; a 31st becomes the last day of a shorter month), paused, ended or made active again. A WhatsApp reminder can be started by hand in the site's main language (not sent by the website).
- Rights: `members.read` and `members.write` for owner, manager and employee; `members.delete` for the owner only. Editing uses a version check so one window cannot overwrite another.
- Tests: new module tests (access, validation, escaping, due views, search, renew, month-end, status, conflict, delete); a generated website with membership passes the quality check and the clean-folder tests after delivery. Seen in a browser (local preview, Spanish): list, due views, renewing an expired member (counted from today), the edit form at 390 px phone size.
- Spanish and French staff words added (AI wording, not proof-read). The "Please check: ..." message lists field names in English in Spanish and French.
- Status badges `active`, `expiring` and `expired` now have colours in the admin styles.
- Not built: member sign-in, payments, plan prices, automatic reminders, attendance, a member card, import from a spreadsheet, a link from the pricing plans.

## Unreleased — 2026-12-21: batch seats (course management, first part)

- A batch can now have a limit of `seats` (a whole number, empty = no limit; the business's own figure, never calculated). The `batches` section (1.1.0) shows it as "Seats" (English, Hindi, Spanish, French). The owner can set it in the content editor (new "number" field kind: whole number above 0).
- `admission-enquiries` 1.1.0: for a batch with seats, the admissions list shows how many students are admitted and how many seats are left, the enquiry shows the same line, and "Admitted" is refused when the batch is full. The check and the change are one SQL statement, so two staff pressing the button together cannot pass the last seat. Closing an admitted student frees a seat. Other batches and websites without seats behave as before.
- Staff words for the new screens added to the Spanish and French tables (AI wording, not proof-read).
- Not built: seats left shown to visitors (the pages are static; it would need a server page), a full course catalogue in the database, fees per batch, waiting list, student accounts.
- Seen in a browser (local preview, coaching site, batch of 2 seats): the Seats fact on the batch card, two admissions accepted, the third refused with the notice, the list and enquiry in Spanish, and the list at 390 px phone size.
- Also fixed in the reviews admin screen: the star text had an `aria-label` without a role (now `role="img"`); an unused parameter removed.

## Unreleased — 2026-12-21: reviews module

- New server module `reviews` (project input `reviews: true`, dynamic websites): visitors write a review on `/reviews` (name, 1 to 5 stars, 5 to 1000 characters, a tick that name and words may be shown); it waits until staff with the right (owner, manager) approve or hide it; employees may read. The words cannot be edited. Only approved reviews are listed (latest 50, with the average of all approved ones). Nothing is written, seeded or invented by the agency, and no star rating goes into the search-engine data. Abuse limits: form trap, per-visitor and total limits per hour, 500 waiting at most, server-side checks. The business gets the usual "new request" message. Only hidden reviews are cleared by the old-request clean-up.
- Way in: a "Reviews" button in the footer of every page, and an optional `reviews` section. Both are small forms that go to the server page (like booking), so the link check does not mistake them for missing files. 12 new interface words in English, Hindi, Spanish and French (Spanish and French by AI, not proof-read).
- Checked: module tests (form, limits, escaping, approval, roles, no editing of words, deletion), a generated website with reviews passes the quality check, the clean-folder tests and the server smoke test of the export. Seen in a browser (local preview): a review written on `/reviews`, listed in the admin area in Spanish, approved, and shown on the Hindi page with its average. That look found two faults, both fixed: the page had no styles (the section styles are now always added when the module is on) and the admin page used an inline style that the strict security policy blocks. The 20 demo websites do not use reviews and were not re-exported.
- Staff words of the module added to the Spanish and French tables (AI wording, not proof-read). Not built: replies by the business, photos, verified buyers, review reminders, importing reviews from other sites. On a 390 px phone the reviews page has no sideways scroll and every button and star choice is at least 44 px tall.

## Unreleased — 2026-12-21: narrowing the service list

- The `services` section (all five variants) now shows the same no-script narrowing choices as products, properties and works ("Category" chips and "Clear filters"), built from the business's own service headings. It appears only when there are at least 6 services under at least 2 headings (at most 30); otherwise nothing changes, so the 20 demo websites look the same. Section version 1.3.0. The finder styles moved into `finderCss` in `parts.tsx` (no change for the other lists).
- Checked: type check, lint, `template-check` for all templates, a new test (filter appears only for a long list with two or more headings; not for a short list, one heading or none; the style sheet hides the other headings), and in a browser: 6 services, "Skin" leaves 2, "Clear filters" shows 6 again. Not checked on a phone; the demos were not re-exported.
- Known limit: numbered variants (index, showcase) keep their original numbers, so a narrowed list can read 02, 05. 
- **Not built, on purpose:** a map block and free-text search. An embedded Google map would make every page ask another website for content, which the independence rule and the no-outside-request check forbid, and typing a search needs a script, which exported websites do not allow. The existing "Map" and "Open in Google Maps" links stay. If the owner wants either, it needs a decision first.

## Unreleased — 2026-12-21: quick contact bar and photo viewer

- Regression check 19 (new): on every page, desktop and phone, the Call, WhatsApp and Map buttons must match exactly what the website itself has (phone, WhatsApp number, map link; none at all when it has none); on a phone each is shown, at least 44 px tall and at the bottom of the screen; on a desktop only the WhatsApp button shows. Every gallery photo viewer is opened, must show its picture and a reachable Close button, and must close. Result with the real demos: **20 PASS**. Negative controls: a package whose viewer is hidden and one that shows the Call button on a desktop were both reported FAIL. A copy of a demo with a map link was seen on a 390 px phone: Call, WhatsApp and Map side by side. The 20 demos have no map link, so for them the Map button is checked only as "absent".

- Phone (under 700 px): a fixed bar at the bottom with **Call**, **WhatsApp** and **Map**, each shown only when the business gave a phone number, a WhatsApp number or a map link. On a wider screen only the WhatsApp pill is shown, as before. The bar follows the existing `features.whatsappButton` switch (no schema change). New interface words `map` and `close` in English, Hindi, Spanish and French.
- Gallery: a photo opens large in a viewer with a Close button. It uses only CSS (`:target`), so it works under the strict no-script policy of exported websites. Closing returns to the same photo. Escape and the arrow keys do not work (no script).
- Checked: type check, lint, `template-check` for all 21 templates, a new test (Call and WhatsApp only for contacts that exist), and the phone and desktop view of the photographer demo in a browser. The Map button was only checked by test (not seen on a phone). All 20 demo draft ZIPs were exported again with it (quality check and export verification passed for each) and the regression check was run on them: **20 PASS, 0 FAIL, 0 BLOCKED**. The first run showed one FAIL (CLIENT-0015, class seats): the evening class has only 3 seats, so the fourth test booking was rightly refused. The checker now books each variant on its own day.
- Not done on purpose: form errors already exist (`aria-invalid` and a message under the field), so nothing was added.

## Unreleased — 2026-12-20: regression check of the 20 demo websites

- New `npm run regression` (`scripts/regression.ts`): takes the delivered draft ZIP of each demo website (`CLIENT-0001`, `0003` to `0021`), unpacks it in a clean folder, installs (shared `node_modules` for identical dependency lists), builds, starts it on its own port with its own empty database, and gives every website its own PASS / FAIL / BLOCKED (or NOT APPLICABLE) for 18 checks plus six profession flows (appointment booking, class seats, tables, rooms, property visits, product catalogue, cart and checkout). Reports: `documentation/regression/latest.json` and `latest.md`.
- Checks are done in a real Chrome or Edge (every page on desktop and phone, console, failed requests, broken images, external requests, labels, form sizes, the phone menu) and over HTTP (every internal link, every asset, every page of every language). The browser also sends the contact and custom forms from the page, signs in (a wrong password too), edits the city, restarts the server and signs in again with a fresh browser. The six profession flows are now clicked through in the browser as a visitor (chosen service and time, class, table, dates and room, visit request, product to cart to cash-on-delivery checkout), checked on the private page and in the staff list, and also run over HTTP by the package's own `serverSmoke`; a flow is PASS only when both agree. The expected modules of each demo are written in the script by hand, independent of the generator.
- The generator is run again for each website before its check; the report says whether its output is identical to the earlier one. Nothing else in `clients/` or `exports/` is edited.
- First full result: **20 PASS, 0 FAIL, 0 BLOCKED** (again with the browser flows; the first browser run of the visit request failed only because the checker expected the thank-you page to show the name). The first run showed 6 FAIL on check 9; all six were the checker's own mistake (the narrowing choices of a product or property list are a style-sheet filter without an action or button), fixed in the checker, not in the websites. Other checker mistakes found and fixed while building it: the language switch label counted as Hindi text, old sign-in cookie after a restart, module addresses with a trailing slash, database write-ahead file not read.
- Negative control: a copy of the electrician package with a changed header variant and a removed module is reported FAIL for checks 2 and 3; a package that does not build is FAIL with the rest BLOCKED.
- **Limits (NOT TESTED):** real payment, email and WhatsApp delivery; a real server with HTTPS; screen readers; load; Spanish and French wording; the browser flows are done on desktop, on a 390 px phone and on the pages of the second language (Hindi, Spanish, French or English as configured), but not on a tablet size; `CLIENT-0002` (a static bakery) and `CLIENT-0022` (the agency's own site) have no delivered package and are not among the 20.

## Unreleased — 2026-12-19: owner edits the words on the pages

- Admin → Content → **Words on the pages** (module `content-editing`, `texts.ts`): the owner or manager changes page titles, menu names, search descriptions, and the eyebrow, heading, paragraph, button labels and item headings/texts of every section, plus the header button and footer note, in every language of the website. One page is edited at a time; the rows are fixed by the website file (no adding or removing), and a row that was not on the sent page is never touched.
- Only the rows that differ from `site.json` are stored (`compact`), so later changes of the file still show for the other texts; the existing "file updated" warning, versions, restore and "use the file version" apply.
- The big heading at the top of a home page comes from Business details (existing screen); the screen says so.
- 31 Spanish and French admin phrases. Test: `content.test.ts` (one heading changed, the others untouched, a page of another group cannot be forged, file not rewritten, kept after restart, too long a title refused, also on a one-language website).
- Seen in a browser on `CLIENT-0022` (Spanish admin): edit, publish, English page changed, Hindi page unchanged. **NOT TESTED:** the screen on a 375 px phone, a website with a single language, a very long page (many sections).

## Unreleased — 2026-12-19: custom-forms module

- New module **custom-forms** (server, dynamic websites), moved from the planned list: a business defines **forms with questions of its own** (text, long text, email, phone, number, date, one choice, several choices, yes or no; required or not), for example the pet's name at a vet. Defined in the project's input as `customForms` (site configuration `customForms`); each form gets a page of its own (before the contact page, in the menu unless `inNav: false`) with the new section `customform`; the generator adds the module by itself.
- Public side: `POST /custom-form` checks every answer on the server against the definition (`answers.ts`), shows the form again with what was typed and a message for each wrong answer, limits per visitor and per hour (`FORM_LIMIT_PER_HOUR`, `FORM_TOTAL_PER_HOUR`), has the hidden trap for robots, and ends on a thank-you page with the form's own words. The questions are kept with each answer (main language), so a later change never changes an old answer.
- Staff: `/admin/forms` (by form and status), one answer, mark new, read or closed, owner-only delete with a tick, and **download one form as a CSV** (a text that could run as a spreadsheet formula gets a quote in front). The business is told of each new answer (`request-notice`), and `KEEP_REQUESTS_MONTHS` clears finished ones.
- Three new customer words (`formRequired`, `formInvalid`, `formYes`) in en, hi, es, fr; 11 Spanish and French admin phrases; `/custom-form` is a reserved address; the export always carries the `customform` section when the module is present.
- Demo: the electrician website (`Sample Bijli Services`) has a "wiring quote" form.
- Tests: `answers.test.ts` (5, each kind), `custom-forms.test.ts` (8: public form, limits, staff screens, CSV) and three engine tests (page and questions, bad definitions refused, shipped server tests).
- Seen in a real browser on the electrician demo (desktop, 375 px phone without sideways scroll, Hindi page, wrong answers shown again, sent answer in the admin area in Spanish, CSV). That check found that a phone number such as "+91 …" got a quote in front in the CSV; plain numbers and phone numbers with a leading + are now left alone (anything else that starts like a formula is still quoted).
- **Not done / NOT TESTED:** a form builder in the admin area (the agency changes questions in the input and generates again), file upload, conditional questions, email to the visitor, the dashboard wizard (forms are written in the project's `input.json`), Spanish and French proof-reading.

## Unreleased — 2026-12-19: backend hardening, bucket 1 (staff, reset, privacy, clean-up, two-step)

- **New-request emails** (earlier commit): the business is told by email or WhatsApp about each new enquiry or request (`request-notice.ts`, `notifications` is now a default module of a dynamic website).
- **Staff accounts and activity log** (module `customer-accounts`): owner-only screens `/admin/staff` (create, role, name, new temporary password, switch off or on; the last active owner cannot be switched off or demoted; you cannot switch off yourself) and `/admin/activity` (the audit log, newest first, 50 a page).
- **Password reset by email**: `/admin/forgot` and `/admin/reset?token=…` (same answer for any address, rate limits, link valid one hour and once, a newer link replaces older ones, all sign-ins end). Offered only when a mail account and `PUBLIC_ORIGIN` are set up.
- **Two-step sign-in** (TOTP, RFC 6238, `node:crypto` only): `/admin/two-step` to set up (key and `otpauth://` address as text, first code proves it works, 8 one-time recovery codes shown once), a code page after the password (`/admin/login/code`, five minutes, five wrong codes end it, a code works once), turning it off needs the password, and the owner can turn it off for a person who lost the phone and the codes (`/admin/staff/:id`).
- **Privacy notice page**: every dynamic website gets `/privacy/` (section `legal`, 18 words in en, hi, es, fr), linked from the footer. It says only what the website's own modules do (form data, shop orders, mail/WhatsApp messages, online payment, cookies) and shows the business's own contact details (placeholders when missing).
- **Automatic clean-up of old requests**: `KEEP_REQUESTS_MONTHS` (default 0 = keep). Ten request modules declare `requests: { table, done }`; finished ones older than the time are deleted every six hours; open ones, orders, bookings and invoices never; written to the activity log.
- Spanish and French admin phrases for all the new screens (1113 phrases in the tables).
- Tests: `staff.test.ts` (7), `reset.test.ts` (7), `retention.test.ts` (4), `totp.test.ts` (3, RFC test values), `two-step.test.ts` (9), `new-requests.test.ts` (3), an engine test for the privacy page. The generated default dynamic website runs all of them in the shipped module tests.
- **Not tested:** real SMTP and WhatsApp delivery, a real authenticator app (only the RFC test values and our own code), the new screens in a real browser, a real server with HTTPS. Spanish and French wording needs a native proof-reader. The privacy text needs a lawyer.

## 2026-12-19: Paper design for agencies

- New design `paper-studio` ("Paper"), chosen by the owner from two directions for the agency's own website: off-white paper, one deep green, serif headings (Fraunces) with Inter text, square corners and a lot of space, a numbered list of services, "Our work" page (only when pictures are given) and a closing call-to-action band. Agency wording ("Services", "Our work"), not the professional-services wording of `counsel-classic`. Listed first for `marketing-agency`. Original design; uses only existing section variants, no code change.
- `CLIENT-0022` (the agency's own website) now uses it. Template check: 23 PASS, 0 FAIL, 0 WARNING; seen on desktop and mobile.

## 2026-12-19: the agency's own website

- Created `CLIENT-0022`, the agency's own website (placeholders until the owner gives the real details; delivery blocked). No code changed.

## Unreleased — 2026-12-16: invoices from online-store orders

- On a website with both the online store and invoicing, an order page has **Write an invoice for this order**: the items (with the chosen option), the delivery charge and the discount code become the lines of a draft invoice, with the customer's name, address and email, the order's language and the usual tax percentage from the invoice settings. Staff check and issue it like any invoice. One live invoice per order (a unique index; pressing twice, or two people pressing together, gives the same invoice); a cancelled invoice may be written again; cancelled and still-awaiting-payment orders are refused. The invoice shows a link back to the order. Nothing is written into the store's tables.
- Invoices can now have the tax **inside** the prices (setting for new invoices plus a box on each invoice; tax is taken out of each line, rounded per line, net = amount - tax, so the total is exactly what was typed) and **discount lines** (a minus sign in the price; the total may not go below 0). The printout says "Prices include tax".
- 3 new invoice words (delivery, discount, prices include tax) in en, hi, es, fr; 13 Spanish and French admin phrases.
- Tests: 6 new module tests (arithmetic with tax inside and discounts, form, setting, three order tests that skip on a website without the store) and an engine test that generates a store website with invoicing and runs them. The saree-store demo now has invoicing, so the demo runs them too.
- Not done: the order's status does not change when an invoice is issued, and an invoice is not updated when the order is edited later (check and correct the draft); no tax split per product (one percentage from the settings is used for all lines).

## Unreleased — 2026-12-16: invoicing

- New module **invoicing** (server, dynamic websites): staff write an invoice (customer name and address, lines with quantity, price without tax and a tax percentage, the language it is printed in), issue it and print it or save it as PDF with the browser. Switched on by the new project input `invoicing` (a box in the wizard, step 12; a website with modules chosen by hand lists `invoicing` itself); static websites ignore it with a note.
- Rules the module keeps: money, quantities and tax rates are whole numbers (BigInt for the products, so the largest line stays exact); tax is worked out and rounded for each line and shown for each rate; issuing takes the next running number in one SQL statement (two people issuing together never get the same one) and keeps the seller's name, address, tax number and payment words as they were; an issued invoice is never edited or deleted, only marked paid (date and how) or cancelled with a reason; a cancelled number is never used again; a draft can be edited and deleted.
- Settings (owner only): name and number of the tax, number prefix and first number, usual tax percentage, days to pay, payment words, last line. The website knows no country's tax rules and checks no tax number. Owners and managers read and write invoices; employees see nothing.
- Also: 14 words for the invoice in English, Hindi, Spanish and French (`invWord` and the like), Spanish and French admin phrases, the invoice printout (class `words`, so it is never translated with the staff screens; print styles hide the menu), a section for invoices in the customer's guide and delivery checklist, and the accounting-office demo now has invoicing.
- Tests: `invoicing.test.ts` (16 tests: arithmetic and limits, drafts, wrong forms, numbering including two issuing at once, locking, paying and cancelling, overdue and search, printing with the seller snapshot and the staff language, permissions, settings) and an engine test. Looked at in a real browser on a local preview, desktop and mobile.
- Not done: sending an invoice by email or WhatsApp, an online payment link, credit notes, prices that include tax, currencies without decimals, invoices made from online-store orders, tax rules or e-invoicing for any country, a browser flow in the quality check.

## Unreleased — 2026-12-16: packs for the nine professions that had none

- Four new packs, built only from parts that already exist (no new code, sections or modules): **business** (general business, startup, corporate company, custom: a meeting-request page, `consultation-requests`), **organisation** (NGO, religious organisation: a page to ask how to take part or help, `event-enquiries`), **pharmacy** (a product list and an "is it in stock" enquiry, `product-enquiries`; no online sale, prices, cart or prescription upload; a compliance note says selling medicines online needs a licence) and **supply** (manufacturer, distributor: a product catalogue and a quote request, `product-enquiries`; no online store).
- Every one of the 71 professions now belongs to a pack. Tests: each of the nine generates its page, button and server module and has no online store; corporate, NGO, pharmacy and manufacturer websites pass the quality check (no FAIL) and the shipped server tests.
- Not done: a donation or membership payment for organisations, a prescription upload or medicine sales for pharmacies, price lists or quotations written by the website for suppliers, and designs of their own for these professions (they use `business-modern`, `counsel-classic`, `clinic-calm` and `industry-forge`).

## Unreleased — 2026-12-15: Stripe as a second payment service

- The payments module now works with **Stripe** as well as Razorpay, chosen with `PAYMENT_GATEWAY` (`razorpay`, the default, or `stripe`) in the server's `.env`. Stripe settings: `STRIPE_SECRET_KEY` (`sk_test_…` / `sk_live_…`, also a restricted `rk_…` key), `STRIPE_WEBHOOK_SECRET` (`whsec_…`, optional), `STRIPE_API_URL`; `PAYMENT_CURRENCY` is the website's currency (the Stripe account must accept it). A live key still needs an `https://` `PUBLIC_ORIGIN`. This lets a website outside India (or in a currency Razorpay does not take) sell with online payment.
- How: the visitor pays on **Stripe Checkout**, a page of Stripe's own, so no card detail reaches the website. No Stripe package was added: the module speaks Stripe's HTTP calls (`/v1/checkout/sessions`) and checks the documented `Stripe-Signature` (HMAC-SHA256 of `<time>.<body>`, five minutes of tolerance) itself. As for Razorpay, a notice only makes the website ask Stripe; without a webhook every open payment is asked about once a minute; the visitor's browser is never believed.
- Things Stripe does differently, handled: its page lasts at least 30 minutes, longer than a held time, so the website **closes the page itself** when the held time is over (and when a visitor or staff cancel); a payment that Stripe has not collected yet (`payment_status` unpaid) is not taken as paid; Stripe's error text is shown without the key.
- Shared code: `payments/types.ts` (common types), `gateways.ts` (one set of calls for both), `stripe.ts`, `razorpay.ts` (now also reads its own notices). A payment records which service it was asked through; if the business changes service while a payment is open, that payment is marked *needs a decision* instead of being guessed. The Payments screen, the refund texts and the export's setup guide name the service in use; Spanish and French phrases added; the export secret scan also looks for live Stripe keys.
- Tests: `booking-stripe.test.ts` (11 tests against a stand-in of Stripe on this computer: request fields, paid, unpaid-yet, signature and time of a notice, replay, page closed at the held time, paid at the last moment, amount mismatch, cancel, failure without leaking the key, service change, screen) and the settings checks; the 19 Razorpay tests still pass. **Not tried against Stripe itself** (needs the business's own Stripe account; test keys are free) and online-store orders, class seats, tables and rooms were not repeated with Stripe (they use the same payer calls as booking).
- Not yet: refunds from inside the website (done in the Stripe dashboard, then recorded here, as for Razorpay); currencies without cents (such as the yen) and three-decimal currencies; Stripe tax, coupons or subscriptions.

## Unreleased — 2026-12-15: Travel agency demo with the Voyage design

- New demo CLIENT-0021 (fictional "Sample Safar Journeys", dynamic, `travel-agency` industry, Voyage design, English and Hindi): four tour packages, three highlight points, trip request page. The demo run now makes 20 exports; all 20 "Automated delivery readiness: YES", no FAIL, no WARNING. Pictures are the engine's own abstract sample artwork (no real photographs).
- Looked at in the browser: home, Tour packages and the trip request form.

## Unreleased — 2026-12-15: Voyage, a travel-agency design (first trial of the ui-ux-pro-max plugin)

- New template `voyage-trails` ("Voyage"): sky blue and orange, Fraunces headings with Manrope text, pill buttons, soft glow backdrop, pill header. Home: poster opening, story about, showcase tour packages, "Why travel with us" badges, a three-step trip-planning timeline, feature gallery, quote testimonials, two-column questions, panel call to action. It uses only existing section variants (no new components). Listed first for the `travel-agency` industry; `stay-resort` stays available.
- What the plugin gave: the palette (sky `#0ea5e9`, orange `#ea580c`, background `#f0f9ff`) and the story-shaped page order. What it did not fit: its font pick (a Thai font) is not in the engine's eight fonts, and its "Aurora gradient" style is only approximated by the glow backdrop. Both were left out on purpose; adding fonts needs a licence check.
- `template-check` on Voyage: 23 pass, 0 warning, 0 fail. Desktop and mobile previews were looked at. Test: `tests/dynamic.test.ts` (travel agency with Voyage gets Tour packages and the trip form).

## Unreleased — 2026-12-15: Messages to the business and WhatsApp wordings in Spanish and French

- A **message to the business** (new booking or order, a visitor's cancellation) was always English. It now gets its fixed words (heading, "Name:", "Phone:", "When:", status, the WhatsApp values) in the website's default language when it is Spanish or French. Done in one place: `composeNotice` (`modules/notifications/settings.ts`) passes each business notice through `ownerNotice` (`notifications/owner.ts`), which uses the phrase tables of the admin screens; a line without a phrase stays English. Visitor messages were already written in the visitor's language and are not touched.
- The **WhatsApp template wording** shown on the Messages settings page (what must be created and approved in WhatsApp Manager) now exists in Spanish and French for all 35 message kinds (`templateBody`: written wording, else phrase table, else English). It is shown unchanged, in the language it is written for, even when the admin screen is in another language.
- The message kinds' names in the admin lists are in the phrase tables too (about 90 new phrases; 920 in all). Tests: `tests/engine.test.ts` (business notice in French, template wording, phrase parity with `{{1}}` places ignored).
- Written by Claude; a native speaker must proof-read it. WhatsApp must approve each wording before automatic sending (NOT TESTED with the real service, as before).

## Unreleased — 2026-12-15: Staff screens in Spanish and French

- The **admin screens** now exist in English, Spanish and French. One place does it: `adminPage` passes the finished page through `translateStaff` (`packages/site-kit/src/server/staff.ts`), which replaces each text with its phrase from `staff-es.ts` or `staff-fr.ts` (English text is the key; `{}` stands for a changing part, written `{1}`, `{2}` in the translation; the changing parts are translated too where possible; day and month names in dates follow the language). A text without a phrase stays English, so nothing breaks. Text inside `textarea`, `pre`, `code`, `script` and `style` is never touched; the attributes `title`, `placeholder`, `aria-label` and `alt` are.
- **Which language:** the signed-in person's cookie (`staff_lang`), else `STAFF_LANGUAGE` in `.env`, else the website's default language when a pack exists, else English. A small language switcher sits in the admin header (`POST /admin/language`, signed in, CSRF-checked, goes back only to an `/admin…` address).
- 833 phrases for the page frame, sign-in and password screens, lists and statuses, enquiries, appointments, class seats, tables, rooms, store (orders, stock, store setup, discount codes), payments, messages (email and WhatsApp), content editing and business details. Coverage was measured by running every module test of the 20 demo websites with a probe: the texts that stayed English afterwards were only sample customer data.
- Tests: translation behaviour and phrase-list parity (`tests/engine.test.ts`), the language route and cookie (`accounts.test.ts`). The test harness, the browser flow of the quality check and the server smoke test run admin pages in English (`STAFF_LANGUAGE=en`) unless told otherwise, because they read English texts.
- Not yet: the owner's messages (email, WhatsApp) in these languages; other languages; native proof-reading.

## Unreleased — 2026-12-07: International websites: currency, country, postal codes, any language

- Each website has its own **currency** (`business.currency`, ISO code, default INR) and **country** (`business.country`, default IN). Money is written for that country (`$19.99`, `₹12,34,567`, `1.234,50 €`). The wizard has a Country and a Currency box (and its hints name the currency instead of rupees); `input.json` takes `country` and `currency`.
- The online store takes **prices, delivery, free-delivery and discount amounts with up to two decimals** (19.99). Everything is held in cents or paise, rounded once. The Store setup screen, cart, checkout, order pages, staff pages and messages use the website's currency.
- The checkout asks for the **postal code of the country** (ZIP code, postcode … ; six digits for India, a looser rule where the country is not listed, none where the country has none). Online payment is offered only when the payment account takes the website's currency (Razorpay is still the only gateway); the Store setup says so when it does not.
- **Any language**: `languages` takes any two-letter codes (up to 12). The wizard lists 26 and takes any other code; texts are typed `A // B // C` in the order shown. The language name comes from the browser's language data; right-to-left languages get `dir="rtl"`; sentence endings follow the language. The website's own buttons and form messages exist in English and Hindi; in another language each missing text shows in English (the quality check warns, and says right-to-left layout was not checked).
- New demo CLIENT-0019: a gift shop in the United States (dollars with cents, ZIP code, English and Spanish).
- **Fixes after the full run:** the automatic checks (browser flow and server smoke test) now fill the address with a postal code of the website's own country (`postalSample` in `regions.ts`) and take off a discount code that the first product does not qualify for; the online-payment tests give the fake gateway the website's currency; the demo US shop has a sample service.
- **Spanish**: the buttons, form messages and notices of the website exist in Spanish (`packages/site-kit/src/i18n-es.ts`, same keys as English; a test checks that none is missing and that `{placeholders}` match). The texts of templates and profession packs (page titles, section headings, steps) are filled with Spanish from a phrase table (`packages/engine/src/phrases.ts`, `PHRASES.es`) when `es` is a chosen language; the customer's own texts are never filled in. More languages: add `PHRASES.<code>` and a pack like `i18n-es.ts`. Written by Claude: a native speaker must proof-read it.
- **French**: same as Spanish: `packages/site-kit/src/i18n-fr.ts` (formal *vous*; a no-break space before `? ! : ;`, checked by a test) and `PHRASES.fr` in `phrases.ts`. A test checks that French and Spanish have the same phrase list. New demo CLIENT-0020: a gift shop in France (euros, 5-digit postal code, **French is the first and default language**, English second). Test fixes found by it: the online-store tests now compare HTML-escaped texts (French has apostrophes), staff screens' money in English, and the "outside India" tests ask for English pages.
- Not yet: another payment gateway, translations in other languages, tax invoices by country, cents in the booking modules. See KNOWN_ISSUES 1za.

## Unreleased — 2026-12-07: Wizard boxes for choices and discount codes

- The dashboard wizard, box "11. Online store", has two new text boxes: **Choices** (one a line: product | choice as the product lists it | its own price | its own pieces; an empty price or count means the product's) and **Discount codes** (one a line: code | 10% or ₹100 | smallest order | most a percent takes off | first day | last day | orders allowed in all | one order for each phone yes or no | on yes or no; empty cells mean no limit). A choice must name a product in the list and have a price or a count; wrong lines are refused with the line shown.
- **Fix:** before this, opening a project that had choices in the wizard and saving it silently dropped them (the wizard rebuilt the products from its one box). Choices and codes now load into their boxes and are saved back.
- Tests in `tests/engine.test.ts`; also checked in the real dashboard. See KNOWN_ISSUES 1z.

## Unreleased — 2026-12-07: Online store, stage 3: discount codes

- The owner can give **discount codes** under Store setup: a percent (1 to 90) or whole rupees off the goods, with a smallest order, a limit on what a percent takes off, a first and last day, a number of orders allowed in all, and one order for each phone number; each code can be switched off or removed, and the screen shows how many times it was used. At most 50 codes. `input.json` takes `coupons`.
- The visitor types a code in the cart (`POST /shop/coupon`, 30 tries an hour for each address). The cart, checkout, order page, staff order page and the order messages show the discount. Delivery is free or charged by the goods after the discount; the customer always pays at least one rupee. A code that is switched off looks like one that does not exist.
- A use is counted when the order takes its pieces, by one statement that succeeds only while uses are left, so simultaneous buyers cannot pass the limit; it is given back (with the phone number) by the same statement that gives the pieces back, so exactly once, and counted again when a late payment revives an order. The online payment asks for the discounted total.
- Migration `0003_coupons.sql` (tables `store_coupon_use`, `store_coupon_phone`; columns `store_carts.coupon`, `store_orders.coupon`, `store_orders.discount`). Staff setup shows each code as a labelled card (works at phone width).
- The demo CLIENT-0018 has the sample code WELCOME10; the quality check tries a code in the cart when the store has one. The wizard takes codes too (see the next entry). Real Razorpay, email and WhatsApp stay NOT TESTED. See KNOWN_ISSUES 1z.

## Unreleased — 2026-12-06: Online store, stage 2: choices with their own price and count

- A size or a colour (a product's `options`) can now have **its own price** and **its own count** in the store. A choice with a count is taken from it; the others share the product's count. Orders record which count their pieces came from (`store_order_lines.source`), so they go back to the same one when cancelled, released or returned. New tables `store_choice_stock` and `store_choice_seen` (migration `0002_choices.sql`; orders placed before keep the old meaning).
- A choice is **one choice in every language**: it is kept as the first language names it (same place in the list), the product page, cart, order page and messages show it in the visitor's language, and words posted in another language are accepted.
- Product page and list: "From ₹…" when choices cost differently; each choice shows its price when it differs; a choice with no pieces left is shown but cannot be chosen; a product whose every choice is out shows as out of stock.
- Staff: **Stock** has a box for each choice (an empty box shares the product's count); **Store setup** has a price box for each choice (empty means the product's price). `input.json` store products take `choices`; a choice the product does not list is refused. The demo CLIENT-0018 has a red saree at a higher price with its own count, a sold-out green and a blue that shares the saree's count.
- The dashboard wizard takes choices since 2026-12-07. Real Razorpay, email and WhatsApp stay NOT TESTED. See KNOWN_ISSUES 1z.

## Unreleased — 2026-12-06: Online store

- New module `online-store` ("Orders", "Stock", "Store setup") for a shop (retail pack): the product page gets an **Add to cart** form (a choice such as a size when the product lists choices, and a number of pieces); the visitor sees the cart, gives name, phone, address, city and a six-digit pin code, chooses to pay online, on delivery or at the shop, and gets a private order page with status and tracking. Prices and delivery are read only from the shop's setup.
- Pieces in stock are taken by one statement per product that succeeds only when enough are left and given back exactly once (cancelled, expired unpaid, returned); a product can be left uncounted. A sold-out product shows "Out of stock" on its page and list.
- Online payment through the `payments` module: the whole amount on Razorpay's own page, the pieces held while paying (default 30 minutes, 15 to 60), confirmed only when the server asks Razorpay; an unpaid order is released, a late payment revives it if the pieces can still be taken, otherwise it is refused for a manual refund. Messages through `notifications` (payment due, received, paid, sent, cancelled; for the shop a new order and a visitor's cancellation).
- Staff screens: **Orders** (open, waiting for payment, sent, done, cancelled, all), one order with history, pack, send (courier and tracking number optional), delivered, cancel, return and private note; **Stock** (counts with a conflict check); **Store setup** (price of each product, delivery charge, free delivery from an amount, most pieces of one, ways to pay, time an unpaid order is kept, the shop's words on delivery and returns; saved in the database, the website file is not rewritten).
- Public limits per address, phone and hour (`SHOP_*` settings), honeypot, origin check, private cookie for the cart (SameSite Strict).
- Engine: wizard box "11. Online store", input `store`, generator adds the module when the retail pack has prices for catalogue products, pack flag `store`, schema `store`, reserved page slug `shop`; `website.overlays` and `refresh()` so that pages follow prices and stock; quality check (product, cart, checkout and order page in a real browser, then the staff flow: pack, tracking, sent, stock, setup), server smoke test, handover documents and a new demo (CLIENT-0018). The quality check no longer lists "cart and checkout" as not applicable for a website that has them. Planned modules inventory, order-management, online-payments, shipping and ecommerce were folded into this one.
- Real Razorpay, email and WhatsApp for orders are **NOT TESTED** (fake servers only). Hindi wording needs a proof-read. See KNOWN_ISSUES 1z.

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
