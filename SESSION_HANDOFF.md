# Session handoff — 2026-12-03

## Where things stand
Phases 0–1 done, Phase 2 working. Details: `PROJECT_STATUS.md`. No server or job is left running. Git: branch `main`, see `git log`.

## Environment notes
- Node is at `C:\Program Files\nodejs`. A terminal opened before the install may need `$env:Path="C:\Program Files\nodejs;$env:Path"`; use `npm.cmd` in PowerShell.
- npm cache is `.npm-cache` in the project (`.npmrc`, not in Git).
- The owner approved the npm packages in `package.json`; ask before large new downloads (for example Lighthouse) or new system software (Docker, PostgreSQL).

## Next exact task
1. If the owner has design feedback, apply it first (`packages/site-kit/src`, `templates/*.json`), then `npx tsx scripts/template-check.ts` and look at the previews.
2. Otherwise start Phase 3:
   a. Evaluate and record the dynamic stack (Next.js vs small Node server; ORM/migrations; SQLite locally, PostgreSQL in production; auth library or minimal own sessions). Check licences.
   b. Define the module contract in code for routes, permissions, env vars and migrations.
   c. Smallest slice: enquiry module — database migration, public form, secure owner login, admin list of enquiries — exported and verified in a clean folder.
   d. Then content editing and blog.
3. Remaining Phase 2 items are listed in `documentation/DEVELOPMENT_ROADMAP.md`.

## Traps
- Automated QC does not judge looks; always view screenshots.
- `packages/site-kit` is copied into exports: no engine imports there. New core files must be added to `CORE_FILES` in `packages/export-engine/src/runtime.ts`.
- Changing runtime dependency versions needs a new lockfile (created automatically by the next export, needs the registry; commit it).
