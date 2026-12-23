# First real customer readiness (2026-12-23)

**Verdict: not ready for a live customer website yet.** Ready for building and showing drafts locally. Blockers: `REMAINING_RELEASE_BLOCKERS.md`.

| Area | Result | Evidence |
|---|---|---|
| Sign-in, admin access control, spam and rate limits | PASS (tests and code reading; no attack testing) | `SECURITY_AUDIT.md` |
| Database transactions, duplicate submissions | PASS | `SECURITY_AUDIT.md` |
| Backup and restore on this PC | PASS | restore test |
| Backups for production | FAIL | manual only, no off-machine copy |
| Lead journey: demo card, form, enquiry in admin, status and note | PASS | real browser at 390 px, local preview |
| Agency draft export, installed and run in a clean folder | PASS | CLIENT-0023, before the last gym CSS change |
| Agency quality check | FAIL | missing information placeholders |
| Screen sizes 1440, 1280, 768, 390, 360: main agency pages | PASS (status 200, no horizontal overflow) | screenshot script |
| Gym design | 82 / 100, not a PASS | `GYM_DESIGN_IRONCLAD.md` |
| Payments, email, WhatsApp on real sandboxes | NOT TESTED | `INTEGRATION_TEST_MATRIX.md` |
| Server deployment | NOT TESTED | `PRODUCTION_DEPLOYMENT_CHECKLIST.md` |
| Lighthouse, real phone, legal review | NOT TESTED | |
| Full check on the final code (`npm run check`) | NOT TESTED at the time of writing | see `SESSION_HANDOFF.md` for the result |
| 20 demo re-exports and regression on the current code | PASS | 19 in the full run, `CLIENT-0021` on a second run; `AGENCY_OPERATIONS_GAP_REPORT.md` |

## Fixed in this milestone

- The export now includes the sample websites shown inside the agency site (`public/demo`); its tests failed without them.
- Heading order on the palette page; demo card buttons on phones; gym phone layout.

## Next action

1. Owner supplies the agency name, phone, WhatsApp (and email, city, domain, prices if wanted).
2. Re-export the 20 demos and run `npm run regression`.
3. Owner reviews the agency site and gym design; then commit.
