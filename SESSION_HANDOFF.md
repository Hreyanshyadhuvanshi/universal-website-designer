# Session handoff — 2026-12-03 (bakery designs)

## Where things stand
Phases 0–1 done, Phase 2 working. Four bakery designs (`bakery-celebration`, `bakery-hearth`, `bakery-pop`, `bakery-cocoa`) added and committed; the owner has not reviewed them yet. Details: `PROJECT_STATUS.md`. No server or job is left running.

Phase 3 was started in a separate session and **stopped on the owner's request**. Its unfinished work is still uncommitted: `packages/site-kit/src/server/` and rows in `documentation/DECISION_LOG.md`. Do not delete it. It makes `npm run typecheck` fail (missing `./http`, `./app`).

## Environment notes
- Node is at `C:\Program Files\nodejs`. A terminal opened before the install may need `$env:Path="C:\Program Files\nodejs;$env:Path"`; use `npm.cmd` in PowerShell.
- npm cache is `.npm-cache` in the project (`.npmrc`, not in Git).
- The owner approved the npm packages in `package.json`; ask before large new downloads (Lighthouse, stock photographs) or new system software (Docker, PostgreSQL).

## Design work method (agreed with the owner)
Shortlist Dribbble references for one industry → owner picks → build original layouts → previews → owner feedback. Reference only; never copy pictures, names, text or code. Bakery shortlist picks: Anthony Animates (Celebration), Jebin Akter JOVELLE (Hearth), Joy Saha (Pop), and Laiba Farooq shot 27767667 added by the owner (Cocoa).

## Next exact task
1. Apply the owner's feedback on the four bakery designs (`packages/site-kit/src/sections`, `templates/bakery-*.json`, `scripts/bakery-art.ts`), then `npx tsx scripts/template-check.ts <id>` and look at the previews. If the owner supplies or approves photographs, preview with them.
2. Offered, not yet requested: design gallery with large previews in the dashboard wizard; the same method for the next industry.
3. Then resume Phase 3 from the uncommitted files (stack decision is in `documentation/DECISION_LOG.md`).

## Traps
- Automated QC does not judge looks; always view screenshots.
- `packages/site-kit` is copied into exports: no engine imports there. New core files must be added to `CORE_FILES` in `packages/export-engine/src/runtime.ts`.
- Changing runtime dependency versions needs a new lockfile (created automatically by the next export, needs the registry; commit it).
- Pages are served with `style-src 'self'`: no inline `style` attributes in components.
