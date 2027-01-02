# Deployment guide (agency)

## Static and catalogue websites

1. Approve and create the delivery ZIP.
2. Set the real address in `seo.siteUrl` before the final QC.
3. Build: `npm ci && npm run build` in `website-source`; upload `dist`.

Included templates: Netlify, Vercel, nginx, Dockerfile. **None has been tested against a live provider; Docker is not installed on this PC.** Domains, DNS, HTTPS and hosting accounts are manual and belong to the customer unless agreed otherwise. Nothing is deployed or bought without the owner's approval. A deployment centre is Phase 8.

## Dynamic websites

Needs a VPS, a Node.js 24+ host with a persistent disk, or Docker with a volume; static and serverless hosting do not work. A new Ubuntu server is set up with one command of the package, `sudo bash website-source/deploy/setup.sh your-domain you@your-domain "Your name"`; the steps by hand are in its `DEPLOYMENT.md`. The owner account is created on the server by the customer with their own password. The steps for Ubuntu were tried on 2026-12-31 in WSL on this PC (KNOWN_ISSUES 1a). **No dynamic website has been deployed to a public server yet**; do a trial deployment before promising it to a customer (needs the owner's approval).

## Database backups of live websites on this PC

Once for this PC: `ssh-keygen -t ed25519 -N '""' -C uwe-backup -f $HOME\.ssh\uwe-backup` (in PowerShell; the folder `.ssh` must exist). Keep the private file to yourself; it can only receive backups.

Then choose the password that locks the copies: `npm run uwe -- backup-password`. Write it down in two safe places that are not this PC. **Without it nobody can open the copies.** It is asked only when a copy is opened, not when one is fetched. After a change, older copies still need the password they were made with.

Once for each customer: on the server, the three lines of "A copy on another computer" in the package's `BACKUP_GUIDE.md` with the text of `uwe-backup.pub`; on this PC `npm run uwe -- server CLIENT-0001 --address website@the-server`.

Every working day: **Live websites** in the dashboard, button **Fetch backups now** (or `npm run uwe -- fetch-backups`). It copies the newest backup of every live website to `backups/<id>/server/`, checks that it is whole, and keeps the newest 14 and one for each of the last 6 months. `WARNING` means that the newest backup on the server is older than 36 hours, `FAIL` that none could be fetched. Nothing runs by itself on this PC yet.

The copies hold customers' personal data and are encrypted (AES-256-GCM; a changed or cut file is refused). The folders `clients/`, `exports/` and `backups/<id>/*.zip` on this PC are not: that needs an encrypted disk. `backup-all` does not copy the database copies. Say in the agreement with the customer that the agency keeps them.

A lost server: `npm run uwe -- open-backup CLIENT-0001 --to D:\site.db` opens the newest copy (`--file` names another one); go on with "When the server is lost" in the package's `BACKUP_GUIDE.md`. The opened file is not locked: delete it and its `.sha256` file afterwards.

## Are the live websites well?

The dashboard page **Live websites** shows it at a glance. `npm run uwe -- check-live` does the same in a terminal: it opens every website whose published address was entered in the dashboard. `FAIL`: it does not answer, moves visitors elsewhere, has a wrong certificate, or its database does not answer. `WARNING`: no https, or a certificate with less than 14 days left. It runs only when it is started; nobody is told about a website that goes down in between. For that, use the host's own monitoring.

## When this PC is lost

Before: `npm run uwe -- backup-all --to <cloud folder>` after every working day. The copies are locked with the password of `backup-password`; without one, the command warns that they are open. Copies made before the password was chosen stay open: delete them from the cloud folder yourself.

After, on a new PC: get the engine from GitHub, `npm ci`, then `npm run uwe -- recover --from <cloud folder>`. It brings back the newest copy of every project that is not there, and never touches one that is. Then choose the backup password again, and make a new SSH key for the servers (take the old one out of `authorized_keys`).

Not brought back: delivery ZIPs (make them again with `export`), older versions of a project, the copies of live databases (fetch them again from the servers), and documents that are not on GitHub.
