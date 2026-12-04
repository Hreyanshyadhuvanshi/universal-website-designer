# Session handoff — 2026-12-04 (trades and logistics packs)

## Where things stand
Phases 0–1 done, Phase 2 working, Phase 3 foundation done. Profession packs built, verified and committed: **clinic**, **salon**, **fitness**, **food**, **education**, **hotel and travel**, **property**, **retail**, **professional** and **trades and logistics** (`packs/trades.json`, `packs/logistics.json`, sections `servicerequest` and `serviceareas`, content `areas`, module `service-requests`). The owner has accepted the three newer clinic designs; the salon, fitness, food, education, hotel, travel, property, project, retail, professional, trades and logistics packs are not yet reviewed. Details: `PROJECT_STATUS.md`. The owner's own dashboard on port 4300 was left running; it must be restarted to load this version.

## Try the electrician demo
`npm run uwe -- preview CLIENT-0012` prints a local address and a temporary sign-in (clinic: CLIENT-0004, gym: CLIENT-0005, restaurant: CLIENT-0006, coaching: CLIENT-0007, hotel: CLIENT-0008, property: CLIENT-0009, shop: CLIENT-0010, accountants: CLIENT-0011).

## Environment notes
- Node is at `C:\Program Files\nodejs`. Use `npm.cmd` in PowerShell.
- npm cache is `.npm-cache` in the project (`.npmrc`, not in Git).
- The owner approved the npm packages in `package.json`; no package was added for Phase 3. Ask before large downloads or new system software (Docker, PostgreSQL) and before deployment.

## Design work method (agreed with the owner)
Shortlist Dribbble references for one industry → owner picks → build original layouts → previews → owner feedback. Reference only; never copy pictures, names, text or code. Clinic picks: Awe Design Studio shot 27797984 (Harbour), Muha Omar Faruk shot 26463966 (Meadow), Solvex Studio shot 27677034 (Coral). Bakery picks: Anthony Animates (Celebration), Jebin Akter JOVELLE (Hearth), Joy Saha (Pop), Laiba Farooq shot 27767667 (Cocoa).

## Next exact task
1. Owner reviews the electrician demo (CLIENT-0012). On request: trades designs (Dribbble shortlist method).
2. Next profession pack when the owner agrees: Creative & Events. Then booking, then the online store.
3. With the owner: restart the dashboard, proof-read the Hindi wording.
4. Before any real dynamic customer: trial deployment with HTTPS (owner's approval needed).

## Traps
- A module's own error page must use the same section class as the form in the section (here `properties-visit visitbox`): the styles and the quality check find the form by it.
- A section that needs a page per item returns it from `details`; use `slugOf(ctx)` for links that must stay on the same page. The export takes the page count and the original pictures from each such section: check `export-engine/src/index.ts` when adding a new content list with pictures.
- Stopping a background task on Windows may leave `npm run check` and its tests running: look at the node processes and end that tree.
- An export copies only the sections a website uses: core `site-kit` files (render, parts, schema and so on) must never import a single section. Shared pieces belong in `parts.tsx`.
- Writing TypeScript from a Python script inside a Bash heredoc can turn `\n` into a real line break; use the edit tool.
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
- Sign-in sessions end after 60 minutes idle (12 hours at most): a module test that moves the clock by days must sign in again.
- Full-page screenshots leave lazy pictures further down blank; set `loading="eager"` and wait for them before judging a gap.
