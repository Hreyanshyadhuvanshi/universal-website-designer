# Agency operations readiness audit (2026-12-23)

Phase 1: audit only. No code was changed for this audit. HEAD `f83a773`; the working tree already had uncommitted agency-site work.

**Update, same day:** the owner approved plan items 1, 3 and 4 and they are built (see `AGENCY_OPERATIONS_GAP_REPORT.md`). The rows for duplicate leads, lead to quotation and "switched on for the agency" below show the new status.

**Verdict:** website production and export are strong. The agency's own back office is only partly there: the pieces exist, but lead, quotation, project and approval are not connected, and quotation/invoice screens are not switched on in the agency site.

Two separate places hold data today:
- **Agency website** (`CLIENT-0023`, a dynamic site): enquiries, staff accounts. Not deployed.
- **Dashboard** (this PC only, 127.0.0.1): projects under `clients/<id>/`, QC, approval, export, backups.

Test evidence used below:
- T1: module tests run on 2026-12-23 at 15:00 on a temporary project (accounts, enquiry management, notifications, content editing, consultation requests, invoicing, quotations): **115 passed, 0 failed**.
- T2: `project-enquiries` tests, 5 of 5, inside the agency export check earlier the same day.
- T3: lead journey by hand in a real browser at 390 px: PASS.
- T4: `npm run check`: result recorded in `AGENCY_OPERATIONS_GAP_REPORT.md`.

## A. Lead and CRM — WARNING

| Item | Status | Implementation / gap |
|---|---|---|
| Enquiry capture | PASS | Five-step `/start` form, `modules/project-enquiries` (T2, T3) |
| Pipeline | PASS | new, contacted, discussion, quoted, progress, completed, rejected; search and filters |
| Follow-up records | WARNING | One overwritable internal note; no dated follow-ups or next-follow-up date |
| Duplicate lead prevention | WARNING | The lead page now lists other enquiries with the same email or phone (tested). Nothing blocks a repeat |
| Lead to customer conversion | WARNING | "Write a quotation" on a lead fills in the customer (tested). Still no stored link, and no link to a dashboard project |
| Admin permissions | PASS | `leads.read/update/delete` (delete: owner only); activity log (T2) |
| Spam protection | PASS | Origin check, hidden field, limits per address and total (T2). Attack testing NOT TESTED |

Risk: a lead is lost or contacted twice. Improve: show other enquiries with the same phone/email on the lead page; a "write quotation" link that pre-fills the customer.

## B. Client onboarding — WARNING

| Item | Status | Implementation / gap |
|---|---|---|
| Customer profile, business information | PASS | Dashboard wizard, `engine/src/input.ts` (strict schema) |
| Logo and asset collection | WARNING | Upload in the wizard; images re-encoded, SVG rasterised (`engine/src/assets.ts`). The customer cannot upload; no record of picture permission |
| Content collection | WARNING | Staff type it in; CSV import for lists |
| Missing information tracking | PASS | Placeholders block approval; "Ask the customer for" list in dashboard and report |
| Customer data isolation | PASS | One folder per project; `tests/engine.test.ts`, `tests/dashboard.test.ts` |
| Approval of supplied information | FAIL | No record that the customer confirmed the text, prices and picture rights |

## C. Project management — FAIL

| Item | Status | Implementation / gap |
|---|---|---|
| Project creation | PASS | `engine/src/project.ts`, dashboard |
| Status | PASS | draft, generated, qc, approved, exported, delivered, published |
| Assigned staff, scope, milestones, tasks, deadlines | FAIL | Not in `project.json`; the dashboard has no staff accounts |
| Activity history | PASS | `history.log` per project (no person's name, because there are no logins) |
| Closure | WARNING | Archive flag only; no closure checklist or final record |

## D. Quotations and payments — WARNING

| Item | Status | Implementation / gap |
|---|---|---|
| Quotation generation, scope lines, pricing | PASS (module) | `modules/quotations` (T1) |
| Switched on for the agency | PASS | Quotations and invoicing are in the agency site (local only, not deployed) |
| Customer approval of a quotation | WARNING | Staff record accepted/declined; no customer signature or link |
| Advance and balance | FAIL | An invoice is draft, issued, paid or void. No part payments: use one invoice for the advance and one for the balance |
| Invoice generation and payment status | PASS (module) | `modules/invoicing` (T1); payment recorded by hand |
| Online payment (Razorpay, Stripe) | NOT TESTED | Fake servers only; `INTEGRATION_TEST_MATRIX.md` |
| Tax wording and numbering for the agency | NOT TESTED | Needs the owner and an accountant |

## E. Website production — PASS, with limits

| Item | Status | Implementation / gap |
|---|---|---|
| Design, module selection, content, generator | PASS | 22+ templates, industry packs; engine tests (T4) |
| Automated QC and browser testing | PASS | `packages/quality-engine` |
| Export and independent operation | PASS | ZIP installed, built and tested in a clean folder (`export-engine/src/verify.ts`) |
| 20 demos re-exported on current code | NOT TESTED | Export runtime and shared CSS changed |
| Lighthouse, real phone | NOT TESTED | |

## F. Revisions and approvals — FAIL

| Item | Status | Implementation / gap |
|---|---|---|
| Revision requests, included vs extra, revision limit | FAIL | None; policy only (`PROJECT_SCOPE_AND_REVISION_POLICY.md`) |
| Change history and rollback | PASS | `history/` snapshots and restore; manual edits are never overwritten silently |
| Customer preview | FAIL | Preview opens only on this PC; share screenshots or a screen share |
| Customer preview approval | FAIL | Not recorded |
| Final delivery approval | WARNING | A typed name tied to a fingerprint of the site, after QC; it is the agency's approval, not the customer's, and the name is not verified |

## G. Deployment and handover — NOT TESTED

| Item | Status | Implementation / gap |
|---|---|---|
| Domain, hosting, HTTPS, environment | NOT TESTED | Package documents and `PRODUCTION_DEPLOYMENT_CHECKLIST.md`; nothing deployed |
| Persistent storage, backup, restore | WARNING | Restore PASS locally; no off-server or scheduled copy |
| Deployment verification | NOT TESTED | `/healthz` only |
| Admin credentials handover | PASS by design | The customer creates the owner account with their own password |
| Customer documentation | PASS (generated) | Guides and handover checklist in every ZIP; not reviewed by a real customer |
| Updating a delivered dynamic site | NOT TESTED | Steps written; admin edits live in the database on top of `site.json` |

## H. Security — WARNING

| Item | Status | Implementation / gap |
|---|---|---|
| Authentication, sign-in limits, two-step codes | PASS | T1 |
| Authorization on protected routes | PASS | Every route declares its access; dynamic tests (T4) |
| Dashboard | WARNING | No sign-in; protected only by listening on 127.0.0.1 and forged-request checks. Anyone using this PC sees all customers |
| Customer data isolation | PASS | Separate folder and, when delivered, separate database |
| Uploads | PASS | Images only, size limit, re-encoded. Antivirus scan not present |
| Rate limiting, secrets | PASS | Export checks for secrets and local paths |
| Activity logs | WARNING | Websites have them; dashboard log has no user |
| Backup security | FAIL | Project backups are plain ZIPs on the same disk, with customer data |

Attack testing and legal (data protection) review: NOT TESTED.
