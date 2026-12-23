# The agency's own website

A normal dynamic project of the engine (industry `web-agency`, template `agency-studio`).

## Build and run (PowerShell)
Stop any running preview first (Windows cannot replace files it is serving).

    npx tsx scripts/agency-site.ts
    npm run uwe -- preview CLIENT-xxxx --port 4340

The first command prints the project id. It builds the demos, takes their pictures and regenerates the site, **replacing edits made directly in `site.json`**; change words in `scripts/agency-content.ts` and facts in `agency/config.json`.
The preview uses a temporary database and prints a temporary owner sign-in; enquiries are at `/admin/leads`. They are lost when the preview stops.

## Configuration still needed (`agency/config.json`)
`businessName`, `phone`, `whatsapp`, `email`, `address`, `city`, `region`, `social`, `siteUrl`, and optional `prices` (empty shows "On request"). WhatsApp buttons appear once `whatsapp` is set.

## Demos
Static websites under `public/demo/<id>/`, listed in `DEMOS` in `scripts/agency-content.ts`. A demo without a template shows "Coming soon". Cart, checkout and live booking are not active inside a static demo.

## Deploy (not done; needs the owner's yes)
1. Export: approve in person (`npm run uwe -- approve`), then `npm run uwe -- export CLIENT-xxxx`.
2. Host needs Node 24+, HTTPS and a persistent disk. In the exported folder: `npm ci`, `npm run migrate`, create the owner with `npm run admin`, `npm start`. Settings and backups: `DEPLOYMENT_GUIDE.md`.
3. Set up a mail account in the messages screen to be told of new enquiries by email.
