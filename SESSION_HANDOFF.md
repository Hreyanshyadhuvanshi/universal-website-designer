# Session handoff — 2026-12-03 (Phase 3 foundation)

## Where things stand
Phases 0–1 done, Phase 2 working, **Phase 3 foundation built, verified and committed**: dynamic websites with SQLite, sign-in, enquiries and basic content editing as three server modules. Details: `PROJECT_STATUS.md`. The owner's own dashboard on port 4300 was left running; it must be restarted to load this version (`apps/agency-dashboard/dist` is rebuilt by `npm run dashboard`).

## Try the dynamic demo
`npm run uwe -- preview CLIENT-0003` prints a local address and a temporary sign-in.

## Environment notes
- Node is at `C:\Program Files\nodejs`. Use `npm.cmd` in PowerShell.
- npm cache is `.npm-cache` in the project (`.npmrc`, not in Git).
- The owner approved the npm packages in `package.json`; no package was added for Phase 3. Ask before large downloads or new system software (Docker, PostgreSQL) and before deployment.

## Design work method (agreed with the owner)
Shortlist Dribbble references for one industry → owner picks → build original layouts → previews → owner feedback. Reference only; never copy pictures, names, text or code. Bakery picks: Anthony Animates (Celebration), Jebin Akter JOVELLE (Hearth), Joy Saha (Pop), Laiba Farooq shot 27767667 (Cocoa).

## Next exact task
1. With the owner: restart the dashboard and try `npm run uwe -- preview CLIENT-0003`; collect feedback on the admin area.
2. First profession pack on the same backend (the owner names the profession).
3. Before any real dynamic customer: trial deployment with HTTPS (owner's approval needed).

## Traps
- Automated QC does not judge looks; always view screenshots.
- `packages/site-kit` is copied into exports: no engine imports there. New core files must be added to `CORE_FILES`, new server core files to `SERVER_FILES`, in `packages/export-engine/src/runtime.ts`. Module folders are copied whole.
- Never edit an applied migration; add a new file.
- On Windows a killed child process has `exitCode === null`; check `signalCode` too before waiting for `close` (this once made the export verification wait for ever).
- React 19 reorders form attributes in server output; match tags, not attribute order.
- Changing runtime dependency versions needs a new lockfile (created by the next export, needs the registry; commit it).
- Pages are served with `style-src 'self'`: no inline `style` attributes in components.
