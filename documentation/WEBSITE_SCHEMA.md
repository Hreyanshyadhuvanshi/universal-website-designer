# Website schema (`content/site.json`, version 1)

Source of truth: `packages/site-kit/src/schema.ts` (validated on every load and save).

| Key | Meaning |
|---|---|
| `schemaVersion`, `siteId` | Version 1; project id |
| `business` | name, tagline, description, logo, phone, whatsapp, email, address, city, region, postalCode, country, mapUrl, hours[], social{} |
| `content` | services[], products[] (name, summary, price, category, image, description, options, code, features one per line; availability empty, `available`, `order` (made to order) or `out`; with the `catalogue` section each gets its own page at `product/<id>/`), menu[], team[] (name, role, bio, image, qualifications, registration, timings), faqs[], testimonials[], gallery[], highlights[], plans[] (name, price, period, summary, features one per line), classes[] (day, time, name, trainer), batches[] (name, course, starts, days, time, teacher), properties[] (name; purpose empty, `sale` or `rent`; type empty, `apartment`, `house`, `plot`, `shop`, `office` or `other`; status empty, `ready`, `construction`, `upcoming`, `completed`, `sold` or `rented`; location, price, size, configuration, summary, description, features one per line, registration, image; each gets its own page at `property/<id>/`), areas[] (name, note: places the business says it serves), works[] (name, category, when, location, summary, description, video (web address), image, photos[] up to 12; each gets its own page at `work/<id>/`); services also have category (price list heading), capacity (how many a room, package or car is for), features (included points, one per line) and documents (what a client should keep ready, one per line); menu items have diet (empty, `veg`, `nonveg` or `egg`) |
| `theme` | mode, 8 hex colours, heading/body font, radius, shadow, density, buttons, heading weight and case, backdrop |
| `header`, `footer` | layout variant; header call-to-action; footer note |
| `locales` | default and list; non-default languages are built under `/<code>/` |
| `seo` | siteUrl (enables canonical, hreflang, sitemap), schema.org type |
| `booking` | only on websites with `appointment-booking`: mode (`approval` or `instant`), stepMinutes, noticeHours, cancelHours, daysAhead, policy; services[] (service id, minutes, buffer); people[] (id, name, services[] with empty meaning all, hours[] of day 0–6 where 0 is Sunday, from, to; at most two per day, 30 people); closed[] (from, to, person with empty meaning everyone, note). The owner can replace it in the admin area; the file is not rewritten. In `input.json` services and people are given by name |
| `forms.endpoint` | external form service (static websites); empty means no form |
| `server.modules` | present only in dynamic websites: server modules in dependency order; must contain `customer-accounts`; page slugs `admin`, `enquiry`, `appointment-request`, `food-request`, `admission-enquiry`, `travel-request`, `visit-request`, `product-enquiry`, `consultation-request`, `service-request`, `event-enquiry`, `book`, `healthz` are then reserved; `appointment-booking` needs a page with the `booking` section; `site-visits` needs a page with the `properties` section in variant `visit`, `product-enquiries` one with the `catalogue` section in variant `request`, `consultation-requests` one with the `consultation` section in variant `request`, `service-requests` one with the `servicerequest` section (variant `job` or `move`, which also decides the kind of request accepted), `event-enquiries` one with the `eventenquiry` section (variant `event` or `project`, likewise) |
| `features` | whatsappButton, serviceDetailPages |
| `assets` | image key → file, size, responsive variants, alt, licence |
| `pages[]` | id, slug ("" = home), title, navLabel, description, inNav, sections[{id,type,variant,props}] |

Text is a string or `{ "en": "…", "hi": "…" }`. Links are `page:<id>`, `call`, `whatsapp`, `email` or an http(s) URL. Section props are limited to eyebrow, title, text, image, primary, secondary, items, limit, tone.

Project files per client: `project.json` (status, QC, approval, exports, timings), `input.json` (wizard), `originals/`, `site/`, `history/`, `qc/`, `build/`, `history.log`.
