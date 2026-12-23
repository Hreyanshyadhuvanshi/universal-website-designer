# Agency website: architecture findings and plan (2026-12-23)

## Findings (from the code)
- One `site.json` is a whole website. Engine: `input.json` → generator → `clients/CLIENT-xxxx/site/`. Renderer and sections in `packages/site-kit`; templates, industries, modules are JSON registries.
- Visitors get **no JavaScript** (`script-src 'none'`). Menus use `<details>`; listing filters are CSS only.
- Static and dynamic sites. Dynamic: `node:http` server, SQLite, migrations, accounts with roles, CSRF, rate limits, admin screens. A feature is a `ServerModule` folder.
- Export copies only the sections and modules used; no deployment from the engine. Preview: `npm run uwe -- preview <id>`.
- Already usable: hero, services, works (with categories), plans, steps, highlights, faq, about, contact, legal pages, WhatsApp float, footer, consultation/enquiry modules, notifications (email, WhatsApp).
- Missing for this brief: a lead pipeline with the asked statuses, search and notes; multi-step form; a demo gallery with preview and request buttons; demo sites reachable from the agency site; a wedding (couple) design; an automotive industry.

## Plan (reuse first)
| Need | How |
|---|---|
| Agency design | New template `agency-studio` (warm off-white, charcoal, orange), industry `web-agency` without a pack |
| Pages | Existing sections; `plans` for pricing with "on request" until prices are given |
| Demos | Fictional sample projects built by the engine (`scripts/sample.ts`), static, placed in the agency site's `public/demo/<demo-id>/`; a demo may instead carry an external URL |
| Gallery | `works` gets an optional `url` and a `showcase` variant: category filter, Live preview, Request this design. Search: a GET page of the new module |
| Enquiry and admin | New module `project-enquiries`: server-side multi-step form (no JS), table `project_enquiries`, admin list with status, notes, search, filter |
| WhatsApp | Existing float and `whatsappUrl`, number stays a placeholder |

Core changes are additive: one optional schema field, serving `index.html` for folders under `public/`, new module and template.

## Known limits of this approach
- Demo websites are static: cart, checkout and booking that need a server are not live inside them. Such a demo says so.
- The agency site is dynamic: public hosting needs Node 24, HTTPS and a persistent disk. Nothing is deployed without the owner's yes.
- A category without a real demo shows "coming soon".
