# Export standard

Package `exports/<id>/<id>-<business>-v1.N[-DRAFT].zip`:
`website-source/` (code, content, images, fonts, lockfile, tests, host configs) · `assets/` (used originals) · `database/` · `documentation/` · `screenshots/` · `tests/` · README, INSTALLATION, DEPLOYMENT, CUSTOMER_ADMIN_GUIDE, BACKUP_GUIDE, FEATURE_LIST, QC_REPORT, LICENSE_NOTICES, CHANGELOG, .env.example.

Gates: current QC report (always); delivery package also needs passing QC and a named human approval. Drafts are marked in the file name and README.

Verification (in the Windows temp folder, engine environment variables removed): secret, local-path and engine/other-client scans; `npm ci`; type check; build; tests; preview server smoke test; `npm audit`. A failed package is renamed `-FAILED`.

Lockfiles: one per dependency set in `packages/export-engine/lockfiles/`, committed. Dependencies come from the public npm registry (the npm cache speeds up verification).
