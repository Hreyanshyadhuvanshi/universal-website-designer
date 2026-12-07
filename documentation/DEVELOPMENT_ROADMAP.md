# Roadmap

| Phase | Scope | State |
|---|---|---|
| 0 | Environment audit, architecture, schema, contracts, repository, tests | Done |
| 1 | Projects, dashboard, industry and component registries, generator, preview | Done (first version) |
| 2 | Static factory: components, themes, 12 templates, export, clean-folder test | Working; see gaps below |
| 3 | Backend, migrations, authentication, customer admin, CMS, enquiries, blog | Foundation done: database, migrations, sign-in, enquiries, basic content editing, verified export. Open: PostgreSQL, blog and page editing, media upload, account screens, notifications |
| 4 | Visual editor (evaluate Puck first), autosave, undo/redo | Not started |
| 5 | Appointment booking | Stage 1 done (free times, private link, staff calendar, working times). Stage 2 done (email and WhatsApp messages and reminders; real sending NOT TESTED). Stage 3 done (online advance payment through the customer's own Razorpay account; real Razorpay NOT TESTED). Stage 4a done (class seats for a gym; real payment and messages NOT TESTED). Stage 4b done (restaurant tables; real payment and messages NOT TESTED). Stage 4c done (hotel rooms by the night; real payment and messages NOT TESTED). Stage 4 is complete |
| 6 | E-commerce, payments, invoices, quotations | Stage 1 done 2026-12-06: online store (module `online-store`: cart, orders, stock, delivery, cash on delivery, collection and online payment; real Razorpay, email and WhatsApp NOT TESTED). Stage 2 done 2026-12-06: a size or colour with its own price and count. Stage 3 done 2026-12-07: discount codes. Open: GST invoices, quotations, courier booking, customer accounts |
| 7 | AI automation (optional providers) | Not started |
| 8 | Delivery automation | Partly done with Phase 2 (QC, screenshots, ZIP, documents, deployment templates, backups) |
| 9 | Production readiness: security audit, performance, accessibility, recovery | Not started |
| 10 | Expansion: more templates and industries, vertical modules, CRM, upgrades, agency business | Not started |

## Next in the agreed order
Foundation (done) → profession packs (clinic, salon, fitness, food, education, hotel and travel, property, project, retail, professional, trades, logistics, events and portfolio packs done) → booking → online store. Designs can be added whenever the owner asks.

## Booking: later stages (each starts only when the owner asks)
2. Done 2026-12-06: email and WhatsApp messages and reminders (module `notifications`; mail through the business's own SMTP account, WhatsApp by hand or through the business's own Meta account). Real sending still to be tried with a real account.
3. Done 2026-12-06: online advance payment (module `payments`; Razorpay payment link of the customer's own account, the time is held while paying, confirmed only when the server asks Razorpay; refunds by hand). Real Razorpay (test keys first) still to be tried; nothing was bought or connected.
4a. Done 2026-12-06: class seats (module `class-seats`; seats counted by the writing statement, advance per seat, staff register).
4b. Done 2026-12-06: restaurant tables (module `table-bookings`; the smallest free table for the party, taken by the writing statement, advance per booking or per guest, staff plan of the day).
4c. Done 2026-12-06: hotel rooms (module `room-bookings`; dates and guests, a room kind kept for the nights, taken by the writing statement, advance as an amount or a percentage of the stay, staff rooms-by-day register).
Also planned after stage 1: a documented interface that a future marketplace could use. A delivered website must keep working without it.

## Still open in Phase 3
1. A trial deployment of a dynamic demo on a real host with HTTPS (needs the owner's approval; may cost money).
2. Email notification of enquiry-form submissions (the messages module can carry it; booking is done), password reset by email, account screens.
3. Image upload (menu and list editing is done); blog and extra pages (`cms`).
4. PostgreSQL adapter (needs the owner's approval to install a server for testing).

## Still open in Phase 2
1. Owner reviews the template previews (including the three new bakery designs) and the demo site; fix design feedback.
2. Remaining reference sites with fictional data (lawyer, saree store, restaurant, real estate, coaching, manufacturer, photographer) — static scope only.
3. Lighthouse (needs owner approval for the extra download), 1200×630 social images, cookie/privacy page placeholders.
4. Excel (.xlsx) import.
