# Universal Website Development Engine: work report (to 2026-12-22)

This report is written so that it can be pasted into another AI assistant (for example ChatGPT) to ask questions about what was built, what was tested, and what to do next. It is honest about what was not tested.

## 1. What the project is

A private tool of one agency (owner: a solo agency owner in India). It manufactures websites for small businesses (clinics, gyms, restaurants, coaching institutes, hotels, shops, accountants and others). It is not a public website builder and not a SaaS (the owner said "not now").

Core idea: one strong **backend** (data, modules, sign-in) reused for every profession, and **designs (templates)** changed on top of it, so a new client site needs mostly design work.

Fixed rules set by the owner:
- The agency builds every website. Clients never build or restructure their own site. Clients may only edit content.
- Exported websites must run without the engine (the shipped code imports only itself plus `react`, `react-dom`, `zod`).
- Never invent customer facts (prices, reviews, qualifications, contacts). Missing data stays a placeholder that blocks delivery.
- Never report an untested feature as passed. Results are PASS / FAIL / WARNING / NOT TESTED / NOT APPLICABLE.
- Only a person approves a website for a real customer (the assistant never does).
- Customer data is never committed to Git or mixed between clients.
- Pinned dependencies; licence checked before adding one.

## 2. How it is built

Repository (TypeScript, npm workspaces): `packages/site-kit` (schema, page sections, server modules, copied into every export), `packages/engine` (projects, registries, generator), `packages/quality-engine`, `packages/export-engine`, `apps/agency-dashboard`, plus JSON registries for industries, templates and modules, `tests/` and `scripts/`.

Workflow for one customer: create project, choose profession and design, enter details, generate, preview, quality check (including a real browser at desktop and phone size), human approval, export a ZIP, and an independent clean-folder check (unzip, install, build, start with an empty database).

Two kinds of website:
- **Static** (no server).
- **Dynamic**: a small Node server with a database, migrations, secure owner sign-in, roles, staff accounts, activity log, two-step sign-in, password reset by email, privacy page and the modules below.

Every backend feature is a **module**: tables and migrations, public routes, admin screens, permissions, settings, its own tests, and documentation. Staff screens exist in English, Hindi, Spanish and French (Spanish and French wording is machine-written and not proof-read by a native speaker). Public sites can be multilingual with their own currency and country.

## 3. Server modules available (24)

Enquiries and requests: customer-accounts (sign-in, staff), enquiry-management, appointment-requests, food-requests, admission-enquiries, travel-requests, site-visits, product-enquiries, consultation-requests, service-requests, event-enquiries, custom-forms.

Booking and money: appointment-booking, class-seats, table-bookings, room-bookings, notifications (email and WhatsApp messages), payments (Razorpay and Stripe), online-store (cart, choices with own price and count, discount codes), invoicing, quotations.

Content and people: content-editing, reviews, membership.

## 4. What was done in the latest stretch (this window)

1. **Reviews module**: visitors write a review, staff approve it, only approved reviews are shown. Spanish and French staff words added. Checked in a browser on desktop and at phone size.
2. **Batch seats** (coaching institutes): a batch can have a seat limit. Admissions cannot go beyond it (done in one atomic database statement); staff see seats taken. Checked in a browser.
3. **Membership module** (gyms and similar): staff list of members with "ends soon", "expired", "active", "paused", "ended", renew (1/3/6/12 months), pause, search. Staff only. No automatic reminders are sent; a WhatsApp reminder is opened by hand.
4. **Quotations module** (commit `9bbfaa2`): staff (owner and manager) write a quotation with lines and tax, issue it (it gets a running number such as QUO-0001 and is locked), print or save as PDF, record that the customer accepted or declined, and from an accepted one make a draft invoice (once only). Expired is computed from the valid-until date. Nothing is sent by the website.
5. **Demos updated** (commit `adc3d90`): three demos now use the newer modules (gym with membership, coaching institute with 30 seats, accountants with quotations). All 20 delivered demo ZIPs were exported again and verified.
6. A shipped admissions test was fixed: with many seats it hit the one-hour limit per visitor, so the test now clears the limit between admissions.
7. Small display fix in progress: the status links on the quotations list ("draft, issued, ...") are shown with a capital first letter (CSS only). Type check, lint and the two quotations tests pass; it was not looked at in a browser, so the visual result is NOT TESTED.

Items 1 to 6 are committed locally; item 7 is not committed yet. Everything up to the quotations module is also on the public GitHub repository `Hreyanshyadhuvanshi/universal-website-designer` (the demo commit and item 7 are not pushed). Pushes use a no-reply email because GitHub rejects the owner's private email.

## 5. Test results (honest table)

| What | Result |
|---|---|
| Full automated test run after quotations (4 files) | PASS, 157 of 157 |
| Module tests shipped with each generated site (quotations: numbering, locking, accept/decline/expired, one invoice from one quotation, print page, access, escaping, search) | PASS |
| A generated site with quotations through quality check, clean-folder tests and delivery | PASS |
| Regression of the 20 demo websites (each unpacked from its delivered ZIP in a clean folder, installed, built, started with an empty database; 18 checks plus 6 profession flows) | PASS, 20 of 20 after the demo update |
| New screens seen in a real browser (membership list with active, expired, ends soon; seats on the batch card; quotation list and number) | PASS |
| Quotations: Spanish screens, print page, accept, make invoice with same total, phone-size form | PASS |
| French screens in a browser (membership, quotations), phone size for the three updated demos | NOT TESTED |
| Hindi, Spanish and French wording read by a native speaker | NOT TESTED |
| Real Razorpay or Stripe payments, real email sending, real WhatsApp sending | NOT TESTED (only test servers and signed test notices) |
| Seats full-state refusal on the updated coaching demo itself | NOT TESTED in that demo (PASS in the module test) |
| Status-link capitalisation fix (item 7 above): type check, lint, two quotations tests | PASS; seen in a browser: NOT TESTED |

## 6. Known gaps and risks

- Not built: sending quotations by email, a customer link to accept online, quotation versions, expiry reminders, CRM (following up enquiries as leads), a client-facing builder (rejected by the owner).
- The quotation and invoice line forms use duplicated code; merging them is a possible cleanup.
- Seats left are not shown to visitors (public pages are static); the limit is enforced when staff admit a student.
- The error message "Please check: ..." lists English field names even in Spanish and French.
- The full automated run takes about 48 minutes on this PC, which also renders documentaries; heavy work is checked against running processes first.

## 7. Suggested next steps (for the owner to choose)

1. CRM: follow up enquiries as leads.
2. Merge the duplicated quotation and invoice line-form code.
3. Browser check of French screens and phone size for the updated demos.
4. More designs, only when the owner names a profession or gives a reference link (the assistant does not choose designs on its own).

## 8. Questions you can ask the reviewer

- Is the module architecture (one module = tables, routes, admin screens, permissions, tests) sound for 30+ modules?
- Which of the NOT TESTED items carry the most risk before a real customer goes live?
- Is the plan "backend first, designs on top" a good order for the next three features?
- Any security concerns for a small Node server with its own embedded database shipped to many separate customers?
