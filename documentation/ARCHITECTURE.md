# Architecture

Modular monolith, TypeScript, npm workspaces, run directly with `tsx`. No microservices.

```
wizard / CLI ─▶ engine (input.json) ─▶ generator ─▶ clients/CLIENT-xxxx/site/
                    registries: industries, templates, modules      │  content/site.json
                                                                    │  custom/custom.css
                                                                    │  public/ (images, fonts)
                     site-kit renderer ◀────────────────────────────┘
                        │ build/preview ─▶ quality-engine (static + browser checks)
                        └ export-engine ─▶ website-source ─▶ ZIP ─▶ clean-folder verification
```

| Part | Responsibility |
|---|---|
| `packages/site-kit` | Website schema (Zod), design tokens, section components (React, server rendered), SEO, static build and preview server; `src/server/` is the web server of dynamic websites. **Copied into exports** (server code only into dynamic ones). |
| `packages/engine` | Project manager, wizard input, importers, images (sharp), fonts, registries, generator, history, backups, approval |
| `packages/quality-engine` | File checks, secret and path scan, Playwright checks in installed Chrome/Edge, axe-core, reports |
| `packages/export-engine` | Independent project, customer documents, lockfile, ZIP, clean install/build/test/serve/audit |
| `apps/agency-dashboard` | `node:http` API bound to 127.0.0.1 and a React (Vite) interface |

## Key decisions
- Static sites are rendered to plain HTML and CSS with React on the server; visitors receive no JavaScript (menus use `<details>`).
- One JSON document (`site.json`) is the whole website; the same schema will drive the visual editor.
- Agency data is files, one folder per client. Only a delivered dynamic website has a database, and it is its own.
- Export copies only the section components the site references and generates their registry.
- Stages record a site fingerprint; QC and approval become invalid when anything shipped changes.

## Dynamic websites (Phase 3 foundation)

```
visitor ─▶ node:http server (site-kit/src/server) ─▶ public pages rendered from content/site.json + saved edits
owner   ─▶ /admin ─▶ router: access, permission, CSRF ─▶ module handler ─▶ SQLite (Database interface)
```

The design (template, theme, sections) stays in `site.json`; the backend knows nothing about a particular design, so one backend serves every template. Stack choice and rejected options: `DECISION_LOG.md`.

| Part | Responsibility |
|---|---|
| `contract.ts` | what a module declares: tables, migrations, routes, permissions, environment variables, admin links |
| `app.ts`, `http.ts`, `config.ts` | router and protections, cookies and forms, settings |
| `db.ts`, `migrate.ts`, `security.ts`, `accounts.ts` | database, checksummed migrations, hashing and limits, users and sessions |
| `website.ts`, `views.tsx` | renders and serves the website; admin and visitor page frames |
| `cli.ts` | serve, migrate, accounts, backup, export-content |
| `modules/customer-accounts` | sign-in, sign-out, password, dashboard |
| `modules/enquiry-management` | public form, admin list, status, deletion |
| `modules/content-editing` | editing business details and lists, history, restore |

**Adding a module:** create `modules/<id>/` with `index.tsx` (a `ServerModule`), `migrations/` and tests; register it in `modules/index.ts`; add its registry entry in `modules/dynamic.json`; add new core files (not module files) to `SERVER_FILES` in `export-engine/src/runtime.ts`; run `scripts/docs.ts`. Exports copy only the selected modules.
