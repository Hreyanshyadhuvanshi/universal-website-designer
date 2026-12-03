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
| `packages/site-kit` | Website schema (Zod), design tokens, section components (React, server rendered), SEO, static build and preview server. **Copied into every export.** |
| `packages/engine` | Project manager, wizard input, importers, images (sharp), fonts, registries, generator, history, backups, approval |
| `packages/quality-engine` | File checks, secret and path scan, Playwright checks in installed Chrome/Edge, axe-core, reports |
| `packages/export-engine` | Independent project, customer documents, lockfile, ZIP, clean install/build/test/serve/audit |
| `apps/agency-dashboard` | `node:http` API bound to 127.0.0.1 and a React (Vite) interface |

## Key decisions
- Static sites are rendered to plain HTML and CSS with React on the server; visitors receive no JavaScript (menus use `<details>`).
- One JSON document (`site.json`) is the whole website; the same schema will drive the visual editor.
- Agency data is files, one folder per client. No database until the dynamic phase.
- Export copies only the section components the site references and generates their registry.
- Stages record a site fingerprint; QC and approval become invalid when anything shipped changes.

## Phase 3 direction (not built)
Dynamic mode: Next.js (or a small Node server) reusing the same React sections, PostgreSQL in production, SQLite locally, migration files per module. To be confirmed by an evaluation at the start of Phase 3.
