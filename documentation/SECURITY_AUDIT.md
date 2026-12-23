# Security audit (Phase 0, read-only)

## Update 2026-12-23 (first-customer readiness)

This section replaces what the older text below says about restore, transactions, the double-send guard, isolation tests and `npm audit`.

| Item | Status | Evidence |
|---|---|---|
| Restore command (R2) | PASS (test) | `restore --from`, refuses a damaged file, keeps the replaced database. Never rehearsed on a server. |
| Transactions for orders, stock, invoices, quotations (R1) | PASS (tests) | `db.transaction` (`6991eff`). |
| Form sent twice (R3) | PASS (tests) | In-memory, one server copy (`c92de28`). |
| Production dependencies | PASS | `npm audit --omit=dev`: 0 vulnerabilities. Development tools and licences: NOT TESTED. |
| New public route `POST /start` (agency enquiry form) | PASS (module tests) | Same-origin check, hidden spam field, limits per address and in total, every step checked again before saving. |
| Admin list of enquiries | PASS (module tests) | Signed-in staff with `leads.*` permissions; old finished rows follow the retention setting. |
| Module tests of `project-enquiries` in `npm run check` | WARNING | The main suite runs module tests only for the modules of its test websites, not this one. These run when a website with the module is exported and verified. |
| Backups | **FAIL for production** | Manual only; no schedule, no copy off the server. |
| Monitoring and error records | WARNING | `/healthz` exists; nothing watches it; errors go to the server output only. |
| Attack testing, independent review | NOT TESTED | |

Date: 2026-12-22, commit `dde607e`. Method: reading the server core (`app.ts`, `contract.ts`, `http.ts`, `security.ts`, `accounts.ts`, `db.ts`, `migrate.ts`, `cli.ts`), the payment gateways, the dashboard server, the export checks, and searching all modules for patterns (dynamic SQL, raw HTML, unauthenticated routes, rate limits). Existing plan: `SECURITY_PLAN.md`. **No attack was run against a live server in this audit and no independent audit exists**, so everything below is "read" evidence plus what the existing tests cover. Anything that needs an attack to confirm is NOT TESTED.

Result: **no critical or high defect was found by reading.** Several protections are missing or unproven; they are listed as WARNING with the fix in `PRODUCTION_EXCELLENCE_BASELINE.md`, section 8.

## 1. Checklist from the audit brief

| Topic | Status | Evidence |
|---|---|---|
| Authentication bypass | PASS (read) | Every route declares `access`; for anything but `PUBLIC` the server needs a valid session before the handler runs (`app.ts:147-153`). GET without a session redirects to login, POST gets 401. Sessions join `users` with `active = 1`, so a disabled account loses access at once. |
| Authorization bypass | PASS (read) | Permission is checked on the server per route (`roleMay`), never only in the page. `checkModule` refuses a route that names a permission nobody declared. Roles: owner, manager, employee; each module states who may do what. Permission tests (401/403) were found in 23 of 24 modules; the exception is `payments`, which has no test file of its own. |
| Default-deny | PASS | A route with no `access` cannot be declared (type and `checkModule`). Unknown paths fall through to static files only for GET; other methods get 405. |
| Insecure direct object references | PASS for staff screens, WARNING for visitor links | Staff with a permission may open any row of their own website by design (one website is one business). Visitor links (booking, order, review) use long random tokens whose hash is stored (`return_digest UNIQUE`); a test of a wrong token exists in the booking messages tests and one that shows another visitor sees an empty cart in the store; a systematic guess-and-swap test for every private link is missing. |
| Cross-customer data access | WARNING | See section 3. |
| Session management | PASS (read) | Random 32-byte token, only a SHA-256 hash stored, idle timeout (default 60 minutes, allowed 5 to 1440; a value outside the range stops the server at start), maximum lifetime (default 12 hours, allowed 1 to 336), password change signs out other sessions, cookie `HttpOnly; SameSite=Strict`, `__Host-` prefix and `Secure` on HTTPS. |
| Password handling | PASS (read) | scrypt N=32768, r=8, p=3, NFKC normalisation, 12 to 200 characters, constant-time compare, at most two hashes at once (memory bound). |
| Password reset | WARNING | Rate limits per IP and per account exist and are tested; reset by **real email was never tried** (NOT TESTED). |
| Two-step sign-in (TOTP) | PASS (tests) / NOT TESTED with a real authenticator app | Tests cover codes and limits. |
| Staff role permissions | PASS (tests) | 24 permission and sign-in checks in `customer-accounts` tests; owner-only actions (delete, staff, settings) are separate permissions. |
| CSRF | PASS (read) | Every POST needs an `Origin` equal to the site's own origin (`app.ts:161`); routes with a session also need a token compared in constant time; sign-in uses a pre-login token; the only exceptions are signed payment webhooks. |
| XSS | PASS (read and tests) | Pages are server-rendered React (escapes by default); no `dangerouslySetInnerHTML` in the server code; a strict Content-Security-Policy with `script-src 'none'` on dynamic responses; 17 modules have an escaping test (text search). NOT TESTED with an automated scanner. |
| SQL injection | PASS (read) | All values go through `?` parameters. Where SQL is assembled (`${where}`, `${order}`, `${clear}`), the fragments come from fixed whitelists (checked in admission-enquiries, appointment-requests, custom-forms, retention). Not every module's fragments were checked line by line. |
| File uploads (website) | NOT APPLICABLE | The generated website server accepts no uploads (no multipart handling found). Request body limit is 16 KiB per route unless a route raises it. |
| File uploads (dashboard) | WARNING | Only image extensions, 15 MB limit, names cleaned of path parts (`addUpload`). SVG is accepted as an image; scripts inside an SVG are blocked on the delivered website by its Content-Security-Policy; the dashboard serves previewed pages so that they cannot run scripts in its own origin (`app.ts:193`). The file itself is not cleaned. Not tested with a hostile SVG. |
| Sensitive data in logs | NOT TESTED | The activity log stores action and up to 300 characters of detail; errors log a stack trace and the request path without the query string. No test proves that passwords, tokens or phone numbers never reach a log. |
| Public access to private documents | PASS (read) | Invoices, quotations, members, orders are behind permissions; the printable pages need the same permission. Static files are served from the generated site folder only (`safeResolve`). |
| Rate limiting | PASS | Database-backed (survives restarts). Sign-in: per IP (30), per IP-and-account pair (5) and per account (50) per window; public forms: per visitor and per hour; reset and two-step have their own. `PUBLIC` routes with no limit: only read-only pages and signed webhooks. |
| Brute force | PASS (tests) | Pair limit of 5 tested. |
| Webhook verification | PASS (read, fake servers) / NOT TESTED with real providers | See section 4. |
| Secrets management | PASS (read) | Secrets come from environment variables; the export scan "No secrets in the package" and `.gitignore`/`.dockerignore` rules exist; keys are never written into the generated site. |
| Security headers | PASS | CSP, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy: same-origin`, `Permissions-Policy`, `no-store` on dynamic responses, HSTS when the public origin is HTTPS. |
| Host header / DNS rebinding | PASS | Without `PUBLIC_ORIGIN` only localhost hosts are served. |
| Trusted proxy | WARNING | With `TRUST_PROXY` the **last** `X-Forwarded-For` entry is used. That is correct behind one proxy that appends; behind two proxies, or a proxy that does not append, rate limits would key on the wrong address. Documented? Not found in the export documents. |
| Dashboard | WARNING | Listens on `127.0.0.1` only, blocks foreign Host and cross-site Origin, has no login (known issue 10). Anyone using this computer can use it. |

## 2. Dependency and supply chain

NOT TESTED in this audit: no `npm audit` and no licence report was run (no network and no new software without your approval). Exported websites depend on `react`, `react-dom`, `zod`, `tsx` and the build tool chain pinned in `package-lock.json`. Recommended: run `npm audit` once, with your approval, and record the result.

## 3. Customer isolation

Design facts (read):
- A delivered website is one Node process with one SQLite file for **one business**. There is no multi-tenant database, so two customers' rows never share a table on a deployed site.
- In the engine, each customer is a folder `clients/CLIENT-NNNN`; ids must match `^CLIENT-\d{4,}$` before any path is built (`paths.ts`), uploads are cleaned of path parts, exports contain only that project's files, and customer folders are git-ignored.
- The regression runs each export from a clean folder with its own empty database and port.

What is **not** covered by a test (status WARNING):
1. Two projects with the same input generated side by side must not share assets, content, uploads or exports (for example an image of one customer appearing in the other's ZIP).
2. Opening `/admin/<module>/<id>` with an id from another business cannot happen on a deployed site, but the dashboard API takes a project id; no test sends ids such as `CLIENT-0001/../CLIENT-0002` or encoded variants to every dashboard route.
3. The export scan looks for secrets and local paths, not for another customer's name, e-mail or phone number.

A cross-customer leak would be a release blocker; none was found, none was disproved by a test. Tests to add are in the plan (P1).

## 4. Payments (Razorpay, Stripe)

| Check | Status | Evidence |
|---|---|---|
| Signature verification | PASS (fake servers) | HMAC-SHA256, constant-time compare (`razorpay.ts:85`, `stripe.ts:95`); Stripe checks the `t=` timestamp against a tolerance (`stripe.ts:94`). |
| Webhook route closed until configured | PASS | Server smoke test: `/payments/razorpay/webhook` answers 404 until its secret is set. |
| Duplicate webhook and idempotency | PASS (fake servers) | Corrected on the day of the audit: `booking-payments.test.ts` sends the same signed notice twice and expects "already handled", and repeats the visitor's return with no second effect. Payment `reference` is `UNIQUE`; Stripe calls send an `Idempotency-Key`. |
| Status transitions | PASS (fake servers) | `payments/engine.ts` changes state only from the states it expects. Tests cover paid, lapsed, paid after release, wrong amount, cancel after payment, and marking refunded twice (409). |
| Amount and currency validation | PASS (read) | The store allows online payment only if the gateway's currency equals the website's and the currency has two decimals. |
| Frontend success message trusted? | PASS (read) | Orders and bookings become paid by signed notice or by a server-side check with the provider, not by the page. |
| Refunds, reconciliation | NOT TESTED | Refunds are made by hand at the provider (known issues 1w, 1v). |
| Real provider sandbox | NOT TESTED | No Razorpay or Stripe account has been used. **Do not call payments production-ready until a sandbox run is done.** |
| Secret keys in the public site | PASS (read) | Provider keys and webhook secrets are read from environment secrets (`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` and the Razorpay equivalents), not from page content; a live key is refused unless `PUBLIC_ORIGIN` is HTTPS (`settings.ts:27`). |

## 5. Database reliability

| Check | Status | Evidence |
|---|---|---|
| Foreign keys on | PASS | `PRAGMA foreign_keys = ON` at open. |
| WAL, busy timeout | PASS | `journal_mode = WAL`, `busy_timeout = 5000`. |
| Migrations atomic and checksummed | PASS | `atomically` with `BEGIN IMMEDIATE`; checksum stored; server refuses to start with pending migrations. |
| Multi-statement writes atomic | WARNING | R1: no transaction API for modules. |
| Counted resources (seats, stock, numbers) | PASS (tests) | Single conditional `UPDATE ... WHERE qty >= ?` or a `UNIQUE` number; concurrency tests for seats, tables, rooms, store and invoices. |
| Database outside public folders | PASS (read) | The database lives in `data/`; static serving is limited to the built site folder. |
| Backup | WARNING | `VACUUM INTO` backup works (one test reads it). |
| **Restore** | WARNING | R2: manual steps documented in the export; never tested. A backup that was never restored is not verified. |
| Recovery after interrupted operation | NOT TESTED | No kill-during-write test. |
| File permissions of the database file | NOT TESTED | Depends on the host; the export documents do not give a command. |

## 6. Findings to fix, ranked

1. WARNING, reliability: restore test and CLI restore (R2).
2. WARNING, isolation: engine-level cross-customer tests (section 3).
3. Payments: the replay and transition tests asked for here already exist (corrected above); what is left is a real sandbox run (NOT TESTED).
4. WARNING, data integrity: transaction helper for multi-statement writes (R1; needs approval because it changes the database layer).
5. WARNING, abuse: duplicate-submit guard for public forms (R3).
6. WARNING, operations: document `TRUST_PROXY` behind two proxies; run `npm audit`.
7. WARNING, logs: test that secrets never reach the log.
8. WARNING, uploads: clean or reject scripts in uploaded SVG for the dashboard.

None of these is a confirmed exploitable defect. The audit cannot rule out defects that only an attack run would show.
