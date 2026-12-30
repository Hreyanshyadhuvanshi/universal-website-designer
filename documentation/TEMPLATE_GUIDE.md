# Templates and industries

A template is one JSON file in `templates/`; an industry file in `industries/` holds a list. New files are picked up without code changes.

Template keys: id, name, version, description, style, supportedIndustries (`*` = any), supportedModes, optionalModules, theme, header, footer, features, pages. A page may set `requires` (for example `"gallery"`) to be dropped when that content is empty.

Rules:
- Template text must be neutral: no claims, numbers, awards or promises about the business.
- Give every text in English and Hindi.
- After a change run `npx tsx scripts/template-check.ts <id>` and look at `templates/previews/<id>.jpg`; automated checks do not judge appearance.

Using an external design as a reference (for example a Dribbble shot chosen by the owner): take only general ideas such as mood, layout and section order. Never copy its photographs, drawings, names, text or code, and browse at human pace (the site's terms forbid scraping).

Layouts added for bakeries: hero `poster` (giant business name, cut-out picture, first two highlights as stickers), `feature` (headline beside photo, first product as a small card), `overlap` (large photo with a headline card), `spotlight` (dark opening with contact details, centred product and a dripping edge).

Layouts added for clinics: hero `statement` (dark opening, first highlights on a card, first five services as a numbered strip), `framed` (photo in an arch with two service chips), `bloom` (rounded colour panel, first gallery picture as a small card, service pills); about `approach`, `aside`, `floating` (first three gallery pictures); services `index`, `showcase`; highlights `numbered`, `badges`, `quad`; team `portrait`; headers `blend`, `pill`. The three hero layouts suit a cut-out (transparent background) portrait and also work with an ordinary photograph.

Italic accent: `theme.fonts.accent` (`lora`, `playfair-display` or `fraunces`) sets the closing word or two of headings in that font's italic.

Profession packs: one JSON file in `packs/` (page, header button, section type, server modules). An industry names it with `"pack"`. A template that already has the pack's section keeps its own pages and buttons (so a salon or gym template with its own appointment page must also place `ratelist`, `plans` or `timetable` itself). `inserts` puts sections into pages the template already has, after or instead of a section of a given type. With `keepProps` a replacing section keeps the design's own title, text and buttons; `orAfter` names the section to follow when the design lacks the `after` one (otherwise it goes before the closing call to action). `replacesButtons` lists English labels of contact-page buttons that the pack's own button replaces (the food order pack replaces "Order now" and "Request a cake", the education pack "Ask about admission", the professional pack "Contact us", the trades and logistics packs "Contact us" and "Request a visit", the events and portfolio packs "Contact us"). `onlineRetitle` does what `retitle` does, but only on a website that really books tables or rooms online. `retitle` maps a template's English wording of page names, section titles and button labels to the pack's (the travel packs turn "Services" and "Rooms and services" into "Rooms", "Tour packages" or "Cars and services"; the property packs turn "Products" into "Properties" or "Projects"). A pack may also have `booking` (`sectionType`, `dynamicModules`, `retitle`): on a dynamic website whose input contains people who take bookings (or that names the module by hand), the pack's section becomes that section, those modules are added instead and the wording is renamed (clinic, salon and fitness packs). `extraPages` adds whole pages, before the contact page, only when the template has no page with that id (the property packs add their list page to designs without a products page, the creative packs a work page when pieces of work were entered).

Import / export: copy the JSON file. Creating a template from a customer project is not built yet.

Lists with a page per entry (properties, product catalogue) share `Finder`, `Shelf`, `listingCss`, `detailCss`, `Facts` and `entryUrl` in `parts.tsx`: use them for the next list of this kind.

Adding a section component: create `packages/site-kit/src/sections/<type>.tsx` exporting `section` (see any existing file), add it to `sections/index.ts`. It may import only from site-kit, react and zod. A section that needs a page for each of its items returns them from `details(site)` (slug, picture, title, description, render); the renderer builds them in every language and adds them to the sitemap.
