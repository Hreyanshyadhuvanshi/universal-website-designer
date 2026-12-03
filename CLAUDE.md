# Universal Website Development Engine — permanent rules

Private website manufacturing software for the owner's agency. Not a public SaaS builder.

## Start of every session
Read this file, `PROJECT_STATUS.md` and `SESSION_HANDOFF.md`. Then read only the files the task needs. Full requirements: `documentation/PRODUCT_REQUIREMENTS.md`.

## Owner
- Reply to the owner in simple Hindi. Code, documents and reports in English.
- Do routine local development without asking. Ask before: purchases, paid APIs, new system software, public deployment, domains, destructive operations.

## Product direction (agreed with the owner, 2026-12-03)
- Keep the backend (data and modules) separate from design (templates). One strong backend is reused across professions; designs change on top of it.
- Every new backend feature is a module: tables and migrations, public routes, admin screens, permissions, settings, tests, documentation.
- Order: Phase 3 foundation (database, secure sign-in, enquiry admin, content editing) → profession packs → booking → online store. Designs can be added whenever the owner asks.
- Design requests: the owner names a profession or gives a Dribbble link. Use it as a reference only (never copy pictures, names, text or code; browse at human pace), build an original template, check desktop and mobile, then show the owner.

## Hard rules
1. All development stays in `D:\Universal-Website-Engine`. Never modify `D:\Free-Documentary-Studio` or `D:\HistoryStudio-AI`.
2. Exported websites must work without this engine: `packages/site-kit` may import only its own files plus `react`, `react-dom`, `zod`.
3. Never invent customer facts (qualifications, reviews, prices, contacts, claims). Missing data stays a placeholder that blocks delivery.
4. Never report an untested feature as passed. Results are PASS / FAIL / WARNING / NOT TESTED / NOT APPLICABLE.
5. Never overwrite manual customer edits silently (`site.json` conflict check, `custom.css` never written).
6. Customer data (`clients/`, `exports/`, `backups/`) is never committed to Git and never mixed between clients.
7. Only a person approves a website. Claude must not run `approve` for a real customer project.
8. Pin dependency versions; check licence before adding one; avoid unnecessary dependencies.
9. This PC also renders documentaries. Check running processes before heavy work; do not stop other jobs.

## Commands (PowerShell, in the project folder)
- `npm run check` — type check, lint, all tests (needs Chrome or Edge)
- `npm run dashboard` — build and start the private dashboard at http://127.0.0.1:4300
- `npm run demo` — fictional end-to-end run with a verified draft export
- `npx tsx scripts/template-check.ts [templateId]` — quality check and preview image for templates (run after changing components, themes or templates, then LOOK at the previews)
- `npm run uwe -- help` — command line
- `npx tsx scripts/docs.ts` — refresh generated registry documents

## Layout
`packages/site-kit` (schema, components, renderer; copied into exports) · `packages/engine` (projects, registries, generator) · `packages/quality-engine` · `packages/export-engine` · `apps/agency-dashboard` · `industries/ templates/ modules/` (JSON registries) · `tests/` · `scripts/`

## End of every session
Run the relevant checks, update `PROJECT_STATUS.md`, `SESSION_HANDOFF.md`, `documentation/CHANGELOG.md` and `KNOWN_ISSUES.md`, commit, and state the next exact task.
