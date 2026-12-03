# Known issues and limitations (2026-12-03), highest priority first

0. **Phase 3 is paused half-way and uncommitted:** `packages/site-kit/src/server/` and new rows in `documentation/DECISION_LOG.md`. `contract.ts` imports `./http` and `./app`, which do not exist yet, so `npm run typecheck` and `npm run check` fail until Phase 3 is finished or the folder is set aside. Lint and tests pass.
1. Only static and catalogue modes. No backend, database, admin panel, booking, cart or payments.
2. No visual editor; changes through the wizard or JSON.
3. The owner accepted the four bakery designs on 2026-12-03. The other 12 templates have only been reviewed by Claude. Inner pages were not all reviewed by eye.
3a. Bakery designs were previewed with drawings, not photographs; check them again with real bakery photos. The `poster` layout looks best with a cut-out (transparent background) product picture. There is no cart: ordering goes through the contact page or WhatsApp.
4. Hindi interface labels and template headings were written by AI and need a Hindi proof-read.
5. Lighthouse not run. Host configurations and Dockerfile untested.
6. 14 section types with about 50 layouts (target 200+). Rooms, courses and properties reuse the service and product sections, without their own fields or filters.
7. Import: CSV and JSON/text only; no Excel or document import; no natural-language input.
8. Custom industry name is stored but not used in the website.
9. No terms/privacy page templates; no dedicated social sharing image size.
10. Dashboard: no login; quotations, invoices, deployment, analytics and updates screens do not exist; editing the wizard cannot reorder individual gallery images or edit long service descriptions (use JSON).
11. Quality check and export block the dashboard server briefly while building; one task per project at a time.
