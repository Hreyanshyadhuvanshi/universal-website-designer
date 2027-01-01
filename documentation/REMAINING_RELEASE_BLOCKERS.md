# Remaining release blockers (2026-12-23)

## Blockers

| # | Blocker | Status | Who acts |
|---|---|---|---|
| 1 | Agency phone and WhatsApp number missing (the name, Webora Studio, is known); agency site fails "No missing information placeholders" | FAIL | Owner supplies them |
| 2 | Off-machine backup of projects: `npm run uwe -- backup-all --to <cloud folder>`. Run by hand; locked once a password is chosen (`backup-password`); deployed databases with `fetch-backups` | WARNING | Owner chooses the password, then after every working day; decide on a schedule |
| 3 | Never deployed: HTTPS, domain, restart, restore on a server | NOT TESTED | Owner picks hosting; `PRODUCTION_DEPLOYMENT_CHECKLIST.md` |
| 4 | Razorpay, Stripe, email, WhatsApp never tried against a real sandbox | NOT TESTED | Owner enters test credentials; `INTEGRATION_TEST_MATRIX.md` |
| 5 | `check-live` by hand only; no alerting; logs go to the console only | WARNING | With deployment |

Items 4 blocks only customers who need payments or messages.

## Also open

- Gym design 82/100, needs real photographs (blocks that design only).
- Hindi wording not proofread.
- Lighthouse, real phone, outside security testing, legal review of the privacy and terms pages: NOT TESTED.

