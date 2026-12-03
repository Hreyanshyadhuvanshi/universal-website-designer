# Product requirements (condensed from the owner's Master Development Prompt v1.0, 2026-12-03)

## Objective
An internal engine to generate, customise, test, export, deploy and deliver independent professional websites for any industry. Built once, reused for thousands of customers. Quality, security, reliability and customer ownership are never traded for speed. No paid software, AI APIs, domains, hosting or cloud without approval. No GPU requirement (i7-9750H, 16 GB RAM, Windows 11).

## Architecture
Single modular, configuration- and schema-driven master codebase with: agency dashboard, project manager, generator, industry / module / template / component registries, requirements, design, theme, visual editor, database and admin panel generators, optional AI customisation, content, multilingual, SEO, security, testing, quality, export, deployment, backup, upgrade and analytics engines. No separate apps per profession. A custom industry option.

## Industries
Medical, professional services, retail and e-commerce, beauty and fitness, food and hospitality, education, property, travel, creative, manufacturing, repair, NGOs, religious, corporate, startups, portfolios, news, blogs, general.

## Dashboard
Overview and metrics (total, completed, in development, delivered, published, pending approval, failed QC, generation and delivery time, costs); create, projects (search, filter, sort, archive, duplicate), libraries, AI generator, visual editor, preview, testing, export, deployment, customers, quotations, invoices, status, backups, updates, analytics, settings.

## Creation wizard
Customer and business details, logo, contacts, address, map, hours, social, services, products, prices, team, images, pages, functions, design, colours, typography, language, domain, hosting, special requirements. Import from CSV, JSON, Excel-compatible, text, documents, natural language. Placeholders for missing data; never invent facts.

## Modes
A static · B dynamic (backend, DB, auth, admin, CMS) · C appointment booking · D e-commerce · E catalogue and quotation · F custom advanced. No unnecessary dependencies.

## Design, templates, components
Professional, non-repetitive designs in many styles; design tokens; desktop, tablet, mobile. Targets (later): 100+ templates, 50+ industries, 200+ component layouts; first 12 polished templates. Templates carry metadata, industries, modes, pages, tokens, components, modules, preview, responsive layouts, SEO defaults, version; editable, importable, exportable; creatable from projects without private data. Components carry configuration schema, responsive and accessibility rules, validation, version, tests.

## Visual editor
Pages/components left, live preview centre, settings right; drag and drop, inline editing, styles, device previews, undo/redo, autosave, versions, drafts; source-code workflow without silent overwrites.

## AI (optional)
Natural-language creation and edit commands with validated structured output, interchangeable providers, usage and cost tracking; engine works without paid AI; no agency keys in deliveries.

## Modules
Each defines id, version, dependencies, tables, public and admin routes, permissions, config schema, env vars, API, migrations, tests, docs. 30 categories; automatic dependency resolution; only selected modules exported.

- **Booking:** services, staff, availability, duration, buffer, holidays, slots, confirm/cancel/reschedule, history, admin calendar, notifications, optional advance payment, policies, time zones, transaction-safe double-booking prevention, documented API for a future marketplace (never a dependency).
- **E-commerce:** categories, products, variants, SKU, stock, alerts, search, filters, cart, wishlist, checkout, guest, accounts, addresses, payments, COD, tracking, shipping, pickup, discounts, coupons, tax/GST, orders, returns, refunds, analytics; safe stock and server-side payment verification; no card storage; customer's own payment account.
- **Admin panel:** only sections required by modules; owner / manager / employee roles.

## Content, SEO, India
English and Hindi, more later; separate translations; no unverified AI translations published. Titles, descriptions, canonical, Open Graph, sitemap, robots, structured data, headings, alt text, clean URLs, local and multilingual SEO; image optimisation, lazy loading, caching; measured performance, no ranking promises. INR, Indian addresses and mobiles, UPI/Razorpay via authorised providers, COD, GST fields, WhatsApp, local delivery/pickup, IST. Compliance reviewed per industry.

## Assets
Validation, compression, WebP/AVIF, responsive sizes, deduplication, metadata, licence tracking, missing detection; only owned or licensed assets; no cross-customer assets.

## Security
Authentication, hashing, authorisation, roles, sessions, validation, sanitisation, SQLi/XSS/CSRF protection, rate limits, safe uploads, webhook verification, secrets handling, secret and dependency scanning, headers, audit log, backups, recovery, data export/deletion. No secrets in frontend; no cross-customer access; no sensitive medical records in first healthcare modules.

## Databases
Generated per modules with migrations, constraints, indexes, permissions, optional demo data kept separate, backup scripts; none for static sites; one database per customer preferably; PostgreSQL production, SQLite where suitable.

## Export (non-negotiable)
Independent of this engine, the agency, AI subscriptions and any host. Full source, admin, components, schema, migrations, config, assets, lockfile, env template, install/deploy/backup instructions, user manual, licences, tests, QC report, feature docs. Never: engine source, dashboard, agency credentials, other customers, secrets, unused modules, local paths, private packages. Tested in a clean directory. ZIP `CLIENT-0001-Business-Name-v1.0.zip` plus screenshots, feature summary, hosting needs, limitations, handover checklist.

## Quality control
Visual (3 device sizes, screenshots), functional (links, modules, forms, auth, roles, booking, cart, checkout, payment sandbox, migrations), technical (types, lint, unit, integration, browser, build, dependencies, secrets, SEO, accessibility, performance, assets, links), independent export. Never mark untested as passed; no delivery-ready while critical checks fail.

## Upgrades, deployment, business
Versioned engine/templates/components/modules/projects; backup, change preview, compatibility and regression, approval, rollback; never overwrite customisations. Static, Node, VPS, Docker, cloud, customer or agency hosting; guided deployment; nothing public without approval. Optional agency records: customers, quotations, expenses, payments, invoices, delivery, maintenance, renewals, support, notes — never exported.

## Workflow and targets
Requirements → category → design → pages → components → modules → config → files → backend → migrations → admin → content → images → SEO → build → preview → screenshots → QC → report → repair (bounded) → regression → human approval → export → export test → ZIP → deploy config → deploy after approval → handover; resumable. Targets for a mature engine: basic <5 min, business <10, appointment <15, e-commerce <30; 3–5 standard sites per day.

## Phases
0 audit and architecture · 1 foundation · 2 static factory · 3 dynamic · 4 visual editor · 5 booking · 6 e-commerce · 7 AI · 8 delivery automation · 9 production readiness · 10 expansion.

## Reference sites (fictional data)
Doctor (appointments), lawyer (enquiries), salon (booking), saree store (e-commerce), restaurant (menu, reservations), real estate (listings), coaching (courses), hotel (rooms, reservations), manufacturer (catalogue, quotations), photographer (portfolio, bookings). Not "ready" until each required workflow is verified.

## Acceptance
Create project; any or custom profession; design and pages; modules work; content customisable; mobile and desktop; independent admin; migrations; isolation; independent export and install; security, booking and e-commerce tests; QC reports; ZIP; deployment and customer docs; safe updates; measured performance and times; documented limitations.
