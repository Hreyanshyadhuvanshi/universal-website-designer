# Quality control standard

Results: PASS, FAIL, WARNING, NOT TESTED, NOT APPLICABLE. A critical check that is FAIL or NOT TESTED blocks delivery.

Critical: schema, build, internal links, no placeholders, title/description/language, one h1, structured data, alt attributes, theme contrast, no secrets or local paths, no overflow at 1440/768/390 px, images load, mobile menu opens, no failed requests or console errors, axe-core serious/critical, and every export check except the vulnerability audit when offline.

Warnings: duplicate titles, missing website address, missing translations, third-party requests, minor axe findings, mobile home page over 1500 KB.

Dynamic websites add, all critical: the module security tests; a visitor and an owner using the real server in Chrome or Edge on desktop and mobile with a temporary database (enquiry error and success, sign-in, list, detail, content change visible on the site); axe-core on those pages; no horizontal overflow.

Not tested automatically: Lighthouse, enquiry delivery through an external service, a public server with HTTPS and proxy, an independent security audit, legal/professional compliance.

Screenshots: first four pages at three widths, plus the open mobile menu. **A person must look at them** — the engine once passed all checks while a headline sat against the screen edge.
