# Project status — verified 2026-12-06 (version 0.1.0 plus bakery designs, Phase 3 foundation, clinic pack, three more clinic designs, salon, fitness, food, education, hotel, travel, property, project, retail, professional, trades, logistics, events and portfolio packs, appointment booking stage 1, appointment booking stage 2: email and WhatsApp messages, appointment booking stage 3: online advance payment, booking stage 4a: class seats, and booking stage 4b: restaurant tables)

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

## Verified on this PC (Windows 11, Node 26.14.0)
| What | Result |
|---|---|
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
| Public server with HTTPS, nginx, Docker, Node 24, Linux/macOS, load, security audit | NOT TESTED |
| Lighthouse | NOT TESTED |

Measured on the demo: quality check about 11 s static, 31 s dynamic; export with verification about 9 s static, 25 s dynamic.

## Status by level
- **Tested:** static and catalogue generation, 30 sections, 19 templates, 71 industries, English/Hindi, export and verification, backups, edit protection, dashboard core, CLI; dynamic modules `customer-accounts`, `enquiry-management`, `appointment-requests`, `appointment-booking`, `class-seats`, `table-bookings`, `notifications` and `payments` (fake servers only), `food-requests`, `admission-enquiries`, `travel-requests`, `site-visits`, `product-enquiries`, `consultation-requests`, `service-requests`, `event-enquiries`, `content-editing`; clinic, salon, fitness, food, education, hotel, travel, property, project, retail, professional, trades, logistics, events and portfolio packs.
- **Built, not tested live:** Netlify/Vercel/nginx/Docker configurations, enquiry form with an external service, "mark delivered/published", dynamic deployment.
- **Not built:** PostgreSQL, password reset, staff account screens, image editing, blog, visual editor, booking stage 4c (hotel rooms), refunds by the website, invoices or GST receipts, a second payment gateway, SMS, email or phone verification of visitors, email for enquiry forms (the messages module can carry it), group and recurring bookings, calendar sync, e-commerce, AI generator, deployment centre, quotations/invoices, upgrades.
- **Not production-ready yet:** dynamic websites need a trial deployment with HTTPS; Hindi proof-reading; real photographs; first real customer trial.

## Waiting on the owner
- Restart the dashboard (the one started earlier runs the old program).
- Try the clinic demo and say what the form and admin area still need.
- Proof-read the Hindi clinic wording.
- Try the salon and gym demo and say what they still need.
- Try the restaurant demo (table and order requests, menu editing) and say what it still needs; proof-read its Hindi wording.
- Try the coaching demo (admission enquiry, follow-up, batches) and say what it still needs; proof-read its Hindi wording.
- Try the booking demo (visitor chooses a time, staff calendar, working times, holidays) and say what it still needs; proof-read its Hindi wording.
- Decide: designs for any profession, whether booking stage 4c (hotel rooms) or the online store comes next, and whether to try a real deployment (hosting may cost money).
- Messages: to try real email, give a customer's own mail account details (they go only into the server's `.env`); for automatic WhatsApp, the customer needs their own Meta business account, number, payment method and approved templates (Meta charges per delivered message). Nothing has been bought or connected.
- Payments: to try advance payment, the customer (or the owner, for a trial) creates their own Razorpay account and gives **test keys** (`rzp_test_…`, no real money); they go only into the server's `.env`, with `PUBLIC_ORIGIN`. Live keys need the customer's verified (KYC) account, an https address and the owner's approval. Razorpay charges the business a fee per payment (2% plus 18% GST on the fee on its pricing page in May 2026). Nothing has been created, bought or connected.
- Try the gym demo with class seats (CLIENT-0015: Book a seat button on the timetable, choose a class and seats, the staff register, Class times) and say what it still needs; proof-read its Hindi wording.
- Try the restaurant demo with table bookings (CLIENT-0016: Book a table button on the reservation page, choose guests, day and time, the staff plan of a day, Table setup) and say what it still needs; proof-read its Hindi wording.
- Try the photographer demo (work list, date enquiry, hold or book the days, editing the work) and say what the events and portfolio packs still need; proof-read their Hindi wording.
- Try the accountants demo (consultation request, confirm, document lists) and say what the professional pack still needs; proof-read its Hindi wording.
- Try the electrician demo (service request, fix a day, job status, areas) and say what the trades and logistics packs still need; proof-read their Hindi wording.
- Try the shop demo (list filter, product page, enquiry, product editing) and say what the retail pack still needs; proof-read its Hindi wording.
- Try the hotel demo (booking request, confirm, room editing) and say what the hotel, travel agency and taxi packs still need; proof-read their Hindi wording.
- Try the property demo (list filter, property page, site visit request, property editing) and say what the property and project packs still need; proof-read their Hindi wording.
- No real customer export has been approved; demo exports are DRAFTS on purpose.

See `documentation/KNOWN_ISSUES.md`. Local demo data: CLIENT-0001 (static demo), CLIENT-0002 (archived dashboard test), CLIENT-0003 (dynamic demo), CLIENT-0004 (clinic demo), CLIENT-0005 (gym demo), CLIENT-0006 (restaurant demo), CLIENT-0007 (coaching demo), CLIENT-0008 (hotel demo), CLIENT-0009 (property demo), CLIENT-0010 (saree shop demo), CLIENT-0011 (accountants demo), CLIENT-0012 (electrician demo), CLIENT-0013 (photographer demo), CLIENT-0014 (salon with booking demo), CLIENT-0015 (gym with class seats demo), CLIENT-0016 (restaurant with table bookings demo).
