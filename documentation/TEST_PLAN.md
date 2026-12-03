# Test plan

| Level | Where | What |
|---|---|---|
| Unit / integration | `tests/engine.test.ts` | registries, modules, generation rules, escaping, Hindi, edit protection, backups, importers, scans |
| Security | `tests/dashboard.test.ts` | forged requests, path traversal |
| End to end | `tests/delivery.test.ts` | QC blocks gaps; approval; delivery ZIP; clean install, build, test, serve, audit; isolation |
| Server modules | `packages/site-kit/src/server/modules/*/*.test.ts` (Node test runner) | sign-in, sessions, CSRF, roles, limits, enquiry validation, content editing, migrations; also run inside quality checks and dynamic exports |
| Dynamic delivery | `tests/dynamic.test.ts` | module contract, generation rules, local trial, dynamic export verified in a clean folder, module selection, static exports free of server code |
| Templates | `scripts/template-check.ts` | all templates through full QC + preview images |
| Manual | dashboard in a browser | wizard, preview widths, human visual review |

Run `npm run check`. Tests use temporary data folders only. They need Chrome or Edge, and the npm registry or cache.

Missing: PostgreSQL, a public HTTPS server, load testing, Linux/macOS and Node 24, component snapshot tests, dashboard UI automation, restore-after-failure drills, other operating systems.
