# Session handoff — 2026-12-06 (appointment booking, stage 2: messages)

## Where things stand
Phases 0–1 done, Phase 2 working, Phase 3 foundation done. **Appointment booking, stage 1** is built (module `appointment-booking`, section `booking`, pack setting `booking` in clinic, salon and fitness; `documentation/DECISION_LOG.md` has the decisions). A pack website changes from requests to booking only when it is dynamic and working times are entered. **Stage 2** adds the module `notifications` ("Messages"): email through the business's own SMTP account, WhatsApp by hand (card with a `wa.me` link) or automatic through Meta's official Cloud API with the customer's own account, reminders, a queue with retries, per-address limit. Real mail and WhatsApp sending were never tried: tests use fake local servers. Not built: payment (stage 3), rooms, tables and class seats (stage 4), group or recurring bookings, calendar sync, phone or email verification, visitor rescheduling, SMS; waiting bookings do not expire. The profession packs that were proposed are all built, verified and committed: **clinic**, **salon**, **fitness**, **food**, **education**, **hotel and travel**, **property**, **retail**, **professional**, **trades and logistics** and **creative and events** (`packs/events.json`, `packs/portfolio.json`, sections `works` and `eventenquiry`, content `works`, module `event-enquiries`). Manufacturers, wholesalers, general, startup, company, NGO and religious websites were judged to need no pack of their own; pharmacy is in none. The owner has accepted the three newer clinic designs; the packs after the clinic one are not yet reviewed. Details: `PROJECT_STATUS.md`. The owner's own dashboard on port 4300 was left running; it must be restarted to load this version.

## Try the booking demo
`npm run uwe -- preview CLIENT-0014` prints a local address and a temporary sign-in. A preview never sends real email or WhatsApp; WhatsApp messages appear under **Messages** in the admin area, ready to open by hand (photographer: CLIENT-0013, clinic: CLIENT-0004, gym: CLIENT-0005, restaurant: CLIENT-0006, coaching: CLIENT-0007, hotel: CLIENT-0008, property: CLIENT-0009, shop: CLIENT-0010, accountants: CLIENT-0011, electrician: CLIENT-0012).

## Environment notes
- Node is at `C:\Program Files\nodejs`. Use `npm.cmd` in PowerShell.
- npm cache is `.npm-cache` in the project (`.npmrc`, not in Git).
- The owner approved the npm packages in `package.json`; no package was added for Phase 3. Ask before large downloads or new system software (Docker, PostgreSQL) and before deployment.

## Design work method (agreed with the owner)
Shortlist Dribbble references for one industry → owner picks → build original layouts → previews → owner feedback. Reference only; never copy pictures, names, text or code. Clinic picks: Awe Design Studio shot 27797984 (Harbour), Muha Omar Faruk shot 26463966 (Meadow), Solvex Studio shot 27677034 (Coral). Bakery picks: Anthony Animates (Celebration), Jebin Akter JOVELLE (Hearth), Joy Saha (Pop), Laiba Farooq shot 27767667 (Cocoa).

## Next exact task
1. Owner tries the booking demo (CLIENT-0014: visitor chooses a time, staff calendar, working times, Messages screen) and says what it still needs.
2. When the owner agrees: booking stage 3 plan (online advance payment through the customer's own gateway account; nothing paid or connected without approval). Real email and WhatsApp need a real account to be tried (customer's own mail account; Meta account with approved templates). Later: stage 3 advance payment (customer's own gateway account and the owner's approval), stage 4 rooms, tables and class seats. A documented booking API for a future marketplace is planned; no website may depend on it. Then the online store.
3. On request: designs for any profession (Dribbble shortlist method).
4. With the owner: restart the dashboard, proof-read the Hindi wording.
5. Before any real dynamic customer: trial deployment with HTTPS (owner's approval needed).

## Traps
- Messages: a module announces through `messengerOf(app.modules)?.announce(...)` and declares `notices` (kinds, `compose`, `about`, `due`); never import the notifications module from booking. A visitor message may contain only text the business wrote. `compose` must return null when the message no longer says something true. Passwords and tokens are `secret: true` env vars (in `config.secrets`, never in `config.env`).
- No `nodemailer`: `site-kit` may import only itself, `react`, `react-dom`, `zod`; the SMTP client is `modules/notifications/smtp.ts`.
- Tests of messages use the fake mail and WhatsApp servers in `messages.test.ts`; never point a test at a real server.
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
