# Regression of the 20 demo websites

Run: 2026-12-21T04:54:07.925Z on commit 9ecac08. Each website was unpacked from its delivered draft ZIP in a clean folder, installed, built and started on its own port with its own empty database. The generator was run again before the check.

**Result: 2 PASS, 0 FAIL, 0 BLOCKED** (n/a rows are not counted: a check that does not apply to a website is not a failure).

| Website | Profession | Design | Mode | Result | Failed or blocked checks |
|---|---|---|---|---|---|
| CLIENT-0013 Sample Tasveer Studio | photographer | lens-portfolio | dynamic | **PASS** | none |
| CLIENT-0014 Sample Nikhar Salon | salon | atelier-salon | dynamic | **PASS** | none |

## Every check of every website

| Check | 0013 | 0014 |
|---|---|---|
| Clean install and build of the delivered package (prerequisite) | PASS | PASS |
| 1. Website generation succeeds | PASS | PASS |
| 2. Correct profession modules are loaded | PASS | PASS |
| 3. Correct design is applied | PASS | PASS |
| 4. Public homepage loads | PASS | PASS |
| 5. Navigation works | PASS | PASS |
| 6. All configured pages load | PASS | PASS |
| 7. Images and assets load | PASS | PASS |
| 8. Languages display correctly | PASS | PASS |
| 9. Forms render correctly | PASS | PASS |
| 10. Forms submit successfully | PASS | PASS |
| 11. Admin login works | PASS | PASS |
| 12. Content editing persists | PASS | PASS |
| 13. Database is isolated | PASS | PASS |
| 14. Server restart preserves data | PASS | PASS |
| 15. No unexpected external engine dependency | PASS | PASS |
| 16. No critical browser console errors | PASS | PASS |
| 17. No broken links | PASS | PASS |
| 18. Mobile layout works | PASS | PASS |
| A. Appointment booking | n/a | PASS |
| B. Class booking | n/a | n/a |
| C. Table reservation | n/a | n/a |
| D. Room booking | n/a | n/a |
| E. Property enquiries | n/a | n/a |
| F. Product catalogue | n/a | n/a |
| G. Cart and checkout | n/a | n/a |

## Details

### CLIENT-0013 Sample Tasveer Studio — PASS

- PASS · Clean install and build of the delivered package (prerequisite): npm ci 28 s; build 2 s
- PASS · 1. Website generation succeeds: generated again without error; the result is identical to the earlier one
- PASS · 2. Correct profession modules are loaded: loaded: event-enquiries (plus the common ones)
- PASS · 3. Correct design is applied: template lens-portfolio: colours, header, footer and built CSS agree
- PASS · 4. Public homepage loads: status 200 with business name, title and main heading
- PASS · 5. Navigation works: 14 menu links open and every menu page is linked
- PASS · 6. All configured pages load: 22 pages (the configured pages in every language, plus product, property and form pages) answer 200
- PASS · 7. Images and assets load: 12 files requested by the pages answer 200 and no image is broken in the browser
- PASS · 8. Languages display correctly: en, hi: lang attribute, script of the text and form wording agree
- PASS · 9. Forms render correctly: 6 forms on desktop pages (and on phone): action, send button and a label for every field
- PASS · 10. Forms submit successfully: sent from the page in the browser: contact enquiry; the profession forms are sent in the checks A to G below
- PASS · 11. Admin login works: a wrong password is refused; the right one opens "Admin"
- PASS · 12. Content editing persists: a changed city shows on the public home page straight away
- PASS · 13. Database is isolated: own database inside its own folder, empty before the first start; its test data is in no other website's database (2 databases compared)
- PASS · 14. Server restart preserves data: the edit, the sign-in and the enquiry are all still there after a restart
- PASS · 15. No unexpected external engine dependency: only react, react-dom, zod and tooling; 84 files without a reference to the engine or this computer; the pages asked for nothing outside the website
- PASS · 16. No critical browser console errors: 22 pages in the browser (desktop and phone) plus the admin area: no console error, no failed request
- PASS · 17. No broken links: 22 different internal links on 22 pages all open
- PASS · 18. Mobile layout works: 22 pages at 390 px: no sideways scroll, the menu opens (screenshot in regression-work/shots)

### CLIENT-0014 Sample Nikhar Salon — PASS

- PASS · Clean install and build of the delivered package (prerequisite): dependencies shared with an identical earlier install; build 1 s
- PASS · 1. Website generation succeeds: generated again without error; the result is identical to the earlier one
- PASS · 2. Correct profession modules are loaded: loaded: appointment-booking, payments (plus the common ones)
- PASS · 3. Correct design is applied: template atelier-salon: colours, header, footer and built CSS agree
- PASS · 4. Public homepage loads: status 200 with business name, title and main heading
- PASS · 5. Navigation works: 10 menu links open and every menu page is linked
- PASS · 6. All configured pages load: 14 pages (the configured pages in every language, plus product, property and form pages) answer 200
- PASS · 7. Images and assets load: 13 files requested by the pages answer 200 and no image is broken in the browser
- PASS · 8. Languages display correctly: en, hi: lang attribute, script of the text and form wording agree
- PASS · 9. Forms render correctly: 4 forms on desktop pages (and on phone): action, send button and a label for every field
- PASS · 10. Forms submit successfully: sent from the page in the browser: contact enquiry; the profession forms are sent in the checks A to G below
- PASS · 11. Admin login works: a wrong password is refused; the right one opens "Admin"
- PASS · 12. Content editing persists: a changed city shows on the public home page straight away
- PASS · 13. Database is isolated: own database inside its own folder, empty before the first start; its test data is in no other website's database (2 databases compared)
- PASS · 14. Server restart preserves data: the edit, the sign-in and the enquiry are all still there after a restart
- PASS · 15. No unexpected external engine dependency: only react, react-dom, zod and tooling; 107 files without a reference to the engine or this computer; the pages asked for nothing outside the website
- PASS · 16. No critical browser console errors: 14 pages in the browser (desktop and phone) plus the admin area: no console error, no failed request
- PASS · 17. No broken links: 14 different internal links on 14 pages all open
- PASS · 18. Mobile layout works: 14 pages at 390 px: no sideways scroll, the menu opens (screenshot in regression-work/shots)
- PASS · A. Appointment booking: appointment-booking. In the browser: [desktop] chose a service and a free time on the page and booked; its private page shows the name; admin/appointment-bookings lists it; [phone 390 px] chose a service and a free time on the page and booked; its private page shows the name; admin/appointment-bookings lists it; [hi pages on desktop] chose a service and a free time on the page and booked; its private page shows the name; admin/appointment-bookings lists it. Over HTTP: sent over HTTP, shown on its private link, listed in admin and kept after a restart

