# Technical debt

- Dashboard React code uses loose types (`any`) for API data; share types from the engine.
- Old images stay in `clients/<id>/site/public/assets` after regeneration (never exported); add cleanup.
- Long tasks run inside the request; move to a job queue with progress and resumable checkpoints.
- Font installation reads `node_modules` directly.
- `translation coverage` relies on a list of text field names.
- Server tests use the Node test runner (so that they run inside exports) while engine tests use Vitest.
- The admin content editor describes its fields by hand (`content-editing/fields.ts`); derive them from the website schema.
- The enquiry form's styles and validation texts live in the shared section and i18n files; move them to the module if modules start shipping their own sections.
- Dynamic exports run TypeScript with `tsx` at start-up; a compiled server would start faster.
- The audit log and content history have no screen-side paging.
