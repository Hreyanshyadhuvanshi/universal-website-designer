# Deployment guide (agency)

## Static and catalogue websites

1. Approve and create the delivery ZIP.
2. Set the real address in `seo.siteUrl` before the final QC.
3. Build: `npm ci && npm run build` in `website-source`; upload `dist`.

Included templates: Netlify, Vercel, nginx, Dockerfile. **None has been tested against a live provider; Docker is not installed on this PC.** Domains, DNS, HTTPS and hosting accounts are manual and belong to the customer unless agreed otherwise. Nothing is deployed or bought without the owner's approval. A deployment centre is Phase 8.

## Dynamic websites

Needs a VPS, a Node.js 24+ host with a persistent disk, or Docker with a volume; static and serverless hosting do not work. Steps are in the package's `DEPLOYMENT.md`. The owner account is created on the server by the customer with their own password. The steps for Ubuntu were tried on 2026-12-31 in WSL on this PC (KNOWN_ISSUES 1a). **No dynamic website has been deployed to a public server yet**; do a trial deployment before promising it to a customer (needs the owner's approval).
