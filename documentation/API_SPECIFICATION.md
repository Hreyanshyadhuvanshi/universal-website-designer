# Dashboard API (private, 127.0.0.1 only)

Non-GET requests need header `x-uwe-dashboard: 1`; Host must be localhost; a foreign Origin is refused. Errors: `{ "error": "…", "conflict": bool }`.

| Method and path | Body | Result |
|---|---|---|
| GET `/api/overview` | | metrics |
| GET `/api/registry` | | industries, templates, modules, components, fonts, modes |
| GET `/api/projects` | | project records |
| POST `/api/projects` | `{input, uploads?:[{name,data(base64)}]}` | project detail |
| GET `/api/projects/:id` | | detail |
| PUT `/api/projects/:id/input` | `{input, uploads?}` | detail |
| PUT `/api/projects/:id/site` | `{site}` | detail |
| POST `/api/projects/:id/actions/:name` | per action | detail |

Actions: `generate {overwrite?}`, `preview`, `qc`, `approve {by,note?}`, `export {draft?}`, `backup`, `restore-backup {name}`, `restore-version {name}`, `archive {archived}`, `duplicate {customerName}`, `delivery {delivered?,publishedUrl?}`.

Files: `/preview/:id/…`, `/template-previews/:id.jpg`, `/qc/:id/:file.png`, `/download/:id/:file.zip`.

Public APIs of customer websites: none (static). A booking API will be specified in Phase 5.
