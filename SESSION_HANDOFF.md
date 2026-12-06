# Session handoff — 2026-12-06 (booking stage 4a: class seats)

## Where things stand
Phases 0–1 done, Phase 2 working, Phase 3 foundation done. **Appointment booking, stage 1** is built (module `appointment-booking`, section `booking`, pack setting `booking` in clinic, salon and fitness; `documentation/DECISION_LOG.md` has the decisions). A pack website changes from requests to booking only when it is dynamic and working times are entered. **Stage 2** adds the module `notifications` ("Messages"): email through the business's own SMTP account, WhatsApp by hand (card with a `wa.me` link) or automatic through Meta's official Cloud API with the customer's own account, reminders, a queue with retries, per-address limit. Real mail and WhatsApp sending were never tried: tests use fake local servers. **Stage 3** adds the module `payments` ("Payments"): a service can ask for an advance (fixed rupees or a percentage of a price the business enters); the visitor pays on Razorpay's own page (a payment link of the customer's own account), the time is held while paying (default 20 minutes), and the booking is confirmed only when the server itself asks Razorpay and is told it was paid; an unpaid hold is released. No refunds by the website (staff refund in Razorpay and record it under **Payments**). Real Razorpay (even test mode) was never tried: tests use a fake Razorpay server. Not built: rooms, tables and class seats (stage 4), group or recurring bookings, calendar sync, phone or email verification, visitor rescheduling, SMS; waiting bookings do not expire. The profession packs that were proposed are all built, verified and committed: **clinic**, **salon**, **fitness**, **food**, **education**, **hotel and travel**, **property**, **retail**, **professional**, **trades and logistics** and **creative and events** (`packs/events.json`, `packs/portfolio.json`, sections `works` and `eventenquiry`, content `works`, module `event-enquiries`). Manufacturers, wholesalers, general, startup, company, NGO and religious websites were judged to need no pack of their own; pharmacy is in none. The owner has accepted the three newer clinic designs; the packs after the clinic one are not yet reviewed. Details: `PROJECT_STATUS.md`. The owner's own dashboard on port 4300 was left running; it must be restarted to load this version.

**Stage 4a (class seats)** adds the module `class-seats` (routes `/seats…`, admin `/admin/class-seats…` and `/admin/class-seat-setup`; tables `seat_setup`, `seat_bookings`, `seat_links`, `seat_events`; pack flag `seats`, fitness only; input `seats`; wizard box 8). Seats are counted by the writing statement; the advance is per seat through the same `payments` hooks; messages through `notifications`. Not built: restaurant tables (4b, next), hotel rooms (4c), waiting list, class passes, repeating bookings. Real Razorpay, mail and WhatsApp for class seats were never tried.

## Try the demos
`npm run uwe -- preview CLIENT-0015` is the gym with class seats (open the Services page and press **Book a seat**); `npm run uwe -- preview CLIENT-0014` prints a local address and a temporary sign-in. A preview never sends real email or WhatsApp; WhatsApp messages appear under **Messages** in the admin area, ready to open by hand (photographer: CLIENT-0013, clinic: CLIENT-0004, gym: CLIENT-0005, restaurant: CLIENT-0006, coaching: CLIENT-0007, hotel: CLIENT-0008, property: CLIENT-0009, shop: CLIENT-0010, accountants: CLIENT-0011, electrician: CLIENT-0012).

## Environment notes
- Node is at `C:\Program Files\nodejs`. Use `npm.cmd` in PowerShell.
- npm cache is `.npm-cache` in the project (`.npmrc`, not in Git).
- The owner approved the npm packages in `package.json`; no package was added for Phase 3. Ask before large downloads or new system software (Docker, PostgreSQL) and before deployment.

## Design work method (agreed with the owner)
Shortlist Dribbble references for one industry → owner picks → build original layouts → previews → owner feedback. Reference only; never copy pictures, names, text or code. Clinic picks: Awe Design Studio shot 27797984 (Harbour), Muha Omar Faruk shot 26463966 (Meadow), Solvex Studio shot 27677034 (Coral). Bakery picks: Anthony Animates (Celebration), Jebin Akter JOVELLE (Hearth), Joy Saha (Pop), Laiba Farooq shot 27767667 (Cocoa).

## Next exact task
1. Owner tries the booking demo (CLIENT-0014: visitor chooses a time, staff calendar, working times, Messages screen) and says what it still needs.
2. Owner tries the class seats demo (CLIENT-0015). When the owner agrees: **booking stage 4b, restaurant tables** (time windows and party size; the table pack's `table` request becomes a booking only when the owner enters tables), then 4c hotel rooms by the night. Real email, WhatsApp and Razorpay need real accounts to be tried: the customer's own mail account; a Meta account with approved templates; a Razorpay account (test keys first, in the server `.env` only, with `PUBLIC_ORIGIN`). Nothing is bought or connected without the owner's approval; never run a live payment. A documented booking API for a future marketplace is planned; no website may depend on it. Then the online store.
3. On request: designs for any profession (Dribbble shortlist method).
4. With the owner: restart the dashboard, proof-read the Hindi wording.
5. Before any real dynamic customer: trial deployment with HTTPS (owner's approval needed).

## Traps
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
