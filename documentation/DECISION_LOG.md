# Decision log

| Date | Decision | Reason |
|---|---|---|
| 2026-12-03 | Node.js 26.14.0 LTS installed with winget (owner's choice) | no Node on PATH |
| 2026-12-03 | npm packages downloaded into the project (owner approved) | |
| 2026-12-03 | React server rendering + own small build instead of Next.js/Astro for static sites | zero visitor JavaScript, tiny dependency set, easy to understand in exports; React sections reusable by a future editor and dynamic mode |
| 2026-12-03 | Zod 4 as single schema | validation shared by engine, dashboard and exports |
| 2026-12-03 | Files per client, no agency database | simple isolation and backup |
| 2026-12-03 | playwright-core with installed Chrome/Edge | no browser download |
| 2026-12-03 | Fonts from @fontsource (OFL), copied into each site | no CDN, offline, licensed |
| 2026-12-03 | Planned modules and modes are refused, not faked | honesty rule |
| 2026-12-04 | Booking: staff approval by default, instant confirmation optional (owner agreed) | an unverified phone number should not become a confirmed appointment unless the business wants it |
| 2026-12-04 | Booking: a time is taken by one conditional SQL statement; free times are computed, not stored | two visitors can never get the same time, and changed working hours apply at once |
| 2026-12-04 | Booking: working times start in `site.json` and are overridden from the admin area | the export is complete by itself and the owner can still run the diary |
| 2026-12-06 | Booking messages: own small SMTP client on Node's own network modules instead of the `nodemailer` package | `packages/site-kit` may import only itself, `react`, `react-dom` and `zod` (it is copied into every export); fewer dependencies in delivered websites. Trade-off: we maintain it; tried only against local test servers |
| 2026-12-06 | Messages are a separate module reached through hooks (`notices`, `messenger`, `work`) | booking works without it; enquiry and other modules can announce later without code in the messages module |
| 2026-12-06 | WhatsApp only in two official ways: by hand (`wa.me` link, free) or Meta's WhatsApp Business Platform with the customer's own account, number, payment method and approved templates | unofficial QR-code tools risk the customer's number being banned; Meta bills the customer, never the agency (owner agreed) |
| 2026-12-06 | A message is queued as a reference and written at sending time; visitor messages carry no visitor-typed text; each email has its own private link | nothing stale or personal is stored twice; the public form cannot be used to send somebody else's words |
| 2026-12-06 | Advance payment: Razorpay first, behind a small gateway adapter (`payments/razorpay.ts`); the customer's own Razorpay account only, keys only in the server `.env`; the agency never holds or splits the money (owner agreed the plan) | the master prompt forbids payments through the agency's account unless separately approved and legally structured; a second gateway later is a new file |
| 2026-12-06 | Advance is fixed rupees or a percentage of a price the business enters (never both); hold 20 minutes by default, 15 to 60 chosen by the business, plus 5 minutes of grace (owner accepted the recommended defaults) | the business decides what to ask; the grace stops a payment made at the last second from being refused |
| 2026-12-06 | A booking is confirmed only when the server asks Razorpay and is told the link was paid; the browser return and the webhook are only triggers; the webhook is optional and without it open payments are polled every minute | the browser can be forged; a website behind a firewall or without a public address must still work |
| 2026-12-06 | The payment state lives in a new column `bookings.pay` (`due`, `paid`, `expired`, `void`), not as new booking statuses | SQLite cannot change the check on `bookings.status`, and an applied migration is never edited |
| 2026-12-06 | The visitor reaches Razorpay by a **Pay now** link on the booking page, not by a redirect from the form | the pages keep `form-action 'self'`, which blocks a form redirecting to another site; no page policy had to be loosened |
| 2026-12-06 | New route CSRF mode `signed` for the webhook (public POST from another service, raw body, handler checks the signature); only public routes may use it | a webhook has no Origin and no form token; the router still refuses any unprotected POST that is not declared `signed` |
| 2026-12-06 | Payments module reached through `Payer` / `PaymentSource` hooks and loaded before booking; booking never imports it | booking works without the payments module and without an account, as it did before |
| 2026-12-06 | No refunds by the website: staff refund in Razorpay and record it; money for a cancelled booking or a payment that arrives after the time was given away is listed under "Needs a decision" | a website that can send money out is a larger security risk and needs the customer's refund policy; refunds are a later decision |
| 2026-12-06 | Class seats are a separate module (`class-seats`), not a widening of `appointment-booking` | booking's one-person-one-time rules stay untouched (stages 1 to 3 keep their tests); the two share the payment and message modules through the same hooks, and a module must not import another because modules are copied whole into an export |
| 2026-12-06 | A class is a rule (weekly days or one day, time, length, seats), and the seats taken are counted from the bookings; no stored session rows | nothing has to be generated ahead or cleaned; changing a rule changes the future at once and old bookings keep the class name and time they were made with |
| 2026-12-06 | The advance is per seat; staff-made bookings take none | a seat is the unit sold; staff bookings are made with the person on the phone and settled there |
| 2026-12-06 | A website sells seats only when the owner enters classes; only the fitness pack for now (pack flag `seats`) | no website changes without data from the business (rule 3); other packs follow when the owner asks |
| 2026-12-06 | The server tests of messages and payments moved into the booking folder | they use booking's tables and files; a website with seats and no booking would not compile them in its export |
| 2026-12-06 | Restaurant tables are a separate module (`table-bookings`), not a widening of `appointment-booking` or `food-requests` | booking's one-person rules and the request module keep their tests; table, party size and overlapping stays are a different rule; modules are copied whole into exports so none imports another |
| 2026-12-06 | Tables are kinds with seats and a count; a party gets the smallest free table that holds it; one fixed stay for all parties; tables are never joined | simple to enter and explain; no layout drawing; a larger party is asked to call |
| 2026-12-06 | The table is taken by an `INSERT … WHERE NOT EXISTS` over overlapping stays of the same table, trying candidate tables best fit first | two parties can never hold one table, even at once |
| 2026-12-06 | A restaurant takes online bookings only when the owner enters tables (pack flag `tables`, dining only); the table section then becomes a button and the order request stays | no website changes without data from the business (rule 3) |
| 2026-12-06 | The advance for tables is per booking or per guest (not both), from a set number of guests on | a small party seldom needs one; the owner decides |
| 2026-12-06 | Hotel rooms are a separate module (`room-bookings`), not a widening of `travel-requests`, `table-bookings` or `appointment-booking` | nights, room kinds and a price per night are a different rule; the request module stays for tours and rides; modules are copied whole into exports so none imports another |
| 2026-12-06 | A stay is the range of nights from check-in up to, not including, check-out; a room is taken by an `INSERT … WHERE NOT EXISTS` over stays with a night in common, trying the rooms of the chosen kind in order | two stays can never hold one room on one night, and one guest can leave in the morning as the next arrives |
| 2026-12-06 | The visitor chooses dates and guests first, then a kind of room; one booking holds one room; the price of a night is optional and only the business enters it | no invented prices (rule 3); several rooms are several bookings, kept simple until the owner asks for more |
| 2026-12-06 | A hotel takes online room bookings only when the owner enters rooms (pack flag `rooms`, stay pack only); the stay section then becomes a button and requests for tours and rides stay | no website changes without data from the business (rule 3) |
| 2026-12-06 | The advance for a room is a fixed amount or a percentage of the price of the whole stay (never both; a percentage needs the price of a night) | a hotel usually asks for the first night or a share of the stay; the owner decides |
| 2026-12-06 | The online store is one module (`online-store`) replacing the planned inventory, order-management, online-payments, shipping and ecommerce modules; the product catalogue stays in the `catalogue` section and the store only adds prices, stock and orders | one strong backend, small to maintain; the existing product page and enquiry keep working; planned modules that depended on them now depend on `online-store` |
| 2026-12-06 | Prices come only from the owner's store setup (whole rupees); the catalogue's price text is replaced by the formatted store price for products that are sold, through `website.overlays` and `refreshView` | a page and an order must never disagree; no price is ever read from the visitor; the website file is not rewritten (rule 5) |
| 2026-12-06 | Stock is optional per product (not counted means always for sale) and is taken by one conditional UPDATE per product with compensation; the `holding` flag makes the return of pieces happen exactly once; a delivered order keeps its pieces and only "Returned" gives them back | no piece sold twice and none lost by a double click or a late payment; a made-to-order shop need not count pieces |
| 2026-12-06 | Three ways to receive and pay: online (the whole amount, held for 15–60 minutes), cash on delivery and collection; one flat delivery charge with a free-delivery amount; the pin code is only checked for six digits | simple and common in Indian small shops; no courier or pin code service is bought or integrated; the owner decides charges |
| 2026-12-06 | A product choice (size, colour) shares the product's stock and price (first version, superseded the same day by the next rows) | most small shops start with one count per product |
| 2026-12-06 | The store module imports nothing from other modules; payments and messages are reached through the module contract (`payerOf`, `messengerOf`) | modules are copied whole into exports and must keep working without the others being imported |
| 2026-12-06 | Only the retail pack offers the store (pack flag `store`), and only when the owner enters prices for products of a catalogue list page | no invented prices (rule 3); other professions keep their request pages until the owner asks |
| 2026-12-06 | A choice may have its own price and its own count; a choice with a count is taken from it, every other choice from the product's count; the order line records which (`source`) | a saree shop counts each colour, but a shop that does not should not have to; giving pieces back to the count they came from stays right even if the staff change what they count while an order is open |
| 2026-12-06 | A choice is identified by the first language's word at the same place in the list; the cart, orders, prices and counts use it, and each page shows it in the visitor's language | the same colour written "Red" and "लाल" must not be two choices with two counts; the words on the page keep following the visitor's language |
| 2026-12-07 | Discount codes: one code for each cart, taking a percent (up to 90, limited by an amount) or rupees off the goods only; delivery is charged or free by the goods after the discount; the customer always pays at least one rupee; a code counts as used from the moment an order takes its pieces and is given back with them; uses are kept by the code's name | simple rules a small shop can explain; the same statement that holds the pieces holds the use, so the last use cannot be sold twice; codes for one product, automatic offers and stacking are a later step; the owner decides |
| 2026-12-07 | The engine is for any country: each website has its own currency (ISO code) and country; store prices, delivery, discount amounts take at most two decimals and are held in the smallest unit; the address asks for the postal code of the country; online payment is offered only when the payment account takes the website's own currency; the language list is open (any two-letter code), with English buttons and messages until a language pack exists | the owner said the product is international, not only Indian; one gateway (Razorpay) and two interface languages stay for now, and a new gateway or translations need the owner's approval and a native proof-reader | Stripe or another gateway; language packs (Spanish, French, Arabic …); tax invoices by country; booking modules in any currency with cents |
| 2026-12-06 | Only one dimension: a size and a colour together are one list of choices written by the owner ("Red, small"); the product page shows "from" the lowest price when choices differ, and a choice with no pieces left is shown but cannot be chosen | a grid of combinations is a later step; the owner decides |
| 2026-12-03 | Dynamic mode: small `node:http` server inside `site-kit` that serves the static build plus a few dynamic routes; not Next.js | see evaluation below |
| 2026-12-03 | Database: built-in `node:sqlite` now; PostgreSQL stays the production target for larger sites and is **not built yet** | no new dependency or system software; one business, one server, one file |
| 2026-12-03 | Plain SQL migration files per module with our own small runner (checksummed); no ORM | readable by any developer who receives the export |
| 2026-12-03 | Own minimal sign-in: scrypt (N=2^15, r=8, p=3), opaque server-side sessions, CSRF tokens, database rate limits | needed surface is small; no external identity service |
| 2026-12-03 | Dynamic exports require Node.js 24 or newer | `node:sqlite` without flags |
| 2026-12-03 | Admin content edits are stored in the database on top of `content/site.json`; the file is never rewritten | an update of the delivered source cannot silently overwrite the customer's edits, and the other way round; every save can be restored |
| 2026-12-03 | Public pages of dynamic websites are rendered in memory from the effective content | edits are live at once without writing into the source or build folders |
| 2026-12-03 | Server modules declare routes, permissions, variables and migrations once, in code; the module registry reads them from there | registry and behaviour cannot drift apart |
| 2026-12-03 | Admin pages work without JavaScript and have their own plain style | same strict script policy as the public site; designs can change without breaking the admin area |

## Evaluation: dynamic stack (2026-12-03, Phase 3)

Licences and sizes were read from the public npm registry on 2026-12-03 (unpacked size of the package itself, without its dependencies).

### Web framework
| Option | Licence | Size | For | Against |
|---|---|---|---|---|
| Next.js 16.5.0 | MIT | 198 MB + platform compiler binaries | large ecosystem, many hosts | large download, ships visitor JavaScript, second rendering model beside `site-kit`, frequent breaking upgrades in delivered sites |
| **Small Node server reusing `site-kit` (chosen)** | own code on Node.js (MIT) | 0 | same React sections and CSS as static sites, no visitor JavaScript, identical dependency set and lockfile as static exports | we maintain routing, sessions and CSRF ourselves; needs a long-running Node process (not serverless hosts) |

### Database access
| Option | Licence | Note |
|---|---|---|
| Prisma 7.x | Apache-2.0 | client alone 74 MB, own schema language and generate step |
| Drizzle ORM 0.45 + drizzle-kit | Apache-2.0 / MIT | about 20 MB; still pre-1.0 |
| Kysely 0.29 | MIT | query builder without dependencies; migrations still ours |
| better-sqlite3 13 | MIT | native module, extra build risk on hosts |
| **`node:sqlite` + SQL migrations (chosen)** | Node.js MIT, SQLite public domain | nothing to install; parameterised queries only |

PostgreSQL: `pg` 8.23.1 (MIT) is the intended driver. It needs a PostgreSQL server to test, which is new system software and needs the owner's approval, so no PostgreSQL code is shipped. The runtime talks to an asynchronous `Database` interface (`packages/site-kit/src/server/db.ts`) so that an adapter and `migrations` for PostgreSQL can be added without changing module code much. SQLite limits: one server instance, local disk (not network storage), backups must be copied off the server.

### Authentication
| Option | Licence | Note |
|---|---|---|
| Auth.js / next-auth 4.24 | ISC | designed around Next.js and external providers |
| better-auth 1.7 | MIT | full-featured, 17 direct dependencies, own schema and upgrades |
| **Own minimal sessions (chosen)** | | password sign-in for a few staff accounts only |

Password hashing: scrypt from `node:crypto` (OWASP-listed parameters). Argon2id exists in newer Node.js releases only (24.7+) and was not needed. Not included: email password reset, two-factor sign-in (listed in KNOWN_ISSUES).

Own security code has not had an independent audit; that remains Phase 9.

### Portability
A dynamic export runs on any VPS, Node host or Docker with a persistent disk. It does not run on static or serverless hosting. No account, service or package of the agency is needed.

### Travel design and the ui-ux-pro-max plugin (2026-12-15)
The owner compared Voyage (palette and page order from the ui-ux-pro-max plugin) with a plain version made without it, and chose Voyage. Voyage is the default design for the travel-agency industry. The plugin is kept for palette and page-order ideas; its fonts and gradient styles do not fit the engine (eight fixed fonts), so they are not used. Every design is still checked on desktop and mobile and shown to the owner before use.
