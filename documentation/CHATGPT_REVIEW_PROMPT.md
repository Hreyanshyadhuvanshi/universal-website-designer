# Prompt to give ChatGPT for an independent review

Copy everything below the line into ChatGPT. It cannot see the code, so it reviews the description and writes a test plan; it does not run anything.

---

You are a senior QA lead and software architect. I run a small web agency in India. I built a private "Universal Website Engine": software that manufactures websites for clients (clinics, salons, restaurants, shops, hotels, lawyers, builders, electricians and so on). One reusable backend (data and modules) sits under swappable designs. Exported websites must work without the engine (own Node server, SQLite database, no outside services needed except optional email, WhatsApp, Razorpay, Stripe).

Please do three things:
1. Find what is missing or risky in what I describe, per profession.
2. Write a concrete test plan (numbered test cases: steps, expected result, how to tell PASS or FAIL) that a person can run in a browser or with curl on a generated website.
3. Rank the remaining work by how much it blocks selling websites to real clients.

Do not assume anything works. Use only the facts below. If a fact is missing, say what you would need to know. Do not invent features.

## What is built (all verified by automated tests: 149 of 149 passing; 20 demo websites generated, all passing my own quality check and the regression check described below)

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

## Regression check of the 20 demo websites (already done; please judge whether it is enough)
I have 20 fictional demo websites (one static, 19 dynamic): general business (static and dynamic), clinic, two gyms, two restaurants, coaching institute, two hotels, real estate, two saree stores, chartered accountant, electrician, photographer, salon, two gift shops (Spanish/English and French/English), travel agency. A script (`npm run regression`, about 7 minutes) unpacks each delivered ZIP in a clean folder, installs, builds, starts it on its own port with its own empty database, and gives every website its own PASS, FAIL, BLOCKED or NOT APPLICABLE. Last full run: 20 PASS, 0 FAIL, 0 BLOCKED. A deliberately broken copy was correctly reported FAIL.
Checks per website: (1) the generator runs again and gives the same output; (2) the right profession modules are loaded and no other profession module (expected list written by hand, not taken from the generator); (3) the theme, header and footer match the chosen design and the built CSS contains its colour; (4) home page; (5) every menu link opens and every menu page is linked; (6) every configured page in every language, plus product, property and form pages; (7) every image, script, style sheet and font that the pages ask for, and no broken image in the browser; (8) language attribute, script of the text (Hindi pages contain Hindi, English pages do not) and translated form wording; (9) forms have an action, a send button and a label for every field (a style-sheet-only list filter is excluded); (10) in a real Chrome or Edge the contact form and the custom form are filled and sent from the page; (11) admin sign-in through the page, and a wrong password is refused; (12) an edit saved in the admin area shows on the public page; (13) the database file is new, inside the package folder, and test data of one website is in no other website's database; (14) after a server restart the edit, the sign-in and the enquiry are still there; (15) the package depends only on react, react-dom, zod and tooling, no file mentions the engine or this computer, and the pages ask for nothing outside the website; (16) no console error or failed request on any page on desktop and on a 390 px phone, plus the admin pages visited; (17) every internal link of every page opens; (18) no sideways scroll on a phone, the phone menu opens.
Profession flows, done by a visitor in the browser on desktop, on a 390 px phone and on the pages of the second language, then looked for in the staff list, and also run over HTTP (a flow passes only if both agree): appointment booking (service, free time), class seat, restaurant table, hotel room (dates), property site visit request, product catalogue pages, cart to cash-on-delivery checkout.
What this check does NOT cover: real payments, real email and WhatsApp, HTTPS, screen readers, load, tablet size, wording of Spanish and French, the legal text; the demo websites contain fictional sample text and no real photographs; the expected module lists are my own judgment.
Please say what a regression check like this still misses and what extra cases you would add.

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
