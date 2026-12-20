# Independent Technical Review and Test Plan Request — Universal Website Engine

**How to use:** paste everything below the horizontal line into a new ChatGPT conversation. The reviewer has no access to the source code or the running software. It works from this brief only, and produces a review and a test plan that a human then executes. Every result it proposes is a hypothesis until it is run.

---

## 1. Engagement

**Role.** Act as an independent principal QA engineer and software architect, hired to challenge a release-readiness claim. You are not here to reassure. Your value is in finding what is wrong, missing, untested or over-claimed.

**Client.** A small web agency in India. It builds websites for local businesses and sells them to paying customers.

**Product under review.** A private, internal "Universal Website Engine": software that manufactures complete websites from a questionnaire. One reusable backend (data, modules, admin area) sits under swappable visual designs. Each delivered website is an independent folder with its own Node.js server and SQLite database. It must run without the engine and without third-party services, apart from optional email, WhatsApp, Razorpay and Stripe.

**Decision to support.** "Is the platform ready to be sold to real customers, profession by profession, and what exactly must be done or proven first?"

**Out of scope.** Visual design quality, pricing, marketing, legal advice. Flag legal and compliance questions, but do not answer them.

## 2. Ground rules

1. Use only the facts in this brief. If a fact you need is missing, list it under "Information needed" instead of assuming it.
2. Do not invent features, standards clauses, library behaviour or statistics. If unsure, write `UNSURE` and say what would settle it.
3. Treat every statement of mine as a claim with an evidence level (section 5). Challenge claims whose evidence is weaker than the conclusion drawn from them.
4. Prefer a smaller number of well-justified findings over a long generic checklist. Every finding must name the concrete scenario in which it hurts a customer.
5. Distinguish clearly between *defect*, *gap* (not built), *risk* (built but unproven) and *preference*.
6. Write in clear English. No marketing language.

## 3. System description

### 3.1 Architecture
- Monorepo: site-kit (schema, components, renderer, server modules; copied into every export), engine (projects, generator), quality-engine, export-engine, private agency dashboard.
- A website is described by one JSON file validated by a strict schema. The generator turns a questionnaire plus a design template into that file. Static websites have no server. Dynamic websites add a Node server, a SQLite database with migrations, and an admin area.
- Backend features are **modules** (tables and migrations, public routes, admin screens, permissions, settings, tests, documentation). A delivered website contains only the modules it uses, together with their tests.
- Delivered packages may import only react, react-dom and zod from outside themselves.
- A person, never the software, approves a website for delivery.

### 3.2 Common backend (every dynamic website)

| Area | Capability |
|---|---|
| Access | Owner sign-in; staff accounts with roles owner, manager, employee; activity log; password reset by email; optional two-step sign-in (TOTP with one-time recovery codes); CSRF protection; rate limits; security headers |
| Requests | Public enquiry form with admin list and status; the business is told by email or WhatsApp about each new request; message templates with a send queue |
| Content | The owner edits business details, hours, social links, lists (services, products, team, FAQ, menu, plans, timetable, properties and others) and the words on every page, in every configured language; every save is a version that can be restored; the delivered site file is never rewritten |
| Forms | Custom forms defined by the agency (text, long text, email, phone, number, date, one choice, many choices, yes/no), validated on the server, listed in admin, exportable as CSV |
| Privacy | A privacy notice page; automatic deletion of finished requests older than a chosen number of months (off by default) |
| Languages | Visitors: English and Hindi (authored), Spanish and French (written by an AI, no native proof-reading). Admin area: English, Spanish, French. Money formatted per country and currency |

### 3.3 Profession logic

| Pack | Professions | Backend logic present |
|---|---|---|
| Healthcare | doctor, dentist, clinic, hospital, lab, physiotherapist, vet, pharmacy, nutritionist, wellness | Appointment requests; appointment booking (working hours, free-time picker, booking messages and reminders, optional advance payment) |
| Beauty and fitness | salon, spa, parlour, gym, yoga | Appointment booking; class timetable with seat booking |
| Food | restaurant, cafe, bakery, sweet shop, caterer, cloud kitchen | Menu; table booking; food order **requests** (not a full ordering system) |
| Hospitality | hotel, resort, guest house, travel agency, taxi | Room booking by dates; travel requests |
| Retail | clothing, saree, jewellery, grocery, electronics, furniture, gifts, hardware, books | Catalogue with a page per product; online store (cart, choices with own price and stock, discount codes, delivery rules, payment); product enquiries; invoices |
| Education | school, college, coaching, tutor, training centre | Admission enquiries only (no fees, batches or student records) |
| Property | real estate, builder, construction | Property list with filters, a page per property, site-visit requests |
| Professional | lawyer, CA, consultant, architect, engineer, designer, agency | Consultation requests with a checklist of documents to bring |
| Trades | electrician, plumber, cleaning, repair, logistics | Service requests; service areas |
| Creative | photographer, videographer, artist, event planner | Portfolio; event enquiries with a date |
| General and industry | NGO, startup, corporate, manufacturer, distributor | Enquiries and a product list only |

### 3.4 Not built
Membership, course management, quotation, reviews, CRM, customer management, search and filtering on every list, analytics, full online food ordering, staff management (shifts, payroll), an admin form builder, picture upload by the customer (images are changed only by the agency), changing page layout, design or SEO from the admin area.

### 3.5 Known limits
SQLite only (one server, no horizontal scaling). No multi-customer hosting or SaaS: each customer receives a separate exported folder. Designs are chosen by the agency per customer.

## 4. Verification already performed

### 4.1 Automated test suite
149 automated tests pass (server module tests, engine tests, security tests, export checks in a clean folder). The delivered package runs its own module tests inside its own folder.

### 4.2 Regression check of 20 demo websites
Method: a script unpacks each delivered ZIP in a clean folder, installs, builds, starts the server on its own port with an empty database, and records PASS, FAIL, BLOCKED or NOT APPLICABLE for each website and each check. It never edits a demo; it only runs the generator again and compares output. A deliberately broken copy was correctly reported FAIL.

Demo set: 20 fictional websites: general business (static and dynamic), clinic, two gyms, two restaurants, coaching institute, two hotels, real estate, two saree stores, chartered accountant, electrician, photographer, salon, two gift shops (Spanish/English and French/English), travel agency. One is static, nineteen are dynamic.

Latest full run: **20 PASS, 0 FAIL, 0 BLOCKED.**

| # | Check | How |
|---|---|---|
| 1 | Generation | The generator runs again; output compared with the earlier one |
| 2 | Profession modules | Expected modules per demo written by hand, independent of the generator; no other profession module may be present |
| 3 | Design | Theme colours, header and footer variant match the chosen template; built CSS contains the primary colour |
| 4 | Homepage | Status, business name, title, main heading |
| 5 | Navigation | Every menu page is linked, in every language, and every menu link opens |
| 6 | Pages | Every configured page in every language, plus product, property and form pages |
| 7 | Assets | Every image, script, style sheet and font requested by the pages; no broken image in the browser |
| 8 | Languages | `lang` attribute; script of the text (Hindi pages contain Hindi, others do not); translated form button |
| 9 | Form rendering | Action, send button and a label for every field; no overflow on a phone |
| 10 | Form submission | Contact form and custom form filled and sent from the page in real Chrome or Edge |
| 11 | Admin sign-in | Through the page; a wrong password is refused |
| 12 | Content edit | A change saved in admin appears on the public page |
| 13 | Database isolation | Database file is new and inside the package folder; test data of one website is in no other database |
| 14 | Restart | The edit, the sign-in and the enquiry survive a server restart |
| 15 | Independence | Only react, react-dom, zod and tooling are dependencies; no file mentions the engine or the host computer; the pages request nothing from outside the website |
| 16 | Console | No console error or failed request on any page, desktop and 390 px phone, plus the admin pages visited |
| 17 | Links | Every internal link of every page opens |
| 18 | Mobile | No sideways scroll on a phone; the phone menu opens |

Profession flows, performed by a visitor in the browser **on desktop, on a 390 px phone and on the pages of the second language**, then looked up in the staff list, and also run over HTTP (a flow passes only if both agree): appointment booking, class seat, restaurant table, hotel room by dates, property site visit request, product catalogue, cart to cash-on-delivery checkout.

## 5. Claims register (challenge these)

| Claim | Evidence level |
|---|---|
| The common backend behaves as described in 3.2 | Automated tests; partly seen in a browser on one demo |
| Two-step sign-in works | Automated tests with RFC 6238 published test values and an independent Python calculation; **not** with a real authenticator app |
| Booking, seat, table, room, visit and cart flows work for a visitor | Automated tests; clicked in a browser on three viewports/languages on demo data |
| Emails and WhatsApp messages are produced and queued | Automated tests against a fake mail sender; **never sent through a real provider** |
| Razorpay and Stripe payment logic is correct | Automated tests with simulated provider replies; **never run against the real services, not even in their test modes** |
| Exported websites run alone | Clean-folder install, build, tests and server smoke test; regression above |
| Security measures (CSRF, rate limits, headers, access control, password handling) are sound | Automated tests and own secret scan; **no external penetration test** |
| Spanish and French are correct | **Not verified** by any native speaker |
| The privacy page is legally adequate | **Not verified**; it is a draft |

## 6. Not tested
Real payments and webhooks (Razorpay, Stripe); real SMTP and WhatsApp delivery; a real authenticator app; a real server with HTTPS and a domain; load and concurrency; accessibility with a screen reader; tablet layout; Spanish and French wording; legal text; backup and restore on a real host; upgrade of an already delivered website to a newer engine version; behaviour with real customer content (long texts, real photographs, unusual characters).

## 7. Deliverables

Produce all five, in this order, in Markdown.

**D1. Readiness verdict.** One of: *Ready*, *Ready with conditions*, *Not ready*, per profession pack, with a three-line justification each. Then one overall verdict.

**D2. Gap and risk register.** A table with the columns: `ID | Area | Finding | Type (defect / gap / risk / preference) | Customer scenario in which it hurts | Severity | Evidence needed to close it`.
Severity scale:
- **P0** blocks selling: data loss, security breach, wrong money, a core flow that does not work.
- **P1** must be fixed before the first paying customer in that profession.
- **P2** should be fixed soon; workaround exists.
- **P3** improvement.

**D3. Test plan.** Cases grouped as: access and security; enquiries and messages; content editing; custom forms; each profession pack; payments in provider test mode; privacy and data deletion; backup, restore and upgrade; mobile and Hindi display; operations (restart, disk full, clock change). Every case has: `ID | Objective | Preconditions | Steps | Expected result | PASS/FAIL criterion | Tool (browser / curl / DB inspection) | Priority`. Cases must be executable by someone who has only the delivered website folder.

**D4. Release gate.** A short, ordered checklist of conditions that must all be true before a website is delivered to a paying customer, each measurable.

**D5. Regression check review.** What the regression in 4.2 still misses, and the ten additional cases you would add first, ranked by the defects they would most likely catch.

Also provide:
- **Top ten failure scenarios** in front of a paying customer, each with one cheap check.
- **Recommended order of the remaining work**, with a rough size (S / M / L) for each item, and which items depend on others.
- **Information needed**: questions whose answers would change your verdict.

## 8. Quality bar for your answer
- No finding without a concrete scenario and a way to confirm it.
- No generic advice that would apply to any website.
- Where a claim in section 5 is stronger than its evidence, say so explicitly.
- Mark every unverifiable statement `UNSURE`.
- Keep the whole answer scannable: tables for registers, numbered steps for tests.
