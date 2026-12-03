# Security plan

## In place (static scope)
- Schema validation of all input; only http(s) links; hex-only colours; React escaping; JSON-LD escaping.
- Exported pages: Content-Security-Policy with `script-src 'none'`, no third-party requests; host config templates add security headers.
- Uploads: image types only, 15 MB limit, re-encoded to WebP (SVG is rasterised), plain file names.
- Project ids validated; path traversal checks in preview, download, ZIP extraction and restore.
- Dashboard bound to 127.0.0.1 with Host, Origin and custom-header checks; previews cannot run scripts.
- Export scans for secrets, local paths, engine references and other client ids; `npm audit` on the exported project.
- Per-project activity log; backups.

## Not in place
- No dashboard login: anyone using this Windows account can use it.
- Client data is not encrypted at rest; backups stay on the same disk unless copied.
- `custom.css` is trusted agency input.
- Authentication, roles, sessions, CSRF, rate limits, payment verification: required before any dynamic mode (Phases 3, 5, 6).
- No independent security audit (Phase 9).

Regulated industries: see `complianceNotes` in the industry files; a person must review before delivery.
