# Technical debt

- Dashboard React code uses loose types (`any`) for API data; share types from the engine.
- Old images stay in `clients/<id>/site/public/assets` after regeneration (never exported); add cleanup.
- Long tasks run inside the request; move to a job queue with progress and resumable checkpoints.
- Font installation reads `node_modules` directly.
- `translation coverage` relies on a list of text field names.
