# Session handoff — 2026-12-03 (salon and fitness packs)

## Where things stand
Phases 0–1 done, Phase 2 working, Phase 3 foundation done, and the first profession pack (**clinic**) built, verified and committed: `packs/clinic.json`, section `appointment`, module `appointment-requests`, doctor fields on team entries. After that the owner picked Dribbble references 1, 2 and 4 and three original templates were built (`clinic-harbour`, `clinic-meadow`, `clinic-coral`); the owner accepted them. Then the owner chose the **Salon & Fitness** pack; it is built as `packs/salon.json` and `packs/fitness.json` (not yet reviewed by the owner). Details: `PROJECT_STATUS.md`. The owner's own dashboard on port 4300 was left running; it must be restarted to load this version.

## Try the clinic demo
`npm run uwe -- preview CLIENT-0004` prints a local address and a temporary sign-in.

## Environment notes
- Node is at `C:\Program Files\nodejs`. Use `npm.cmd` in PowerShell.
- npm cache is `.npm-cache` in the project (`.npmrc`, not in Git).
- The owner approved the npm packages in `package.json`; no package was added for Phase 3. Ask before large downloads or new system software (Docker, PostgreSQL) and before deployment.

## Design work method (agreed with the owner)
Shortlist Dribbble references for one industry → owner picks → build original layouts → previews → owner feedback. Reference only; never copy pictures, names, text or code. Clinic picks: Awe Design Studio shot 27797984 (Harbour), Muha Omar Faruk shot 26463966 (Meadow), Solvex Studio shot 27677034 (Coral). Bakery picks: Anthony Animates (Celebration), Jebin Akter JOVELLE (Hearth), Joy Saha (Pop), Laiba Farooq shot 27767667 (Cocoa).

## Next exact task
1. Owner reviews the salon and gym demo (`npm run uwe -- preview CLIENT-0005` for the gym). On request: salon or gym designs (Dribbble shortlist method).
2. Next profession pack when the owner names it (proposed order: Food, Education, Hotel and Travel, Property, Retail, Professional, Trades, Creative). Then booking, then the online store.
3. With the owner: restart the dashboard, proof-read the Hindi wording.
4. Before any real dynamic customer: trial deployment with HTTPS (owner's approval needed).

## Traps
- A pack page is hidden from the menu (the header button leads there), except with the `minimal` header.
- Public server routes must not equal a page slug: the appointment page is `/appointment/`, the form posts to `/appointment-request`.
- Automated QC does not judge looks; always view screenshots.
- `packages/site-kit` is copied into exports: no engine imports there. New core files must be added to `CORE_FILES`, new server core files to `SERVER_FILES`, in `packages/export-engine/src/runtime.ts`. Module folders are copied whole.
- Never edit an applied migration; add a new file.
- On Windows a killed child process has `exitCode === null`; check `signalCode` too before waiting for `close` (this once made the export verification wait for ever).
- React 19 reorders form attributes in server output; match tags, not attribute order.
- Changing runtime dependency versions needs a new lockfile (created by the next export, needs the registry; commit it).
- Module tests run on every generated website: never expect English text, use `ui(language, key)` with the site's main language.
- Preview screenshots need `buildPreview` first; `generate` alone leaves the preview folder empty.
- Pages are served with `style-src 'self'`: no inline `style` attributes in components.
