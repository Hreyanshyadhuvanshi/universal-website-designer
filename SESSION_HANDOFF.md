# Session handoff — 2026-12-03 (food packs)

## Where things stand
Phases 0–1 done, Phase 2 working, Phase 3 foundation done. Profession packs built, verified and committed: **clinic**, **salon**, **fitness** and **food** (`packs/dining.json`, `packs/food-orders.json`, section `foodrequest`, module `food-requests`, food marks on menu items, menu editing in the admin area). The owner has accepted the three newer clinic designs; the salon, fitness and food packs are not yet reviewed. Details: `PROJECT_STATUS.md`. The owner's own dashboard on port 4300 was left running; it must be restarted to load this version.

## Try the restaurant demo
`npm run uwe -- preview CLIENT-0006` prints a local address and a temporary sign-in (clinic: CLIENT-0004, gym: CLIENT-0005).

## Environment notes
- Node is at `C:\Program Files\nodejs`. Use `npm.cmd` in PowerShell.
- npm cache is `.npm-cache` in the project (`.npmrc`, not in Git).
- The owner approved the npm packages in `package.json`; no package was added for Phase 3. Ask before large downloads or new system software (Docker, PostgreSQL) and before deployment.

## Design work method (agreed with the owner)
Shortlist Dribbble references for one industry → owner picks → build original layouts → previews → owner feedback. Reference only; never copy pictures, names, text or code. Clinic picks: Awe Design Studio shot 27797984 (Harbour), Muha Omar Faruk shot 26463966 (Meadow), Solvex Studio shot 27677034 (Coral). Bakery picks: Anthony Animates (Celebration), Jebin Akter JOVELLE (Hearth), Joy Saha (Pop), Laiba Farooq shot 27767667 (Cocoa).

## Next exact task
1. Owner reviews the restaurant demo (CLIENT-0006). On request: restaurant or cafe designs (Dribbble shortlist method).
2. Next profession pack when the owner names it (proposed order: Education, Hotel and Travel, Property, Retail, Professional, Trades, Creative). Then booking, then the online store.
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
- `packages/site-kit` package exports map `./*` to `.ts` files only: engine packages cannot import a `.tsx` section by name (use `sections/index`).
- A form in the admin area with a `<select>` must be read back by the tests too (`formOf` in `content.test.ts`).
