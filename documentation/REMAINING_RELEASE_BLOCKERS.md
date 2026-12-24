# Remaining release blockers (2026-12-23)

## Blockers

| # | Blocker | Status | Who acts |
|---|---|---|---|
| 1 | Agency name, phone and WhatsApp number missing; agency site fails "No missing information placeholders" | FAIL | Owner supplies them |
| 2 | Off-machine backup of projects: `npm run uwe -- backup-all --to <cloud folder>`. Run by hand, not encrypted; deployed databases not covered | WARNING | Run after every working day; decide on encryption and a schedule |
| 3 | Never deployed: HTTPS, domain, restart, restore on a server | NOT TESTED | Owner picks hosting; `PRODUCTION_DEPLOYMENT_CHECKLIST.md` |
| 4 | Razorpay, Stripe, email, WhatsApp never tried against a real sandbox | NOT TESTED | Owner enters test credentials; `INTEGRATION_TEST_MATRIX.md` |
| 5 | No monitoring or alerting; logs go to the console only | WARNING | With deployment |

Items 4 blocks only customers who need payments or messages.

## Also open

- Gym design 82/100, needs real photographs (blocks that design only).
- Demo gallery has no automotive sample ("Coming soon"). Hindi wording not proofread.
- `npm run check` does not run the `project-enquiries` tests; they run when a site with that module is exported.
- Lighthouse, real phone, outside security testing, legal review of the privacy and terms pages: NOT TESTED.
- Lead form field errors are generic ("Please check this.").
