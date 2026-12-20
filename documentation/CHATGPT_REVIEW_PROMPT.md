# Prompt to give ChatGPT for an independent review

Copy everything below the line into ChatGPT. It cannot see the code, so it reviews the description and writes a test plan; it does not run anything.

---

You are a senior QA lead and software architect. I run a small web agency in India. I built a private "Universal Website Engine": software that manufactures websites for clients (clinics, salons, restaurants, shops, hotels, lawyers, builders, electricians and so on). One reusable backend (data and modules) sits under swappable designs. Exported websites must work without the engine (own Node server, SQLite database, no outside services needed except optional email, WhatsApp, Razorpay, Stripe).

Please do three things:
1. Find what is missing or risky in what I describe, per profession.
2. Write a concrete test plan (numbered test cases: steps, expected result, how to tell PASS or FAIL) that a person can run in a browser or with curl on a generated website.
3. Rank the remaining work by how much it blocks selling websites to real clients.

Do not assume anything works. Use only the facts below. If a fact is missing, say what you would need to know. Do not invent features.

## What is built (all verified by automated tests: 149 of 149 passing; demo of 20 websites generated, all passed my own quality check)

Common backend (every dynamic website):
- Owner sign-in, staff accounts with roles (owner, manager, employee), activity log, password reset by email, optional two-step sign-in (TOTP with recovery codes), CSRF protection, rate limits, security headers.
- Enquiry form with admin list and status; email or WhatsApp message to the business for every new request; message templates with a send queue.
- Content editing by the owner: business details, opening hours, social links, lists (services, products, team, FAQ, menu, plans, timetable, properties and more), and the words on each page (titles, headings, paragraphs, buttons, footer note) in every language. Versions can be restored; the delivered site file is never rewritten.
- Custom forms: the agency defines forms with its own questions (text, long text, email, phone, number, date, one choice, many choices, yes/no); answers are validated on the server, listed in admin, exportable as CSV, with status.
- Privacy notice page, automatic deletion of old finished requests after a chosen number of months.
- Languages: English and Hindi for visitors; Spanish and French for visitors and admin (wording written by an AI, not proof-read by a native speaker). Money is written per country and currency.

Profession logic:
- Healthcare (doctor, dentist, clinic, hospital, lab, physio, vet, pharmacy, nutritionist, wellness): appointment requests; appointment booking with working hours, a free-time picker, reminders and an optional advance payment.
- Beauty and fitness (salon, spa, parlour, gym, yoga): appointment booking; class timetable with seat booking.
- Food (restaurant, cafe, bakery, sweet shop, caterer, cloud kitchen): menu, table booking, food order requests (requests only, not a full ordering system).
- Hospitality (hotel, resort, guest house, travel agency, taxi): room booking, travel requests.
- Retail (clothing, saree, jewellery, grocery, electronics, furniture, gifts, hardware, books): product catalogue with a page per product, online store (cart, size/colour with own price and stock, discount codes, delivery rules, payment), product enquiries, invoices (GST-style numbering and PDF-like print view).
- Education (school, college, coaching, tutor, training centre): admission enquiries (no fees, batches or student records).
- Property (real estate, builder, construction): property list with filters, a page per property, site-visit requests.
- Professional (lawyer, CA, consultant, architect, engineer, designer, agency): consultation requests with a checklist of documents to bring.
- Trades (electrician, plumber, cleaning, repair, logistics): service requests, service areas.
- Creative (photographer, videographer, artist, event planner): portfolio, event enquiries with a date.
- General and industry (NGO, startup, corporate, manufacturer, distributor): enquiries and a product list only.

## What is NOT built or NOT tested
Not built (planned): membership, course management, quotation, reviews, CRM, customer management, search/filter on all lists, analytics, full online food ordering, staff management (shifts, payroll), an admin form builder, picture upload by the client (images can only be changed by the agency), changing page layout, design or SEO from the admin area.
Not tested against the real thing: real Razorpay and Stripe payments and webhooks, real SMTP email, real WhatsApp delivery, a real authenticator phone app, a real server with HTTPS and a domain, load with many visitors, accessibility with a screen reader, Spanish and French wording, the legal text of the privacy page (a draft, not reviewed by a lawyer).
Known limits: SQLite only (one server, no multi-server), no SaaS or multi-client hosting (each client gets its own exported folder), designs are chosen by me per client.

## Output format
1. A table: profession pack | what a real client would still expect | missing or risky | severity (blocker / important / nice).
2. A test plan grouped as: sign-in and security, enquiries and messages, content editing, custom forms, each profession pack, payments (test mode), privacy and data deletion, mobile and Hindi display. Each case: ID, steps, expected result, PASS/FAIL criterion.
3. The ten most dangerous ways this could fail in front of a paying client, with one cheap check for each.
4. A recommended order for the remaining work.
Mark anything you are unsure of as "UNSURE" rather than guessing.
