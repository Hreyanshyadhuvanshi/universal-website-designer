# Regression of the 20 demo websites

Run: 2026-12-23T18:37:16.172Z on commit 6d9c43b. Each website was unpacked from its delivered draft ZIP in a clean folder, installed, built and started on its own port with its own empty database. The generator was run again before the check.

**Result: 20 PASS, 0 FAIL, 1 BLOCKED** (n/a rows are not counted: a check that does not apply to a website is not a failure).

| Website | Profession | Design | Mode | Result | Failed or blocked checks |
|---|---|---|---|---|---|
| CLIENT-0001 Navkiran Business Services | general-business | business-modern | static | **PASS** | none |
| CLIENT-0003 Navkiran Business Services | general-business | business-modern | dynamic | **PASS** | none |
| CLIENT-0004 Sample Sehat Clinic | clinic | clinic-calm | dynamic | **PASS** | none |
| CLIENT-0005 Sample Kadam Fitness | gym | atelier-salon | dynamic | **PASS** | none |
| CLIENT-0006 Sample Swad Kitchen | restaurant | table-restaurant | dynamic | **PASS** | none |
| CLIENT-0007 Sample Gyan Classes | coaching-institute | academy-bright | dynamic | **PASS** | none |
| CLIENT-0008 Sample Pahadi Stay | hotel | stay-resort | dynamic | **PASS** | none |
| CLIENT-0009 Sample Aangan Estates | real-estate | estate-prime | dynamic | **PASS** | none |
| CLIENT-0010 Sample Rang Sarees | saree-store | boutique-saree | dynamic | **PASS** | none |
| CLIENT-0011 Sample Hisab Associates | chartered-accountant | counsel-classic | dynamic | **PASS** | none |
| CLIENT-0012 Sample Bijli Services | electrician | fix-pro | dynamic | **PASS** | none |
| CLIENT-0013 Sample Tasveer Studio | photographer | lens-portfolio | dynamic | **PASS** | none |
| CLIENT-0014 Sample Nikhar Salon | salon | atelier-salon | dynamic | **PASS** | none |
| CLIENT-0015 Sample Dum Fitness | gym | atelier-salon | dynamic | **PASS** | none |
| CLIENT-0016 Sample Swad Tables | restaurant | table-restaurant | dynamic | **PASS** | none |
| CLIENT-0017 Sample Pahadi Rooms | hotel | stay-resort | dynamic | **PASS** | none |
| CLIENT-0018 Sample Rang Store | saree-store | boutique-saree | dynamic | **PASS** | none |
| CLIENT-0019 Sample Maple Gifts | gift-shop | business-modern | dynamic | **PASS** | none |
| CLIENT-0020 Exemple Cadeaux Lyon | gift-shop | business-modern | dynamic | **PASS** | none |
| CLIENT-0021 Sample Safar Journeys | travel-agency | voyage-trails | dynamic | **PASS** | none |
| CLIENT-0023 Webora Studio | web-agency | agency-studio | dynamic | **BLOCKED** | modules (BLOCKED) |

## Every check of every website

| Check | 0001 | 0003 | 0004 | 0005 | 0006 | 0007 | 0008 | 0009 | 0010 | 0011 | 0012 | 0013 | 0014 | 0015 | 0016 | 0017 | 0018 | 0019 | 0020 | 0021 | 0023 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Clean install and build of the delivered package (prerequisite) | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS |
| 1. Website generation succeeds | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS |
| 2. Correct profession modules are loaded | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | BLOCKED |
| 3. Correct design is applied | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS |
| 4. Public homepage loads | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS |
| 5. Navigation works | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS |
| 6. All configured pages load | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS |
| 7. Images and assets load | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS |
| 8. Languages display correctly | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS |
| 9. Forms render correctly | n/a | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS |
| 10. Forms submit successfully | n/a | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | n/a |
| 11. Admin login works | n/a | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS |
| 12. Content editing persists | n/a | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS |
| 13. Database is isolated | n/a | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS |
| 14. Server restart preserves data | n/a | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS |
| 15. No unexpected external engine dependency | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS |
| 16. No critical browser console errors | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS |
| 17. No broken links | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS |
| 18. Mobile layout works | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS |
| 19. Contact bar and photo viewer work | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS |
| A. Appointment booking | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | PASS | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| B. Class booking | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | PASS | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| C. Table reservation | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | PASS | n/a | n/a | n/a | n/a | n/a | n/a |
| D. Room booking | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | PASS | n/a | n/a | n/a | n/a | n/a |
| E. Property enquiries | n/a | n/a | n/a | n/a | n/a | n/a | n/a | PASS | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| F. Product catalogue | n/a | n/a | n/a | n/a | n/a | n/a | n/a | PASS | PASS | n/a | n/a | n/a | n/a | n/a | n/a | n/a | PASS | PASS | PASS | n/a | n/a |
| G. Cart and checkout | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | PASS | PASS | PASS | n/a | n/a |

## Details

### CLIENT-0001 Navkiran Business Services — PASS

- Note: The generated site.json differs from the one inside the delivered package (the package is from an older generation).
- PASS · Clean install and build of the delivered package (prerequisite): npm ci 8 s; build 1 s
- PASS · 1. Website generation succeeds: generated again without error; the result differs from the earlier one (986341 to c659c0), so the delivered package may be out of date
- PASS · 2. Correct profession modules are loaded: static website: no server modules, as declared
- PASS · 3. Correct design is applied: template business-modern: colours, header, footer and built CSS agree
- PASS · 4. Public homepage loads: status 200 with business name, title and main heading
- PASS · 5. Navigation works: 10 menu links open and every menu page is linked
- PASS · 6. All configured pages load: 12 pages (the configured pages in every language, plus product, property and form pages) answer 200
- PASS · 7. Images and assets load: 11 files requested by the pages answer 200 and no image is broken in the browser
- PASS · 8. Languages display correctly: en, hi: lang attribute, script of the text and form wording agree
- PASS · 15. No unexpected external engine dependency: only react, react-dom, zod and tooling; 39 files without a reference to the engine or this computer; the pages asked for nothing outside the website
- PASS · 16. No critical browser console errors: 12 pages in the browser (desktop and phone) plus the admin area: no console error, no failed request
- PASS · 17. No broken links: 12 different internal links on 12 pages all open
- PASS · 18. Mobile layout works: 12 pages at 390 px: no sideways scroll, the menu opens (screenshot in regression-work/shots)
- PASS · 19. Contact bar and photo viewer work: contact buttons match the website's own phone, WhatsApp and map on 12 pages (phone: tappable and at the bottom; desktop: WhatsApp only); 8 photo viewer(s) opened, showed the picture and closed

### CLIENT-0003 Navkiran Business Services — PASS

- Note: The generated site.json differs from the one inside the delivered package (the package is from an older generation).
- PASS · Clean install and build of the delivered package (prerequisite): dependencies shared with an identical earlier install; build 1 s
- PASS · 1. Website generation succeeds: generated again without error; the result differs from the earlier one (565a4c to 7e45b6), so the delivered package may be out of date
- PASS · 2. Correct profession modules are loaded: loaded: consultation-requests (plus the common ones)
- PASS · 3. Correct design is applied: template business-modern: colours, header, footer and built CSS agree
- PASS · 4. Public homepage loads: status 200 with business name, title and main heading
- PASS · 5. Navigation works: 10 menu links open and every menu page is linked
- PASS · 6. All configured pages load: 14 pages (the configured pages in every language, plus product, property and form pages) answer 200
- PASS · 7. Images and assets load: 11 files requested by the pages answer 200 and no image is broken in the browser
- PASS · 8. Languages display correctly: en, hi: lang attribute, script of the text and form wording agree
- PASS · 9. Forms render correctly: 4 forms on desktop pages (and on phone): action, send button and a label for every field
- PASS · 10. Forms submit successfully: sent from the page in the browser: contact enquiry; the profession forms are sent in the checks A to G below
- PASS · 11. Admin login works: a wrong password is refused; the right one opens "Admin"
- PASS · 12. Content editing persists: a changed city shows on the public home page straight away
- PASS · 13. Database is isolated: own database inside its own folder, empty before the first start; its test data is in no other website's database (20 databases compared)
- PASS · 14. Server restart preserves data: the edit, the sign-in and the enquiry are all still there after a restart
- PASS · 15. No unexpected external engine dependency: only react, react-dom, zod and tooling; 87 files without a reference to the engine or this computer; the pages asked for nothing outside the website
- PASS · 16. No critical browser console errors: 14 pages in the browser (desktop and phone) plus the admin area: no console error, no failed request
- PASS · 17. No broken links: 14 different internal links on 14 pages all open
- PASS · 18. Mobile layout works: 14 pages at 390 px: no sideways scroll, the menu opens (screenshot in regression-work/shots)
- PASS · 19. Contact bar and photo viewer work: contact buttons match the website's own phone, WhatsApp and map on 14 pages (phone: tappable and at the bottom; desktop: WhatsApp only); 8 photo viewer(s) opened, showed the picture and closed

### CLIENT-0004 Sample Sehat Clinic — PASS

- PASS · Clean install and build of the delivered package (prerequisite): dependencies shared with an identical earlier install; build 1 s
- PASS · 1. Website generation succeeds: generated again without error; the result is identical to the earlier one
- PASS · 2. Correct profession modules are loaded: loaded: appointment-requests (plus the common ones)
- PASS · 3. Correct design is applied: template clinic-calm: colours, header, footer and built CSS agree
- PASS · 4. Public homepage loads: status 200 with business name, title and main heading
- PASS · 5. Navigation works: 10 menu links open and every menu page is linked
- PASS · 6. All configured pages load: 18 pages (the configured pages in every language, plus product, property and form pages) answer 200
- PASS · 7. Images and assets load: 13 files requested by the pages answer 200 and no image is broken in the browser
- PASS · 8. Languages display correctly: en, hi: lang attribute, script of the text and form wording agree
- PASS · 9. Forms render correctly: 4 forms on desktop pages (and on phone): action, send button and a label for every field
- PASS · 10. Forms submit successfully: sent from the page in the browser: contact enquiry; the profession forms are sent in the checks A to G below
- PASS · 11. Admin login works: a wrong password is refused; the right one opens "Admin"
- PASS · 12. Content editing persists: a changed city shows on the public home page straight away
- PASS · 13. Database is isolated: own database inside its own folder, empty before the first start; its test data is in no other website's database (20 databases compared)
- PASS · 14. Server restart preserves data: the edit, the sign-in and the enquiry are all still there after a restart
- PASS · 15. No unexpected external engine dependency: only react, react-dom, zod and tooling; 87 files without a reference to the engine or this computer; the pages asked for nothing outside the website
- PASS · 16. No critical browser console errors: 18 pages in the browser (desktop and phone) plus the admin area: no console error, no failed request
- PASS · 17. No broken links: 18 different internal links on 18 pages all open
- PASS · 18. Mobile layout works: 18 pages at 390 px: no sideways scroll, the menu opens (screenshot in regression-work/shots)
- PASS · 19. Contact bar and photo viewer work: contact buttons match the website's own phone, WhatsApp and map on 18 pages (phone: tappable and at the bottom; desktop: WhatsApp only); 4 photo viewer(s) opened, showed the picture and closed

### CLIENT-0005 Sample Kadam Fitness — PASS

- PASS · Clean install and build of the delivered package (prerequisite): dependencies shared with an identical earlier install; build 2 s
- PASS · 1. Website generation succeeds: generated again without error; the result is identical to the earlier one
- PASS · 2. Correct profession modules are loaded: loaded: appointment-requests (plus the common ones)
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
- PASS · 13. Database is isolated: own database inside its own folder, empty before the first start; its test data is in no other website's database (20 databases compared)
- PASS · 14. Server restart preserves data: the edit, the sign-in and the enquiry are all still there after a restart
- PASS · 15. No unexpected external engine dependency: only react, react-dom, zod and tooling; 90 files without a reference to the engine or this computer; the pages asked for nothing outside the website
- PASS · 16. No critical browser console errors: 14 pages in the browser (desktop and phone) plus the admin area: no console error, no failed request
- PASS · 17. No broken links: 14 different internal links on 14 pages all open
- PASS · 18. Mobile layout works: 14 pages at 390 px: no sideways scroll, the menu opens (screenshot in regression-work/shots)
- PASS · 19. Contact bar and photo viewer work: contact buttons match the website's own phone, WhatsApp and map on 14 pages (phone: tappable and at the bottom; desktop: WhatsApp only); 8 photo viewer(s) opened, showed the picture and closed

### CLIENT-0006 Sample Swad Kitchen — PASS

- PASS · Clean install and build of the delivered package (prerequisite): dependencies shared with an identical earlier install; build 1 s
- PASS · 1. Website generation succeeds: generated again without error; the result is identical to the earlier one
- PASS · 2. Correct profession modules are loaded: loaded: food-requests (plus the common ones)
- PASS · 3. Correct design is applied: template table-restaurant: colours, header, footer and built CSS agree
- PASS · 4. Public homepage loads: status 200 with business name, title and main heading
- PASS · 5. Navigation works: 10 menu links open and every menu page is linked
- PASS · 6. All configured pages load: 14 pages (the configured pages in every language, plus product, property and form pages) answer 200
- PASS · 7. Images and assets load: 13 files requested by the pages answer 200 and no image is broken in the browser
- PASS · 8. Languages display correctly: en, hi: lang attribute, script of the text and form wording agree
- PASS · 9. Forms render correctly: 6 forms on desktop pages (and on phone): action, send button and a label for every field
- PASS · 10. Forms submit successfully: sent from the page in the browser: contact enquiry; the profession forms are sent in the checks A to G below
- PASS · 11. Admin login works: a wrong password is refused; the right one opens "Admin"
- PASS · 12. Content editing persists: a changed city shows on the public home page straight away
- PASS · 13. Database is isolated: own database inside its own folder, empty before the first start; its test data is in no other website's database (20 databases compared)
- PASS · 14. Server restart preserves data: the edit, the sign-in and the enquiry are all still there after a restart
- PASS · 15. No unexpected external engine dependency: only react, react-dom, zod and tooling; 86 files without a reference to the engine or this computer; the pages asked for nothing outside the website
- PASS · 16. No critical browser console errors: 14 pages in the browser (desktop and phone) plus the admin area: no console error, no failed request
- PASS · 17. No broken links: 14 different internal links on 14 pages all open
- PASS · 18. Mobile layout works: 14 pages at 390 px: no sideways scroll, the menu opens (screenshot in regression-work/shots)
- PASS · 19. Contact bar and photo viewer work: contact buttons match the website's own phone, WhatsApp and map on 14 pages (phone: tappable and at the bottom; desktop: WhatsApp only); 8 photo viewer(s) opened, showed the picture and closed

### CLIENT-0007 Sample Gyan Classes — PASS

- Note: The generated site.json differs from the one inside the delivered package (the package is from an older generation).
- PASS · Clean install and build of the delivered package (prerequisite): dependencies shared with an identical earlier install; build 1 s
- PASS · 1. Website generation succeeds: generated again without error; the result differs from the earlier one (a59a02 to 4e787f), so the delivered package may be out of date
- PASS · 2. Correct profession modules are loaded: loaded: admission-enquiries (plus the common ones)
- PASS · 3. Correct design is applied: template academy-bright: colours, header, footer and built CSS agree
- PASS · 4. Public homepage loads: status 200 with business name, title and main heading
- PASS · 5. Navigation works: 10 menu links open and every menu page is linked
- PASS · 6. All configured pages load: 18 pages (the configured pages in every language, plus product, property and form pages) answer 200
- PASS · 7. Images and assets load: 13 files requested by the pages answer 200 and no image is broken in the browser
- PASS · 8. Languages display correctly: en, hi: lang attribute, script of the text and form wording agree
- PASS · 9. Forms render correctly: 4 forms on desktop pages (and on phone): action, send button and a label for every field
- PASS · 10. Forms submit successfully: sent from the page in the browser: contact enquiry; the profession forms are sent in the checks A to G below
- PASS · 11. Admin login works: a wrong password is refused; the right one opens "Admin"
- PASS · 12. Content editing persists: a changed city shows on the public home page straight away
- PASS · 13. Database is isolated: own database inside its own folder, empty before the first start; its test data is in no other website's database (20 databases compared)
- PASS · 14. Server restart preserves data: the edit, the sign-in and the enquiry are all still there after a restart
- PASS · 15. No unexpected external engine dependency: only react, react-dom, zod and tooling; 88 files without a reference to the engine or this computer; the pages asked for nothing outside the website
- PASS · 16. No critical browser console errors: 18 pages in the browser (desktop and phone) plus the admin area: no console error, no failed request
- PASS · 17. No broken links: 18 different internal links on 18 pages all open
- PASS · 18. Mobile layout works: 18 pages at 390 px: no sideways scroll, the menu opens (screenshot in regression-work/shots)
- PASS · 19. Contact bar and photo viewer work: contact buttons match the website's own phone, WhatsApp and map on 18 pages (phone: tappable and at the bottom; desktop: WhatsApp only); 4 photo viewer(s) opened, showed the picture and closed

### CLIENT-0008 Sample Pahadi Stay — PASS

- PASS · Clean install and build of the delivered package (prerequisite): dependencies shared with an identical earlier install; build 1 s
- PASS · 1. Website generation succeeds: generated again without error; the result is identical to the earlier one
- PASS · 2. Correct profession modules are loaded: loaded: travel-requests (plus the common ones)
- PASS · 3. Correct design is applied: template stay-resort: colours, header, footer and built CSS agree
- PASS · 4. Public homepage loads: status 200 with business name, title and main heading
- PASS · 5. Navigation works: 10 menu links open and every menu page is linked
- PASS · 6. All configured pages load: 14 pages (the configured pages in every language, plus product, property and form pages) answer 200
- PASS · 7. Images and assets load: 12 files requested by the pages answer 200 and no image is broken in the browser
- PASS · 8. Languages display correctly: en, hi: lang attribute, script of the text and form wording agree
- PASS · 9. Forms render correctly: 4 forms on desktop pages (and on phone): action, send button and a label for every field
- PASS · 10. Forms submit successfully: sent from the page in the browser: contact enquiry; the profession forms are sent in the checks A to G below
- PASS · 11. Admin login works: a wrong password is refused; the right one opens "Admin"
- PASS · 12. Content editing persists: a changed city shows on the public home page straight away
- PASS · 13. Database is isolated: own database inside its own folder, empty before the first start; its test data is in no other website's database (20 databases compared)
- PASS · 14. Server restart preserves data: the edit, the sign-in and the enquiry are all still there after a restart
- PASS · 15. No unexpected external engine dependency: only react, react-dom, zod and tooling; 86 files without a reference to the engine or this computer; the pages asked for nothing outside the website
- PASS · 16. No critical browser console errors: 14 pages in the browser (desktop and phone) plus the admin area: no console error, no failed request
- PASS · 17. No broken links: 14 different internal links on 14 pages all open
- PASS · 18. Mobile layout works: 14 pages at 390 px: no sideways scroll, the menu opens (screenshot in regression-work/shots)
- PASS · 19. Contact bar and photo viewer work: contact buttons match the website's own phone, WhatsApp and map on 14 pages (phone: tappable and at the bottom; desktop: WhatsApp only); 8 photo viewer(s) opened, showed the picture and closed

### CLIENT-0009 Sample Aangan Estates — PASS

- Note: The generated site.json differs from the one inside the delivered package (the package is from an older generation).
- PASS · Clean install and build of the delivered package (prerequisite): dependencies shared with an identical earlier install; build 1 s
- PASS · 1. Website generation succeeds: generated again without error; the result differs from the earlier one (27dffd to a5dceb), so the delivered package may be out of date
- PASS · 2. Correct profession modules are loaded: loaded: site-visits (plus the common ones)
- PASS · 3. Correct design is applied: template estate-prime: colours, header, footer and built CSS agree
- PASS · 4. Public homepage loads: status 200 with business name, title and main heading
- PASS · 5. Navigation works: 10 menu links open and every menu page is linked
- PASS · 6. All configured pages load: 22 pages (the configured pages in every language, plus product, property and form pages) answer 200
- PASS · 7. Images and assets load: 11 files requested by the pages answer 200 and no image is broken in the browser
- PASS · 8. Languages display correctly: en, hi: lang attribute, script of the text and form wording agree
- PASS · 9. Forms render correctly: 9 forms on desktop pages (and on phone): action, send button and a label for every field
- PASS · 10. Forms submit successfully: sent from the page in the browser: contact enquiry; the profession forms are sent in the checks A to G below
- PASS · 11. Admin login works: a wrong password is refused; the right one opens "Admin"
- PASS · 12. Content editing persists: a changed city shows on the public home page straight away
- PASS · 13. Database is isolated: own database inside its own folder, empty before the first start; its test data is in no other website's database (20 databases compared)
- PASS · 14. Server restart preserves data: the edit, the sign-in and the enquiry are all still there after a restart
- PASS · 15. No unexpected external engine dependency: only react, react-dom, zod and tooling; 85 files without a reference to the engine or this computer; the pages asked for nothing outside the website
- PASS · 16. No critical browser console errors: 18 pages in the browser (desktop and phone) plus the admin area: no console error, no failed request
- PASS · 17. No broken links: 22 different internal links on 22 pages all open
- PASS · 18. Mobile layout works: 18 pages at 390 px: no sideways scroll, the menu opens (screenshot in regression-work/shots)
- PASS · 19. Contact bar and photo viewer work: contact buttons match the website's own phone, WhatsApp and map on 18 pages (phone: tappable and at the bottom; desktop: WhatsApp only); 4 photo viewer(s) opened, showed the picture and closed
- PASS · E. Property enquiries: site-visits. In the browser: [desktop] sent a site visit request from /property/sample-corner-plot/ and saw the thank-you page; admin/visits lists it; [phone 390 px] sent a site visit request from /property/sample-corner-plot/ and saw the thank-you page; admin/visits lists it; [hi pages on desktop] sent a site visit request from /hi/property/sample-corner-plot/ and saw the thank-you page; admin/visits lists it. Over HTTP: sent over HTTP, shown on its private link, listed in admin and kept after a restart
- PASS · F. Product catalogue: list page shows 3 entries; 8 detail pages open with content (the list filters are checked by the quality check)

### CLIENT-0010 Sample Rang Sarees — PASS

- Note: The generated site.json differs from the one inside the delivered package (the package is from an older generation).
- PASS · Clean install and build of the delivered package (prerequisite): dependencies shared with an identical earlier install; build 1 s
- PASS · 1. Website generation succeeds: generated again without error; the result differs from the earlier one (72e0cd to 931f33), so the delivered package may be out of date
- PASS · 2. Correct profession modules are loaded: loaded: product-enquiries (plus the common ones)
- PASS · 3. Correct design is applied: template boutique-saree: colours, header, footer and built CSS agree
- PASS · 4. Public homepage loads: status 200 with business name, title and main heading
- PASS · 5. Navigation works: 10 menu links open and every menu page is linked
- PASS · 6. All configured pages load: 22 pages (the configured pages in every language, plus product, property and form pages) answer 200
- PASS · 7. Images and assets load: 12 files requested by the pages answer 200 and no image is broken in the browser
- PASS · 8. Languages display correctly: en, hi: lang attribute, script of the text and form wording agree
- PASS · 9. Forms render correctly: 10 forms on desktop pages (and on phone): action, send button and a label for every field
- PASS · 10. Forms submit successfully: sent from the page in the browser: contact enquiry; the profession forms are sent in the checks A to G below
- PASS · 11. Admin login works: a wrong password is refused; the right one opens "Admin"
- PASS · 12. Content editing persists: a changed city shows on the public home page straight away
- PASS · 13. Database is isolated: own database inside its own folder, empty before the first start; its test data is in no other website's database (20 databases compared)
- PASS · 14. Server restart preserves data: the edit, the sign-in and the enquiry are all still there after a restart
- PASS · 15. No unexpected external engine dependency: only react, react-dom, zod and tooling; 85 files without a reference to the engine or this computer; the pages asked for nothing outside the website
- PASS · 16. No critical browser console errors: 18 pages in the browser (desktop and phone) plus the admin area: no console error, no failed request
- PASS · 17. No broken links: 22 different internal links on 22 pages all open
- PASS · 18. Mobile layout works: 18 pages at 390 px: no sideways scroll, the menu opens (screenshot in regression-work/shots)
- PASS · 19. Contact bar and photo viewer work: contact buttons match the website's own phone, WhatsApp and map on 18 pages (phone: tappable and at the bottom; desktop: WhatsApp only); 8 photo viewer(s) opened, showed the picture and closed
- PASS · F. Product catalogue: list page shows 4 entries; 8 detail pages open with content (the list filters are checked by the quality check)

### CLIENT-0011 Sample Hisab Associates — PASS

- Note: The generated site.json differs from the one inside the delivered package (the package is from an older generation).
- PASS · Clean install and build of the delivered package (prerequisite): dependencies shared with an identical earlier install; build 1 s
- PASS · 1. Website generation succeeds: generated again without error; the result differs from the earlier one (d96549 to 1a6274), so the delivered package may be out of date
- PASS · 2. Correct profession modules are loaded: loaded: consultation-requests, invoicing (plus the common ones)
- PASS · 3. Correct design is applied: template counsel-classic: colours, header, footer and built CSS agree
- PASS · 4. Public homepage loads: status 200 with business name, title and main heading
- PASS · 5. Navigation works: 10 menu links open and every menu page is linked
- PASS · 6. All configured pages load: 20 pages (the configured pages in every language, plus product, property and form pages) answer 200
- PASS · 7. Images and assets load: 12 files requested by the pages answer 200 and no image is broken in the browser
- PASS · 8. Languages display correctly: en, hi: lang attribute, script of the text and form wording agree
- PASS · 9. Forms render correctly: 4 forms on desktop pages (and on phone): action, send button and a label for every field
- PASS · 10. Forms submit successfully: sent from the page in the browser: contact enquiry; the profession forms are sent in the checks A to G below
- PASS · 11. Admin login works: a wrong password is refused; the right one opens "Admin"
- PASS · 12. Content editing persists: a changed city shows on the public home page straight away
- PASS · 13. Database is isolated: own database inside its own folder, empty before the first start; its test data is in no other website's database (20 databases compared)
- PASS · 14. Server restart preserves data: the edit, the sign-in and the enquiry are all still there after a restart
- PASS · 15. No unexpected external engine dependency: only react, react-dom, zod and tooling; 92 files without a reference to the engine or this computer; the pages asked for nothing outside the website
- PASS · 16. No critical browser console errors: 20 pages in the browser (desktop and phone) plus the admin area: no console error, no failed request
- PASS · 17. No broken links: 20 different internal links on 20 pages all open
- PASS · 18. Mobile layout works: 20 pages at 390 px: no sideways scroll, the menu opens (screenshot in regression-work/shots)
- PASS · 19. Contact bar and photo viewer work: contact buttons match the website's own phone, WhatsApp and map on 20 pages (phone: tappable and at the bottom; desktop: WhatsApp only); 4 photo viewer(s) opened, showed the picture and closed

### CLIENT-0012 Sample Bijli Services — PASS

- Note: The generated site.json differs from the one inside the delivered package (the package is from an older generation).
- PASS · Clean install and build of the delivered package (prerequisite): dependencies shared with an identical earlier install; build 1 s
- PASS · 1. Website generation succeeds: generated again without error; the result differs from the earlier one (0ea7a6 to 829813), so the delivered package may be out of date
- PASS · 2. Correct profession modules are loaded: loaded: service-requests, custom-forms (plus the common ones)
- PASS · 3. Correct design is applied: template fix-pro: colours, header, footer and built CSS agree
- PASS · 4. Public homepage loads: status 200 with business name, title and main heading
- PASS · 5. Navigation works: 12 menu links open and every menu page is linked
- PASS · 6. All configured pages load: 16 pages (the configured pages in every language, plus product, property and form pages) answer 200
- PASS · 7. Images and assets load: 13 files requested by the pages answer 200 and no image is broken in the browser
- PASS · 8. Languages display correctly: en, hi: lang attribute, script of the text and form wording agree
- PASS · 9. Forms render correctly: 6 forms on desktop pages (and on phone): action, send button and a label for every field
- PASS · 10. Forms submit successfully: sent from the page in the browser: contact enquiry, custom form "wiring-quote"; the profession forms are sent in the checks A to G below
- PASS · 11. Admin login works: a wrong password is refused; the right one opens "Admin"
- PASS · 12. Content editing persists: a changed city shows on the public home page straight away
- PASS · 13. Database is isolated: own database inside its own folder, empty before the first start; its test data is in no other website's database (20 databases compared)
- PASS · 14. Server restart preserves data: the edit, the sign-in and the enquiry are all still there after a restart
- PASS · 15. No unexpected external engine dependency: only react, react-dom, zod and tooling; 93 files without a reference to the engine or this computer; the pages asked for nothing outside the website
- PASS · 16. No critical browser console errors: 16 pages in the browser (desktop and phone) plus the admin area: no console error, no failed request
- PASS · 17. No broken links: 16 different internal links on 16 pages all open
- PASS · 18. Mobile layout works: 16 pages at 390 px: no sideways scroll, the menu opens (screenshot in regression-work/shots)
- PASS · 19. Contact bar and photo viewer work: contact buttons match the website's own phone, WhatsApp and map on 16 pages (phone: tappable and at the bottom; desktop: WhatsApp only); 4 photo viewer(s) opened, showed the picture and closed

### CLIENT-0013 Sample Tasveer Studio — PASS

- Note: The generated site.json differs from the one inside the delivered package (the package is from an older generation).
- PASS · Clean install and build of the delivered package (prerequisite): dependencies shared with an identical earlier install; build 1 s
- PASS · 1. Website generation succeeds: generated again without error; the result differs from the earlier one (8df08c to 9a358a), so the delivered package may be out of date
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
- PASS · 13. Database is isolated: own database inside its own folder, empty before the first start; its test data is in no other website's database (20 databases compared)
- PASS · 14. Server restart preserves data: the edit, the sign-in and the enquiry are all still there after a restart
- PASS · 15. No unexpected external engine dependency: only react, react-dom, zod and tooling; 87 files without a reference to the engine or this computer; the pages asked for nothing outside the website
- PASS · 16. No critical browser console errors: 22 pages in the browser (desktop and phone) plus the admin area: no console error, no failed request
- PASS · 17. No broken links: 22 different internal links on 22 pages all open
- PASS · 18. Mobile layout works: 22 pages at 390 px: no sideways scroll, the menu opens (screenshot in regression-work/shots)
- PASS · 19. Contact bar and photo viewer work: contact buttons match the website's own phone, WhatsApp and map on 22 pages (phone: tappable and at the bottom; desktop: WhatsApp only); 8 photo viewer(s) opened, showed the picture and closed

### CLIENT-0014 Sample Nikhar Salon — PASS

- PASS · Clean install and build of the delivered package (prerequisite): dependencies shared with an identical earlier install; build 2 s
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
- PASS · 13. Database is isolated: own database inside its own folder, empty before the first start; its test data is in no other website's database (20 databases compared)
- PASS · 14. Server restart preserves data: the edit, the sign-in and the enquiry are all still there after a restart
- PASS · 15. No unexpected external engine dependency: only react, react-dom, zod and tooling; 110 files without a reference to the engine or this computer; the pages asked for nothing outside the website
- PASS · 16. No critical browser console errors: 14 pages in the browser (desktop and phone) plus the admin area: no console error, no failed request
- PASS · 17. No broken links: 14 different internal links on 14 pages all open
- PASS · 18. Mobile layout works: 14 pages at 390 px: no sideways scroll, the menu opens (screenshot in regression-work/shots)
- PASS · 19. Contact bar and photo viewer work: contact buttons match the website's own phone, WhatsApp and map on 14 pages (phone: tappable and at the bottom; desktop: WhatsApp only); 8 photo viewer(s) opened, showed the picture and closed
- PASS · A. Appointment booking: appointment-booking. In the browser: [desktop] chose a service and a free time on the page and booked; its private page shows the name; admin/appointment-bookings lists it; [phone 390 px] chose a service and a free time on the page and booked; its private page shows the name; admin/appointment-bookings lists it; [hi pages on desktop] chose a service and a free time on the page and booked; its private page shows the name; admin/appointment-bookings lists it. Over HTTP: sent over HTTP, shown on its private link, listed in admin and kept after a restart

### CLIENT-0015 Sample Dum Fitness — PASS

- PASS · Clean install and build of the delivered package (prerequisite): dependencies shared with an identical earlier install; build 1 s
- PASS · 1. Website generation succeeds: generated again without error; the result is identical to the earlier one
- PASS · 2. Correct profession modules are loaded: loaded: appointment-requests, class-seats, payments (plus the common ones)
- PASS · 3. Correct design is applied: template atelier-salon: colours, header, footer and built CSS agree
- PASS · 4. Public homepage loads: status 200 with business name, title and main heading
- PASS · 5. Navigation works: 10 menu links open and every menu page is linked
- PASS · 6. All configured pages load: 14 pages (the configured pages in every language, plus product, property and form pages) answer 200
- PASS · 7. Images and assets load: 13 files requested by the pages answer 200 and no image is broken in the browser
- PASS · 8. Languages display correctly: en, hi: lang attribute, script of the text and form wording agree
- PASS · 9. Forms render correctly: 6 forms on desktop pages (and on phone): action, send button and a label for every field
- PASS · 10. Forms submit successfully: sent from the page in the browser: contact enquiry; the profession forms are sent in the checks A to G below
- PASS · 11. Admin login works: a wrong password is refused; the right one opens "Admin"
- PASS · 12. Content editing persists: a changed city shows on the public home page straight away
- PASS · 13. Database is isolated: own database inside its own folder, empty before the first start; its test data is in no other website's database (20 databases compared)
- PASS · 14. Server restart preserves data: the edit, the sign-in and the enquiry are all still there after a restart
- PASS · 15. No unexpected external engine dependency: only react, react-dom, zod and tooling; 109 files without a reference to the engine or this computer; the pages asked for nothing outside the website
- PASS · 16. No critical browser console errors: 14 pages in the browser (desktop and phone) plus the admin area: no console error, no failed request
- PASS · 17. No broken links: 14 different internal links on 14 pages all open
- PASS · 18. Mobile layout works: 14 pages at 390 px: no sideways scroll, the menu opens (screenshot in regression-work/shots)
- PASS · 19. Contact bar and photo viewer work: contact buttons match the website's own phone, WhatsApp and map on 14 pages (phone: tappable and at the bottom; desktop: WhatsApp only); 8 photo viewer(s) opened, showed the picture and closed
- PASS · B. Class booking: class-seats. In the browser: [desktop] chose a class on the page and booked a seat; its private page shows the name; admin/class-seats lists it; [phone 390 px] chose a class on the page and booked a seat; its private page shows the name; admin/class-seats lists it; [hi pages on desktop] chose a class on the page and booked a seat; its private page shows the name; admin/class-seats lists it. Over HTTP: sent over HTTP, shown on its private link, listed in admin and kept after a restart

### CLIENT-0016 Sample Swad Tables — PASS

- PASS · Clean install and build of the delivered package (prerequisite): dependencies shared with an identical earlier install; build 1 s
- PASS · 1. Website generation succeeds: generated again without error; the result is identical to the earlier one
- PASS · 2. Correct profession modules are loaded: loaded: food-requests, table-bookings, payments (plus the common ones)
- PASS · 3. Correct design is applied: template table-restaurant: colours, header, footer and built CSS agree
- PASS · 4. Public homepage loads: status 200 with business name, title and main heading
- PASS · 5. Navigation works: 10 menu links open and every menu page is linked
- PASS · 6. All configured pages load: 14 pages (the configured pages in every language, plus product, property and form pages) answer 200
- PASS · 7. Images and assets load: 13 files requested by the pages answer 200 and no image is broken in the browser
- PASS · 8. Languages display correctly: en, hi: lang attribute, script of the text and form wording agree
- PASS · 9. Forms render correctly: 6 forms on desktop pages (and on phone): action, send button and a label for every field
- PASS · 10. Forms submit successfully: sent from the page in the browser: contact enquiry; the profession forms are sent in the checks A to G below
- PASS · 11. Admin login works: a wrong password is refused; the right one opens "Admin"
- PASS · 12. Content editing persists: a changed city shows on the public home page straight away
- PASS · 13. Database is isolated: own database inside its own folder, empty before the first start; its test data is in no other website's database (20 databases compared)
- PASS · 14. Server restart preserves data: the edit, the sign-in and the enquiry are all still there after a restart
- PASS · 15. No unexpected external engine dependency: only react, react-dom, zod and tooling; 107 files without a reference to the engine or this computer; the pages asked for nothing outside the website
- PASS · 16. No critical browser console errors: 14 pages in the browser (desktop and phone) plus the admin area: no console error, no failed request
- PASS · 17. No broken links: 14 different internal links on 14 pages all open
- PASS · 18. Mobile layout works: 14 pages at 390 px: no sideways scroll, the menu opens (screenshot in regression-work/shots)
- PASS · 19. Contact bar and photo viewer work: contact buttons match the website's own phone, WhatsApp and map on 14 pages (phone: tappable and at the bottom; desktop: WhatsApp only); 8 photo viewer(s) opened, showed the picture and closed
- PASS · C. Table reservation: table-bookings. In the browser: [desktop] asked for a table for two, chose a free time and booked; its private page shows the name; admin/table-bookings lists it; [phone 390 px] asked for a table for two, chose a free time and booked; its private page shows the name; admin/table-bookings lists it; [hi pages on desktop] asked for a table for two, chose a free time and booked; its private page shows the name; admin/table-bookings lists it. Over HTTP: sent over HTTP, shown on its private link, listed in admin and kept after a restart

### CLIENT-0017 Sample Pahadi Rooms — PASS

- PASS · Clean install and build of the delivered package (prerequisite): dependencies shared with an identical earlier install; build 1 s
- PASS · 1. Website generation succeeds: generated again without error; the result is identical to the earlier one
- PASS · 2. Correct profession modules are loaded: loaded: travel-requests, room-bookings, payments (plus the common ones)
- PASS · 3. Correct design is applied: template stay-resort: colours, header, footer and built CSS agree
- PASS · 4. Public homepage loads: status 200 with business name, title and main heading
- PASS · 5. Navigation works: 10 menu links open and every menu page is linked
- PASS · 6. All configured pages load: 14 pages (the configured pages in every language, plus product, property and form pages) answer 200
- PASS · 7. Images and assets load: 12 files requested by the pages answer 200 and no image is broken in the browser
- PASS · 8. Languages display correctly: en, hi: lang attribute, script of the text and form wording agree
- PASS · 9. Forms render correctly: 4 forms on desktop pages (and on phone): action, send button and a label for every field
- PASS · 10. Forms submit successfully: sent from the page in the browser: contact enquiry; the profession forms are sent in the checks A to G below
- PASS · 11. Admin login works: a wrong password is refused; the right one opens "Admin"
- PASS · 12. Content editing persists: a changed city shows on the public home page straight away
- PASS · 13. Database is isolated: own database inside its own folder, empty before the first start; its test data is in no other website's database (20 databases compared)
- PASS · 14. Server restart preserves data: the edit, the sign-in and the enquiry are all still there after a restart
- PASS · 15. No unexpected external engine dependency: only react, react-dom, zod and tooling; 107 files without a reference to the engine or this computer; the pages asked for nothing outside the website
- PASS · 16. No critical browser console errors: 14 pages in the browser (desktop and phone) plus the admin area: no console error, no failed request
- PASS · 17. No broken links: 14 different internal links on 14 pages all open
- PASS · 18. Mobile layout works: 14 pages at 390 px: no sideways scroll, the menu opens (screenshot in regression-work/shots)
- PASS · 19. Contact bar and photo viewer work: contact buttons match the website's own phone, WhatsApp and map on 14 pages (phone: tappable and at the bottom; desktop: WhatsApp only); 8 photo viewer(s) opened, showed the picture and closed
- PASS · D. Room booking: room-bookings. In the browser: [desktop] chose dates and a free room on the page and booked; its private page shows the name; admin/room-bookings lists it; [phone 390 px] chose dates and a free room on the page and booked; its private page shows the name; admin/room-bookings lists it; [hi pages on desktop] chose dates and a free room on the page and booked; its private page shows the name; admin/room-bookings lists it. Over HTTP: sent over HTTP, shown on its private link, listed in admin and kept after a restart

### CLIENT-0018 Sample Rang Store — PASS

- Note: The generated site.json differs from the one inside the delivered package (the package is from an older generation).
- PASS · Clean install and build of the delivered package (prerequisite): dependencies shared with an identical earlier install; build 1 s
- PASS · 1. Website generation succeeds: generated again without error; the result differs from the earlier one (b3b4d6 to c68a41), so the delivered package may be out of date
- PASS · 2. Correct profession modules are loaded: loaded: product-enquiries, online-store, payments, invoicing (plus the common ones)
- PASS · 3. Correct design is applied: template boutique-saree: colours, header, footer and built CSS agree
- PASS · 4. Public homepage loads: status 200 with business name, title and main heading
- PASS · 5. Navigation works: 10 menu links open and every menu page is linked
- PASS · 6. All configured pages load: 22 pages (the configured pages in every language, plus product, property and form pages) answer 200
- PASS · 7. Images and assets load: 12 files requested by the pages answer 200 and no image is broken in the browser
- PASS · 8. Languages display correctly: en, hi: lang attribute, script of the text and form wording agree
- PASS · 9. Forms render correctly: 15 forms on desktop pages (and on phone): action, send button and a label for every field
- PASS · 10. Forms submit successfully: sent from the page in the browser: contact enquiry; the profession forms are sent in the checks A to G below
- PASS · 11. Admin login works: a wrong password is refused; the right one opens "Admin"
- PASS · 12. Content editing persists: a changed city shows on the public home page straight away
- PASS · 13. Database is isolated: own database inside its own folder, empty before the first start; its test data is in no other website's database (20 databases compared)
- PASS · 14. Server restart preserves data: the edit, the sign-in and the enquiry are all still there after a restart
- PASS · 15. No unexpected external engine dependency: only react, react-dom, zod and tooling; 109 files without a reference to the engine or this computer; the pages asked for nothing outside the website
- PASS · 16. No critical browser console errors: 18 pages in the browser (desktop and phone) plus the admin area: no console error, no failed request
- PASS · 17. No broken links: 22 different internal links on 22 pages all open
- PASS · 18. Mobile layout works: 18 pages at 390 px: no sideways scroll, the menu opens (screenshot in regression-work/shots)
- PASS · 19. Contact bar and photo viewer work: contact buttons match the website's own phone, WhatsApp and map on 18 pages (phone: tappable and at the bottom; desktop: WhatsApp only); 8 photo viewer(s) opened, showed the picture and closed
- PASS · F. Product catalogue: list page shows 4 entries; 8 detail pages open with content (the list filters are checked by the quality check)
- PASS · G. Cart and checkout: online-store. In the browser: [desktop] added a product to the cart, checked out with cash on delivery; its private page shows the name; admin/store-orders lists it; [phone 390 px] added a product to the cart, checked out with cash on delivery; its private page shows the name; admin/store-orders lists it; [hi pages on desktop] added a product to the cart, checked out with cash on delivery; its private page shows the name; admin/store-orders lists it. Over HTTP: sent over HTTP, shown on its private link, listed in admin and kept after a restart

### CLIENT-0019 Sample Maple Gifts — PASS

- Note: The generated site.json differs from the one inside the delivered package (the package is from an older generation).
- PASS · Clean install and build of the delivered package (prerequisite): dependencies shared with an identical earlier install; build 1 s
- PASS · 1. Website generation succeeds: generated again without error; the result differs from the earlier one (d76137 to 751e5a), so the delivered package may be out of date
- PASS · 2. Correct profession modules are loaded: loaded: product-enquiries, online-store, payments (plus the common ones)
- PASS · 3. Correct design is applied: template business-modern: colours, header, footer and built CSS agree
- PASS · 4. Public homepage loads: status 200 with business name, title and main heading
- PASS · 5. Navigation works: 12 menu links open and every menu page is linked
- PASS · 6. All configured pages load: 22 pages (the configured pages in every language, plus product, property and form pages) answer 200
- PASS · 7. Images and assets load: 11 files requested by the pages answer 200 and no image is broken in the browser
- PASS · 8. Languages display correctly: en, es: lang attribute, script of the text and form wording agree
- PASS · 9. Forms render correctly: 17 forms on desktop pages (and on phone): action, send button and a label for every field
- PASS · 10. Forms submit successfully: sent from the page in the browser: contact enquiry; the profession forms are sent in the checks A to G below
- PASS · 11. Admin login works: a wrong password is refused; the right one opens "Admin"
- PASS · 12. Content editing persists: a changed city shows on the public home page straight away
- PASS · 13. Database is isolated: own database inside its own folder, empty before the first start; its test data is in no other website's database (20 databases compared)
- PASS · 14. Server restart preserves data: the edit, the sign-in and the enquiry are all still there after a restart
- PASS · 15. No unexpected external engine dependency: only react, react-dom, zod and tooling; 107 files without a reference to the engine or this computer; the pages asked for nothing outside the website
- PASS · 16. No critical browser console errors: 20 pages in the browser (desktop and phone) plus the admin area: no console error, no failed request
- PASS · 17. No broken links: 22 different internal links on 22 pages all open
- PASS · 18. Mobile layout works: 20 pages at 390 px: no sideways scroll, the menu opens (screenshot in regression-work/shots)
- PASS · 19. Contact bar and photo viewer work: contact buttons match the website's own phone, WhatsApp and map on 20 pages (phone: tappable and at the bottom; desktop: WhatsApp only); 8 photo viewer(s) opened, showed the picture and closed
- PASS · F. Product catalogue: list page shows 3 entries; 6 detail pages open with content (the list filters are checked by the quality check)
- PASS · G. Cart and checkout: online-store. In the browser: [desktop] added a product to the cart, checked out with cash on delivery; its private page shows the name; admin/store-orders lists it; [phone 390 px] added a product to the cart, checked out with cash on delivery; its private page shows the name; admin/store-orders lists it; [es pages on desktop] added a product to the cart, checked out with cash on delivery; its private page shows the name; admin/store-orders lists it. Over HTTP: sent over HTTP, shown on its private link, listed in admin and kept after a restart

### CLIENT-0020 Exemple Cadeaux Lyon — PASS

- Note: The generated site.json differs from the one inside the delivered package (the package is from an older generation).
- PASS · Clean install and build of the delivered package (prerequisite): dependencies shared with an identical earlier install; build 1 s
- PASS · 1. Website generation succeeds: generated again without error; the result differs from the earlier one (44a6c5 to e2c62a), so the delivered package may be out of date
- PASS · 2. Correct profession modules are loaded: loaded: product-enquiries, online-store, payments (plus the common ones)
- PASS · 3. Correct design is applied: template business-modern: colours, header, footer and built CSS agree
- PASS · 4. Public homepage loads: status 200 with business name, title and main heading
- PASS · 5. Navigation works: 12 menu links open and every menu page is linked
- PASS · 6. All configured pages load: 22 pages (the configured pages in every language, plus product, property and form pages) answer 200
- PASS · 7. Images and assets load: 11 files requested by the pages answer 200 and no image is broken in the browser
- PASS · 8. Languages display correctly: fr, en: lang attribute, script of the text and form wording agree
- PASS · 9. Forms render correctly: 17 forms on desktop pages (and on phone): action, send button and a label for every field
- PASS · 10. Forms submit successfully: sent from the page in the browser: contact enquiry; the profession forms are sent in the checks A to G below
- PASS · 11. Admin login works: a wrong password is refused; the right one opens "Admin"
- PASS · 12. Content editing persists: a changed city shows on the public home page straight away
- PASS · 13. Database is isolated: own database inside its own folder, empty before the first start; its test data is in no other website's database (20 databases compared)
- PASS · 14. Server restart preserves data: the edit, the sign-in and the enquiry are all still there after a restart
- PASS · 15. No unexpected external engine dependency: only react, react-dom, zod and tooling; 107 files without a reference to the engine or this computer; the pages asked for nothing outside the website
- PASS · 16. No critical browser console errors: 20 pages in the browser (desktop and phone) plus the admin area: no console error, no failed request
- PASS · 17. No broken links: 22 different internal links on 22 pages all open
- PASS · 18. Mobile layout works: 20 pages at 390 px: no sideways scroll, the menu opens (screenshot in regression-work/shots)
- PASS · 19. Contact bar and photo viewer work: contact buttons match the website's own phone, WhatsApp and map on 20 pages (phone: tappable and at the bottom; desktop: WhatsApp only); 8 photo viewer(s) opened, showed the picture and closed
- PASS · F. Product catalogue: list page shows 3 entries; 6 detail pages open with content (the list filters are checked by the quality check)
- PASS · G. Cart and checkout: online-store. In the browser: [desktop] added a product to the cart, checked out with cash on delivery; its private page shows the name; admin/store-orders lists it; [phone 390 px] added a product to the cart, checked out with cash on delivery; its private page shows the name; admin/store-orders lists it; [en pages on desktop] added a product to the cart, checked out with cash on delivery; its private page shows the name; admin/store-orders lists it. Over HTTP: sent over HTTP, shown on its private link, listed in admin and kept after a restart

### CLIENT-0021 Sample Safar Journeys — PASS

- PASS · Clean install and build of the delivered package (prerequisite): dependencies shared with an identical earlier install; build 1 s
- PASS · 1. Website generation succeeds: generated again without error; the result is identical to the earlier one
- PASS · 2. Correct profession modules are loaded: loaded: travel-requests (plus the common ones)
- PASS · 3. Correct design is applied: template voyage-trails: colours, header, footer and built CSS agree
- PASS · 4. Public homepage loads: status 200 with business name, title and main heading
- PASS · 5. Navigation works: 10 menu links open and every menu page is linked
- PASS · 6. All configured pages load: 14 pages (the configured pages in every language, plus product, property and form pages) answer 200
- PASS · 7. Images and assets load: 12 files requested by the pages answer 200 and no image is broken in the browser
- PASS · 8. Languages display correctly: en, hi: lang attribute, script of the text and form wording agree
- PASS · 9. Forms render correctly: 4 forms on desktop pages (and on phone): action, send button and a label for every field
- PASS · 10. Forms submit successfully: sent from the page in the browser: contact enquiry; the profession forms are sent in the checks A to G below
- PASS · 11. Admin login works: a wrong password is refused; the right one opens "Admin"
- PASS · 12. Content editing persists: a changed city shows on the public home page straight away
- PASS · 13. Database is isolated: own database inside its own folder, empty before the first start; its test data is in no other website's database (20 databases compared)
- PASS · 14. Server restart preserves data: the edit, the sign-in and the enquiry are all still there after a restart
- PASS · 15. No unexpected external engine dependency: only react, react-dom, zod and tooling; 87 files without a reference to the engine or this computer; the pages asked for nothing outside the website
- PASS · 16. No critical browser console errors: 14 pages in the browser (desktop and phone) plus the admin area: no console error, no failed request
- PASS · 17. No broken links: 14 different internal links on 14 pages all open
- PASS · 18. Mobile layout works: 14 pages at 390 px: no sideways scroll, the menu opens (screenshot in regression-work/shots)
- PASS · 19. Contact bar and photo viewer work: contact buttons match the website's own phone, WhatsApp and map on 14 pages (phone: tappable and at the bottom; desktop: WhatsApp only); 8 photo viewer(s) opened, showed the picture and closed

### CLIENT-0023 Webora Studio — BLOCKED

- PASS · Clean install and build of the delivered package (prerequisite): dependencies shared with an identical earlier install; build 3 s
- PASS · 1. Website generation succeeds: generated again without error; the result is identical to the earlier one
- BLOCKED · 2. Correct profession modules are loaded: this website is not in the declared list of the regression script
- PASS · 3. Correct design is applied: template agency-studio: colours, header, footer and built CSS agree
- PASS · 4. Public homepage loads: status 200 with business name, title and main heading
- PASS · 5. Navigation works: 16 menu links open and every menu page is linked
- PASS · 6. All configured pages load: 144 pages (the configured pages in every language, plus product, property and form pages) answer 200
- PASS · 7. Images and assets load: 201 files requested by the pages answer 200 and no image is broken in the browser
- PASS · 8. Languages display correctly: en, hi: lang attribute, script of the text and form wording agree
- PASS · 9. Forms render correctly: 81 forms on desktop pages (and on phone): action, send button and a label for every field
- PASS · 11. Admin login works: a wrong password is refused; the right one opens "Admin"
- PASS · 12. Content editing persists: a changed city shows on the public home page straight away
- PASS · 13. Database is isolated: own database inside its own folder, empty before the first start; its test data is in no other website's database (20 databases compared)
- PASS · 14. Server restart preserves data: the edit, the sign-in and the enquiry are all still there after a restart
- PASS · 15. No unexpected external engine dependency: only react, react-dom, zod and tooling; 227 files without a reference to the engine or this computer; the pages asked for nothing outside the website
- PASS · 16. No critical browser console errors: 144 pages in the browser (desktop and phone) plus the admin area: no console error, no failed request
- PASS · 17. No broken links: 144 different internal links on 144 pages all open
- PASS · 18. Mobile layout works: 144 pages at 390 px: no sideways scroll, the menu opens (screenshot in regression-work/shots)
- PASS · 19. Contact bar and photo viewer work: contact buttons match the website's own phone, WhatsApp and map on 144 pages (phone: tappable and at the bottom; desktop: WhatsApp only); 46 photo viewer(s) opened, showed the picture and closed

