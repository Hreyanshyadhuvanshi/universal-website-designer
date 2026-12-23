# Production Excellence Baseline (Phase 0 audit)

Date: 2026-12-22. Commit audited: `61ae7f3` (public) / `dde607e` (local), clean working tree.
Scope: read-only audit. **No code, test, migration or demo was changed by this audit.** Only the four documents of this audit were written (this file, `MODULE_RELIABILITY_MATRIX.md`, `SECURITY_AUDIT.md`, `PROFESSION_DESIGN_MATRIX.md`).
Statuses: PASS, FAIL, WARNING, NOT TESTED, NOT APPLICABLE. "PASS" here means a test that exists and passed in the last full run (157 of 157 tests, 2026-12-22) or a fact read from source. Nothing was marked PASS from a guess.

The audit asked for `docs/`; this repository keeps its documents in `documentation/`, so the files are here to avoid two document folders. Existing documents that already cover parts of this audit and were reused instead of duplicated: `SECURITY_PLAN.md`, `KNOWN_ISSUES.md`, `TECHNICAL_DEBT.md`, `TEST_PLAN.md`, `EXPORT_STANDARD.md`, `QC_STANDARD.md`.

## 0. Architecture map (what exists)

| Layer | Where | Role | Shared or profession-specific |
|---|---|---|---|
| Website schema, sections, themes, renderer | `packages/site-kit/src` (`schema.ts`, `sections/`, `theme.ts`, `render.tsx`, `base-css.ts`, `i18n*.ts`) | Turns `site.json` into pages. Copied into every export. | Shared; profession differences come from data and templates |
| Server core | `packages/site-kit/src/server` (`app.ts`, `contract.ts`, `db.ts`, `security.ts`, `accounts.ts`, `migrate.ts`, `http.ts`) | One Node server per customer website: routing, access control, CSRF/origin checks, sessions, rate limits, SQLite via `node:sqlite`, migrations | Shared |
| Server modules (24) | `packages/site-kit/src/server/modules/*` | Tables + migrations, routes, admin screens, permissions, settings, own tests | 12 are request forms for specific professions; the rest are shared |
| Engine | `packages/engine/src` | Projects (`clients/CLIENT-NNNN`), registries, generator, wizard input, versions, backups of project files | Shared |
| Registries | `industries/` (71 industries in 12 files), `templates/` (21), `packs/` (profession packs), `modules/` (dynamic, planned) | Data that links profession, design and modules | Profession-specific data |
| Quality engine | `packages/quality-engine/src` | Schema, build, browser checks at several sizes, module test run, link/asset/translation checks | Shared |
| Export engine | `packages/export-engine/src` | Builds the delivery ZIP, runs clean-folder install, build, start and a server smoke test, scans for secrets | Shared |
| Agency dashboard | `apps/agency-dashboard` | Private React app on `127.0.0.1` (wizard, project page, QC, export, approve) | Shared |
| Tests | `tests/*.test.ts` (4 Vitest files, 157 tests) + 32 module test files (node:test) shipped inside every dynamic export | | |

Three layers are already separate in code: design (templates, sections, themes) / functionality (server modules) / infrastructure (server core, db, export). Direct module-to-module imports: only `quotations` imports from `invoicing` (calculation, printable document, seller settings); payments and notifications are reached through interfaces. See `MODULE_RELIABILITY_MATRIX.md`.

## Update after the P1 work (same day)

Done: R2 (restore command and test), R3 (duplicate-submit guard), customer-isolation tests, unsafe-path fix in project restore. R4 was wrong (payments are tested through other modules). Done afterwards with the owner's approval: R1 (`db.transaction`). Still open: design items, and everything marked NOT TESTED. The findings below are as first audited.

## 1. What currently works (evidence)

| Area | Status | Evidence |
|---|---|---|
| Static and dynamic generation, preview, QC, export, independent verification | PASS | Regression of the 20 demo ZIPs unpacked in a clean folder, installed, built, started with an empty database: 20 PASS, 0 FAIL (2026-12-22) |
| Full automated suite | PASS | 157 of 157 (4 files, about 48 minutes, one worker) |
| Module tests inside generated sites | PASS | 32 test files, run by the quality check and inside every export |
| Server access control declared per route | PASS | Every route declares `access` and `csrf`; `checkModule` rejects an undeclared permission (`contract.ts:214`); `app.ts` enforces sign-in, permission and Origin/CSRF before any handler runs |
| Password storage, sessions, rate limits | PASS (code read) | scrypt (N=2^15), only a hash of the session token stored, HttpOnly + SameSite=Strict + `__Host-` cookie, database-backed rate limits that survive restarts |
| Secret scan and "no local paths" in exports | PASS | Export checks "No secrets in the package", "No local computer paths" |
| Customer data kept out of Git | PASS | `clients/`, `exports/`, `backups/`, `regression-work/` ignored |

## 2. Partly implemented

| Item | Status | Detail |
|---|---|---|
| Database backup | WARNING | `backupTo` (`VACUUM INTO`) and the CLI command `backup` exist; one test copies and reads a backup. **No test restores a backup into a running site.** The delivered export documents give a manual restore (stop the server, move `data` aside, copy the backup to `data/site.db`, start), but the CLI has no restore command and the steps were never exercised by a test. |
| Payments (Razorpay, Stripe) | WARNING | Signed webhooks (HMAC, timing-safe, Stripe timestamp tolerance), unique references, idempotency key for Stripe. Tested only against fake servers inside booking, seats, rooms, tables and store tests. The `payments` module has no test file of its own. |
| Concurrency safety | WARNING | Seats, stock and numbering use conditional single-statement updates, which is the right pattern, with concurrency tests for seats, tables, rooms, store and invoices. There is **no transaction helper** for modules; multi-step writes use compensating steps (see section 5). |
| Design variety | WARNING | 21 templates for 71 industries; many professions have one design plus the generic one (see `PROFESSION_DESIGN_MATRIX.md`). |
| Dashboard status flow | WARNING | Statuses exist (`draft, generated, qc-failed, qc-passed, approved, exported, delivered, published`) but there are no "information pending" or "preview ready" states and no list of missing information (known issue 10). |
| Accessibility | WARNING | Semantic HTML, labels, 44 px touch targets and focus styles were checked in individual browser looks; no systematic WCAG run exists. |

## 3. Missing

- A tested restore of a site database (the export documents describe a manual restore; no test or CLI command runs it).
- Cross-customer isolation tests at engine level (see `SECURITY_AUDIT.md`, section 3).
- Duplicate-submission guard on public request forms (rate limit only).
- Performance measurement (Lighthouse and the lab targets LCP, INP, CLS) is **NOT TESTED**; QC lists "Lighthouse scores" as not run.
- A 100-point design scoring record per template (no scores exist).
- Design variants of the same profession that differ in layout, for most professions.
- A list of missing customer information per project in the dashboard.
- Dashboard login (it is private to the computer; known issue 10).

## 4. Untested (carried over, nothing new)

Real Razorpay and Stripe accounts, real email sending, real WhatsApp (Meta), public server with HTTPS/reverse proxy/domain, nginx example and Dockerfile, Node 24, Linux and macOS, load and denial-of-service behaviour, independent security audit, Lighthouse, native-speaker proof-reading of Hindi, Spanish and French, French admin screens in a browser. Source: `KNOWN_ISSUES.md` 1a, 1b, 1u, 1v, 4, 5.

## 5. Technical debt and reliability risks (new findings in bold)

| # | Finding | Status | Impact |
|---|---|---|---|
| R1 | **No multi-statement transaction API for modules.** The database wrapper is `async` but runs on one synchronous `node:sqlite` connection. Only migrations use `BEGIN IMMEDIATE ... COMMIT` (`atomically`). Order, stock, invoice-with-lines and quotation-with-lines writes are several statements with manual compensation (for example `takeStock` puts pieces back when one product is short). A process crash between two statements can leave stock taken without an order, or an invoice header without lines. | WARNING | Rare, real. Fix needs a transaction helper that cannot be interleaved by other requests (a lock around `BEGIN`...`COMMIT`). Architectural change: needs the owner's approval. |
| R2 | **No restore test** for the site database. | WARNING | A backup that was never restored is not verified. |
| R3 | **No duplicate-submit guard** on 12 public request modules; two quick submissions create two requests. | WARNING (code read, not exercised) | Staff see duplicates; low data risk. |
| R4 | Payments module has no test file of its own. | PASS (corrected) | Replayed notices, status changes and refunds are tested in six other test files; no separate file is needed. |
| R5 | Dynamic exports start with `tsx` (TypeScript at start-up). | WARNING | Slower start, one more runtime dependency. Listed in `TECHNICAL_DEBT.md`. |
| R6 | Long tasks (QC, export) run inside the dashboard request and block it briefly. | WARNING | `KNOWN_ISSUES.md` 11. |
| R7 | Quotation and invoice line forms are duplicated code. | WARNING | Maintenance risk only. |
| R8 | "Please check: ..." messages list English field names in Spanish and French. | WARNING | Cosmetic. |
| R9 | Staff-screen translation works by exact English text; a changed English sentence silently falls back to English. | WARNING | A test checks phrase parity for known phrases, not new sentences. |
| R10 | Full suite takes about 48 minutes on this PC. | WARNING | Slows every milestone check; see delivery section. |

No finding in this audit is a confirmed critical security defect. See `SECURITY_AUDIT.md`.

## 6. Design weaknesses (summary; details in `PROFESSION_DESIGN_MATRIX.md`)

- 71 industries, 21 designs; 47 industries have exactly two choices (one specific design plus the generic `business-modern`).
- Mismatches against the professions you named: **gym uses `atelier-salon` (a salon design); architects and interior designers use `counsel-classic` (a law-firm design) although the brief asks for portfolio-led layouts**; restaurants have one dedicated design.
- Real layout variety exists (12 hero variants, 7 header variants, 21 different home-page section sequences), but several clinic designs share fonts and structure.
- Pictures are abstract drawings and placeholders; no template was reviewed with real photographs (known issue 3, 3a, 3b).
- Only the four bakery designs and the three newer clinic designs were accepted by the owner; the others were reviewed by the assistant only.
- No scores against a rubric exist, so "85 of 100" cannot be claimed for any design today: NOT TESTED.

## 7. Delivery bottlenecks (measured where possible)

| Step | Measured | Note |
|---|---|---|
| Regression of one demo (unzip, install, build, start, 18 checks) | 16 to 63 s each, about 7 minutes for 20 | `npm run regression` |
| Quality check plus export plus verification of one demo | about 1 to 1.5 minutes each; about 25 minutes for all 20 | rough: read from the log of the re-export of all 20 demos today, not timed per site |
| Full test suite | 2895 s (48 minutes) | one worker, to protect other jobs on the PC |
| Entering business information | NOT MEASURED | No timing of the owner's own work was recorded |
| Missing information | NOT MEASURED | Not listed in the dashboard; found only at QC time (placeholders block delivery) |

Likely largest manual costs (inferred, not measured): collecting customer facts and photos, choosing a design among few options, and checking visually. Measurement plan in section 9.

## 8. Prioritised plan

Effort: S under half a day, M one to two days, L three to five days, XL more. Impact on the three goals: R reliability, D design, S speed.

| Priority | Work | Goal | Effort | Needs approval |
|---|---|---|---|---|
| P1 | Restore test (backup copied back, site starts, data present) and a CLI `restore` command; the export document already describes the manual steps | R | S | No |
| P1 | Cross-customer isolation tests: two generated projects side by side (separate data, separate exports, same ids do not read each other); private-link tests (booking, order, review) for guessing and for another visitor's token | R | M | No |
| P1 | Duplicate-submit guard on public request modules, with a test (same visitor, same content, a few seconds) | R | S to M | No (small behaviour change; confirm wording) |
| P1 | Transaction helper for modules (R1) and use in order, invoice-with-lines, quotation-with-lines, payment confirmation; concurrency tests | R | M to L | **Yes, architectural** |
| P2 | Payments: own module test file; status-transition table test; refund and failed-payment paths | R | M | No |
| P2 | One-command "release gate" report in the dashboard: QC + missing information + export state, with the five release labels | S | M | No |
| P2 | "Missing information" list per project (from schema placeholders) in the dashboard | S | M | No |
| P2 | Rubric file `DESIGN_QUALITY_STANDARDS.md` and a scored review of the 12 designs used by the demos, with screenshots at 360, 390, 768, 1024, 1440, 1920 px | D | M | No |
| P3 | Two design directions per top profession, starting with gym (own design, not a salon design) and architect and interior designer (portfolio-led) | D | L each | **Yes: you choose professions and approve each look** (project rule: designs are picked by the owner) |
| P3 | Accessibility pass (WCAG 2.2 AA basics) with an automated check in QC | D, R | M | No |
| P3 | Lighthouse or equivalent lab run for LCP, CLS, INP on demos | D, S | M | May need a new dev dependency: licence check, approval |
| P4 | Compiled dynamic export instead of `tsx` at start-up | S, R | M | Yes (changes the export) |
| P4 | Merge quotation and invoice line forms | R | S | No |

Nothing in P1 to P2 changes an existing migration, template or demo.

## 9. Order of work if you approve

1. Phase 1a (small, no approval needed): restore command and test, isolation tests, payments test file, duplicate-submit guard. Run the full suite and the regression of the 20 demos after.
2. Phase 1b (needs approval): transaction helper.
3. Phase 2: rubric, screenshots and scores of the 12 demo designs; then you choose which profession gets new designs first.
4. Phase 3: missing-information list and release gate report in the dashboard; measure the time of one real project from start to export before and after.
5. Phase 4: regenerate and re-verify all 20 demos, full suite, regression.

## 10. Release status today

**READY FOR INTERNAL TESTING.** Not ready for a customer pilot, because real payments, real email and WhatsApp, a public HTTPS server, a restore test, native-language proof-reading and performance measurements are NOT TESTED. Customer delivery still needs a person to approve each website.
