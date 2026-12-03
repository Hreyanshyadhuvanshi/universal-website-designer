# Deployment guide (agency)

1. Approve and create the delivery ZIP.
2. Set the real address in `seo.siteUrl` before the final QC.
3. Build: `npm ci && npm run build` in `website-source`; upload `dist`.

Included templates: Netlify, Vercel, nginx, Dockerfile. **None has been tested against a live provider; Docker is not installed on this PC.** Domains, DNS, HTTPS and hosting accounts are manual and belong to the customer unless agreed otherwise. Nothing is deployed or bought without the owner's approval. A deployment centre is Phase 8.
