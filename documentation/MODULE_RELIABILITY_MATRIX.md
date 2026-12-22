# Module reliability matrix (Phase 0 audit)

Date: 2026-12-22, commit `dde607e`. Read-only audit. The numbers below were counted from the source with a script (`rows` = per module folder, tests excluded from the source count). The last two test columns are **text searches in the module's test files** (the strings 401/403, `Promise.all`, and "escap", "&lt;" or "<script"). They show that such a test probably exists, not that it is complete; each "no" means no such test was found by the search.

Last full run: 157 of 157 tests PASS (2026-12-22). A module's own tests run inside every generated website that includes it, and inside every export.

| Module | Source lines | Migr. | Own tests | Routes (public) | Permissions | Rate limit on public input | UNIQUE / FK in schema | Permission tests (401/403) | Concurrency test | Escaping test |
|---|---:|---:|---:|---|---|---|---|---|---|---|
| admission-enquiries | 462 | 1 | 9 | 9 (2) | admissions.delete, admissions.read, admissions.update | yes | 0 / 0 | yes | no | yes |
| appointment-booking | 2123 | 3 | 63 | 19 (5) | bookings.delete, bookings.read, bookings.setup, bookings.update | yes | 1 / 4 | yes | yes | yes |
| appointment-requests | 448 | 1 | 10 | 9 (2) | appointments.delete, appointments.read, appointments.update | yes | 0 / 0 | yes | no | yes |
| class-seats | 1979 | 1 | 25 | 18 (4) | seats.delete, seats.read, seats.setup, seats.update | yes | 1 / 4 | yes | yes | no |
| consultation-requests | 518 | 1 | 7 | 10 (2) | consultations.delete, consultations.read, consultations.update | yes | 0 / 0 | yes | no | yes |
| content-editing | 877 | 1 | 11 | 4 (0) | — | n/a (no public input) | 0 / 1 | yes | no | yes |
| custom-forms | 426 | 1 | 13 | 9 (2) | forms.delete, forms.read, forms.update | yes | 0 / 0 | yes | no | yes |
| customer-accounts | 1144 | 3 | 43 | 30 (8) | activity.read, staff.manage | yes | 1 / 6 | yes | no | yes |
| enquiry-management | 331 | 1 | 11 | 8 (2) | enquiries.delete, enquiries.read, enquiries.update | yes | 0 / 0 | yes | no | yes |
| event-enquiries | 510 | 1 | 8 | 10 (2) | events.delete, events.read, events.update | yes | 0 / 0 | yes | no | yes |
| food-requests | 493 | 1 | 11 | 9 (2) | requests.delete, requests.read, requests.update | yes | 0 / 0 | yes | no | yes |
| invoicing | 954 | 1 | 23 | 16 (0) | invoices.read, invoices.settings, invoices.write | n/a (no public input) | 2 / 1 | yes | yes | no |
| membership | 467 | 1 | 9 | 9 (0) | members.delete, members.read, members.write | n/a (no public input) | 0 / 0 | yes | no | yes |
| notifications | 894 | 1 | 10 | 8 (0) | messages.send, messages.setup | yes | 1 / 1 | yes | no | no |
| online-store | 2593 | 3 | 56 | 21 (8) | shop.delete, shop.read, shop.setup, shop.stock, shop.update | yes | 2 / 6 | yes | yes | no |
| payments | 926 | 1 | 0 | 8 (3) | payments.manage, payments.read | yes | 2 / 0 | no | no | no |
| product-enquiries | 423 | 1 | 8 | 9 (2) | product-enquiries.delete, product-enquiries.read, product-enquiries.update | yes | 0 / 0 | yes | no | yes |
| quotations | 595 | 1 | 10 | 13 (0) | quotations.read, quotations.write | n/a (no public input) | 1 / 1 | yes | no | yes |
| reviews | 303 | 1 | 10 | 8 (2) | reviews.delete, reviews.read, reviews.update | yes | 0 / 0 | yes | no | yes |
| room-bookings | 2126 | 1 | 28 | 18 (4) | rooms.delete, rooms.read, rooms.setup, rooms.update | yes | 1 / 4 | yes | yes | no |
| service-requests | 527 | 1 | 8 | 10 (2) | jobs.delete, jobs.read, jobs.update | yes | 0 / 0 | yes | no | yes |
| site-visits | 479 | 1 | 8 | 10 (2) | visits.delete, visits.read, visits.update | yes | 0 / 0 | yes | no | yes |
| table-bookings | 2027 | 1 | 29 | 18 (4) | tables.delete, tables.read, tables.setup, tables.update | yes | 1 / 4 | yes | yes | no |
| travel-requests | 526 | 1 | 9 | 9 (2) | travel.delete, travel.read, travel.update | yes | 0 / 0 | yes | no | yes |

## Overall result per module

Statuses: PASS = tests exist and passed, no finding in this audit. WARNING = works and is tested, with the finding named. NOT TESTED = needed for production but never exercised. Codes R1 to R10 refer to `PRODUCTION_EXCELLENCE_BASELINE.md`, section 5.

| Module | Result | Reason |
|---|---|---|
| customer-accounts (sign-in, staff, reset, two-step, activity log) | WARNING | 43 tests including 24 permission and sign-in checks; password reset and new-request emails were never tried with a real mail provider (NOT TESTED) |
| content-editing | PASS | version check on edits (conflict test), escaping test, 11 tests; image and layout editing do not exist by design |
| enquiry-management | WARNING | R3 (no duplicate-submit guard); otherwise PASS |
| appointment-requests, admission-enquiries, consultation-requests, event-enquiries, food-requests, product-enquiries, service-requests, site-visits, travel-requests | WARNING | Each: public form with per-visitor and per-hour limits, permission tests, escaping test. R3 for all. No concurrency test (not needed: no counted resource, except admission seats, which uses one atomic conditional update and has its own test) |
| custom-forms | WARNING | R3; answers are checked against the questions; 13 tests |
| reviews | WARNING | R3; public reviews are held until staff approve (tested) |
| membership | PASS | staff only, single-row writes, 9 tests, optimistic version check on edit |
| invoicing | WARNING | R1: invoice header and lines are written in separate statements; concurrency tests for numbering (2); NOT TESTED against any country's tax rules (known issue 1zb) |
| quotations | WARNING | R1 as invoicing (a failed line insert deletes the draft header by hand); concurrency of numbering not tested (single statement plus UNIQUE on `seq`); 10 tests |
| notifications | WARNING | Real email and WhatsApp never tried (NOT TESTED); tested against local fake servers only |
| payments | WARNING | No test file of its own, but it is tested through the booking, seats, rooms, tables and store tests (replayed notice, lapsed, late payment, refund); real Razorpay and Stripe NOT TESTED |
| appointment-booking, class-seats, table-bookings, room-bookings | WARNING | Atomic conditional updates and concurrency tests exist (63, 25, 29, 28 tests); R1 for the steps around payment confirmation; real payment NOT TESTED |
| online-store | WARNING | 56 tests, seven concurrency tests (stock, last piece, discount-code use); R1: stock is taken line by line and put back by hand on failure, so a crash between statements can lose stock; real payment NOT TESTED |

No module is marked FAIL. No critical defect was found by reading and counting; defects that only running attacks would reveal are covered by `SECURITY_AUDIT.md` (what was and was not exercised).

## Checks the audit prompt asked for, and where each stands

| Check | Status | Note |
|---|---|---|
| Schema and migrations | PASS | 31 migration files (30 in the modules, the rest core), run in order; applied in a transaction (`BEGIN IMMEDIATE`) with a checksum; the server refuses to start with pending migrations |
| Migration ordering and compatibility | PASS | Run in every export's server smoke test and the regression (20 sites, empty database). Upgrading a database that already holds data across module versions is NOT TESTED outside module tests |
| Rollback of a migration | NOT APPLICABLE | Forward-only design; recovery is by restoring a backup (see restore finding R2) |
| Input validation | PASS (read, tested) | Per-field checks, control characters refused, body size limit 16 KiB per route, number and date checks (tested in each module) |
| Authentication and authorization | PASS (code read) | Enforced in `app.ts` before the handler, never in the page; see `SECURITY_AUDIT.md` |
| Duplicate submissions | WARNING | R3 |
| Concurrent requests | WARNING | Good where a resource is counted; none elsewhere; R1 |
| Customer isolation | WARNING | One website per customer with its own database, so tenants do not share tables; engine-level isolation tests are missing (`SECURITY_AUDIT.md`, section 3) |
| Admin interface on mobile | PASS for membership, quotations, reviews, seats and the booking modules (phone-size looks); NOT TESTED for the other request modules in this audit | |
| Export compatibility | PASS | Every module is in at least one of the 20 regression sites or in the dynamic tests; the regression passed 20 of 20 |
| Documentation | WARNING | `MODULE_REGISTRY.md` is generated and complete; per-module behaviour notes live in `KNOWN_ISSUES.md` and the export documents, not in one place per module |

## Coupling

- `quotations` imports `calc`, `document` and helpers from `invoicing` (a direct import). Acceptable now because `dynamic.json` declares the dependency and the test checks it; if more modules print documents, a shared `documents` helper is the cleaner place.
- `notifications` and `payments` are reached through small interfaces found by scanning `app.modules` (for example `payerOf`), not by imports.
- No circular imports were found among modules.
