# Profession and design matrix (Phase 0 design audit)

Date: 2026-12-22. Sources: `templates/*.json` (21 templates), `industries/*.json` (71 industries), the 20 demo websites, `templates/previews/*.jpg`, and `documentation/KNOWN_ISSUES.md`.
Method: the numbers come from the template files by script. The visual impression comes from looking at a **cropped contact sheet** of the top of the 21 home-page preview images in a browser. That is not a scored review: no 100-point rubric exists yet, no full page, inner page, phone, tablet or wide-desktop screenshot was taken in this audit, and all pictures are abstract drawings or placeholders. Every design score is therefore NOT TESTED.

## 1. The 21 designs

| Template | Style | Mode | Fonts (heading / body) | Primary | Radius | Density | Header / footer | Home hero | Home sections |
|---|---|---|---|---|---:|---|---|---|---:|
| academy-bright | educational | light | space-grotesk / inter | #3b32b3 | 16 | comfortable | classic / columns | panel | 8 |
| atelier-salon | elegant | light | fraunces / dm-sans | #7c2d4f | 22 | airy | centered / centered | centered | 7 |
| bakery-celebration | hospitality | light | lora / inter | #a04c2a | 16 | comfortable | classic / columns | feature | 7 |
| bakery-cocoa | hospitality | light | manrope / dm-sans | #3b1c12 | 16 | comfortable | solid / solid | spotlight | 7 |
| bakery-hearth | hospitality | light | fraunces / manrope | #70391a | 14 | comfortable | centered / columns | overlap | 7 |
| bakery-pop | hospitality | light | oswald / dm-sans | #bf3d0b | 18 | comfortable | solid / solid | poster | 7 |
| boutique-saree | fashion | light | playfair-display / lora | #7a1f2b | 4 | comfortable | centered / centered | cover | 7 |
| business-modern | modern | light | inter / inter | #1d4ed8 | 12 | comfortable | classic / columns | centered | 9 |
| clinic-calm | healthcare | light | manrope / inter | #0f6f73 | 14 | comfortable | bar / columns | split | 8 |
| clinic-coral | healthcare | light | manrope / inter | #b83a1e | 22 | comfortable | pill / columns | bloom | 8 |
| clinic-harbour | healthcare | light | manrope / inter | #0b4f55 | 12 | airy | blend / solid | statement | 8 |
| clinic-meadow | healthcare | light | dm-sans / dm-sans | #2f6644 | 18 | comfortable | classic / columns | framed | 9 |
| counsel-classic | corporate | light | playfair-display / inter | #14213d | 2 | airy | classic / columns | editorial | 7 |
| estate-prime | premium | light | manrope / manrope | #1f5138 | 6 | comfortable | classic / columns | split | 7 |
| fix-pro | modern | light | manrope / inter | #f2c200 | 12 | compact | bar / compact | panel | 7 |
| industry-forge | industrial | light | oswald / inter | #b8420c | 0 | compact | bar / columns | split | 7 |
| lens-portfolio | portfolio | dark | space-grotesk / inter | #d7ff5f | 4 | airy | minimal / compact | editorial | 6 |
| paper-studio | minimal | light | fraunces / inter | #1f4d3a | 0 | airy | minimal / columns | editorial | 8 |
| stay-resort | luxury | light | lora / dm-sans | #24504d | 3 | airy | centered / columns | cover | 7 |
| table-restaurant | hospitality | dark | fraunces / dm-sans | #e4a44c | 8 | comfortable | classic / centered | cover | 6 |
| voyage-trails | luxury | light | fraunces / manrope | #0ea5e9 | 14 | comfortable | pill / columns | poster | 9 |

## 2. How different are they, really?

| Measure | Result |
|---|---|
| Hero variants on home pages | 12 different variants across 21 designs (cover, split, editorial 3 each; panel, centered, poster 2 each; the rest one each) |
| Header variants | 7 (classic 7 designs, centered 4, bar 3, solid 2, pill 2, minimal 2, blend 1) |
| Heading fonts | 8 (manrope 6, fraunces 5, space-grotesk 2, lora 2, oswald 2, playfair-display 2, inter 1, dm-sans 1) |
| Home-page section sequences | 21 distinct (no two designs have the same order of section types) |
| Dark designs | 2 of 21 (`lens-portfolio`, `table-restaurant`) |
| Visible difference in the contact sheet | PASS for the families that differ in layout and colour (four bakeries, restaurant, boutique, portfolio, law, resort, industrial, trades). WARNING for the four clinic designs, which share one heading font family (manrope or dm-sans), similar header and footer arrangements and similar service blocks; they differ mainly in colour, shape and hero. |
| Photography | None. Previews use abstract drawings, one plain test photo for three clinic designs, and placeholders. Behaviour with real photographs is NOT TESTED for 17 of 21 (bakery `poster` layout is known to need cut-out product pictures). |

Fair summary: the system already has real structural variety (layout, header, hero, type), not only colour swaps. What it lacks is **choice per profession** and **evidence of quality**.

## 3. Choice per profession

71 industries, grouped by how many designs can be chosen (the generic `business-modern` supports every industry and is counted):

| Designs available | Industries |
|---|---|
| 2 (one specific + generic) | 47 |
| 3 | 6 |
| 4 | 1 |
| 5 | 11 |
| 6 | 2 |
| 1 (only the generic one) | 4: `general-business`, `startup`, `custom`, `religious-organisation` |

The 11 with five choices are the nine clinic-family industries, pharmacy and cafe; the two with six are bakery and sweet-shop; the 47 with two include most professions you listed.

## 4. The professions named in the brief

| Profession | Design used today | Distinct designs | Fit with the brief | Status |
|---|---|---:|---|---|
| Gym and fitness | `atelier-salon` (elegant, airy, serif headline; made for salons) | 1 | The brief asks for bold typography, strong photography, high energy, membership comparison. The current look is the opposite (soft, elegant). Gym demos `CLIENT-0005` and `CLIENT-0015` both use it. | WARNING: wrong register |
| Medical and dental clinics | `clinic-calm`, `clinic-coral`, `clinic-harbour`, `clinic-meadow` | 4 | Calm, trust-focused, readable; four are accepted by the owner (three on 2026-12-03). Doctor profiles and appointments exist. Similar structure. | PASS for fit; WARNING for variety |
| Restaurants and cafes | `table-restaurant` (dark, serif); bakeries and cafes also have four bakery designs | 1 (restaurant), 4 (cafe) | Food-first and reservation flow exist (`table-bookings`); no real food photography tested. | WARNING |
| Hotels and travel | `stay-resort`; travel also has `voyage-trails` | 1 hotel, 2 travel | Room and booking flow exist (`room-bookings`); immersive imagery depends on real photos. | WARNING |
| Coaching and education | `academy-bright` | 1 | Course, batch, seats, admission journeys exist. | PASS for fit; WARNING for variety |
| Lawyers and accountants | `counsel-classic` (serif, navy, square) | 1 | Matches "professional authority, editorial typography". | PASS for fit; WARNING for variety |
| Interior designers and architects | `counsel-classic` (a law-firm look) | 1 | The brief asks for portfolio-led, large imagery, editorial galleries. `lens-portfolio` (dark, image-led) would fit better but is not listed for these two professions. | WARNING: wrong register |
| Agencies | `counsel-classic`, `paper-studio` | 2 | `paper-studio` is quiet and editorial. | PASS |
| Photographers, artists | `lens-portfolio` | 1 | Image-led, dark. | PASS for fit |

## 5. The 20 demo websites and the designs they cover

12 different designs cover the 20 demos: `business-modern` (CLIENT-0001, 0003, 0019, 0020), `atelier-salon` (0005, 0014, 0015), `table-restaurant` (0006, 0016), `stay-resort` (0008, 0017), `boutique-saree` (0010, 0018), and one each for `clinic-calm` (0004), `academy-bright` (0007), `estate-prime` (0009), `counsel-classic` (0011), `fix-pro` (0012), `lens-portfolio` (0013), `voyage-trails` (0021). **Designs not covered by any demo:** `clinic-coral`, `clinic-harbour`, `clinic-meadow`, `bakery-celebration`, `bakery-cocoa`, `bakery-hearth`, `bakery-pop`, `industry-forge`, `paper-studio` (CLIENT-0022 exists as a local project, outside the 20). The regression therefore never runs those nine designs end to end, although `template-check` renders all 21 (PASS: 0 FAIL, 0 WARNING at the last run).

Demos share their templates in pairs; the second of a pair differs by profession data (menu, class names), not by design. Pair partners such as CLIENT-0014 (salon) and CLIENT-0015 (gym) look alike by construction.

## 6. Design system structure (the three layers)

| Layer | Where | Status |
|---|---|---|
| Tokens | `theme.ts` and the template `theme` block: colours (8 roles), fonts, radius, shadow, density, buttons, heading weight and case, backdrop; `base-css.ts` | PASS: one place, data-driven. Breakpoints, spacing scale and motion durations are in CSS, not in the data; NOT TESTED against a written token list. |
| Components and sections | `packages/site-kit/src/sections` (33 components in the registry; about 65 layouts, known issue 6) | PASS, shared by all designs |
| Profession profile | `packs/*.json` (page, button and module per profession) and `industries/*.json` | WARNING: a pack holds pages and modules; it does not state audience, primary goal, visual direction, typography and image style, as the brief's "profession design profile" asks. |
| Template | `templates/*.json` | PASS |

Design and backend are separate: templates reference modules only by name, and server modules render their own admin pages with the shared admin styles. No template imports server code.

## 7. Required checks and what exists

| Check | Status |
|---|---|
| Desktop and mobile screenshots by `template-check` for all 21 | PASS (previews exist, 0 FAIL, 0 WARNING at the last run) |
| Six viewports (small phone, phone, tablet, laptop, desktop, wide) | WARNING: the quality check runs three sizes (1440 x 900, 768 x 1024, 390 x 844, `browser.ts`); small phone, laptop and wide desktop are NOT TESTED |
| No horizontal overflow, overlap, clipped buttons | PASS in QC for the designs it runs; the phone-size looks of seats, reviews, membership, quotations and invoicing pages were checked by eye |
| Accessibility (WCAG 2.2 AA) | NOT TESTED as a whole; individual checks only (labels, 44 px targets, contrast of badges) |
| Core Web Vitals (LCP, INP, CLS) | NOT TESTED; "Lighthouse scores" is listed in QC as not run; the mobile home page weight is measured |
| Image quality and licensing | WARNING: no real photographs in any template; demo art is generated here (no third-party pictures); licence record of fonts not audited in this pass |
| 100-point rubric and the 85-point gate | NOT TESTED: rubric not written, no design scored |

## 8. Findings in order

1. Gym on a salon design, architect and interior designer on a law-firm design (section 4). Fixing them is design work: **the project rule is that you pick designs; none will be made without your naming the profession.**
2. Nine designs are never run end to end by the regression (section 5).
3. No scores or evidence of quality for any design; write the rubric first (`DESIGN_QUALITY_STANDARDS.md` is the Phase 2 deliverable) and score the 12 demo designs with full-size screenshots.
4. Clinic designs vary less than the others; the next clinic design should differ in layout, not colour.
5. Profession profiles lack audience, goal and image style fields.
6. No real photographs have ever been placed in a template.
