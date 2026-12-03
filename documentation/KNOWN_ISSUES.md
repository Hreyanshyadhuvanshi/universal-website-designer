# Known issues and limitations (2026-12-03), highest priority first

1. Only static and catalogue modes. No backend, database, admin panel, booking, cart or payments.
2. No visual editor; changes through the wizard or JSON.
3. Template previews were reviewed by Claude only; the owner has not approved the designs. Inner pages were not all reviewed by eye.
4. Hindi interface labels and template headings were written by AI and need a Hindi proof-read.
5. Lighthouse not run. Host configurations and Dockerfile untested.
6. 14 section types with about 40 layouts (target 200+). Rooms, courses and properties reuse the service and product sections, without their own fields or filters.
7. Import: CSV and JSON/text only; no Excel or document import; no natural-language input.
8. Custom industry name is stored but not used in the website.
9. No terms/privacy page templates; no dedicated social sharing image size.
10. Dashboard: no login; quotations, invoices, deployment, analytics and updates screens do not exist; editing the wizard cannot reorder individual gallery images or edit long service descriptions (use JSON).
11. Quality check and export block the dashboard server briefly while building; one task per project at a time.
