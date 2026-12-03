# Test plan

| Level | Where | What |
|---|---|---|
| Unit / integration | `tests/engine.test.ts` | registries, modules, generation rules, escaping, Hindi, edit protection, backups, importers, scans |
| Security | `tests/dashboard.test.ts` | forged requests, path traversal |
| End to end | `tests/delivery.test.ts` | QC blocks gaps; approval; delivery ZIP; clean install, build, test, serve, audit; isolation |
| Templates | `scripts/template-check.ts` | all templates through full QC + preview images |
| Manual | dashboard in a browser | wizard, preview widths, human visual review |

Run `npm run check`. Tests use temporary data folders only. They need Chrome or Edge, and the npm registry or cache.

Missing: component snapshot tests, dashboard UI automation, restore-after-failure drills, other operating systems.
