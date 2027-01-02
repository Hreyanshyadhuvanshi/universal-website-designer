# Production deployment checklist (dynamic website)

No hosting service is chosen and nothing has been deployed. Every item below is **NOT TESTED** on a server until ticked there. Buying hosting or a domain needs the owner's yes. Settings and commands: the exported `DEPLOYMENT.md`; agency notes: `DEPLOYMENT_GUIDE.md`.

On a new Ubuntu server `deploy/setup.sh` does the steps of the next three parts; the boxes are still ticked by looking.

## Server
- [ ] A host with Node.js 24+ and a disk that survives restarts and redeploys (a VPS, or Docker with a volume). Static and serverless hosting do not work.
- [ ] One running copy only: SQLite and the limit on forms sent twice live in that one process.
- [ ] The program runs as its own user; only that user can read `data/`, `.env` and `backups/`.
- [ ] A service manager restarts it after a crash and after a reboot (`deploy/website.service`). Test both.

## Address and HTTPS
- [ ] Domain points to the server; the site is at the root of the domain.
- [ ] Reverse proxy with a valid certificate that renews itself (`deploy/nginx.conf`, then `certbot`; tried on a test computer with a test certificate only).
- [ ] `.env`: `PUBLIC_ORIGIN=https://…`, and `TRUST_PROXY=1` only behind your own proxy.
- [ ] `seo.siteUrl` set before the final quality check.

## First start
- [ ] `npm ci`, `npm run build`, `npm run migrate`, create the owner account, sign in, change nothing else until this works.
- [ ] Send one enquiry from a phone; see it in the admin screen; delete it.
- [ ] `https://…/healthz` answers `ok`.

## Backups (only the nightly copy on the same server is automatic)
- [ ] `website-backup.timer` is switched on (`systemctl list-timers`), or `npm run backup` is scheduled daily another way. Look the next day that a new file exists.
- [ ] Copy each backup to a second place that is not this server, encrypted: it holds customer data (`fetch-backups` does both, see `DEPLOYMENT_GUIDE.md`), and open one copy with the password to try it.
- [ ] Decide how long backups are kept (`website-backup.service` deletes those older than 30 days).
- [ ] Rehearse a restore on the server: stop the site, `npm run restore -- --from <file>`, `npm run migrate`, start, sign in, check the last enquiry.
- [ ] Note who does the restore and how long it took.

## Watching and recovery
- [ ] An outside monitor calls `/healthz` every few minutes and tells a person.
- [ ] Server output is kept (journal or log file with rotation). Errors are written there only.
- [ ] Disk space alert.
- [ ] Updates with `deploy/update.sh` (see `DEPLOYMENT.md`): it keeps the data and goes back by itself. Try it once before the customer uses the website.

## Before handing over
- [ ] Privacy policy and terms read and accepted by the customer.
- [ ] Payments, email and WhatsApp tested as in `INTEGRATION_TEST_MATRIX.md`, or switched off.
