# Security plan

## In place for every website
- Schema validation of all input; only http(s) links; hex-only colours; React escaping; JSON-LD escaping.
- Exported pages: Content-Security-Policy with `script-src 'none'`, no third-party requests; host config templates add security headers.
- Uploads: image types only, 15 MB limit, re-encoded to WebP (SVG is rasterised), plain file names.
- Project ids validated; path traversal checks in preview, download, ZIP extraction and restore.
- Dashboard bound to 127.0.0.1 with Host, Origin and custom-header checks; previews cannot run scripts.
- Export scans for secrets, local paths, engine references, other client ids and database files; `npm audit` on the exported project.
- Per-project activity log; backups.

## In place for dynamic websites
| Area | Measure |
|---|---|
| Routes | Every route declares access (public, signed-in or a permission) and CSRF mode; one router enforces both. A POST without protection cannot be declared. |
| Passwords | scrypt N=2^15, r=8, p=3, random salt, 12–200 characters, at most two hashes at a time; the same message and similar work for unknown accounts |
| Accounts | Created and reset only by a command on the server. No default account, no default password. |
| Sessions | Random 256-bit identifier in an HttpOnly, SameSite=Strict cookie (`__Host-` and Secure on HTTPS); only its SHA-256 digest is stored; idle (60 min) and absolute (12 h) expiry; new identifier at sign-in; ended by sign-out, password change and disabling |
| Forged requests | Origin must match on every POST; per-session token for signed-in forms; separate token for the sign-in form |
| Guessing and spam | Database-backed limits: sign-in per address (30), per address and email (5), per email (50) in 15 minutes; enquiries, appointment requests, table or order requests, admission enquiries, booking requests, site visit requests, product enquiries, consultation requests, service requests and event or project enquiries each per address (5/hour) and in total (200/hour); hidden trap field |
| Appointment booking | One statement writes a booking only if the person is still free; per address (5/hour, 30 attempts), in total (200/hour) and per phone number (3 open); the visitor's private key is random, 256 bits, and only its digest is stored; setting working times is owner and manager only |
| Messages | Mail password and WhatsApp token are read from the server's `.env` only (marked `secret`: not in the database, the dashboard, the website pages or error text); SMTP uses STARTTLS or TLS with certificate checks and refuses data injected before encryption, `none` only for a program on the same computer; WhatsApp only to `https` (or a local test address), redirects refused; headers cannot be injected through names or subjects; a visitor's message contains only text the business wrote, never visitor-typed words; at most 10 messages a day per address; a failure is written to the queue, never lost or shown to the visitor; the private link in an email is a new random key each time and only its digest is stored; settings and test email need `messages.setup` (owner, manager), the test is limited to 5 an hour |
| Payments (advance for a booking) | The business's own Razorpay account only; the key secret and webhook secret are read from the server's `.env` (marked `secret`: not in the database, the dashboard, pages or error text). No card, bank or UPI detail ever reaches the website: the visitor pays on Razorpay's own page, and the pages keep `script-src 'none'`. A booking is confirmed only after the **server asks Razorpay** and Razorpay says the link was paid, with the amount and reference checked; a browser's claim, the return address and the webhook message are only triggers. The webhook is a public POST with CSRF mode `signed`: the raw body (at most 64 KB) must carry a valid HMAC-SHA256 `X-Razorpay-Signature` made with the webhook secret, checked in constant time, and each event is recorded once. The return address carries a random token (only its digest is stored); the visitor's booking key is created fresh after Razorpay confirms. A live key (`rzp_live_`) is refused unless `PUBLIC_ORIGIN` is https; the API address must be https or this computer. Limits: 20 payment checks an hour per payment from the visitor's page, 30 an hour per address on the return address. Money is never moved by the website (no refunds), so a stolen session cannot send money out. |
| Class seats | One statement writes a booking only if the seats are still free, so a class cannot be oversold even by simultaneous requests (tested with eight at once); per address (5/hour), in total (200/hour) and per phone number (open bookings) limits; the private link is stored as a SHA-256 digest; the advance and messages use the payments and notifications modules (see above). The phone number is not verified: a made-up booking is possible until staff decline it |
| Table bookings | One statement writes a booking only if no open booking holds the same table at an overlapping time, so a table cannot be given twice even by simultaneous requests (tested with ten at once); per address (5/hour), in total (200/hour) and per phone number (open bookings) limits; the private link is stored as a SHA-256 digest; the visitor's free-text note is shown to staff only and escaped; the advance and messages use the payments and notifications modules (see above). The phone number is not verified: a made-up booking is possible until staff decline it |
| Room bookings | One statement writes a booking only if no open booking holds the same room on any night of the stay, so a room cannot be given twice even by simultaneous requests (tested with ten at once for two rooms, and with overlapping stays); per address (5/hour), in total (200/hour) and per phone number (open stays) limits; the private link is stored as a SHA-256 digest; the visitor's free-text note is shown to staff only and escaped; messages carry only what the business wrote (room, dates, nights); the advance and messages use the payments and notifications modules (see above). The phone number is not verified: a made-up booking is possible until staff decline it |
| Authorisation | Roles owner, manager, employee; permissions declared by modules; deleting enquiries and requests is owner only; editing content is owner and manager |
| Input | Body limits (16 KB, content editing 512 KB, menu and product editing 2 MB), urlencoded only, length and character checks, schema validation of edited content, parameterised queries only |
| Output | React escaping; CSP `script-src 'none'`, `form-action 'self'`, `frame-ancestors 'none'`; `no-store` on server responses; HSTS on HTTPS; errors do not reveal internals |
| Network | Listens on 127.0.0.1 by default; refuses another address without `PUBLIC_ORIGIN`, a non-HTTPS public origin, and a database inside a served folder; Host check in local mode; request timeouts |
| Files | Only the website's public folder is served; hidden files and traversal refused |

The tests beside each module (`packages/site-kit/src/server/modules/*/*.test.ts`) run in every quality check and again inside every dynamic export.

## Not in place
- No dashboard login: anyone using this Windows account can use it.
- Client data and customer databases are not encrypted at rest; backups stay on the same disk unless copied.
- `custom.css` is trusted agency input.
- Booking does not verify phone numbers. Anyone can hold real times with invented details until staff decline them; limits only slow this down. Watch the **waiting** list.
- The private booking link is a password in an address: whoever has it can see the visitor's name and appointment and cancel it. It may remain in browser history, and in a proxy's access log unless query strings are left out.
- No two-step sign-in, password reset by email, or screen for managing accounts and reading the activity log.
- Rate limits use the network address; many visitors behind one address share a limit. With `TRUST_PROXY=1` the server must not be reachable except through the proxy.
- A flood of requests (denial of service) must be handled by the proxy or host.
- No automatic deletion of old enquiries or requests; no privacy notice template.
- An order request has a free text field; no payment details or delivery address are asked for.
- Ride requests hold pick-up and drop places, and stay requests tell when somebody travels: treat the booking list as private. No identity documents are collected; legal guest-register duties stay with the business.
- Site visit requests ask for no identity documents or income details. Property advertising rules (such as RERA) and every listing's price, area and status must be checked by a person.
- Consultation requests may touch private legal or money matters. The form takes no files, asks people not to write passwords, bank details or identity numbers, and cannot stop them from doing so: treat the list as confidential. It is no engagement or advice; professional advertising and confidentiality rules must be checked by a person.
- Event and project enquiries may tell where and when people gather: treat the list as private. Pictures and videos of work are public as soon as the website is; consent of the people shown (especially children) and the right to publish must be checked by a person. A video link leads away from the website.
- Service and pick-up requests hold names, phone numbers and addresses, and may tell when somebody is at home or moving: treat the list as confidential and delete what is no longer needed. Every staff role can read them; only the owner deletes. The prepared WhatsApp message leaves out the address, the worker's name and the private note. No files or payment details are asked for.
- Product enquiries have a free text field. No delivery address or payment details are asked for; prices, availability and product claims must be checked by a person.
- Admission enquiries may concern children. The form asks the sender to be a parent, guardian or an adult student; this is their statement and is not verified. Each institute needs its own privacy notice and legal check.
- The appointment form asks for no medical details and has no free text; staff are told not to record any.
- Messages: nobody checks that an email address or phone number belongs to the visitor who typed it, so a stranger can receive a booking notice (limited by the daily cap and containing no visitor text). A visitor's email private link is a password in an address like the booking link. Email is plain text and travels as the mail provider allows; the WhatsApp text of a hand-sent message passes through the person's own phone or computer. WhatsApp automatic sending places the customer's phone numbers and booking times with Meta. Real mail and WhatsApp accounts were not used in testing.
- Payments: the website has not been tried with a real Razorpay account. Staff with the `payments.manage` permission can record a refund or a decision, but cannot move money. Payment records hold the visitor's name only through the booking and no card data; they are never deleted automatically. If a key or webhook secret is exposed, change it in Razorpay and in `.env`. The webhook and return address need a public https address to work in real use.
- HTTPS, the proxy configuration and a public server have not been tested.
- Payment verification: required before Phase 6.
- No independent security audit (Phase 9). The security code is our own.

Regulated industries: see `complianceNotes` in the industry files; a person must review before delivery.
