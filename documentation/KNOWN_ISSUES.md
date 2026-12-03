# Known issues and limitations (2026-12-03), highest priority first

1. Dynamic websites are a foundation only: enquiries, sign-in, basic text editing and requests that staff confirm. No booking slots, cart or payments.
1h. Appointments are requests only: no time slots, doctor calendars, holiday list, automatic confirmation, reminders or payment. Staff confirm each one and tell the visitor themselves. Two appointments at one moment are warned about, not blocked. Old requests are not deleted automatically.
1i. Clinic pack: the new Hindi wording (form, emergency note, thank-you page) needs a Hindi proof-read. There are four clinic designs (`clinic-calm`, `clinic-harbour`, `clinic-meadow`, `clinic-coral`); the dynamic quality check was run on the new three with fictional content (with Hindi as the only language). Medical advertising rules and the doctors' registration details must be checked by a person.
1j. Salon and fitness packs: appointments are requests only (no slots or staff calendars; a service's duration is shown but not used for scheduling). Membership plans cannot be bought, renewed or tracked: there are no member accounts, fees or attendance. The timetable does not take class bookings. No salon- or gym-specific designs exist yet (`atelier-salon` and the general designs are used). The new Hindi wording needs a proof-read. The owner has not reviewed these packs yet.
1k. Food packs: tables and orders are requests only. Seats and kitchen capacity are not counted; the asked time is not compared with opening hours or holidays; there is no cart, payment, delivery area, delivery address or order tracking; old requests are not deleted automatically. No new restaurant or cafe designs were made (`table-restaurant` and the bakery designs are used). The "Contact us" buttons of `table-restaurant` stay as they are. The new Hindi wording needs a proof-read. The owner has not reviewed these packs yet.
1l. Menu editing in the admin area is one list of dishes, each naming its heading: renaming a heading means changing it in every dish under it, headings translated differently stay separate, and the order of headings follows the first dish of each. Up to 300 items. Veg, non-veg and egg marks must be confirmed by the customer; they are not an official FSSAI symbol check.
1a. **Not tested:** a public server with HTTPS, reverse proxy and real domain; the nginx example and Dockerfile; Node.js 24 (tested with 26.14.0); Linux and macOS; load and denial-of-service behaviour; independent security audit.
1b. Not built: PostgreSQL, email or message notification of enquiries, password reset by email, two-step sign-in, screens for managing staff accounts or reading the activity log, automatic deletion of old enquiries, privacy notice page.
1c. The admin area cannot change images, page layout, design, gallery or page texts that are written inside sections. It is in English only. Staff accounts are created with commands on the server.
1d. If a developer changes `content/site.json` after the customer edited the same part in the admin area, the admin edit stays on the website; the admin area shows a note. If saved edits no longer fit the file, visitors see the file version and the admin area warns.
1e. Dynamic websites need one long-running server with a persistent disk (no static or serverless hosting), at the root of a domain.
1f. The dashboard preview of a dynamic website shows the pages only; its form and admin area work with `npm run uwe -- preview <id>`.
1g. The dashboard must be restarted after an engine update; one started before this change does not know dynamic websites.
2. No visual editor; changes through the wizard or JSON.
3. The owner accepted the four bakery designs on 2026-12-03. The other templates have only been reviewed by Claude. Inner pages were not all reviewed by eye.
3b. The owner accepted the three newer clinic designs on 2026-12-03. They were previewed with drawings and one plain test photo, not real photographs. Their chips, cards and pills repeat the first services or highlights, so very long names make them tall.
3a. Bakery designs were previewed with drawings, not photographs; check them again with real bakery photos. The `poster` layout looks best with a cut-out (transparent background) product picture. There is no cart: ordering goes through the contact page or WhatsApp.
4. Hindi interface labels (including the new enquiry form messages) and template headings were written by AI and need a Hindi proof-read.
5. Lighthouse not run. Host configurations and Dockerfile untested.
6. 18 section types with about 65 layouts (target 200+). Rooms, courses and properties reuse the service and product sections, without their own fields or filters.
7. Import: CSV and JSON/text only; no Excel or document import; no natural-language input.
8. Custom industry name is stored but not used in the website.
9. No terms/privacy page templates; no dedicated social sharing image size.
10. Dashboard: no login; quotations, invoices, deployment, analytics and updates screens do not exist; editing the wizard cannot reorder individual gallery images or edit long service descriptions (use JSON).
11. Quality check and export block the dashboard server briefly while building; one task per project at a time.
