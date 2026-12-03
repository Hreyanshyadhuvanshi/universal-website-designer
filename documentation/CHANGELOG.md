# Changelog

## Unreleased — 2026-12-03: Phase 3 foundation (dynamic websites)
- Website type `dynamic`: a small own Node server (`packages/site-kit/src/server`) with a SQLite database and checksummed SQL migrations. Static and catalogue websites are unchanged.
- Module contract in code: tables, migrations, routes with access and CSRF rules, permissions, environment variables, admin links.
- Modules `customer-accounts` (sign-in, roles, sessions, limits, password change, account commands), `enquiry-management` (form with email field and trap field, English and Hindi messages, admin list, status, owner-only deletion) and `content-editing` (business details, hours, social links, services, products, team, questions, highlights, quotes; history and restore).
- Dynamic export: selected modules only, server documents, clean-folder verification with migrations, module tests and a server smoke test.
- Quality check of dynamic websites: module security tests plus a real browser run of visitor and owner.
- Dashboard wizard: website type selector. Command line: `preview` starts a dynamic website with a temporary database and account.
- Demo script now delivers a fictional static and a fictional dynamic website (both drafts).
- All 16 templates are available for dynamic websites.

## Unreleased — 2026-12-03: bakery designs
- Four bakery templates: `bakery-celebration`, `bakery-hearth`, `bakery-pop`, `bakery-cocoa`, offered first for the Bakery industry. Layout ideas taken from Dribbble references chosen by the owner; code, text and drawings are original.
- New layouts: hero `feature`, `overlap`, `poster`; products `cards`, `arch`, `pop`, `tiles`; hero `spotlight`; about `story`; highlights `process`, `orbit`; steps `cards`; call to action `panel`; gallery `feature`; header and footer `solid`.
- Uploaded pictures with a transparent background are detected (`assets.*.cutout`); the poster layout floats them, ordinary photos are shown in a circle.
- Fixed: solid buttons were invisible on `tone: primary` sections.
- Hand-written SVG bakery drawings for previews (`scripts/bakery-art.ts`).

## 0.1.0 — 2026-12-03
- Website schema, 14 section components, themes, server renderer, SEO, English/Hindi.
- Project manager, wizard input, CSV/JSON import, image pipeline, local fonts, edit protection, history, backups, approval.
- 71 industry configurations, 12 templates, 31 module manifests (5 available).
- Quality engine with browser and accessibility checks.
- Independent export with clean-folder verification and delivery ZIP.
- Private agency dashboard and command line.
- Tests, demo and template check scripts.
