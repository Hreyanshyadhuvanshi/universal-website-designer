# Agency operations: gaps and plan (2026-12-23)

Evidence and statuses: `AGENCY_OPERATIONS_READINESS.md`. The owner approved items 1, 3 and 4 on 2026-12-23: **done**. The rest needs approval.

## Plan, in order

| P | Change | Reuses | Size | Needs from owner |
|---|---|---|---|---|
| 1 | **Done.** Switch on `quotations` and `invoicing` for the agency site | Existing modules (`scripts/agency-content.ts`) | Very small | Approval; later legal name and tax details |
| 2 | **Done.** Off-disk copy of `clients/` and `backups/` by one command | `backupProject` | Small | Where copies go (second drive or cloud folder) |
| 3 | **Done.** Lead page: show other enquiries with the same phone or email | `project-enquiries` | Small | Approval |
| 4 | **Done.** Lead page: "Write quotation" pre-fills name, email, business | `quotations` form | Small | Approval |
| 5 | Project record: lead/quotation number, person responsible, due date, revision log, customer approval (who, how, date, version) | `project.json`, dashboard | Medium | Approve the revision policy numbers |
| 6 | Require that customer approval record before a delivery export | `approve` / `exportProject` | Small, after 5 | Approval |
| 7 | Trial deployment of the agency site | Deployment checklist | Medium | Hosting and domain (a purchase) |

Not proposed: a separate CRM, a project management application, task boards, customer logins to the dashboard, part-payment accounting. Revisit part payments only if two invoices per project prove painful.

## Release blockers

1. Agency name, phone, WhatsApp missing.
2. Off-disk backup is a manual command; the cloud upload itself is not verified.
3. Nothing deployed.
4. Payments and messages never tried on real sandboxes (blocks only projects that need them).

## Tests executed for this milestone

| Test | Result |
|---|---|
| Module tests on a temporary project (7 modules) | PASS, 115 of 115 |
| `npm run check` before items 1, 3, 4 | PASS, 160 of 160 |
| Type check and lint after them | PASS (3 old lint warnings) |
| Agency draft export, its module tests and server smoke after them | PASS |
| Lead to quotation form in a real browser, 390 px | PASS |
| `npm run check` after items 1, 3, 4 | NOT TESTED |
| 20 demo draft re-exports | PASS, 20 of 20 |
| `npm run regression`, 20 demos | PASS: 19 in the full run; `CLIENT-0021` timed out on its photo viewer and passed when run alone |
| `npm run regression`, agency site `CLIENT-0023` (first time) | FAIL: no content editor in the site (edit, restart, console checks); contact bar on the embedded sample sites; language link check (links are present) |
| After adding the content editor: `npm run check` | PASS, 160 of 160 |
| Agency draft export and its server smoke (includes a content edit and restart) | PASS |
| Agency regression | FAIL on two checks only: language link and contact bar (checker limits, `KNOWN_ISSUES.md`) |
| Deployment, real payments, real messages, Lighthouse, real phone, attack testing | NOT TESTED |

## Risks for the owner to decide

- The dashboard has no sign-in. Keep it on this PC only; do not expose the port.
- A shared Windows account can read every customer's folder and backup.
- A dynamic site updated with a new export keeps the admin's edits on top of the new text; rehearse an update before promising maintenance.

## Recommended next milestone

Item 2 (backup copy), then commit after the owner's approval.
