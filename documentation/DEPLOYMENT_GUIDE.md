# Deployment guide (agency)

## Static and catalogue websites

1. Approve and create the delivery ZIP.
2. Set the real address in `seo.siteUrl` before the final QC.
3. Build: `npm ci && npm run build` in `website-source`; upload `dist`.

Included templates: Netlify, Vercel, nginx, Dockerfile. **None has been tested against a live provider; Docker is not installed on this PC.** Domains, DNS, HTTPS and hosting accounts are manual and belong to the customer unless agreed otherwise. Nothing is deployed or bought without the owner's approval. A deployment centre is Phase 8.

## Dynamic websites

Needs a VPS, a Node.js 24+ host with a persistent disk, or Docker with a volume; static and serverless hosting do not work. Steps are in the package's `DEPLOYMENT.md`. The owner account is created on the server by the customer with their own password. The steps for Ubuntu were tried on 2026-12-31 in WSL on this PC (KNOWN_ISSUES 1a). **No dynamic website has been deployed to a public server yet**; do a trial deployment before promising it to a customer (needs the owner's approval).

## Database backups of live websites on this PC

Once for this PC: `ssh-keygen -t ed25519 -N '""' -C uwe-backup -f $HOME\.ssh\uwe-backup` (in PowerShell; the folder `.ssh` must exist). Keep the private file to yourself; it can only receive backups.

Then choose the password that locks the copies: `npm run uwe -- backup-password`. Write it down in two safe places that are not this PC. **Without it nobody can open the copies.** It is asked only when a copy is opened, not when one is fetched. After a change, older copies still need the password they were made with.

Once for each customer: on the server, the three lines of "A copy on another computer" in the package's `BACKUP_GUIDE.md` with the text of `uwe-backup.pub`; on this PC `npm run uwe -- server CLIENT-0001 --address website@the-server`.

Every working day: `npm run uwe -- fetch-backups`. It copies the newest backup of every live website to `backups/<id>/server/`, checks that it is whole, and keeps the newest 14 and one for each of the last 6 months. `WARNING` means that the newest backup on the server is older than 36 hours, `FAIL` that none could be fetched. Nothing runs by itself on this PC yet.

The copies hold customers' personal data and are encrypted (AES-256-GCM; a changed or cut file is refused). The rest of the project (`clients/`, `exports/`, ZIP backups) is not: that needs an encrypted disk. `backup-all` does not copy them. Say in the agreement with the customer that the agency keeps them.

A lost server: `npm run uwe -- open-backup CLIENT-0001 --to D:\site.db` opens the newest copy (`--file` names another one); go on with "When the server is lost" in the package's `BACKUP_GUIDE.md`. The opened file is not locked: delete it and its `.sha256` file afterwards.
