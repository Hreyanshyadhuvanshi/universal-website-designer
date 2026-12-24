# Gym design "Ironclad" (`gym-ironclad`)

Status: **not approved by the owner. Not production-ready with its preview pictures.** The pictures in previews are drawings labelled "SAMPLE ARTWORK" (`scripts/gym-art.ts`); they are never put into a customer website.

## Photographs to ask the customer for

| Where | What | Shape | Smallest width |
|---|---|---|---|
| Hero | The gym floor or a class in progress, with the subject in the middle | portrait, about 4:4.3 | 1100 px |
| About | The entrance or the main training area | landscape, about 5:4 | 1200 px |
| Gallery | 3 to 6 pictures: equipment, classes, changing area | any; cropped to fit the grid | 1000 px |
| Team | One per trainer, head and shoulders, plain background | portrait, 4:5 | 800 px |
| Logo | The gym's own logo | SVG or transparent PNG | 400 px |

For every picture: the customer owns it or has permission to use it, and every recognisable person in it has agreed. No pictures from the internet, no invented trainers, and no before-and-after or member stories unless the customer supplies them with that member's consent.

Without a trainer photograph the card shows a striped block with the first letter of the name.

## Score (self-review, 2026-12-23)

Against `DESIGN_QUALITY_STANDARDS.md`, from screenshots at 1440, 1024, 390 and 360 px.

| Category | Score |
|---|---:|
| Visual identity | 13 / 15 |
| Layout and composition | 13 / 15 |
| Typography | 9 / 10 |
| Spacing and hierarchy | 8 / 10 |
| Imagery | 4 / 10 |
| Profession relevance | 13 / 15 |
| Conversion | 8 / 10 |
| Mobile | 8 / 10 |
| Accessibility and usability | 5 / 5 |
| **Total** | **81 / 100** |

**Below the 85 needed to pass**, mainly because there are no real photographs. No critical failure found. The score is my own judgement, not an outside review.

## Update (2026-12-23, readiness milestone)

Phone layout tightened (max-width 600 px): trainers in two columns, a compact timetable board, smaller plan numbers and prices. Mobile goes from 8 to 9, total **82 / 100: still not a PASS** (below 85). Imagery stays 4/10 until real photographs arrive. At 1440, 1280, 768, 390 and 360 px: HTTP 200, no horizontal overflow; only the 390 px screenshot was looked at after the change. Home page height at 390 px is now 7355 px.

## Open points

- Home page is long on a phone (timetable, three plans, three trainers).
- Resolved: pages added by a profession pack now use the same heading as the design's other inner pages (test in `tests/engine.test.ts`).
- Class seat booking appears only when the site is dynamic and classes with seats are entered.
- Not tested: Lighthouse, a real phone, Hindi/Spanish/French wording on this design, sizes 1920x1080 and 768x1024.

## Checks (2026-12-23)

| Check | Result |
|---|---|
| Design quality check, all 22 designs | PASS |
| Full test suite | PASS, 160 of 160 |
| 20 demo websites re-exported and regression | PASS, 20 of 20 |
| Gym static and dynamic export, installed and run in a clean folder | PASS |
| Enquiry, appointment request and class seat booking in a real browser (desktop, phone) | PASS |
| Accessibility scan (axe, WCAG A and AA) on the six public pages at four sizes | PASS, no violations |
| Lighthouse, real phone, real visitors | NOT TESTED |
